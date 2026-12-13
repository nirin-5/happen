// Auswertungen für „Fortschritt“: Tageswerte (gegessen vs. Ziel), Wochenmittel, Makroverteilung, Logtreue.
import { addDays, dateRange, startOfWeek, type ISODate } from '../date';
import { computeDayPlan, type PlanProfile, type PlanSettings } from './plan';
import type { Nutrients } from '../../db/types';

export type RangeKey = '1w' | '1m' | '3m' | '1y';

export const RANGES: Record<RangeKey, { days: number; label: string; long: string; bucket: 'day' | 'week' }> = {
  '1w': { days: 7, label: '1 W', long: 'letzte 7 Tage', bucket: 'day' },
  '1m': { days: 30, label: '1 M', long: 'letzte 30 Tage', bucket: 'day' },
  '3m': { days: 91, label: '3 M', long: 'letzte 3 Monate', bucket: 'week' },
  '1y': { days: 364, label: '1 J', long: 'letztes Jahr', bucket: 'week' },
};

export function rangeDates(key: RangeKey, today: ISODate): { start: ISODate; end: ISODate } {
  return { start: addDays(today, -(RANGES[key].days - 1)), end: today };
}

export interface DayStat {
  date: ISODate;
  /** mindestens ein Eintrag */
  logged: boolean;
  kcal: number;
  protein: number;
  fat: number;
  carbs: number;
  fiber: number;
  target: number;
  proteinGoal: number;
}

export interface DayStatsInput {
  start: ISODate;
  end: ISODate;
  entries: { date: ISODate; nutrients: Nutrients }[];
  /** Sport-Einträge ab start − 28 Tage (für den lernenden Modus) */
  activities: { date: ISODate; kcalNet: number }[];
  weights: { date: ISODate; kg: number }[];
  profile: PlanProfile & { weightKg: number };
  settings: PlanSettings;
}

/** Gewicht am Tag aus sortierten Messwerten: letzter Wert bis dahin, sonst erster, sonst Profil */
export function weightLookup(weights: { date: ISODate; kg: number }[], fallback: number): (date: ISODate) => number {
  const sorted = [...weights].sort((a, b) => (a.date < b.date ? -1 : 1));
  return (date) => {
    let lo = 0;
    let hi = sorted.length - 1;
    let found: number | undefined;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (sorted[mid].date <= date) {
        found = sorted[mid].kg;
        lo = mid + 1;
      } else hi = mid - 1;
    }
    return found ?? sorted[0]?.kg ?? fallback;
  };
}

export function buildDayStats(input: DayStatsInput): DayStat[] {
  const { start, end, entries, activities, weights, profile, settings } = input;
  const weightOn = weightLookup(weights, profile.weightKg);
  const sportByDate = new Map<ISODate, number>();
  for (const a of activities) sportByDate.set(a.date, (sportByDate.get(a.date) ?? 0) + Math.max(0, a.kcalNet));
  const sums = new Map<ISODate, { kcal: number; protein: number; fat: number; carbs: number; fiber: number }>();
  for (const e of entries) {
    const s = sums.get(e.date) ?? { kcal: 0, protein: 0, fat: 0, carbs: 0, fiber: 0 };
    s.kcal += e.nutrients.kcal;
    s.protein += e.nutrients.protein;
    s.fat += e.nutrients.fat;
    s.carbs += e.nutrients.carbs;
    s.fiber += e.nutrients.fiber ?? 0;
    sums.set(e.date, s);
  }
  // gleitende 28-Tage-Summe des Sports (für den lernenden Modus)
  const avg28 = (date: ISODate) => {
    let sum = 0;
    for (let i = 1; i <= 28; i++) sum += sportByDate.get(addDays(date, -i)) ?? 0;
    return sum / 28;
  };
  const adaptive = settings.adaptiveEnabled && settings.acceptedTdee != null;
  return dateRange(start, end).map((date) => {
    const plan = computeDayPlan({
      profile,
      settings,
      weightKg: weightOn(date),
      date,
      sportNetToday: sportByDate.get(date) ?? 0,
      avgSportNet28: adaptive ? avg28(date) : 0,
    });
    const s = sums.get(date);
    return {
      date,
      logged: !!s,
      kcal: s?.kcal ?? 0,
      protein: s?.protein ?? 0,
      fat: s?.fat ?? 0,
      carbs: s?.carbs ?? 0,
      fiber: s?.fiber ?? 0,
      target: plan.target,
      proteinGoal: plan.macros.protein,
    };
  });
}

