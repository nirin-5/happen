// Gemeinsam für Wochenplan und einzelnes Plan-Rezept: Ziel pro Portion je Mahlzeit und die Gemini-Anfrage.
import { useDayContext } from '../../db/plan';
import { useExclusions } from '../../db/exclusions';
import { useSettings } from '../../db/settings';
import { fullMealBudget, type IdeaBudget } from '../../db/gemini';
import type { WeekPlan } from '../../db/types';
import { startPlanRun } from '../../app/weekPlanRun';
import { DEFAULT_GEMINI_MODEL, type RecipeRequest, type Wish } from '../../lib/gemini';
import { todayISO } from '../../lib/date';
import { MEAL_BY_ID, type MealId } from '../../lib/meals';

export interface PlanStarter {
  apiKey: string;
  model: string;
  terms: string[];
  /** volles Ziel der Mahlzeit pro Portion (nach dem heutigen Tagesziel) */
  budget: (meal: MealId) => IdeaBudget;
  /** leftovers: Rezept reicht für mehrere Tage (Standard: wie im Plan eingestellt) */
  request: (
    plan: Pick<WeekPlan, 'servings' | 'wishes' | 'note' | 'cookDays'>,
    meal: MealId,
    count: number,
    avoid: string[],
    leftovers?: boolean,
  ) => RecipeRequest;
  /** Rezepte für die freien Tage dieser Mahlzeiten anfragen (läuft im Hintergrund weiter) */
  start: (plan: WeekPlan, meals: MealId[]) => void;
}

/** null, solange Profil oder Ausschlussliste laden */
export function usePlanStarter(): PlanStarter | null {
  const settings = useSettings();
  const ctx = useDayContext(todayISO());
  const exclusions = useExclusions();
  if (!ctx || !exclusions) return null;
  const splitSum = Object.values(ctx.settings.mealSplit).reduce((a, b) => a + b, 0) || 100;
  const budget = (meal: MealId) =>
    fullMealBudget({ target: ctx.plan.target, macros: ctx.plan.macros, slotShare: ctx.settings.mealSplit[meal] / splitSum });
  const terms = [...new Set(exclusions.map((x) => x.term.trim()).filter(Boolean))];
  const apiKey = settings.geminiKey;
  const model = settings.geminiModel || DEFAULT_GEMINI_MODEL;
  const request: PlanStarter['request'] = (plan, meal, count, avoid, leftovers = (plan.cookDays ?? 1) > 1) => ({
    mealLabel: MEAL_BY_ID[meal].label,
    perServing: budget(meal),
    servings: plan.servings,
    exclusions: terms,
    wishes: plan.wishes as Wish[],
    note: plan.note,
    count,
    week: count > 1,
    leftovers,
    avoid,
  });
  return {
    apiKey,
    model,
    terms,
    budget,
    request,
    start: (plan, meals) => {
      void startPlanRun({ planId: plan.id, meals, apiKey, model, request: (meal, count, avoid) => request(plan, meal, count, avoid) });
    },
  };
}
