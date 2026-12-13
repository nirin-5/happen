// Ausschlussliste (V7): Begriffe oder einzelne Lebensmittel, die nie vorgeschlagen werden.
import { useLiveQuery } from 'dexie-react-hooks';
import { db, newId } from './db';
import type { Exclusion } from './types';
import { normalize } from '../lib/search';

export function useExclusions(): Exclusion[] | undefined {
  return useLiveQuery(async () => (await db.exclusions.toArray()).sort((a, b) => a.term.localeCompare(b.term, 'de')), []);
}

export async function getExclusions(): Promise<Exclusion[]> {
  return db.exclusions.toArray();
}

/** Legt einen Ausschluss an; doppelte Begriffe bzw. Lebensmittel werden nicht erneut angelegt */
export async function addExclusion(term: string, foodId?: string): Promise<Exclusion | null> {
  const t = term.trim().slice(0, 60);
  if (!t) return null;
  const all = await db.exclusions.toArray();
  if (all.some((x) => (foodId ? x.foodId === foodId : !x.foodId && normalize(x.term) === normalize(t)))) return null;
  const x: Exclusion = { id: newId('exc'), term: t, ...(foodId ? { foodId } : {}) };
  await db.exclusions.put(x);
  return x;
}

export async function deleteExclusion(id: string): Promise<Exclusion | undefined> {
  const x = await db.exclusions.get(id);
  await db.exclusions.delete(id);
  return x;
}

export async function restoreExclusion(x: Exclusion): Promise<void> {
  await db.exclusions.put(x);
}
