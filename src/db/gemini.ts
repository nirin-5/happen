// Gemini-Rezeptideen (6.4): Budget pro Portion, Zutaten zuordnen (mit Zuordnungsgedächtnis),
// als Rezept speichern oder direkt eintragen. Der API-Schlüssel liegt nur in den lokalen Einstellungen.
import { stepsToText } from '../lib/steps';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from './db';
import { addEntry } from './diary';
import { getExclusions } from './exclusions';
import { getFood, getFoodSearch, getFoodsByIds } from './foods';
import { saveRecipe } from './recipes';
import type { DiaryEntry, Food, Recipe, RecipeIngredient } from './types';
import type { RecipeIdea } from '../lib/gemini';
import { ingredientPhrase, matchIngredient } from '../lib/ingredientMatch';
import { gramsFor, type GramBasis } from '../lib/units';
import { recipeNutrition, type RecipeNutrition } from '../lib/calc/recipe';
import { multiplyNutrients } from '../lib/calc/nutrients';
import { MEAL_TAG, MIN_BUDGET, slotBudget } from '../lib/calc/suggest';
import type { MacroGoals } from '../lib/calc/nutrients';
import type { Unit } from '../data/units';
import type { ISODate } from '../lib/date';
import type { MealId } from '../lib/meals';

export interface IdeaBudget {
  kcal: number;
  protein: number;
  fat: number;
  carbs: number;
  /** true: Rest der Mahlzeit heute; false: volles Mahlzeiten-Ziel (Rest zu klein oder Planung) */
  fromRest: boolean;
}

export interface IdeaPlan {
  target: number;
  macros: MacroGoals;
  slotShare: number;
}

/** Volles Ziel der Mahlzeit pro Portion (Planung, Wochenplan) */
export function fullMealBudget(plan: IdeaPlan): IdeaBudget {
  return {
    kcal: plan.target * plan.slotShare,
    protein: plan.macros.protein * plan.slotShare,
    fat: plan.macros.fat * plan.slotShare,
    carbs: plan.macros.carbs * plan.slotShare,
    fromRest: false,
  };
}

/** Ziel pro Portion: Rest der Mahlzeit (6.1, auch Fett/KH), sonst das Mahlzeiten-Ziel */
export async function loadIdeaBudget(date: ISODate | null, meal: MealId, plan: IdeaPlan): Promise<IdeaBudget> {
  const full = fullMealBudget(plan);
  if (!date) return full;
  const day = await db.diaryEntries.where('date').equals(date).toArray();
  const slot = day.filter((e) => e.meal === meal);
  const sum = (list: DiaryEntry[], k: 'kcal' | 'protein' | 'fat' | 'carbs') => list.reduce((s, e) => s + (e.nutrients[k] ?? 0), 0);
  const b = slotBudget({
    dayTarget: plan.target,
    slotShare: plan.slotShare,
    eatenDayKcal: sum(day, 'kcal'),
    eatenSlotKcal: sum(slot, 'kcal'),
    proteinGoal: plan.macros.protein,
    eatenDayProtein: sum(day, 'protein'),
    eatenSlotProtein: sum(slot, 'protein'),
  });
  if (b.kcal < MIN_BUDGET) return { ...full, fromRest: false };
  const rest = (k: 'fat' | 'carbs') => Math.max(0, Math.min(full[k] - sum(slot, k), plan.macros[k] - sum(day, k)));
  return { kcal: b.kcal, protein: b.protein, fat: rest('fat'), carbs: rest('carbs'), fromRest: true };
}

/** undefined = lädt oder kein Plan */
export function useIdeaBudget(date: ISODate | null, meal: MealId, plan: IdeaPlan | null): IdeaBudget | undefined {
  const key = plan ? [plan.target, plan.slotShare, plan.macros.protein, plan.macros.fat, plan.macros.carbs].join('|') : '';
  return useLiveQuery(async () => (plan ? loadIdeaBudget(date, meal, plan) : undefined), [date, meal, key]);
}

export async function getExclusionTerms(): Promise<string[]> {
  return [...new Set((await getExclusions()).map((x) => x.term.trim()).filter(Boolean))];
}

// ---------- Zutaten zuordnen ----------

export type MappingSource = 'memory' | 'search' | 'user' | 'none';

export interface MappedIngredient {
  /** Name aus dem Rezept */
  name: string;
  amount: number;
  unit: Unit;
  food: Food | null;
  grams: number;
  basis: GramBasis | null;
  source: MappingSource;
}

function withGrams(name: string, amount: number, unit: Unit, food: Food | null, source: MappingSource): MappedIngredient {
  const g = food ? gramsFor(amount, unit, food) : null;
  return { name, amount, unit, food, grams: g?.grams ?? 0, basis: g?.basis ?? null, source: food ? source : 'none' };
}

