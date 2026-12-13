// Wochenplan (Gemini): für jeden Tag und jede gewählte Mahlzeit ein Platz. Ein Platz hat ein eigenes Rezept,
// Reste eines anderen Rezepts (für mehrere Tage gekocht) oder ist gestrichen (z. B. auswärts essen).
// Die Zutaten werden beim Erstellen zugeordnet wie bei Rezeptideen und mit dem Plan gespeichert;
// die Mengen eines Rezepts reichen immer für alle seine Plätze. Nährwerte rechnet Happen aus den Lebensmitteln.
import { useLiveQuery } from 'dexie-react-hooks';
import { db, newId } from './db';
import { getFoodsByIds } from './foods';
import { resolveIdea, type MappedIngredient } from './gemini';
import type { PlanIngredient, PlanSlot, WeekPlan, WeekPlanItem } from './types';
import type { RecipeIdea } from '../lib/gemini';
import { addDays, type ISODate } from '../lib/date';
import { MEALS, type MealId } from '../lib/meals';
import { gramsFor } from '../lib/units';
import { recipeNutrition, type RecipeNutrition } from '../lib/calc/recipe';
import type { Unit } from '../data/units';

export const PLAN_DAYS = 7;

const MEAL_ORDER: Record<MealId, number> = Object.fromEntries(MEALS.map((m, i) => [m.id, i])) as Record<MealId, number>;

export const slotKey = (s: PlanSlot): string => `${s.date}|${s.meal}`;
const sameSlot = (a: PlanSlot, b: PlanSlot) => a.date === b.date && a.meal === b.meal;
/** zeitliche Reihenfolge: Tag, dann Mahlzeit */
export const slotOrder = (a: PlanSlot, b: PlanSlot): number => a.date.localeCompare(b.date) || MEAL_ORDER[a.meal] - MEAL_ORDER[b.meal];

export async function getWeekPlan(): Promise<WeekPlan | null> {
  return (await db.weekPlans.orderBy('createdAt').last()) ?? null;
}

/** undefined = lädt, null = kein Plan */
export function useWeekPlan(): WeekPlan | null | undefined {
  return useLiveQuery(getWeekPlan, []);
}

/** Ein neuer Plan ersetzt den bisherigen */
export async function createWeekPlan(
  input: Pick<WeekPlan, 'start' | 'meals' | 'servings' | 'wishes' | 'note'> & { skipped?: PlanSlot[]; cookDays?: number },
): Promise<WeekPlan> {
  const now = Date.now();
  const meals = [...input.meals].sort((a, b) => MEAL_ORDER[a] - MEAL_ORDER[b]);
  const plan: WeekPlan = {
    ...input,
    meals,
    skipped: (input.skipped ?? []).filter((s) => meals.includes(s.meal)),
    cookDays: input.cookDays ?? 1,
    id: newId('plan'),
    days: PLAN_DAYS,
    items: [],
    createdAt: now,
    updatedAt: now,
  };
  await db.transaction('rw', db.weekPlans, async () => {
    await db.weekPlans.clear();
    await db.weekPlans.put(plan);
  });
  return plan;
}

/** Für „Rückgängig“: einen früheren Stand des Plans zurückschreiben */
export async function restoreWeekPlan(plan: WeekPlan): Promise<void> {
  await db.weekPlans.put({ ...plan, updatedAt: Date.now() });
}

export async function deleteWeekPlan(id: string): Promise<void> {
  await db.weekPlans.delete(id);
}

export function planDates(plan: Pick<WeekPlan, 'start' | 'days'>): ISODate[] {
  return Array.from({ length: plan.days }, (_, i) => addDays(plan.start, i));
}

// ---------- Plätze ----------

export type SlotState =
  | { kind: 'cook'; item: WeekPlanItem }
  | { kind: 'repeat'; item: WeekPlanItem }
  | { kind: 'skipped' }
  | { kind: 'missing' };

export function slotState(plan: Pick<WeekPlan, 'items' | 'skipped'>, slot: PlanSlot): SlotState {
  if ((plan.skipped ?? []).some((s) => sameSlot(s, slot))) return { kind: 'skipped' };
  for (const item of plan.items) {
    if (sameSlot(item, slot)) return { kind: 'cook', item };
    if ((item.alsoOn ?? []).some((s) => sameSlot(s, slot))) return { kind: 'repeat', item };
  }
  return { kind: 'missing' };
}

/** Alle Plätze eines Rezepts, zuerst der Kochtag */
export function itemSlots(item: WeekPlanItem): PlanSlot[] {
  return [{ date: item.date, meal: item.meal }, ...[...(item.alsoOn ?? [])].sort(slotOrder)];
}

