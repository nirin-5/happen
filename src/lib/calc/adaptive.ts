// Lernender Verbrauch (4.6): TDEE aus Zufuhr und Gewichtstrend, einmal pro Woche gedämpft angepasst.
// TDEE_roh = Ø Zufuhr − ΔTrend × 7.700 / Tage; TDEE_neu = TDEE_alt + Dämpfung × (TDEE_roh − TDEE_alt), max. ±Änderung.
import { KCAL_PER_KG } from './energy';
import { trendOn, type TrendPoint } from './trend';
import { addDays, dateRange, diffDays, type ISODate } from '../date';
import { fmtDec1, fmtInt } from '../format';

/** Fenster 14–28 Tage, in ganzen Wochen (rückwärts ab dem letzten Sonntag) */
export const MIN_WEEKS = 2;
export const MAX_WEEKS = 4;
/** Erste Woche nach Diätbeginn ignorieren (Wasserverlust) */
export const IGNORE_DAYS = 7;
/** Woche zählt nur mit mindestens 4 vollständigen Tagen (> 3 von 7 fehlen → überspringen) */
export const MIN_COMPLETE_PER_WEEK = 4;
/** Ein protokollierter Tag gilt als vollständig ab diesem Anteil des Tagesziels (eigene Annahme) */
export const COMPLETE_SHARE = 0.5;

export interface AdaptiveDay {
  date: ISODate;
  logged: boolean;
  kcal: number;
  target: number;
}

export function isCompleteDay(d: AdaptiveDay): boolean {
  return d.logged && d.kcal >= COMPLETE_SHARE * d.target;
}

export interface WeekChunk {
  start: ISODate;
  end: ISODate;
  completeDays: number;
  weighIns: number;
  /** Trend am Vortag des Wochenbeginns bzw. am letzten Tag der Woche */
  trendStart: number | null;
  trendEnd: number | null;
  used: boolean;
}

export interface TdeeEstimate {
  windowStart: ISODate;
  windowEnd: ISODate;
  weeks: WeekChunk[];
  usedWeeks: number;
  /** vollständige Tage in den verwendeten Wochen */
  usedDays: number;
  /** Ø Zufuhr pro vollständigem Tag */
  avgIntake: number;
  /** Trend-Veränderung pro Woche (kg, negativ = Abnahme) */
  trendPerWeek: number;
  rawTdee: number;
}

export type EstimateResult =
  | { ok: true; estimate: TdeeEstimate }
  | {
      ok: false;
      /** too-early: noch keine zwei Wochen nach der ersten Woche; too-few: Wochen mit zu wenig Daten */
      reason: 'too-early' | 'too-few';
      weeks: WeekChunk[];
      /** frühestes Fensterende, ab dem überhaupt geschätzt werden kann */
      earliestEnd: ISODate;
    };

export interface EstimateInput {
  /** Tageswerte, mindestens für das Fenster (bis zu 28 Tage bis `end`) */
  days: AdaptiveDay[];
  trend: TrendPoint[];
  /** letzter Tag des Fensters (Sonntag der abgeschlossenen Woche) */
  end: ISODate;
  dietStart: ISODate;
}

