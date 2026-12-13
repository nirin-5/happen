// Lernender Verbrauch und Wochen-Check-in (4.6): Schätzung aus Tagebuch und Gewicht, Entscheidung speichern.
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from './db';
import { getProfile } from './profile';
import { getSettings, setSettings } from './settings';
import type { TdeeRecord } from './types';
import { buildDayStats } from '../lib/calc/progress';
import { computeDayPlan } from '../lib/calc/plan';
import { trendOn, weightTrend } from '../lib/calc/trend';
import { dailyTarget, deficitFromRate } from '../lib/calc/energy';
import {
  adjustTdee,
  describeEstimate,
  estimateTdee,
  paceWeeks,
  startTdee,
  trendPace,
  type EstimateResult,
} from '../lib/calc/adaptive';
import { addDays, startOfWeek, type ISODate } from '../lib/date';

export interface CheckIn {
  /** Montag der laufenden Woche: pro Woche gibt es einen Check-in */
  weekStart: ISODate;
  /** letzter Tag der ausgewerteten Daten (Sonntag davor) */
  windowEnd: ISODate;
  result: EstimateResult;
  enabled: boolean;
  damping: number;
  maxChange: number;
  /** bisher geltender Verbrauch */
  previous: number;
  /** true, solange noch der Startwert aus dem Profil gilt */
  isStart: boolean;
  start: { value: number; baseNeed: number; sport: number; plannedSport: boolean };
  next: number | null;
  reason: string | null;
  deficit: number;
  previousTarget: number;
  nextTarget: number | null;
  nextFloored: boolean;
  trendKg: number | null;
  goalKg: number;
  /** Trend-Tempo in kg/Woche (bis zu 4 Wochen) */
  perWeek: number | null;
  weeksToGoal: number | null;
  /** Entscheidung dieser Woche, falls schon getroffen */
  record: TdeeRecord | null;
  due: boolean;
  confetti: boolean;
  /** Montag, an dem der nächste Check-in frühestens kommt */
  nextCheckIn: ISODate;
  history: TdeeRecord[];
}