/** Tage, an denen diese Mahlzeit noch frei ist (nicht gestrichen, kein Rezept, keine Reste) */
export function missingDates(plan: Pick<WeekPlan, 'start' | 'days' | 'items' | 'skipped'>, meal: MealId): ISODate[] {
  return planDates(plan).filter((date) => slotState(plan, { date, meal }).kind === 'missing');
}

/** Freie Tage in Gruppen: bei „für zwei Tage kochen“ reicht ein Rezept für zwei aufeinanderfolgende freie Tage */
export function missingGroups(plan: Pick<WeekPlan, 'start' | 'days' | 'items' | 'skipped' | 'cookDays'>, meal: MealId): ISODate[][] {
  const dates = missingDates(plan, meal);
  const size = Math.max(1, plan.cookDays ?? 1);
  const groups: ISODate[][] = [];
  for (let i = 0; i < dates.length; i += size) groups.push(dates.slice(i, i + size));
  return groups;
}

/** Mengen und Portionen auf eine andere Zahl von Plätzen umrechnen (Nährwerte pro Portion bleiben gleich) */
export function scaleItem(item: WeekPlanItem, factor: number): WeekPlanItem {
  if (factor === 1) return item;
  const r2 = (n: number) => Math.round(n * 100) / 100;
  return {
    ...item,
    servings: r2(item.servings * factor),
    ingredients: item.ingredients.map((i) => ({ ...i, amount: r2(i.amount * factor), grams: Math.round(i.grams * factor * 10) / 10 })),
  };
}

/**
 * Platz frei machen: ein Rezept, das hier gekocht wird, rückt auf seinen nächsten Reste-Platz (oder fällt weg),
 * Reste an diesem Platz entfallen; die Mengen passen sich an.
 */
function freeSlot(plan: WeekPlan, slot: PlanSlot): WeekPlan {
  const items: WeekPlanItem[] = [];
  for (const it of plan.items) {
    const also = it.alsoOn ?? [];
    if (sameSlot(it, slot)) {
      if (also.length) {
        const [next, ...rest] = [...also].sort(slotOrder);
        items.push(scaleItem({ ...it, date: next.date, meal: next.meal, alsoOn: rest }, also.length / (also.length + 1)));
      }
      continue;
    }
    if (also.some((s) => sameSlot(s, slot))) {
      const rest = also.filter((s) => !sameSlot(s, slot));
      items.push(scaleItem({ ...it, alsoOn: rest }, (rest.length + 1) / (also.length + 1)));
      continue;
    }
    items.push(it);
  }
  return { ...plan, items, skipped: (plan.skipped ?? []).filter((s) => !sameSlot(s, slot)) };
}

async function updatePlan(id: string, fn: (p: WeekPlan) => WeekPlan): Promise<void> {
  await db.transaction('rw', db.weekPlans, async () => {
    const p = await db.weekPlans.get(id);
    if (p) await db.weekPlans.put({ ...fn(p), updatedAt: Date.now() });
  });
}

/** Plätze streichen (z. B. auswärts essen) */
export async function skipSlots(planId: string, slots: PlanSlot[]): Promise<void> {
  await updatePlan(planId, (p) => {
    const freed = slots.reduce(freeSlot, p);
    return { ...freed, skipped: [...(freed.skipped ?? []), ...slots] };
  });
}

/** Gestrichene Plätze wieder einplanen; sie sind dann frei für ein neues Rezept oder Reste */
export async function unskipSlots(planId: string, slots: PlanSlot[]): Promise<void> {
  await updatePlan(planId, (p) => ({ ...p, skipped: (p.skipped ?? []).filter((s) => !slots.some((x) => sameSlot(s, x))) }));
}

/**
 * Ein Rezept auch an diesen Plätzen essen (Reste). Belegte Plätze werden dafür frei gemacht,
 * abgewählte Plätze werden wieder frei. Die Mengen reichen danach für alle Plätze.
 */
export async function setRepeatSlots(planId: string, itemId: string, slots: PlanSlot[]): Promise<void> {
  await updatePlan(planId, (p) => {
    const item = p.items.find((i) => i.id === itemId);
    if (!item) return p;
    const old = item.alsoOn ?? [];
    const want = slots.filter((s, k) => !sameSlot(s, item) && slots.findIndex((x) => sameSlot(x, s)) === k).sort(slotOrder);
    let next = p;
    for (const s of want) if (!old.some((o) => sameSlot(o, s))) next = freeSlot(next, s);
    const cur = next.items.find((i) => i.id === itemId)!;
    const updated = scaleItem({ ...cur, alsoOn: want }, (want.length + 1) / ((cur.alsoOn ?? []).length + 1));
    return { ...next, items: next.items.map((x) => (x.id === itemId ? updated : x)) };
  });
}

