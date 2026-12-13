// Profil und Gewicht.
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from './db';
import type { BodyMeasure, Profile, WeightEntry } from './types';
import type { ISODate } from '../lib/date';

export async function getProfile(): Promise<Profile | null> {
  return (await db.profile.get('me')) ?? null;
}

/** undefined = lädt noch, null = noch kein Profil */
export function useProfile(): Profile | null | undefined {
  return useLiveQuery(getProfile, []);
}

export async function saveProfile(p: Omit<Profile, 'id' | 'updatedAt'>): Promise<void> {
  await db.profile.put({ ...p, id: 'me', updatedAt: Date.now() });
}

export async function setWeight(date: ISODate, kg: number): Promise<void> {
  await db.weights.put({ date, kg });
}

export async function deleteWeight(date: ISODate): Promise<void> {
  await db.weights.delete(date);
}

export async function getLatestWeight(onOrBefore: ISODate): Promise<WeightEntry | undefined> {
  return db.weights.where('date').belowOrEqual(onOrBefore).last();
}

/** Aktuelles Gewicht am Tag: letzter Eintrag bis dahin, sonst erster Eintrag, sonst Profilgewicht */
export async function getWeightOn(date: ISODate): Promise<number | undefined> {
  const w = await getLatestWeight(date);
  if (w) return w.kg;
  const first = await db.weights.orderBy('date').first();
  if (first) return first.kg;
  return (await getProfile())?.weightKg;
}

export function useWeightOn(date: ISODate): number | undefined {
  return useLiveQuery(() => getWeightOn(date), [date]);
}

export function useWeights(start: ISODate, end: ISODate): WeightEntry[] | undefined {
  return useLiveQuery(() => db.weights.where('date').between(start, end, true, true).toArray(), [start, end]);
}

export function useAllWeights(): WeightEntry[] | undefined {
  return useLiveQuery(() => db.weights.orderBy('date').toArray(), []);
}

export function useWeightEntry(date: ISODate): WeightEntry | null | undefined {
  return useLiveQuery(async () => (await db.weights.get(date)) ?? null, [date]);
}

export async function saveBodyMeasure(m: BodyMeasure): Promise<void> {
  await db.bodyMeasures.put(m);
}

export async function deleteBodyMeasure(date: ISODate): Promise<void> {
  await db.bodyMeasures.delete(date);
}

export function useBodyMeasures(): BodyMeasure[] | undefined {
  return useLiveQuery(() => db.bodyMeasures.orderBy('date').toArray(), []);
}
