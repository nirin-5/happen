// Daten für „Fortschritt“ und die Gewicht-Karte: Tageswerte, Gewichtstrend, Logtreue.
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from './db';
import { getProfile } from './profile';
import { getSettings, type Settings } from './settings';
import type { Profile, WeightEntry } from './types';
import { buildDayStats, rangeDates, type DayStat, type RangeKey } from '../lib/calc/progress';
import { trendChange, trendOn, weightTrend, type TrendPoint } from '../lib/calc/trend';
import { addDays, ageOn, startOfWeek, type ISODate } from '../lib/date';
import { microSummary, type MicroSummary } from '../lib/calc/micros';

export interface ProgressData {
  start: ISODate;
  end: ISODate;
  stats: DayStat[];
  trend: TrendPoint[];
  weights: WeightEntry[];
  loggedThisWeek: Set<ISODate>;
  /** Mikronährstoffe im Zeitraum (Ø pro protokolliertem Tag) */
  micros: MicroSummary | null;
  profile: Profile;
  settings: Settings;
}

/** undefined = lädt, null = kein Profil */
export function useProgress(range: RangeKey, today: ISODate): ProgressData | null | undefined {
  return useLiveQuery(async () => {
    const profile = await getProfile();
    if (!profile) return null;
    const settings = await getSettings();
    const { start, end } = rangeDates(range, today);
    const weekStart = startOfWeek(today);
    const from = start < weekStart ? start : weekStart;
    const [entries, activities, weights] = await Promise.all([
      db.diaryEntries.where('date').between(from, end, true, true).toArray(),
      db.activityLogs.where('date').between(addDays(start, -28), end, true, true).toArray(),
      db.weights.orderBy('date').toArray(),
    ]);
    const inRange = entries.filter((e) => e.date >= start);
    const stats = buildDayStats({
      start,
      end,
      entries: inRange,
      activities,
      weights,
      profile,
      settings,
    });
    return {
      start,
      end,
      stats,
      trend: weightTrend(weights, settings.trendAlpha, today),
      weights,
      loggedThisWeek: new Set(entries.filter((e) => e.date >= weekStart).map((e) => e.date)),
      micros: microSummary(inRange, settings.microSelection, { sex: profile.sex, age: ageOn(profile.birthDate, end), phytate: settings.zincPhytate }),
      profile,
      settings,
    };
  }, [range, today]);
}

export interface TrendSummary {
  trend: number;
  /** Veränderung zur Vorwoche (kg), null wenn zu wenig Daten */
  change: number | null;
}

export function useTrendSummary(date: ISODate): TrendSummary | null | undefined {
  return useLiveQuery(async () => {
    const [weights, settings] = await Promise.all([db.weights.where('date').belowOrEqual(date).toArray(), getSettings()]);
    if (!weights.length) return null;
    const series = weightTrend(weights, settings.trendAlpha, date);
    const t = trendOn(series, date);
    return t == null ? null : { trend: t, change: trendChange(series, date, 7) };
  }, [date]);
}
