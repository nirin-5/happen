import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from './db';
import { addEntry, copyEntries, deleteEntries, entryFromFood } from './diary';
import { applyTemplate, itemFromEntry, saveTemplate, templateKcal } from './templates';
import { findFoodByEan } from './barcode';
import { saveFood } from './foods';
import type { Food } from './types';

const hafer: Omit<Food, 'id' | 'updatedAt'> & { id: string } = {
  id: 'custom:hafer',
  source: 'custom',
  name: 'Haferflocken',
  per100g: { kcal: 370, protein: 13, fat: 7, carbs: 59 },
  servings: [],
};

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
});

describe('Kopieren', () => {
  it('kopiert eine Mahlzeit in eine andere Mahlzeit an einem anderen Tag', async () => {
    const food = await saveFood(hafer);
    const a = await addEntry(entryFromFood(food, 60, '2026-12-10', 'breakfast'));
    const b = await addEntry({ date: '2026-12-10', meal: 'breakfast', type: 'quick', label: 'Kaffee', nutrients: { kcal: 30, protein: 1, fat: 1, carbs: 3 } });
    const copied = await copyEntries([b, a], '2026-12-11', 'snack');
    expect(copied.map((e) => e.label)).toEqual(['Haferflocken', 'Kaffee']);
    expect(copied.every((e) => e.date === '2026-12-11' && e.meal === 'snack')).toBe(true);
    expect(copied[0].id).not.toBe(a.id);
    expect(await db.diaryEntries.count()).toBe(4);
    await deleteEntries(copied.map((e) => e.id));
    expect(await db.diaryEntries.count()).toBe(2);
  });

  it('ganzer Tag behält die Mahlzeiten', async () => {
    const a = await addEntry({ date: '2026-12-10', meal: 'lunch', type: 'quick', label: 'A', nutrients: { kcal: 300, protein: 0, fat: 0, carbs: 0 } });
    const b = await addEntry({ date: '2026-12-10', meal: 'dinner', type: 'quick', label: 'B', nutrients: { kcal: 400, protein: 0, fat: 0, carbs: 0 } });
    const copied = await copyEntries([a, b], '2026-12-12');
    expect(copied.map((e) => e.meal)).toEqual(['lunch', 'dinner']);
  });
});

describe('Vorlagen', () => {
  it('trägt eine Vorlage mit aktuellen Nährwerten ein', async () => {
    const food = await saveFood(hafer);
    const e = await addEntry(entryFromFood(food, 50, '2026-12-10', 'breakfast'));
    const q = await addEntry({ date: '2026-12-10', meal: 'breakfast', type: 'quick', label: 'Kaffee', nutrients: { kcal: 30, protein: 1, fat: 1, carbs: 3 } });
    const t = await saveTemplate({ name: 'Standard-Frühstück', meal: 'breakfast', items: [itemFromEntry(e), itemFromEntry(q)] });
    expect(templateKcal(t)).toBe(215);

    // Nährwerte des Lebensmittels geändert → Vorlage rechnet neu
    await saveFood({ ...hafer, per100g: { ...hafer.per100g, kcal: 400 } });
    const added = await applyTemplate(t, '2026-12-13', 'breakfast');
    expect(added).toHaveLength(2);
    expect(added[0].nutrients.kcal).toBe(200);
    expect(added[1].nutrients.kcal).toBe(30);
    expect(added[0].date).toBe('2026-12-13');

    // Lebensmittel gelöscht → Momentaufnahme
    await db.foods.delete('custom:hafer');
    const again = await applyTemplate(t, '2026-12-14', 'snack');
    expect(again[0].nutrients.kcal).toBe(185);
    expect(again[0].meal).toBe('snack');
  });
});

describe('Barcode lokal', () => {
  it('findet eigene Lebensmittel vor Open-Food-Facts-Kopien, auch mit führender Null', async () => {
    await saveFood({ ...hafer, id: 'off:0036000291452', source: 'off', ean: '0036000291452' });
    await saveFood({ ...hafer, id: 'custom:x', ean: '036000291452', name: 'Eigenes' });
    expect((await findFoodByEan('0036000291452'))?.name).toBe('Eigenes');
    expect(await findFoodByEan('4008400402222')).toBeUndefined();
  });
});