export interface Bucket {
  /** erster Tag des Abschnitts */
  start: ISODate;
  end: ISODate;
  loggedDays: number;
  /** Mittel über protokollierte Tage; null = nichts protokolliert */
  kcal: number | null;
  protein: number | null;
  target: number;
  proteinGoal: number;
}

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

/** Tage oder Wochen (Mo–So). Wochenwerte sind Mittel der protokollierten Tage. */
export function bucketize(stats: DayStat[], by: 'day' | 'week'): Bucket[] {
  const groups = new Map<ISODate, DayStat[]>();
  for (const s of stats) {
    const key = by === 'day' ? s.date : startOfWeek(s.date);
    const g = groups.get(key) ?? [];
    g.push(s);
    groups.set(key, g);
  }
  return [...groups.entries()].map(([start, days]) => {
    const logged = days.filter((d) => d.logged);
    const ref = logged.length ? logged : days;
    return {
      start,
      end: days[days.length - 1].date,
      loggedDays: logged.length,
      kcal: logged.length ? mean(logged.map((d) => d.kcal)) : null,
      protein: logged.length ? mean(logged.map((d) => d.protein)) : null,
      target: mean(ref.map((d) => d.target)),
      proteinGoal: mean(ref.map((d) => d.proteinGoal)),
    };
  });
}

export interface MacroShare {
  days: number;
  grams: { protein: number; fat: number; carbs: number; fiber: number };
  /** Anteil an den Makro-kcal (Protein/KH 4, Fett 9 kcal/g), Summe 1 */
  share: { protein: number; fat: number; carbs: number };
}

export function macroShare(stats: DayStat[]): MacroShare | null {
  const logged = stats.filter((d) => d.logged);
  if (!logged.length) return null;
  const g = {
    protein: mean(logged.map((d) => d.protein)),
    fat: mean(logged.map((d) => d.fat)),
    carbs: mean(logged.map((d) => d.carbs)),
    fiber: mean(logged.map((d) => d.fiber)),
  };
  const k = { protein: g.protein * 4, fat: g.fat * 9, carbs: g.carbs * 4 };
  const total = k.protein + k.fat + k.carbs;
  if (total <= 0) return null;
  return { days: logged.length, grams: g, share: { protein: k.protein / total, fat: k.fat / total, carbs: k.carbs / total } };
}

/** Logtreue: protokollierte Tage der Woche (Mo–So) als Liste; Zukunft = null */
export function weekLog(logged: Set<ISODate>, today: ISODate): { date: ISODate; logged: boolean | null }[] {
  const start = startOfWeek(today);
  return dateRange(start, addDays(start, 6)).map((date) => ({ date, logged: date > today ? null : logged.has(date) }));
}

/** Prozentanteile, die zusammen genau 100 ergeben (größter Rest) */
export function roundShares(values: number[]): number[] {
  const raw = values.map((v) => v * 100);
  const floor = raw.map(Math.floor);
  let rest = 100 - floor.reduce((a, b) => a + b, 0);
  const order = raw.map((v, i) => [v - Math.floor(v), i] as const).sort((a, b) => b[0] - a[0]);
  for (const [, i] of order) {
    if (rest <= 0) break;
    floor[i] += 1;
    rest -= 1;
  }
  return floor;
}
