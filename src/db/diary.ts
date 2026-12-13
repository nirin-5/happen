// Tagebuch: Einträge lesen und schreiben.
import { useLiveQuery } from 'dexie-react-hooks';
import { db, newId } from './db';
import { emit } from './events';
import type { DiaryEntry, Food, Nutrients } from './types';
import { addDays, todayISO, type ISODate } from '../lib/date';
import type { MealId } from '../lib/meals';
import { roundNutrients, scaleNutrients } from '../lib/calc/nutrients';

export type NewEntry = Omit<DiaryEntry, 'id' | 'createdAt'>;

/** streng aufsteigende Zeitstempel: Reihenfolge bleibt eindeutig, auch bei zwei Einträgen in derselben Millisekunde */
let lastCreatedAt = 0;
function nextCreatedAt(): number {
  lastCreatedAt = Math.max(Date.now(), lastCreatedAt + 1);
  return lastCreatedAt;
}

export async function addEntry(e: NewEntry): Promise<DiaryEntry> {
  const full: DiaryEntry = { ...e, nutrients: roundNutrients(e.nutrients, 2), id: newId(), createdAt: nextCreatedAt() };
  await db.diaryEntries.add(full);
  emit('diary');
  return full;
}

export async function addEntries(list: NewEntry[]): Promise<DiaryEntry[]> {
  const full = list.map((e) => ({ ...e, nutrients: roundNutrients(e.nutrients, 2), id: newId(), createdAt: nextCreatedAt() }));
  await db.diaryEntries.bulkAdd(full);
  emit('diary');
  return full;
}

export async function updateEntry(id: string, patch: Partial<NewEntry>): Promise<void> {
  const p = patch.nutrients ? { ...patch, nutrients: roundNutrients(patch.nutrients, 2) } : patch;
  await db.diaryEntries.update(id, p);
  emit('diary');
}

export async function deleteEntry(id: string): Promise<DiaryEntry | undefined> {
  const e = await db.diaryEntries.get(id);
  await db.diaryEntries.delete(id);
  emit('diary');
  return e;
}

export async function deleteEntries(ids: string[]): Promise<void> {
  await db.diaryEntries.bulkDelete(ids);
  emit('diary');
}

/**
 * Einträge auf einen anderen Tag / in eine andere Mahlzeit kopieren (E6).
 * Ohne `meal` behält jeder Eintrag seine Mahlzeit (ganzen Tag kopieren).
 */
export async function copyEntries(entries: DiaryEntry[], date: ISODate, meal?: MealId): Promise<DiaryEntry[]> {
  const sorted = [...entries].sort((a, b) => a.createdAt - b.createdAt);
  return addEntries(
    sorted.map((e) => {
      const { id, createdAt, ...rest } = e;
      return { ...rest, date, meal: meal ?? e.meal };
    }),
  );
}

/** Gelöschte Einträge wiederherstellen (Rückgängig) */
export async function restoreEntries(entries: DiaryEntry[]): Promise<void> {
  await db.diaryEntries.bulkPut(entries);
  emit('diary');
}

export function useDayEntries(date: ISODate): DiaryEntry[] | undefined {
  return useLiveQuery(
    async () => (await db.diaryEntries.where('date').equals(date).toArray()).sort((a, b) => a.createdAt - b.createdAt),
    [date],
  );
}

export async function getEntriesInRange(start: ISODate, end: ISODate): Promise<DiaryEntry[]> {
  return db.diaryEntries.where('date').between(start, end, true, true).toArray();
}

export function useEntriesInRange(start: ISODate, end: ISODate): DiaryEntry[] | undefined {
  return useLiveQuery(() => getEntriesInRange(start, end), [start, end]);
}

/** Tagebuch-Eintrag aus einem Lebensmittel und einer Menge bauen */
export function entryFromFood(
  food: Food,
  grams: number,
  date: ISODate,
  meal: MealId,
  serving?: { label: string; count: number },
): NewEntry {
  return {
    date,
    meal,
    type: 'food',
    refId: food.id,
    grams,
    servings: serving?.count,
    servingLabel: serving?.label,
    label: food.name,
    brand: food.brand,
    nutrients: scaleNutrients(food.per100g, grams),
    microsKnown: !!food.hasMicros,
  };
}

export function totalKcal(entries: { nutrients: Nutrients }[]): number {
  return entries.reduce((s, e) => s + e.nutrients.kcal, 0);
}

/** Zuletzt gegessene Lebensmittel/Rezepte (eindeutig, neueste zuerst) */
export function useRecentItems(limit = 30): DiaryEntry[] | undefined {
  return useLiveQuery(async () => {
    const seen = new Set<string>();
    const out: DiaryEntry[] = [];
    await db.diaryEntries
      .orderBy('createdAt')
      .reverse()
      .until(() => out.length >= limit)
      .each((e) => {
        const key = e.refId ?? `quick:${e.label}`;
        if (seen.has(key)) return;
        seen.add(key);
        out.push(e);
      });
    return out;
  }, [limit]);
}

/** Einträge der letzten `days` Tage (für „Zuletzt“ und „Häufig“) */
export function useHistoryEntries(days = 90): DiaryEntry[] | undefined {
  const today = todayISO();
  return useLiveQuery(() => getEntriesInRange(addDays(today, -days), addDays(today, 1)), [today, days]);
}

/** Wie oft wurde ein Lebensmittel bisher eingetragen (für die Suchreihenfolge) */
export async function getUsageCounts(): Promise<Map<string, number>> {
  const counts = new Map<string, number>();
  await db.diaryEntries.each((e) => {
    if (e.refId) counts.set(e.refId, (counts.get(e.refId) ?? 0) + 1);
  });
  return counts;
}

export function useUsageCounts(): Map<string, number> | undefined {
  return useLiveQuery(getUsageCounts, []);
}

/** Tage mit mindestens einem Eintrag im Zeitraum */
export function useLoggedDates(start: ISODate, end: ISODate): Set<ISODate> | undefined {
  return useLiveQuery(async () => {
    const keys = await db.diaryEntries.where('date').between(start, end, true, true).keys();
    return new Set(keys as ISODate[]);
  }, [start, end]);
}
