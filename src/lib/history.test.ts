import { describe, expect, it } from 'vitest';
import { collectHistory, historyKey, rankFrequent, rankRecent } from './history';
import type { DiaryEntry } from '../db/types';
import type { MealId } from './meals';

let n = 0;
function entry(refId: string, meal: MealId, hour: number, day: number, grams = 100): DiaryEntry {
  n += 1;
  return {
    id: `e${n}`,
    date: `2026-12-${String(day).padStart(2, '0')}`,
    meal,
    type: 'food',
    refId,
    grams,
    label: refId,
    nutrients: { kcal: 100, protein: 1, fat: 1, carbs: 1 },
    createdAt: new Date(2026, 11, day, hour, 0).getTime(),
  };
}

describe('Verlauf', () => {
  const list = [
    entry('hafer', 'breakfast', 7, 1, 60),
    entry('hafer', 'breakfast', 7, 2, 70),
    entry('hafer', 'breakfast', 8, 3, 80),
    entry('apfel', 'snack', 16, 3),
    entry('apfel', 'snack', 15, 4),
    entry('apfel', 'breakfast', 7, 5, 150),
    entry('nudeln', 'lunch', 12, 5),
    entry('nudeln', 'lunch', 12, 6),
    entry('kaffee', 'breakfast', 7, 6),
  ];

  it('fasst gleiche Lebensmittel zusammen und nimmt die Menge aus der gewählten Mahlzeit', () => {
    const items = collectHistory(list, 'breakfast', 7 * 60);
    const hafer = items.find((i) => i.key === 'food:hafer')!;
    expect(hafer.count).toBe(3);
    expect(hafer.entry.grams).toBe(80);
    const apfel = items.find((i) => i.key === 'food:apfel')!;
    expect(apfel.mealCount).toBe(1);
    expect(apfel.entry.meal).toBe('breakfast');
    expect(collectHistory(list, 'snack', 16 * 60).find((i) => i.key === 'food:apfel')!.entry.grams).toBe(100);
  });

  it('Häufig: Frühstück morgens zuerst, Einmaliges fällt weg', () => {
    const morning = rankFrequent(collectHistory(list, 'breakfast', 7 * 60)).map((i) => i.key);
    expect(morning).toEqual(['food:hafer', 'food:apfel', 'food:nudeln']);
    const afternoon = rankFrequent(collectHistory(list, 'snack', 16 * 60)).map((i) => i.key);
    expect(afternoon[0]).toBe('food:apfel');
  });

  it('Zuletzt: erst diese Mahlzeit, dann der Rest', () => {
    const r = rankRecent(collectHistory(list, 'lunch', 12 * 60));
    expect(r.inMeal.map((i) => i.key)).toEqual(['food:nudeln']);
    expect(r.other[0].key).toBe('food:kaffee');
  });

  it('Schnelleinträge mit gleicher Bezeichnung und gleichen kcal gelten als gleich', () => {
    const q = (label: string, kcal: number): DiaryEntry => ({ ...entry('x', 'snack', 10, 1), type: 'quick', refId: undefined, label, nutrients: { kcal, protein: 0, fat: 0, carbs: 0 } });
    expect(historyKey(q('Kuchen ', 300))).toBe(historyKey(q('kuchen', 300)));
    expect(historyKey(q('Kuchen', 300))).not.toBe(historyKey(q('Kuchen', 350)));
  });
});
