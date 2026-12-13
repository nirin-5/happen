// Vorlagen (E8/R4): feste Kombinationen mit einem Tipp eintragen.
import { useLiveQuery } from 'dexie-react-hooks';
import { db, newId } from './db';
import { addEntries, type NewEntry } from './diary';
import type { DiaryEntry, MealTemplate, TemplateItem } from './types';
import type { ISODate } from '../lib/date';
import type { MealId } from '../lib/meals';
import { multiplyNutrients, scaleNutrients, sumNutrients } from '../lib/calc/nutrients';
import { recipeNutrition } from '../lib/calc/recipe';

export function itemFromEntry(e: DiaryEntry): TemplateItem {
  return {
    type: e.type,
    refId: e.refId,
    grams: e.grams,
    servings: e.servings,
    servingLabel: e.servingLabel,
    label: e.label,
    brand: e.brand,
    nutrients: e.nutrients,
    microsKnown: e.microsKnown,
  };
}

export async function saveTemplate(t: Omit<MealTemplate, 'id' | 'updatedAt'> & { id?: string }): Promise<MealTemplate> {
  const full: MealTemplate = { ...t, id: t.id ?? newId('tpl'), updatedAt: Date.now() };
  await db.mealTemplates.put(full);
  return full;
}

export async function deleteTemplate(id: string): Promise<MealTemplate | undefined> {
  const t = await db.mealTemplates.get(id);
  await db.mealTemplates.delete(id);
  return t;
}

export async function restoreTemplate(t: MealTemplate): Promise<void> {
  await db.mealTemplates.put(t);
}

export function useTemplates(): MealTemplate[] | undefined {
  return useLiveQuery(async () => (await db.mealTemplates.toArray()).sort((a, b) => a.name.localeCompare(b.name, 'de')), []);
}

export function useTemplate(id: string): MealTemplate | undefined | null {
  return useLiveQuery(async () => (await db.mealTemplates.get(id)) ?? null, [id]);
}

export function templateKcal(t: MealTemplate): number {
  return sumNutrients(t.items.map((i) => i.nutrients)).kcal;
}

/**
 * Vorlage eintragen. Lebensmittel werden mit ihren aktuellen Nährwerten neu berechnet
 * (falls sie noch existieren), sonst gilt die gespeicherte Momentaufnahme.
 */
export async function applyTemplate(t: MealTemplate, date: ISODate, meal: MealId): Promise<DiaryEntry[]> {
  const ids = t.items.filter((i) => i.type === 'food' && i.refId).map((i) => i.refId!);
  const foods = new Map((await db.foods.bulkGet(ids)).filter((f) => !!f).map((f) => [f!.id, f!]));
  const recipeIds = t.items.filter((i) => i.type === 'recipe' && i.refId).map((i) => i.refId!);
  const recipes = (await db.recipes.bulkGet(recipeIds)).filter((r) => !!r).map((r) => r!);
  const recipeFoodIds = recipes.flatMap((r) => r.ingredients.map((g) => g.foodId).filter((x): x is string => !!x));
  const recipeFoods = new Map((await db.foods.bulkGet(recipeFoodIds)).filter((f) => !!f).map((f) => [f!.id, f!]));
  const recipeById = new Map(recipes.map((r) => [r.id, r]));
  const entries: NewEntry[] = t.items.map((i) => {
    const food = i.type === 'food' && i.refId ? foods.get(i.refId) : undefined;
    const recipe = i.type === 'recipe' && i.refId ? recipeById.get(i.refId) : undefined;
    if (recipe) {
      const n = recipeNutrition(recipe, recipeFoods);
      return {
        date,
        meal,
        type: 'recipe' as const,
        refId: recipe.id,
        servings: i.servings ?? 1,
        label: recipe.name,
        nutrients: multiplyNutrients(n.perServing, i.servings ?? 1),
        microsKnown: n.microsKnown,
      };
    }
    return {
      date,
      meal,
      type: i.type,
      refId: i.refId,
      grams: i.grams,
      servings: i.servings,
      servingLabel: i.servingLabel,
      label: food?.name ?? i.label,
      brand: food?.brand ?? i.brand,
      nutrients: food && i.grams ? scaleNutrients(food.per100g, i.grams) : i.nutrients,
      microsKnown: food ? !!food.hasMicros : i.microsKnown,
    };
  });
  return addEntries(entries);
}
