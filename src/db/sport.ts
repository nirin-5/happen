// Sport: Einträge (mit beim Speichern berechneten kcal) und Trainingsvorlagen.
import { useLiveQuery } from 'dexie-react-hooks';
import { db, newId } from './db';
import { getProfile, getWeightOn } from './profile';
import type { ActivityLog, Intensity, WorkoutTemplate } from './types';
import { ACTIVITY_BY_ID, CUSTOM_ACTIVITY } from '../data/activities';
import { customKcal, sportKcal } from '../lib/calc/sport';
import { computeBmr } from '../lib/calc/plan';
import { ageOn, type ISODate } from '../lib/date';

export interface ActivityInput {
  date: ISODate;
  activityId: string;
  minutes: number;
  level: Intensity;
  /** nur eigenes Training */
  name?: string;
  /** nur eigenes Training: aktive kcal (ohne Ruheumsatz), wie Fitnessuhren sie zeigen */
  kcal?: number;
}

/** Berechnet brutto/netto mit dem Gewicht und Grundumsatz an diesem Tag */
export async function buildActivityLog(input: ActivityInput, id = newId('act:'), createdAt = Date.now()): Promise<ActivityLog> {
  const custom = input.activityId === CUSTOM_ACTIVITY;
  const def = ACTIVITY_BY_ID[input.activityId];
  if (!custom && !def) throw new Error(`Unbekannte Aktivität: ${input.activityId}`);
  const profile = await getProfile();
  if (!profile) throw new Error('Kein Profil');
  const weight = (await getWeightOn(input.date)) ?? profile.weightKg;
  const bmr = computeBmr(profile, weight, ageOn(profile.birthDate, input.date));
  const base = { id, date: input.date, activityId: input.activityId, minutes: input.minutes, level: input.level, createdAt };
  if (custom) {
    const { gross, net } = customKcal(input.kcal ?? 0, input.minutes, bmr);
    const hours = Math.max(1, input.minutes) / 60;
    return {
      ...base,
      met: Math.round((gross / (weight * hours)) * 10) / 10,
      code: '',
      kcalGross: Math.round(gross),
      kcalNet: Math.round(net),
      name: input.name?.trim() || undefined,
    };
  }
  const lvl = def.levels[input.level];
  const { gross, net } = sportKcal(lvl.met, weight, input.minutes, bmr);
  return { ...base, met: lvl.met, code: lvl.code, kcalGross: Math.round(gross), kcalNet: Math.round(net) };
}

export async function addActivity(input: ActivityInput): Promise<ActivityLog> {
  const log = await buildActivityLog(input);
  await db.activityLogs.add(log);
  return log;
}

export async function updateActivity(id: string, input: ActivityInput): Promise<ActivityLog | undefined> {
  const old = await db.activityLogs.get(id);
  if (!old) return undefined;
  const log = await buildActivityLog(input, id, old.createdAt);
  await db.activityLogs.put(log);
  return log;
}

export async function deleteActivity(id: string): Promise<ActivityLog | undefined> {
  const old = await db.activityLogs.get(id);
  if (old) await db.activityLogs.delete(id);
  return old;
}

export async function restoreActivity(log: ActivityLog): Promise<void> {
  await db.activityLogs.put(log);
}

export function useActivities(date: ISODate): ActivityLog[] | undefined {
  return useLiveQuery(async () => (await db.activityLogs.where('date').equals(date).toArray()).sort((a, b) => a.createdAt - b.createdAt), [date]);
}

export function useActivity(id: string | undefined): ActivityLog | null | undefined {
  return useLiveQuery(async () => (id ? ((await db.activityLogs.get(id)) ?? null) : null), [id]);
}

// ---------- Vorlagen ----------

export function useWorkoutTemplates(): WorkoutTemplate[] | undefined {
  return useLiveQuery(() => db.workoutTemplates.toArray(), []);
}

/** Speichert eine Vorlage; gleiche Kombination wird nicht doppelt angelegt. */
export async function saveWorkoutTemplate(t: Omit<WorkoutTemplate, 'id'>): Promise<'saved' | 'exists'> {
  const all = await db.workoutTemplates.toArray();
  const same = (x: Omit<WorkoutTemplate, 'id'>) =>
    x.activityId === t.activityId &&
    x.minutes === t.minutes &&
    (t.activityId === CUSTOM_ACTIVITY ? (x.name ?? '') === (t.name ?? '') && x.kcal === t.kcal : x.level === t.level);
  if (all.some(same)) return 'exists';
  await db.workoutTemplates.add({ ...t, id: newId('wt:') });
  return 'saved';
}

export function useWorkoutTemplate(id: string): WorkoutTemplate | null | undefined {
  return useLiveQuery(async () => (await db.workoutTemplates.get(id)) ?? null, [id]);
}

export async function updateWorkoutTemplate(t: WorkoutTemplate): Promise<void> {
  await db.workoutTemplates.put(t);
}

/** Löscht eine Vorlage und gibt sie zum Rückgängigmachen zurück */
export async function deleteWorkoutTemplate(id: string): Promise<WorkoutTemplate | undefined> {
  const t = await db.workoutTemplates.get(id);
  await db.workoutTemplates.delete(id);
  return t;
}

export async function restoreWorkoutTemplate(t: WorkoutTemplate): Promise<void> {
  await db.workoutTemplates.put(t);
}
