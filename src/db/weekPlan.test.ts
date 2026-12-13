import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { beforeEach, describe, expect, it } from 'vitest';
import { db, HappenDB } from './db';
import { saveFood } from './foods';
import {
  createWeekPlan,
  fillMeal,
  getWeekPlan,
  hydrateItem,
  itemIdea,
  itemsOn,
  missingDates,
  planDates,
  replacePlanItem,
  toPlanIngredients,
  updatePlanItem,
} from './weekPlan';
import { parseBackup } from './backup';
import type { Food } from './types';
import type { RecipeIdea } from '../lib/gemini';

const f = (id: string, name: string, kcal: number, extra: Partial<Food> = {}): Omit<Food, 'updatedAt'> => ({
  id,
  source: 'bls',
  name,
  per100g: { kcal, protein: 10, fat: 5, carbs: 10 },
  servings: [],
  hasMicros: true,
  ...extra,
});

const idea = (name: string): RecipeIdea => ({
  name,
  servings: 2,
  prepMinutes: 20,
  ingredients: [
    { name: 'Hähnchenbrustfilet', amount: 300, unit: 'g' },
    { name: 'Drachenfrucht', amount: 100, unit: 'g' },
  ],
  steps: ['Anbraten.'],
});

const base = { start: '2026-12-14', servings: 2, wishes: [], note: '' };

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
  await saveFood(f('bls:V418100', 'Hähnchenbrust, roh', 102));
});

describe('Wochenplan', () => {
  it('ersetzt den bisherigen Plan und sortiert die Mahlzeiten', async () => {
    await createWeekPlan({ ...base, meals: ['lunch'] });
    const p = await createWeekPlan({ ...base, meals: ['dinner', 'breakfast'] });
    expect(await db.weekPlans.count()).toBe(1);
    expect((await getWeekPlan())?.id).toBe(p.id);
    expect(p.meals).toEqual(['breakfast', 'dinner']);
    expect(planDates(p)).toEqual(['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20']);
  });

  it('verteilt Rezepte auf die freien Tage und ordnet die Zutaten zu', async () => {
    const p = await createWeekPlan({ ...base, meals: ['lunch', 'dinner'] });
    expect(await fillMeal(p.id, 'dinner', [idea('A'), idea('B'), idea('C')])).toBe(3);
    let plan = (await getWeekPlan())!;
    expect(missingDates(plan, 'dinner')).toEqual(['2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20']);
    expect(missingDates(plan, 'lunch')).toHaveLength(7);
    // fehlende Tage später auffüllen
    expect(await fillMeal(p.id, 'dinner', [idea('D'), idea('E'), idea('F'), idea('G'), idea('H')])).toBe(4);
    await fillMeal(p.id, 'lunch', [idea('L')]);
    plan = (await getWeekPlan())!;
    expect(missingDates(plan, 'dinner')).toEqual([]);
    expect(itemsOn(plan, '2026-12-14').map((i) => [i.meal, i.name])).toEqual([
      ['lunch', 'L'],
      ['dinner', 'A'],
    ]);
    const item = itemsOn(plan, '2026-12-14')[1];
    expect(item.ingredients).toMatchObject([
      { name: 'Hähnchenbrustfilet', foodId: 'bls:V418100', grams: 300, source: 'search' },
      { name: 'Drachenfrucht', grams: 0, source: 'none' },
    ]);
    expect(item.ingredients[1].foodId).toBeUndefined();
    const mapped = await hydrateItem(item);
    expect(mapped[0].food?.name).toBe('Hähnchenbrust, roh');
    expect(toPlanIngredients(mapped)).toEqual(item.ingredients);
    expect(itemIdea(item).ingredients[0]).toEqual({ name: 'Hähnchenbrustfilet', amount: 300, unit: 'g' });
  });

  it('tauscht ein Rezept und behält Tag, Mahlzeit und Adresse', async () => {
    const p = await createWeekPlan({ ...base, meals: ['dinner'] });
    await fillMeal(p.id, 'dinner', [idea('A'), idea('B')]);
    const old = itemsOn((await getWeekPlan())!, '2026-12-15')[0];
    await updatePlanItem(p.id, old.id, { recipeId: 'r1', entryId: 'e1' });
    await replacePlanItem(p.id, old.id, idea('Neu'));
    const now = itemsOn((await getWeekPlan())!, '2026-12-15')[0];
    expect(now).toMatchObject({ id: old.id, date: '2026-12-15', meal: 'dinner', name: 'Neu' });
    expect(now.recipeId).toBeUndefined();
  });

  it('Sicherung: Wochenplan gehört dazu, alte Rezeptbilder fallen weg', () => {
    const b = parseBackup(
      JSON.stringify({
        format: 'happen-backup',
        version: 1,
        data: {
          recipes: [{ id: 'r1', name: 'Curry', servings: 2, ingredients: [], tags: [], source: 'gemini', image: 'data:image/jpeg;base64,xx', updatedAt: 1 }],
          weekPlans: [{ id: 'p1', start: '2026-12-14', days: 7, meals: ['lunch'], servings: 2, wishes: [], note: '', items: [], createdAt: 1, updatedAt: 1 }],
        },
      }),
    );
    expect(b.data.recipes[0]).not.toHaveProperty('image');
    expect(b.data.weekPlans).toHaveLength(1);
  });
});

describe('Datenbank-Version 2', () => {
  it('entfernt Bild-Einstellungen und Rezeptbilder', async () => {
    const name = 'happen-upgrade-test';
    const v1 = new Dexie(name);
    v1.version(1).stores({ settings: 'key', recipes: 'id, name, updatedAt' });
    await v1.table('settings').bulkPut([
      { key: 'geminiImageModel', value: 'gemini-2.5-flash-image' },
      { key: 'geminiImages', value: true },
      { key: 'geminiKey', value: 'AIza-test' },
    ]);
    await v1.table('recipes').put({ id: 'r1', name: 'Curry', image: 'data:image/jpeg;base64,xx', updatedAt: 1 });
    v1.close();

    const v2 = new HappenDB(name);
    expect((await v2.settings.toArray()).map((r) => r.key)).toEqual(['geminiKey']);
    expect(await v2.recipes.get('r1')).not.toHaveProperty('image');
    expect(await v2.weekPlans.count()).toBe(0);
    v2.close();
    await Dexie.delete(name);
  });
});
