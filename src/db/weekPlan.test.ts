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
  addItemAt,
  itemIdea,
  itemSlots,
  markLogged,
  missingDates,
  missingGroups,
  planDates,
  replacePlanItem,
  restoreWeekPlan,
  setRepeatSlots,
  skipSlots,
  slotKey,
  slotState,
  toPlanIngredients,
  unskipSlots,
  updatePlanItem,
} from './weekPlan';
import { parseBackup } from './backup';
import type { Food, WeekPlan, WeekPlanItem } from './types';
import type { MealId } from '../lib/meals';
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

/** Was an einem Tag steht: [Mahlzeit, Art, Rezept] */
const day = (plan: WeekPlan, date: string) =>
  plan.meals.map((meal) => {
    const st = slotState(plan, { date, meal });
    return [meal, st.kind, 'item' in st ? st.item.name : null];
  });
const cookItem = (plan: WeekPlan, date: string, meal: MealId): WeekPlanItem => {
  const st = slotState(plan, { date, meal });
  if (st.kind !== 'cook') throw new Error(`${date} ${meal}: ${st.kind}`);
  return st.item;
};
const at = (plan: WeekPlan, name: string) => plan.items.find((i) => i.name === name)!;
const latest = async () => (await getWeekPlan())!;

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
    expect(day(plan, '2026-12-14')).toEqual([
      ['lunch', 'cook', 'L'],
      ['dinner', 'cook', 'A'],
    ]);
    const item = cookItem(plan, '2026-12-14', 'dinner');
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
    const old = cookItem(await latest(), '2026-12-15', 'dinner');
    await updatePlanItem(p.id, old.id, { recipeId: 'r1' });
    await markLogged(p.id, old.id, old, 'e1');
    await replacePlanItem(p.id, old.id, idea('Neu'));
    const now = cookItem(await latest(), '2026-12-15', 'dinner');
    expect(now).toMatchObject({ id: old.id, date: '2026-12-15', meal: 'dinner', name: 'Neu' });
    expect(now.recipeId).toBeUndefined();
    expect(now.entries).toBeUndefined();
  });

  it('gestrichene Tage bleiben frei und brauchen kein Rezept', async () => {
    const p = await createWeekPlan({
      ...base,
      meals: ['dinner'],
      skipped: [
        { date: '2026-12-16', meal: 'dinner' },
        { date: '2026-12-16', meal: 'lunch' }, // nicht geplante Mahlzeit fällt weg
      ],
    });
    expect(p.skipped).toEqual([{ date: '2026-12-16', meal: 'dinner' }]);
    expect(missingDates(p, 'dinner')).toHaveLength(6);
    await fillMeal(p.id, 'dinner', ['A', 'B', 'C', 'D', 'E', 'F'].map(idea));
    const plan = await latest();
    expect(day(plan, '2026-12-16')).toEqual([['dinner', 'skipped', null]]);
    expect(cookItem(plan, '2026-12-17', 'dinner').name).toBe('C');
    expect(missingDates(plan, 'dinner')).toEqual([]);
  });

  it('für zwei Tage kochen: ein Rezept reicht für zwei freie Tage, Mengen verdoppelt', async () => {
    const p = await createWeekPlan({ ...base, meals: ['dinner'], cookDays: 2, skipped: [{ date: '2026-12-15', meal: 'dinner' }] });
    expect(missingGroups(p, 'dinner')).toEqual([
      ['2026-12-14', '2026-12-16'],
      ['2026-12-17', '2026-12-18'],
      ['2026-12-19', '2026-12-20'],
    ]);
    expect(await fillMeal(p.id, 'dinner', [idea('A'), idea('B')])).toBe(2);
    const plan = await latest();
    const a = at(plan, 'A');
    expect(itemSlots(a)).toEqual([
      { date: '2026-12-14', meal: 'dinner' },
      { date: '2026-12-16', meal: 'dinner' },
    ]);
    expect(a.servings).toBe(4);
    expect(a.ingredients[0]).toMatchObject({ amount: 600, grams: 600 });
    expect(day(plan, '2026-12-16')).toEqual([['dinner', 'repeat', 'A']]);
    expect(day(plan, '2026-12-18')).toEqual([['dinner', 'repeat', 'B']]);
    expect(missingGroups(plan, 'dinner')).toEqual([['2026-12-19', '2026-12-20']]);
  });

  it('Kochtag streichen: die Reste werden zum Kochtag, Mengen schrumpfen', async () => {
    const p = await createWeekPlan({ ...base, meals: ['dinner'], cookDays: 2 });
    await fillMeal(p.id, 'dinner', [idea('A')]);
    await skipSlots(p.id, [{ date: '2026-12-14', meal: 'dinner' }]);
    let plan = await latest();
    const a = at(plan, 'A');
    expect(a).toMatchObject({ date: '2026-12-15', servings: 2 });
    expect(a.alsoOn).toEqual([]);
    expect(a.ingredients[0]).toMatchObject({ amount: 300, grams: 300 });
    expect(day(plan, '2026-12-14')).toEqual([['dinner', 'skipped', null]]);
    // auch den letzten Platz streichen: das Rezept fällt weg
    await skipSlots(p.id, [{ date: '2026-12-15', meal: 'dinner' }]);
    plan = await latest();
    expect(plan.items).toEqual([]);
    // wieder einplanen: frei für ein neues Rezept
    await unskipSlots(p.id, [{ date: '2026-12-14', meal: 'dinner' }]);
    plan = await latest();
    expect(day(plan, '2026-12-14')).toEqual([['dinner', 'missing', null]]);
    expect(day(plan, '2026-12-15')).toEqual([['dinner', 'skipped', null]]);
  });

  it('Reste-Tag streichen: das Rezept bleibt, Mengen schrumpfen', async () => {
    const p = await createWeekPlan({ ...base, meals: ['dinner'], cookDays: 2 });
    await fillMeal(p.id, 'dinner', [idea('A')]);
    await skipSlots(p.id, [{ date: '2026-12-15', meal: 'dinner' }]);
    const a = at(await latest(), 'A');
    expect(a).toMatchObject({ date: '2026-12-14', alsoOn: [], servings: 2 });
  });

  it('für mehrere Tage nutzen: ersetzt belegte Plätze, abgewählte werden frei', async () => {
    const p = await createWeekPlan({ ...base, meals: ['lunch', 'dinner'] });
    await fillMeal(p.id, 'dinner', ['A', 'B', 'C'].map(idea));
    await fillMeal(p.id, 'lunch', [idea('L')]);
    await skipSlots(p.id, [{ date: '2026-12-16', meal: 'dinner' }]);
    const before = await latest();
    const a = at(before, 'A');
    await setRepeatSlots(p.id, a.id, [
      { date: '2026-12-15', meal: 'lunch' },
      { date: '2026-12-15', meal: 'dinner' }, // B weicht
      { date: '2026-12-16', meal: 'dinner' }, // statt gestrichen
      { date: '2026-12-15', meal: 'lunch' }, // doppelt
      { date: '2026-12-14', meal: 'dinner' }, // der Kochtag selbst zählt nicht
    ]);
    let plan = await latest();
    expect(plan.items.map((i) => i.name).sort()).toEqual(['A', 'L']);
    expect(at(plan, 'A').servings).toBe(8);
    expect(at(plan, 'A').ingredients[0].grams).toBe(1200);
    expect(day(plan, '2026-12-15')).toEqual([
      ['lunch', 'repeat', 'A'],
      ['dinner', 'repeat', 'A'],
    ]);
    expect(day(plan, '2026-12-16')).toEqual([
      ['lunch', 'missing', null],
      ['dinner', 'repeat', 'A'],
    ]);
    // wieder auf einen Reste-Tag reduzieren
    await setRepeatSlots(p.id, a.id, [{ date: '2026-12-16', meal: 'dinner' }]);
    plan = await latest();
    expect(at(plan, 'A').servings).toBe(4);
    expect(at(plan, 'A').ingredients[0].grams).toBe(600);
    expect(day(plan, '2026-12-15')).toEqual([
      ['lunch', 'missing', null],
      ['dinner', 'missing', null],
    ]);
    // Rückgängig
    await restoreWeekPlan(before);
    plan = await latest();
    expect(plan.items.map((i) => i.name).sort()).toEqual(['A', 'B', 'L']);
    expect(day(plan, '2026-12-16')).toEqual([
      ['lunch', 'missing', null],
      ['dinner', 'skipped', null],
    ]);
  });

  it('neues Rezept an einem Reste-Platz', async () => {
    const p = await createWeekPlan({ ...base, meals: ['dinner'], cookDays: 2 });
    await fillMeal(p.id, 'dinner', [idea('A')]);
    const id = await addItemAt(p.id, { date: '2026-12-15', meal: 'dinner' }, idea('N'));
    const plan = await latest();
    expect(at(plan, 'N')).toMatchObject({ id, date: '2026-12-15', servings: 2 });
    expect(at(plan, 'A')).toMatchObject({ alsoOn: [], servings: 2 });
  });

  it('merkt Einträge pro Platz', async () => {
    const p = await createWeekPlan({ ...base, meals: ['dinner'], cookDays: 2 });
    await fillMeal(p.id, 'dinner', [idea('A')]);
    const a = at(await latest(), 'A');
    await markLogged(p.id, a.id, { date: '2026-12-15', meal: 'dinner' }, 'e2');
    await markLogged(p.id, a.id, a, 'e1');
    expect(at(await latest(), 'A').entries).toEqual({
      [slotKey({ date: '2026-12-15', meal: 'dinner' })]: 'e2',
      [slotKey(a)]: 'e1',
    });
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
