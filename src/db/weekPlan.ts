// Wochenplan (Gemini): für jeden Tag und jede gewählte Mahlzeit ein Rezept. Die Zutaten werden beim Erstellen
// zugeordnet wie bei Rezeptideen und mit dem Plan gespeichert; Nährwerte rechnet Happen aus den Lebensmitteln.
import { useLiveQuery } from 'dexie-react-hooks';
import { db, newId } from './db';
import { getFoodsByIds } from './foods';
import { resolveIdea, type MappedIngredient } from './gemini';
import type { PlanIngredient, WeekPlan, WeekPlanItem } from './types';
import type { RecipeIdea } from '../lib/gemini';
import { addDays, type ISODate } from '../lib/date';
import { MEALS, type MealId } from '../lib/meals';
import { gramsFor } from '../lib/units';
import { recipeNutrition, type RecipeNutrition } from '../lib/calc/recipe';
import type { Unit } from '../data/units';

export const PLAN_DAYS = 7;

const MEAL_ORDER: Record<MealId, number> = Object.fromEntries(MEALS.map((m, i) => [m.id, i])) as Record<MealId, number>;

export async function getWeekPlan(): Promise<WeekPlan | null> {
  return (await db.weekPlans.orderBy('createdAt').last()) ?? null;
}

/** undefined = lädt, null = kein Plan */
export function useWeekPlan(): WeekPlan | null | undefined {
  return useLiveQuery(getWeekPlan, []);
}

/** Ein neuer Plan ersetzt den bisherigen */
export async function createWeekPlan(input: Pick<WeekPlan, 'start' | 'meals' | 'servings' | 'wishes' | 'note'>): Promise<WeekPlan> {
  const now = Date.now();
  const meals = [...input.meals].sort((a, b) => MEAL_ORDER[a] - MEAL_ORDER[b]);
  const plan: WeekPlan = { ...input, meals, id: newId('plan'), days: PLAN_DAYS, items: [], createdAt: now, updatedAt: now };
  await db.transaction('rw', db.weekPlans, async () => {
    await db.weekPlans.clear();
    await db.weekPlans.put(plan);
  });
  return plan;
}

export async function deleteWeekPlan(id: string): Promise<void> {
  await db.weekPlans.delete(id);
}

export function planDates(plan: Pick<WeekPlan, 'start' | 'days'>): ISODate[] {
  return Array.from({ length: plan.days }, (_, i) => addDays(plan.start, i));
}

/** Tage, an denen für diese Mahlzeit noch kein Rezept steht */
export function missingDates(plan: Pick<WeekPlan, 'start' | 'days' | 'items'>, meal: MealId): ISODate[] {
  const have = new Set(plan.items.filter((i) => i.meal === meal).map((i) => i.date));
  return planDates(plan).filter((d) => !have.has(d));
}

/** Rezepte eines Tages in der Reihenfolge der Mahlzeiten */
export function itemsOn(plan: Pick<WeekPlan, 'items'>, date: ISODate): WeekPlanItem[] {
  return plan.items.filter((i) => i.date === date).sort((a, b) => MEAL_ORDER[a.meal] - MEAL_ORDER[b.meal]);
}

export function toPlanIngredients(mapped: MappedIngredient[]): PlanIngredient[] {
  return mapped.map((m) => ({
    name: m.name,
    amount: m.amount,
    unit: m.unit,
    ...(m.food ? { foodId: m.food.id } : {}),
    grams: m.food ? m.grams : 0,
    source: m.food ? m.source : 'none',
  }));
}

/** Für Eintragen und Speichern: das Rezept so, wie es Gemini geliefert hat */
export function itemIdea(item: WeekPlanItem): RecipeIdea {
  return {
    name: item.name,
    servings: item.servings,
    prepMinutes: item.prepMinutes,
    steps: item.steps,
    ingredients: item.ingredients.map((i) => ({ name: i.name, amount: i.amount, unit: i.unit as Unit })),
  };
}

async function itemFromIdea(idea: RecipeIdea, date: ISODate, meal: MealId, id = newId('plan-item')): Promise<WeekPlanItem> {
  const mapped = await resolveIdea(idea);
  return {
    id,
    date,
    meal,
    name: idea.name,
    servings: idea.servings,
    prepMinutes: idea.prepMinutes,
    steps: idea.steps,
    ingredients: toPlanIngredients(mapped),
  };
}

