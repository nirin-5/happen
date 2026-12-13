// Rezepte (R1–R3): speichern, lesen, Nährwerte aus den Zutaten berechnen, eintragen.
import { useLiveQuery } from 'dexie-react-hooks';
import { db, newId } from './db';
import { addEntry, type NewEntry } from './diary';
import type { DiaryEntry, Food, Recipe } from './types';
import type { ISODate } from '../lib/date';
import type { MealId } from '../lib/meals';
import { multiplyNutrients } from '../lib/calc/nutrients';
import { recipeNutrition, type RecipeNutrition } from '../lib/calc/recipe';

export interface RecipeWithNutrition {
  recipe: Recipe;
  nutrition: RecipeNutrition;
}

async function foodsFor(recipes: Recipe[]): Promise<Map<string, Food>> {
  const ids = [...new Set(recipes.flatMap((r) => r.ingredients.map((i) => i.foodId).filter((id): id is string => !!id)))];
  const list = await db.foods.bulkGet(ids);
  return new Map(list.filter((f): f is Food => !!f).map((f) => [f.id, f]));
}

export async function getRecipeWithNutrition(id: string): Promise<RecipeWithNutrition | undefined> {
  const recipe = await db.recipes.get(id);
  if (!recipe) return undefined;
  return { recipe, nutrition: recipeNutrition(recipe, await foodsFor([recipe])) };
}

export async function listRecipes(): Promise<RecipeWithNutrition[]> {
  const recipes = (await db.recipes.toArray()).sort((a, b) => a.name.localeCompare(b.name, 'de'));
  const foods = await foodsFor(recipes);
  return recipes.map((recipe) => ({ recipe, nutrition: recipeNutrition(recipe, foods) }));
}

export function useRecipes(): RecipeWithNutrition[] | undefined {
  return useLiveQuery(listRecipes, []);
}

export function useRecipe(id: string | undefined): RecipeWithNutrition | undefined | null {
  return useLiveQuery(async () => (id ? ((await getRecipeWithNutrition(id)) ?? null) : null), [id]);
}

/** Lebensmittel der Zutaten (für den Editor) */
export function useFoodsByIds(ids: string[]): Map<string, Food> | undefined {
  const key = [...new Set(ids)].sort().join('|');
  return useLiveQuery(async () => {
    const list = await db.foods.bulkGet(key ? key.split('|') : []);
    return new Map(list.filter((f): f is Food => !!f).map((f) => [f.id, f]));
  }, [key]);
}

export async function saveRecipe(r: Omit<Recipe, 'id' | 'updatedAt'> & { id?: string }): Promise<Recipe> {
  const full: Recipe = { ...r, id: r.id ?? newId('rcp'), updatedAt: Date.now() };
  await db.recipes.put(full);
  return full;
}

export async function deleteRecipe(id: string): Promise<Recipe | undefined> {
  const r = await db.recipes.get(id);
  await db.recipes.delete(id);
  return r;
}

export async function restoreRecipe(r: Recipe): Promise<void> {
  await db.recipes.put(r);
}

/** Tagebuch-Eintrag für x Portionen (R3, auch 0,5 / 1,5) */
export function entryFromRecipe(item: RecipeWithNutrition, servings: number, date: ISODate, meal: MealId): NewEntry {
  return {
    date,
    meal,
    type: 'recipe',
    refId: item.recipe.id,
    servings,
    label: item.recipe.name,
    nutrients: multiplyNutrients(item.nutrition.perServing, servings),
    microsKnown: item.nutrition.microsKnown,
  };
}

export async function addRecipeEntry(item: RecipeWithNutrition, servings: number, date: ISODate, meal: MealId): Promise<DiaryEntry> {
  return addEntry(entryFromRecipe(item, servings, date, meal));
}

/** Alle verwendeten Tags (für den Filter) */
export function allTags(list: RecipeWithNutrition[]): string[] {
  return [...new Set(list.flatMap((r) => r.recipe.tags))].sort((a, b) => a.localeCompare(b, 'de'));
}