export function estimateTdee({ days, trend, end, dietStart }: EstimateInput): EstimateResult {
  const first = addDays(dietStart, IGNORE_DAYS);
  const earliestEnd = addDays(first, MIN_WEEKS * 7 - 1);
  const available = diffDays(first, end) + 1;
  const weekCount = Math.min(MAX_WEEKS, Math.floor(available / 7));
  if (weekCount < MIN_WEEKS) return { ok: false, reason: 'too-early', weeks: [], earliestEnd };

  const byDate = new Map(days.map((d) => [d.date, d]));
  const weighed = new Set(trend.filter((p) => p.kg != null).map((p) => p.date));
  const weeks: WeekChunk[] = [];
  for (let i = weekCount - 1; i >= 0; i--) {
    const wEnd = addDays(end, -7 * i);
    const wStart = addDays(wEnd, -6);
    const dates = dateRange(wStart, wEnd);
    const completeDays = dates.filter((d) => {
      const day = byDate.get(d);
      return day != null && isCompleteDay(day);
    }).length;
    const weighIns = dates.filter((d) => weighed.has(d)).length;
    const trendStart = trendOn(trend, addDays(wStart, -1)) ?? null;
    const trendEnd = trendOn(trend, wEnd) ?? null;
    weeks.push({
      start: wStart,
      end: wEnd,
      completeDays,
      weighIns,
      trendStart,
      trendEnd,
      used: completeDays >= MIN_COMPLETE_PER_WEEK && weighIns >= 1 && trendStart != null && trendEnd != null,
    });
  }

  const used = weeks.filter((w) => w.used);
  if (used.length < MIN_WEEKS) return { ok: false, reason: 'too-few', weeks, earliestEnd };

  const intakes: number[] = [];
  for (const w of used) {
    for (const d of dateRange(w.start, w.end)) {
      const day = byDate.get(d);
      if (day && isCompleteDay(day)) intakes.push(day.kcal);
    }
  }
  const avgIntake = intakes.reduce((a, b) => a + b, 0) / intakes.length;
  const trendDelta = used.reduce((s, w) => s + ((w.trendEnd as number) - (w.trendStart as number)), 0);
  const rawTdee = avgIntake - (trendDelta * KCAL_PER_KG) / (used.length * 7);
  return {
    ok: true,
    estimate: {
      windowStart: weeks[0].start,
      windowEnd: end,
      weeks,
      usedWeeks: used.length,
      usedDays: intakes.length,
      avgIntake,
      trendPerWeek: trendDelta / used.length,
      rawTdee,
    },
  };
}

/** Gedämpfte Anpassung: alt + Dämpfung × (roh − alt), höchstens ±maxChange */
export function adjustTdee(previous: number, raw: number, damping: number, maxChange: number): number {
  const step = damping * (raw - previous);
  const clamped = Math.max(-maxChange, Math.min(maxChange, step));
  return Math.round(previous + clamped);
}

/** Startwert (4.6.1): Grundbedarf + Ø Sport netto pro Tag */
export function startTdee(baseNeed: number, avgSportNetPerDay: number): number {
  return Math.round(baseNeed + Math.max(0, avgSportNetPerDay));
}

/** Trend-Tempo in kg/Woche über bis zu 4 Wochen bis `end` (null ohne Daten) */
export function trendPace(series: TrendPoint[], end: ISODate): number | null {
  const now = trendOn(series, end);
  if (now == null) return null;
  for (const weeks of [4, 3, 2]) {
    const before = trendOn(series, addDays(end, -7 * weeks));
    if (before != null) return (now - before) / weeks;
  }
  return null;
}

/**
 * „Bei aktuellem Tempo etwa X Wochen“ (4.6.8). 0 = Ziel erreicht,
 * null = Trend geht nicht Richtung Ziel oder ist zu flach (< 50 g/Woche).
 */
export function paceWeeks(currentKg: number, goalKg: number, perWeek: number | null): number | null {
  const diff = goalKg - currentKg;
  if (Math.abs(diff) < 0.1) return 0;
  if (perWeek == null || Math.abs(perWeek) < 0.05 || Math.sign(perWeek) !== Math.sign(diff)) return null;
  return Math.ceil(Math.abs(diff) / Math.abs(perWeek));
}

/** Kurze Begründung für den Check-in (4.6.7) */
export function describeEstimate(e: TdeeEstimate): string {
  const kg = Math.abs(e.trendPerWeek);
  const trend =
    kg < 0.05
      ? 'dein Gewichtstrend ist stabil geblieben'
      : `${fmtDec1(kg)} kg Trend pro Woche ${e.trendPerWeek < 0 ? 'verloren' : 'zugenommen'}`;
  return `Du hast im Schnitt ${fmtInt(e.avgIntake)} kcal am Tag gegessen und ${trend}. Daraus ergibt sich ein Verbrauch von etwa ${fmtInt(Math.round(e.rawTdee / 10) * 10)} kcal.`;
}