async function updatePlan(id: string, fn: (p: WeekPlan) => WeekPlan): Promise<void> {
  await db.transaction('rw', db.weekPlans, async () => {
    const p = await db.weekPlans.get(id);
    if (p) await db.weekPlans.put({ ...fn(p), updatedAt: Date.now() });
  });
}

/** Rezepte der Reihe nach auf die freien Tage der Mahlzeit verteilen; gibt die Zahl der neuen Rezepte zurück */
export async function fillMeal(planId: string, meal: MealId, ideas: RecipeIdea[]): Promise<number> {
  const plan = await db.weekPlans.get(planId);
  if (!plan) return 0;
  const dates = missingDates(plan, meal).slice(0, ideas.length);
  // Zuordnen braucht die Suche – außerhalb der Transaktion
  const items: WeekPlanItem[] = [];
  for (const [i, date] of dates.entries()) items.push(await itemFromIdea(ideas[i], date, meal));
  await updatePlan(planId, (p) => {
    const taken = new Set(p.items.filter((x) => x.meal === meal).map((x) => x.date));
    return { ...p, items: [...p.items, ...items.filter((x) => !taken.has(x.date))] };
  });
  return items.length;
}

/** Anderes Rezept für denselben Tag und dieselbe Mahlzeit; die Adresse des Eintrags bleibt gleich */
export async function replacePlanItem(planId: string, itemId: string, idea: RecipeIdea): Promise<void> {
  const old = (await db.weekPlans.get(planId))?.items.find((i) => i.id === itemId);
  if (!old) return;
  const fresh = await itemFromIdea(idea, old.date, old.meal, old.id);
  await updatePlan(planId, (p) => ({ ...p, items: p.items.map((x) => (x.id === itemId ? fresh : x)) }));
}

export async function updatePlanItem(
  planId: string,
  itemId: string,
  patch: Partial<Pick<WeekPlanItem, 'ingredients' | 'recipeId' | 'entryId'>>,
): Promise<void> {
  await updatePlan(planId, (p) => ({ ...p, items: p.items.map((x) => (x.id === itemId ? { ...x, ...patch } : x)) }));
}

/** Zutaten mit ihren Lebensmitteln, für die Ansicht und das Zutaten-Sheet */
export async function hydrateItem(item: WeekPlanItem): Promise<MappedIngredient[]> {
  const foods = await getFoodsByIds(item.ingredients.flatMap((i) => (i.foodId ? [i.foodId] : [])));
  return item.ingredients.map((i) => {
    const food = (i.foodId && foods.get(i.foodId)) || null;
    const unit = i.unit as Unit;
    return {
      name: i.name,
      amount: i.amount,
      unit,
      food,
      grams: food ? i.grams : 0,
      basis: food ? (gramsFor(i.amount, unit, food)?.basis ?? null) : null,
      source: food ? i.source : 'none',
    };
  });
}

/** undefined = lädt */
export function useHydratedItem(item: WeekPlanItem | undefined, version: number | undefined): MappedIngredient[] | undefined {
  return useLiveQuery(async () => (item ? hydrateItem(item) : []), [item?.id, version]);
}

/** Nährwerte pro Rezept im Plan, für die Übersicht */
export function usePlanNutrition(plan: WeekPlan | null | undefined): Map<string, RecipeNutrition> | undefined {
  return useLiveQuery(async () => {
    if (!plan) return new Map<string, RecipeNutrition>();
    const ids = [...new Set(plan.items.flatMap((it) => it.ingredients.flatMap((i) => (i.foodId ? [i.foodId] : []))))];
    const foods = await getFoodsByIds(ids);
    return new Map(plan.items.map((it) => [it.id, recipeNutrition({ servings: it.servings, ingredients: it.ingredients }, foods)]));
  }, [plan?.id, plan?.updatedAt]);
}

/** Rezepte, die schon eingetragen sind (der Eintrag existiert noch) */
export function useLoggedItems(plan: WeekPlan | null | undefined): Set<string> {
  const logged = useLiveQuery(async () => {
    const withEntry = (plan?.items ?? []).filter((i) => i.entryId);
    if (!withEntry.length) return new Set<string>();
    const entries = await db.diaryEntries.bulkGet(withEntry.map((i) => i.entryId!));
    return new Set(withEntry.filter((_, k) => entries[k]).map((i) => i.id));
  }, [plan?.id, plan?.updatedAt]);
  return logged ?? new Set();
}
