// Daten für die Vorschläge (6.1–6.3): Restbudget, Rezepte, Vorlagen, Verlauf, Ausschlüsse, Lebensmittel.
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from './db';
import { addEntries } from './diary';
import { getFoodSearch, getFoodsByIds } from './foods';
import { listRecipes } from './recipes';
import { getExclusions } from './exclusions';
import type { DiaryEntry, Exclusion, Food } from './types';
import { PROTEIN_TERMS } from '../data/suggestFoods';
import { addDays, minutesOfDay, type ISODate } from '../lib/date';
import type { MealId } from '../lib/meals';
import { collectHistory, rankFrequent } from '../lib/history';
import { isProteinFood, lightOptions, slotBudget, suggestMeals, type Budget, type EntryDraft, type Suggestion } from '../lib/calc/suggest';

export interface SuggestPlan {
  target: number;
  proteinGoal: number;
  /** Anteil der Mahlzeit am Tag (0–1) */
  slotShare: number;
}

export interface SuggestionsData {
  budget: Budget;
  dayOver: boolean;
  proteinFocus: boolean;
  suggestions: Suggestion[];
  light: Suggestion[];
  /** bekannte Lebensmittel für „Kombi bauen“ (zuerst, was zu dieser Mahlzeit gegessen wird) */
  comboFoods: Food[];
  exclusions: Exclusion[];
}

let curatedCache: { search: unknown; foods: Promise<Food[]> } | null = null;

/** Pro Suchbegriff der erste Treffer, der laut Nährwerten proteinreich ist */
async function curatedProteinFoods(): Promise<Food[]> {
  const search = await getFoodSearch();
  if (curatedCache?.search === search) return curatedCache.foods;
  const foods = (async () => {
    const out: Food[] = [];
    for (const term of PROTEIN_TERMS) {
      const docs = search.search(term, { limit: 6 }).filter((d) => d.source === 'bls' || d.source === 'custom');
      const map = await getFoodsByIds(docs.map((d) => d.id));
      const hit = docs.map((d) => map.get(d.id)).find((f): f is Food => !!f && isProteinFood(f));
      if (hit && !out.some((f) => f.id === hit.id)) out.push(hit);
    }
    return out;
  })();
  curatedCache = { search, foods };
  return foods;
}

export async function loadSuggestions(date: ISODate, meal: MealId, plan: SuggestPlan): Promise<SuggestionsData> {
  const [dayEntries, history, recipes, templates, exclusions, custom] = await Promise.all([
    db.diaryEntries.where('date').equals(date).toArray(),
    db.diaryEntries.where('date').between(addDays(date, -90), date, true, true).toArray(),
    listRecipes(),
    db.mealTemplates.toArray(),
    getExclusions(),
    db.foods.where('source').equals('custom').toArray(),
  ]);
  const sum = (list: DiaryEntry[], k: 'kcal' | 'protein') => list.reduce((s, e) => s + (e.nutrients[k] ?? 0), 0);
  const inSlot = dayEntries.filter((e) => e.meal === meal);
  const budget = slotBudget({
    dayTarget: plan.target,
    slotShare: plan.slotShare,
    eatenDayKcal: sum(dayEntries, 'kcal'),
    eatenSlotKcal: sum(inSlot, 'kcal'),
    proteinGoal: plan.proteinGoal,
    eatenDayProtein: sum(dayEntries, 'protein'),
    eatenSlotProtein: sum(inSlot, 'protein'),
  });
  const dayOver = plan.target - sum(dayEntries, 'kcal') < 80;

  // Verlauf ohne den aktuellen Tag dieser Mahlzeit (sonst schlägt Happen vor, was gerade eingetragen wurde)
  const past = history.filter((e) => !(e.date === date && e.meal === meal));
  const items = collectHistory(past, meal, minutesOfDay()).sort((a, b) => b.score - a.score);
  const frequent = rankFrequent(items, 20);
  const recent = new Set<string>();
  for (const e of history) if (e.date >= addDays(date, -2)) recent.add(e.refId ?? e.label);

  const historyFoodIds = items.filter((i) => i.entry.type === 'food' && i.entry.refId).map((i) => i.entry.refId!);
  const historyFoods = await getFoodsByIds(historyFoodIds);
  const curated = await curatedProteinFoods();
  const known: Food[] = [];
  const add = (f: Food | undefined) => f && !known.some((k) => k.id === f.id) && known.push(f);
  historyFoodIds.forEach((id) => add(historyFoods.get(id)));
  custom.forEach(add);
  const singleFoods = [...known];
  curated.forEach((f) => !singleFoods.some((k) => k.id === f.id) && singleFoods.push(f));

  // Protein-Lücke dominiert, wenn im Rest deutlich mehr Protein je kcal steckt als im Tagesziel
  const proteinFocus = budget.kcal > 0 && budget.protein / budget.kcal > (plan.proteinGoal / Math.max(plan.target, 1)) * 1.15;

  const suggestions = budget.over
    ? []
    : suggestMeals({
        meal,
        budget,
        recipes: recipes.map((r) => ({ recipe: r.recipe, perServing: r.nutrition.perServing, microsKnown: r.nutrition.microsKnown })),
        templates,
        frequent,
        foods: singleFoods,
        recent,
        exclusions,
        proteinFocus,
      });
  return {
    budget,
    dayOver,
    proteinFocus,
    suggestions,
    light: budget.over ? lightOptions(singleFoods, exclusions) : [],
    comboFoods: [...known, ...curated.filter((f) => !known.some((k) => k.id === f.id))],
    exclusions,
  };
}

export function useSuggestions(date: ISODate, meal: MealId, plan: SuggestPlan | null): SuggestionsData | undefined {
  return useLiveQuery(
    async () => (plan ? loadSuggestions(date, meal, plan) : undefined),
    [date, meal, plan?.target, plan?.proteinGoal, plan?.slotShare],
  );
}

export async function addSuggestion(drafts: EntryDraft[], date: ISODate, meal: MealId): Promise<DiaryEntry[]> {
  return addEntries(drafts.map((d) => ({ ...d, date, meal })));
}
