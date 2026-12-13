import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from './db';
import { addEntry, entryFromFood } from './diary';
import { saveFood } from './foods';
import { saveRecipe } from './recipes';
import { addExclusion, deleteExclusion } from './exclusions';
import { addSuggestion, loadSuggestions } from './suggest';
import type { Food } from './types';

const f = (id: string, name: string, kcal: number, protein: number, fat: number, carbs: number): Omit<Food, 'updatedAt'> => ({
  id,
  source: 'bls',
  name,
  per100g: { kcal, protein, fat, carbs },
  servings: [],
  hasMicros: true,
});

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
});

describe('Vorschläge aus der Datenbank', () => {
  it('Budget, Rezept-Vorschlag, Ausschluss, Proteinquelle und Eintragen', async () => {
    const huhn = await saveFood(f('bls:V418200', 'Hähnchenbrust, gebraten', 143, 29, 2.6, 0));
    const kart = await saveFood(f('bls:K120000', 'Kartoffeln, gekocht', 74, 1.9, 0.1, 15.3));
    await saveFood(f('bls:M163000', 'Speisequark, mager', 67, 12, 0.3, 4));
    await saveRecipe({
      name: 'Hähnchen mit Kartoffeln',
      servings: 3,
      tags: ['Mittag'],
      source: 'manual',
      ingredients: [
        { foodId: huhn.id, name: huhn.name, amount: 450, unit: 'g', grams: 450 },
        { foodId: kart.id, name: kart.name, amount: 1, unit: 'kg', grams: 1000 },
      ],
    });
    // heute schon Frühstück gegessen
    await addEntry(entryFromFood(kart, 300, '2026-12-13', 'breakfast'));

    const plan = { target: 2000, proteinGoal: 150, slotShare: 0.35 };
    const d = await loadSuggestions('2026-12-13', 'lunch', plan);
    expect(d.budget.kcal).toBe(700);
    expect(d.budget.over).toBe(false);
    expect(d.suggestions[0].label).toBe('Hähnchen mit Kartoffeln');
    expect(d.suggestions[0].amount).toBe('1,5 Portionen');
    // Proteinquellen aus der kuratierten Liste (Suche nach „Hähnchenbrust“, „Magerquark“ …)
    expect(d.comboFoods.map((x) => x.id)).toContain('bls:V418200');

    // Ausschluss über einen Begriff aus den Zutaten
    const x = await addExclusion('Kartoffel');
    expect(await addExclusion('kartoffel')).toBeNull(); // doppelt
    const d2 = await loadSuggestions('2026-12-13', 'lunch', plan);
    expect(d2.suggestions.some((s) => s.label === 'Hähnchen mit Kartoffeln')).toBe(false);
    await deleteExclusion(x!.id);

    const added = await addSuggestion(d.suggestions[0].entries, '2026-12-13', 'lunch');
    expect(added[0]).toMatchObject({ type: 'recipe', meal: 'lunch', servings: 1.5, date: '2026-12-13' });
    const after = await loadSuggestions('2026-12-13', 'lunch', plan);
    expect(after.budget.over).toBe(true);
    expect(after.suggestions).toHaveLength(0);
  });
});
