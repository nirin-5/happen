import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from './db';
import { addEntry } from './diary';
import { saveFood } from './foods';
import { addIdeaEntry, ideaNutrition, loadIdeaBudget, rememberMappings, resolveIdea, saveIdeaAsRecipe } from './gemini';
import type { Food } from './types';
import type { RecipeIdea } from '../lib/gemini';

const f = (id: string, name: string, kcal: number, protein: number, fat: number, carbs: number, extra: Partial<Food> = {}): Omit<Food, 'updatedAt'> => ({
  id,
  source: 'bls',
  name,
  per100g: { kcal, protein, fat, carbs },
  servings: [],
  hasMicros: true,
  ...extra,
});

const IDEA: RecipeIdea = {
  name: 'Hähnchen-Pfanne',
  servings: 2,
  prepMinutes: 20,
  ingredients: [
    { name: 'Hähnchenbrustfilet', amount: 300, unit: 'g' },
    { name: 'Zwiebel, gewürfelt', amount: 1, unit: 'Stück' },
    { name: 'Olivenöl', amount: 1, unit: 'EL' },
    { name: 'Drachenfrucht', amount: 100, unit: 'g' },
  ],
  steps: ['Anbraten.', '2. Würzen.'],
};

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
  await saveFood(f('bls:V418200', 'Hähnchenbrust, gebraten', 143, 29, 2.6, 0));
  await saveFood(f('bls:V418100', 'Hähnchenbrust, roh', 102, 23, 1, 0));
  await saveFood(f('bls:G210100', 'Zwiebel, roh', 28, 1.2, 0.2, 4.9, { servings: [{ label: 'Stück (mittel)', grams: 110 }] }));
  await saveFood(f('bls:H110000', 'Olivenöl', 884, 0, 100, 0, { liquid: true }));
});

describe('Gemini-Rezept zuordnen', () => {
  it('schlägt rohe BLS-Lebensmittel vor, rechnet Gramm um und lässt Unbekanntes offen', async () => {
    const m = await resolveIdea(IDEA);
    expect(m.map((x) => x.food?.id ?? null)).toEqual(['bls:V418100', 'bls:G210100', 'bls:H110000', null]);
    expect(m.map((x) => x.source)).toEqual(['search', 'search', 'search', 'none']);
    expect(m[0].grams).toBe(300);
    expect(m[1]).toMatchObject({ grams: 110, basis: 'food' });
    expect(m[2].grams).toBeGreaterThan(10);
    expect(m[3].grams).toBe(0);

    // Nährwerte lokal: nur zugeordnete Zutaten, pro Portion
    const n = ideaNutrition(m, 2);
    expect(n.missing).toEqual(['Drachenfrucht']);
    expect(n.perServing.protein).toBeCloseTo((300 * 0.23 + 110 * 0.012) / 2, 6);
  });

  it('merkt sich bestätigte Zuordnungen', async () => {
    const m = await resolveIdea(IDEA);
    m[0] = { ...m[0], food: (await db.foods.get('bls:V418200'))!, source: 'user' };
    await rememberMappings(m);
    expect(await db.ingredientMap.count()).toBe(3);
    const again = await resolveIdea({ ...IDEA, ingredients: [{ name: 'Hähnchenbrustfilet', amount: 200, unit: 'g' }] });
    expect(again[0]).toMatchObject({ source: 'memory', grams: 200 });
    expect(again[0].food?.id).toBe('bls:V418200');
    // erneut merken überschreibt statt zu verdoppeln
    await rememberMappings(again);
    expect(await db.ingredientMap.count()).toBe(3);
  });

  it('speichert als Rezept (Quelle gemini, Schritte nummeriert) oder trägt direkt ein', async () => {
    const m = await resolveIdea(IDEA);
    const r = await saveIdeaAsRecipe(IDEA, m, 'dinner');
    expect(r).toMatchObject({ name: 'Hähnchen-Pfanne', servings: 2, source: 'gemini', tags: ['Abend'], prepMinutes: 20 });
    expect(r.steps).toBe('1. Anbraten.\n2. Würzen.');
    expect(r.ingredients[3]).toMatchObject({ name: 'Drachenfrucht', grams: 0 });
    expect(r.ingredients[3].foodId).toBeUndefined();

    const e = await addIdeaEntry(IDEA, m, 1, '2026-12-13', 'dinner');
    expect(e).toMatchObject({ type: 'recipe', servings: 1, label: 'Hähnchen-Pfanne', meal: 'dinner' });
    expect(e.refId).toBeUndefined();
    expect(e.nutrients.kcal).toBeCloseTo(ideaNutrition(m, 2).perServing.kcal, 0);
  });
});

describe('Budget pro Portion', () => {
  const plan = { target: 2000, macros: { protein: 150, fat: 70, carbs: 200, fiber: 30 }, slotShare: 0.3 };

  it('nimmt den Rest der Mahlzeit (kcal, Protein, Fett, KH)', async () => {
    await addEntry({ date: '2026-12-13', meal: 'dinner', type: 'quick', label: 'Brot', nutrients: { kcal: 200, protein: 10, fat: 5, carbs: 30 } });
    const b = await loadIdeaBudget('2026-12-13', 'dinner', plan);
    expect(b).toMatchObject({ kcal: 400, protein: 35, fromRest: true });
    expect(b.fat).toBeCloseTo(16, 6);
    expect(b.carbs).toBeCloseTo(30, 6);
  });

  it('zu wenig Rest oder ohne Datum: volles Mahlzeiten-Ziel', async () => {
    await addEntry({ date: '2026-12-13', meal: 'dinner', type: 'quick', label: 'Pizza', nutrients: { kcal: 590, protein: 20, fat: 20, carbs: 70 } });
    expect(await loadIdeaBudget('2026-12-13', 'dinner', plan)).toMatchObject({ kcal: 600, protein: 45, fromRest: false });
    expect(await loadIdeaBudget(null, 'lunch', plan)).toMatchObject({ kcal: 600, fromRest: false });
  });
});