/** Vorschlag je Zutat: zuerst das Gedächtnis, sonst der beste Suchtreffer (Nutzer bestätigt) */
export async function resolveIdea(idea: RecipeIdea): Promise<MappedIngredient[]> {
  const search = await getFoodSearch();
  const out: MappedIngredient[] = [];
  for (const ing of idea.ingredients) {
    const phrase = ingredientPhrase(ing.name);
    const remembered = phrase ? await db.ingredientMap.where('phrase').equals(phrase).first() : undefined;
    const memFood = remembered ? await getFood(remembered.foodId) : undefined;
    if (memFood) {
      out.push(withGrams(ing.name, ing.amount, ing.unit, memFood, 'memory'));
      continue;
    }
    const doc = matchIngredient(ing.name, (q) => search.search(q, { limit: 10 }));
    const food = doc ? ((await getFood(doc.id)) ?? null) : null;
    out.push(withGrams(ing.name, ing.amount, ing.unit, food, 'search'));
  }
  return out;
}

/** Nach einer Änderung im Zutaten-Sheet */
export async function mappedFromIngredient(ing: RecipeIngredient, original: MappedIngredient): Promise<MappedIngredient> {
  const food = ing.foodId ? ((await getFood(ing.foodId)) ?? null) : null;
  return {
    name: original.name,
    amount: ing.amount,
    unit: ing.unit as Unit,
    food,
    grams: ing.grams,
    basis: food ? (gramsFor(ing.amount, ing.unit as Unit, food)?.basis ?? null) : null,
    source: food ? 'user' : 'none',
  };
}

export function toRecipeIngredient(m: MappedIngredient): RecipeIngredient {
  return { foodId: m.food?.id, name: m.food?.name ?? m.name, amount: m.amount, unit: m.unit, grams: m.grams };
}

export function ideaNutrition(mapped: MappedIngredient[], servings: number): RecipeNutrition {
  const foods = new Map(mapped.filter((m) => m.food).map((m) => [m.food!.id, m.food!]));
  return recipeNutrition({ servings, ingredients: mapped.map(toRecipeIngredient) }, foods);
}

/** Bestätigte Zuordnungen merken, damit es beim nächsten Mal schneller geht */
export async function rememberMappings(mapped: MappedIngredient[]): Promise<void> {
  const rows = mapped
    .filter((m) => m.food)
    .map((m) => ({ phrase: ingredientPhrase(m.name), foodId: m.food!.id }))
    .filter((r) => r.phrase);
  if (!rows.length) return;
  await db.transaction('rw', db.ingredientMap, async () => {
    for (const r of rows) {
      const existing = await db.ingredientMap.where('phrase').equals(r.phrase).first();
      await db.ingredientMap.put({ id: existing?.id ?? `map:${r.phrase}`, phrase: r.phrase, foodId: r.foodId });
    }
  });
}

export function stepsText(steps: string[]): string {
  return stepsToText(steps);
}

export async function saveIdeaAsRecipe(idea: RecipeIdea, mapped: MappedIngredient[], meal: MealId): Promise<Recipe> {
  await rememberMappings(mapped);
  return saveRecipe({
    name: idea.name,
    servings: idea.servings,
    prepMinutes: idea.prepMinutes ?? undefined,
    ingredients: mapped.map(toRecipeIngredient),
    steps: stepsText(idea.steps) || undefined,
    tags: [MEAL_TAG[meal]],
    source: 'gemini',
  });
}

/** „Direkt eintragen“: Momentaufnahme wie ein Rezept-Eintrag, ohne das Rezept zu speichern */
export async function addIdeaEntry(
  idea: RecipeIdea,
  mapped: MappedIngredient[],
  servings: number,
  date: ISODate,
  meal: MealId,
): Promise<DiaryEntry> {
  await rememberMappings(mapped);
  const n = ideaNutrition(mapped, idea.servings);
  return addEntry({
    date,
    meal,
    type: 'recipe',
    servings,
    label: idea.name,
    nutrients: multiplyNutrients(n.perServing, servings),
    microsKnown: n.microsKnown,
  });
}

/** für Tests und die Vorschau: Lebensmittel der Zuordnungen neu laden */
export async function refreshFoods(mapped: MappedIngredient[]): Promise<MappedIngredient[]> {
  const foods = await getFoodsByIds(mapped.filter((m) => m.food).map((m) => m.food!.id));
  return mapped.map((m) => (m.food ? { ...m, food: foods.get(m.food.id) ?? null } : m));
}
