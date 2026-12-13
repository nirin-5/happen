import { describe, expect, it } from 'vitest';
import { missingText, recipeNutrition } from './recipe';
import type { Food } from '../../db/types';

const food = (id: string, kcal: number, protein: number, fat: number, carbs: number, hasMicros = true): Food => ({
  id,
  source: 'bls',
  name: id,
  per100g: { kcal, protein, fat, carbs, fiber: 2, micros: { vitC: 10 } },
  servings: [],
  hasMicros,
  updatedAt: 0,
});

const foods = new Map([
  ['hafer', food('hafer', 368, 13.5, 7, 58.7)],
  ['milch', food('milch', 64, 3.3, 3.5, 4.8)],
  ['skyr', food('skyr', 63, 11, 0.2, 4, false)],
]);

describe('Rezeptnährwerte', () => {
  it('summiert Zutaten und teilt durch Portionen', () => {
    const r = recipeNutrition(
      {
        servings: 2,
        ingredients: [
          { foodId: 'hafer', name: 'Haferflocken', amount: 100, unit: 'g', grams: 100 },
          { foodId: 'milch', name: 'Milch', amount: 300, unit: 'ml', grams: 300 },
        ],
      },
      foods,
    );
    expect(r.total.kcal).toBeCloseTo(368 + 192, 6);
    expect(r.perServing.kcal).toBeCloseTo(280, 6);
    expect(r.perServing.protein).toBeCloseTo((13.5 + 9.9) / 2, 6);
    expect(r.perServing.micros?.vitC).toBeCloseTo(20, 6);
    expect(r.totalGrams).toBe(400);
    expect(r.missing).toEqual([]);
    expect(r.microsKnown).toBe(true);
  });

  it('meldet Zutaten ohne Nährwerte und unvollständige Mikros', () => {
    const r = recipeNutrition(
      {
        servings: 1,
        ingredients: [
          { foodId: 'skyr', name: 'Skyr', amount: 1, unit: 'Becher', grams: 150 },
          { name: 'Prise Liebe', amount: 1, unit: 'Prise', grams: 0 },
          { foodId: 'gelöscht', name: 'Altes Müsli', amount: 50, unit: 'g', grams: 50 },
        ],
      },
      foods,
    );
    expect(r.total.kcal).toBeCloseTo(94.5, 6);
    expect(r.missing).toEqual(['Prise Liebe', 'Altes Müsli']);
    expect(r.microsKnown).toBe(false);
    expect(missingText(r.missing.length)).toBe('2 Zutaten ohne Nährwerte');
    expect(missingText(1)).toBe('1 Zutat ohne Nährwerte');
    expect(missingText(0)).toBeNull();
  });

  it('behandelt 0 Portionen wie 1', () => {
    const r = recipeNutrition({ servings: 0, ingredients: [{ foodId: 'hafer', name: 'H', amount: 50, unit: 'g', grams: 50 }] }, foods);
    expect(r.perServing.kcal).toBeCloseTo(184, 6);
  });
});
