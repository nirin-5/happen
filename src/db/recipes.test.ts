import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from './db';
import { saveFood } from './foods';
import { addRecipeEntry, allTags, deleteRecipe, getRecipeWithNutrition, restoreRecipe, saveRecipe } from './recipes';
import { applyTemplate, itemFromEntry, saveTemplate } from './templates';

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
  await saveFood({ id: 'bls:hafer', source: 'bls', name: 'Haferflocken', per100g: { kcal: 368, protein: 13.5, fat: 7, carbs: 58.7 }, servings: [], hasMicros: true });
  await saveFood({ id: 'bls:milch', source: 'bls', name: 'Vollmilch', liquid: true, per100g: { kcal: 64, protein: 3.3, fat: 3.5, carbs: 4.8 }, servings: [], hasMicros: true });
});

describe('Rezepte', () => {
  it('rechnet Nährwerte pro Portion und trägt Bruchteile ein', async () => {
    const r = await saveRecipe({
      name: 'Porridge',
      servings: 2,
      tags: ['Frühstück', 'schnell'],
      source: 'manual',
      ingredients: [
        { foodId: 'bls:hafer', name: 'Haferflocken', amount: 100, unit: 'g', grams: 100 },
        { foodId: 'bls:milch', name: 'Vollmilch', amount: 300, unit: 'ml', grams: 309.4 },
        { name: 'Zimt', amount: 1, unit: 'Prise', grams: 0 },
      ],
    });
    const item = (await getRecipeWithNutrition(r.id))!;
    expect(item.nutrition.perServing.kcal).toBeCloseTo((368 + 64 * 3.094) / 2, 4);
    expect(item.nutrition.missing).toEqual(['Zimt']);
    expect(item.nutrition.microsKnown).toBe(false);
    expect(allTags([item])).toEqual(['Frühstück', 'schnell']);

    const e = await addRecipeEntry(item, 1.5, '2026-12-13', 'breakfast');
    expect(e.type).toBe('recipe');
    expect(e.servings).toBe(1.5);
    expect(e.nutrients.kcal).toBeCloseTo(item.nutrition.perServing.kcal * 1.5, 0);

    // Vorlage mit Rezept rechnet nach Rezeptänderung neu
    const t = await saveTemplate({ name: 'Porridge-Frühstück', items: [itemFromEntry(e)] });
    await saveRecipe({ ...r, servings: 4 });
    const [again] = await applyTemplate(t, '2026-12-14', 'breakfast');
    expect(again.nutrients.kcal).toBeCloseTo(item.nutrition.perServing.kcal * 1.5 / 2, 0);

    const removed = await deleteRecipe(r.id);
    expect(await getRecipeWithNutrition(r.id)).toBeUndefined();
    await restoreRecipe(removed!);
    expect((await getRecipeWithNutrition(r.id))?.recipe.name).toBe('Porridge');
  });
});