// ---------- Rezepte ----------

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

/** Für Eintragen und Speichern: das Rezept mit den Mengen für alle seine Plätze */
export function itemIdea(item: WeekPlanItem): RecipeIdea {
  return {
    name: item.name,
    servings: item.servings,
    prepMinutes: item.prepMinutes,
    steps: item.steps,
    ingredients: item.ingredients.map((i) => ({ name: i.name, amount: i.amount, unit: i.unit as Unit })),
  };
}

async function itemFromIdea(idea: RecipeIdea, slot: PlanSlot, id = newId('plan-item')): Promise<WeekPlanItem> {
  const mapped = await resolveIdea(idea);
  return {
    id,
    date: slot.date,
    meal: slot.meal,
    name: idea.name,
    servings: idea.servings,
    prepMinutes: idea.prepMinutes,
    steps: idea.steps,
    ingredients: toPlanIngredients(mapped),
  };
}

/** Rezepte der Reihe nach auf die freien Tage der Mahlzeit verteilen; gibt die Zahl der neuen Rezepte zurück */
export async function fillMeal(planId: string, meal: MealId, ideas: RecipeIdea[]): Promise<number> {
  const plan = await db.weekPlans.get(planId);
  if (!plan) return 0;
  const groups = missingGroups(plan, meal).slice(0, ideas.length);
  // Zuordnen braucht die Suche – außerhalb der Transaktion
  const items: WeekPlanItem[] = [];
  for (const [i, group] of groups.entries()) {
    const base = await itemFromIdea(ideas[i], { date: group[0], meal });
    const alsoOn = group.slice(1).map((date) => ({ date, meal }));
    items.push(scaleItem({ ...base, ...(alsoOn.length ? { alsoOn } : {}) }, group.length));
  }
  await updatePlan(planId, (p) => ({
    ...p,
    // nur Plätze, die inzwischen nicht anders belegt wurden
    items: [...p.items, ...items.filter((it) => itemSlots(it).every((s) => slotState(p, s).kind === 'missing'))],
  }));
  return items.length;
}

/** Anderes Rezept für denselben Platz; Reste-Plätze und die Adresse bleiben, die Mengen passen sich an */
export async function replacePlanItem(planId: string, itemId: string, idea: RecipeIdea): Promise<void> {
  const old = (await db.weekPlans.get(planId))?.items.find((i) => i.id === itemId);
  if (!old) return;
  const fresh = await itemFromIdea(idea, old, old.id);
  const also = old.alsoOn ?? [];
  const next = scaleItem({ ...fresh, ...(also.length ? { alsoOn: also } : {}) }, also.length + 1);
  await updatePlan(planId, (p) => ({ ...p, items: p.items.map((x) => (x.id === itemId ? next : x)) }));
}

/** Neues Rezept an einem Platz, z. B. statt Resten; gibt die Adresse des neuen Rezepts zurück */
export async function addItemAt(planId: string, slot: PlanSlot, idea: RecipeIdea): Promise<string> {
  const item = await itemFromIdea(idea, slot);
  await updatePlan(planId, (p) => {
    const freed = freeSlot(p, slot);
    return { ...freed, items: [...freed.items, item] };
  });
  return item.id;
}

export async function updatePlanItem(planId: string, itemId: string, patch: Partial<Pick<WeekPlanItem, 'ingredients' | 'recipeId'>>): Promise<void> {
  await updatePlan(planId, (p) => ({ ...p, items: p.items.map((x) => (x.id === itemId ? { ...x, ...patch } : x)) }));
}

/** Eintrag im Tagebuch für einen Platz merken (für den Haken in der Übersicht) */
export async function markLogged(planId: string, itemId: string, slot: PlanSlot, entryId: string): Promise<void> {
  await updatePlan(planId, (p) => ({
    ...p,
    items: p.items.map((x) => (x.id === itemId ? { ...x, entries: { ...(x.entries ?? {}), [slotKey(slot)]: entryId } } : x)),
  }));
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

/** Plätze, deren Eintrag im Tagebuch noch existiert */
export function useLoggedSlots(plan: WeekPlan | null | undefined): Set<string> {
  const logged = useLiveQuery(async () => {
    const pairs: [string, string][] = [];
    for (const it of plan?.items ?? []) {
      if (it.entryId) pairs.push([slotKey(it), it.entryId]);
      for (const [k, e] of Object.entries(it.entries ?? {})) pairs.push([k, e]);
    }
    if (!pairs.length) return new Set<string>();
    const entries = await db.diaryEntries.bulkGet(pairs.map(([, e]) => e));
    return new Set(pairs.filter((_, k) => entries[k]).map(([key]) => key));
  }, [plan?.id, plan?.updatedAt]);
  return logged ?? new Set();
}
