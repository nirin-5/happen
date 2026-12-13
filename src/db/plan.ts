// Tagesplan aus Profil, Einstellungen, Gewicht und Sport zusammensetzen.
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from './db';
import { useProfile, useWeightOn } from './profile';
import { useSettings, type Settings } from './settings';
import type { Profile } from './types';
import { addDays, type ISODate } from '../lib/date';
import { computeDayPlan, type DayPlan } from '../lib/calc/plan';

export interface DayContext {
  plan: DayPlan;
  profile: Profile;
  settings: Settings;
  weightKg: number;
  sportNet: number;
  sportGross: number;
}

export async function sportNetForDate(date: ISODate): Promise<{ net: number; gross: number }> {
  const logs = await db.activityLogs.where('date').equals(date).toArray();
  return {
    net: logs.reduce((s, l) => s + Math.max(0, l.kcalNet), 0),
    gross: logs.reduce((s, l) => s + l.kcalGross, 0),
  };
}

/** Ø Sport netto pro Tag der 28 Tage vor dem Datum */
export async function avgSportNet28(date: ISODate): Promise<number> {
  const logs = await db.activityLogs.where('date').between(addDays(date, -28), addDays(date, -1), true, true).toArray();
  return logs.reduce((s, l) => s + Math.max(0, l.kcalNet), 0) / 28;
}

/** undefined = lädt, null = kein Profil */
export function useDayContext(date: ISODate): DayContext | null | undefined {
  const profile = useProfile();
  const settings = useSettings();
  const weightKg = useWeightOn(date);
  const sport = useLiveQuery(async () => ({ ...(await sportNetForDate(date)), avg: await avgSportNet28(date) }), [date]);
  if (profile === undefined || sport === undefined) return undefined;
  if (profile === null) return null;
  const w = weightKg ?? profile.weightKg;
  const plan = computeDayPlan({
    profile,
    settings,
    weightKg: w,
    date,
    sportNetToday: sport.net,
    avgSportNet28: sport.avg,
  });
  return { plan, profile, settings, weightKg: w, sportNet: sport.net, sportGross: sport.gross };
}