export async function loadCheckIn(today: ISODate): Promise<CheckIn | null> {
  const profile = await getProfile();
  if (!profile) return null;
  const settings = await getSettings();
  const weekStart = startOfWeek(today);
  const end = addDays(weekStart, -1);
  const from = addDays(end, -27);
  const [entries, activities, weights, history] = await Promise.all([
    db.diaryEntries.where('date').between(from, end, true, true).toArray(),
    db.activityLogs.where('date').between(addDays(from, -28), end, true, true).toArray(),
    db.weights.orderBy('date').toArray(),
    db.tdeeHistory.orderBy('weekStart').reverse().toArray(),
  ]);

  const stats = buildDayStats({ start: from, end, entries, activities, weights, profile, settings });
  const trend = weightTrend(weights, settings.trendAlpha, today > end ? today : end);
  const trendEnd = trendOn(trend, end);
  // wie der Tagesplan: zuletzt gewogenes Gewicht bis heute, sonst Profil
  const weighed = weights.filter((w) => w.date <= today);
  const weightKg = weighed[weighed.length - 1]?.kg ?? weights[0]?.kg ?? profile.weightKg;

  // Startwert: Grundbedarf + Ø Sport netto pro Tag (geplant laut Profil, sonst aus den letzten 28 Tagen)
  const basePlan = computeDayPlan({ profile, settings: { ...settings, acceptedTdee: null }, weightKg, date: today });
  const sportWindow = activities.filter((a) => a.date >= from);
  const avgSport = sportWindow.reduce((s, a) => s + Math.max(0, a.kcalNet), 0) / 28;
  const plannedSport = profile.plannedSportKcalPerDay != null;
  const sport = profile.plannedSportKcalPerDay ?? avgSport;
  const start = { value: startTdee(basePlan.baseNeed, sport), baseNeed: basePlan.baseNeed, sport, plannedSport };
  const previous = settings.acceptedTdee ?? start.value;

  const result = estimateTdee({ days: stats, trend, end, dietStart: profile.dietStart });
  const next = result.ok ? adjustTdee(previous, result.estimate.rawTdee, settings.adaptiveDamping, settings.adaptiveMaxChange) : null;
  const deficit = deficitFromRate(profile.ratePerWeekKg);
  const nextTarget = next != null ? dailyTarget(next, deficit) : null;

  const record = history.find((r) => r.weekStart === weekStart) ?? null;
  const due = settings.adaptiveEnabled && result.ok && !record;
  const trendKg = trendOn(trend, today) ?? null;
  const perWeek = trendPace(trend, end);
  const lastWeek = trendEnd != null ? trendEnd - (trendOn(trend, addDays(end, -7)) ?? trendEnd) : 0;
  const losing = trendKg != null && profile.goalWeightKg < trendKg;
  const confetti = due && losing && lastWeek < -0.05 && settings.lastConfettiWeek !== weekStart;

  let nextCheckIn = addDays(weekStart, 7);
  if (!result.ok && result.reason === 'too-early') {
    const first = addDays(startOfWeek(result.earliestEnd), 7);
    if (first > nextCheckIn) nextCheckIn = first;
  }
  if (!record && result.ok) nextCheckIn = weekStart;

  return {
    weekStart,
    windowEnd: end,
    result,
    enabled: settings.adaptiveEnabled,
    damping: settings.adaptiveDamping,
    maxChange: settings.adaptiveMaxChange,
    previous,
    isStart: settings.acceptedTdee == null,
    start,
    next,
    reason: result.ok ? describeEstimate(result.estimate) : null,
    deficit,
    previousTarget: dailyTarget(previous, deficit).target,
    nextTarget: nextTarget?.target ?? null,
    nextFloored: nextTarget?.floored ?? false,
    trendKg,
    goalKg: profile.goalWeightKg,
    perWeek,
    weeksToGoal: trendKg != null ? paceWeeks(trendKg, profile.goalWeightKg, perWeek) : null,
    record,
    due,
    confetti,
    nextCheckIn,
    history,
  };
}

/** undefined = lädt, null = kein Profil */
export function useCheckIn(today: ISODate): CheckIn | null | undefined {
  return useLiveQuery(() => loadCheckIn(today), [today]);
}

export interface CheckInDecision {
  record: TdeeRecord;
  previousAccepted: number | null;
}

/** „Übernehmen“ oder „Alten Wert behalten“: Entscheidung für diese Woche speichern */
export async function decideCheckIn(c: CheckIn, accept: boolean): Promise<CheckInDecision | null> {
  if (!c.result.ok || c.next == null) return null;
  const settings = await getSettings();
  const record: TdeeRecord = {
    id: `tdee:${c.weekStart}`,
    weekStart: c.weekStart,
    previous: c.previous,
    tdee: accept ? c.next : c.previous,
    rawEstimate: Math.round(c.result.estimate.rawTdee),
    accepted: accept,
    decidedAt: Date.now(),
    reason: c.reason ?? '',
  };
  await db.transaction('rw', db.tdeeHistory, db.settings, async () => {
    await db.tdeeHistory.put(record);
    if (accept) await setSettings({ acceptedTdee: c.next });
  });
  return { record, previousAccepted: settings.acceptedTdee };
}

export async function undoCheckIn(d: CheckInDecision): Promise<void> {
  await db.transaction('rw', db.tdeeHistory, db.settings, async () => {
    await db.tdeeHistory.delete(d.record.id);
    await setSettings({ acceptedTdee: d.previousAccepted });
  });
}

export async function markConfettiShown(weekStart: ISODate): Promise<void> {
  await setSettings({ lastConfettiWeek: weekStart });
}

/** Zurück zum Startwert aus dem Profil; liefert den bisherigen Wert fürs Rückgängigmachen */
export async function resetTdee(): Promise<number | null> {
  const { acceptedTdee } = await getSettings();
  await setSettings({ acceptedTdee: null });
  return acceptedTdee;
}

export async function restoreTdee(value: number | null): Promise<void> {
  await setSettings({ acceptedTdee: value });
}
