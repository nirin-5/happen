// Rezeptnährwerte (4.9): Nährwert pro Portion = Σ (Gramm_Zutat / 100 × Nährwert_pro_100g) / Portionen
import type { Food, Nutrients, Recipe } from '../../db/types';
import { multiplyNutrients, scaleNutrients, sumNutrients } from './nutrients';

export interface RecipeNutrition {
  total: Nutrients;
  perServing: Nutrients;
  /** Zutaten ohne Nährwerte (kein Lebensmittel zugeordnet, gelöscht oder ohne Menge) */
  missing: string[];
  /** Mikros für alle Zutaten bekannt? */
  microsKnown: boolean;
  totalGrams: number;
}

export function recipeNutrition(recipe: Pick<Recipe, 'ingredients' | 'servings'>, foods: Map<string, Food>): RecipeNutrition {
  const parts: Nutrients[] = [];
  const missing: string[] = [];
  let microsKnown = true;
  let totalGrams = 0;
  for (const ing of recipe.ingredients) {
    const food = ing.foodId ? foods.get(ing.foodId) : undefined;
    if (!food || !(ing.grams > 0)) {
      missing.push(ing.name);
      continue;
    }
    parts.push(scaleNutrients(food.per100g, ing.grams));
    totalGrams += ing.grams;
    if (!food.hasMicros) microsKnown = false;
  }
  const total = sumNutrients(parts);
  const servings = recipe.servings > 0 ? recipe.servings : 1;
  return { total, perServing: multiplyNutrients(total, 1 / servings), missing, microsKnown: microsKnown && missing.length === 0, totalGrams };
}

/** Text für die Vollständigkeitsanzeige: „2 Zutaten ohne Nährwerte“ */
export function missingText(count: number): string | null {
  if (count === 0) return null;
  return count === 1 ? '1 Zutat ohne Nährwerte' : `${count} Zutaten ohne Nährwerte`;
}

/** Portionen-Schritte für das Eintragen (R3: auch Bruchteile) */
export const PORTION_STEPS = [0.5, 1, 1.5, 2];
