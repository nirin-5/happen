// Wochenplan erstellen: je Mahlzeit eine Gemini-Anfrage für alle freien Plätze, zwei gleichzeitig.
// Läuft unabhängig vom Bildschirm weiter, damit man fertige Tage schon ansehen kann, während der Rest entsteht.
import { useSyncExternalStore } from 'react';
import { fillMeal, getWeekPlan, missingGroups } from '../db/weekPlan';
import { errorDetail, requestRecipes, toGeminiError, type GeminiErrorKind, type RecipeRequest } from '../lib/gemini';
import type { MealId } from '../lib/meals';

/** Sieben Rezepte brauchen länger als drei */
export const WEEK_TIMEOUT_MS = 150_000;
const PARALLEL = 2;

export type MealRun =
  | { state: 'waiting' }
  | { state: 'loading' }
  | { state: 'done'; short: boolean }
  | { state: 'failed'; kind: GeminiErrorKind; detail: string };

export interface PlanRun {
  planId: string;
  meals: Partial<Record<MealId, MealRun>>;
  active: boolean;
}

export interface PlanRunInput {
  planId: string;
  meals: MealId[];
  apiKey: string;
  model: string;
  /** Anfrage für eine Mahlzeit: so viele Rezepte, ohne diese Namen */
  request: (meal: MealId, count: number, avoid: string[]) => RecipeRequest;
}

let run: PlanRun | null = null;
let ctrl: AbortController | null = null;
const listeners = new Set<() => void>();

function set(next: PlanRun | null) {
  run = next;
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export const getPlanRun = (): PlanRun | null => run;

export function usePlanRun(): PlanRun | null {
  return useSyncExternalStore(subscribe, getPlanRun);
}

export async function startPlanRun(input: PlanRunInput): Promise<void> {
  ctrl?.abort();
  const ac = new AbortController();
  ctrl = ac;
  set({ planId: input.planId, meals: Object.fromEntries(input.meals.map((m) => [m, { state: 'waiting' }])), active: true });
  const update = (meal: MealId, state: MealRun) => {
    if (ctrl === ac && run) set({ ...run, meals: { ...run.meals, [meal]: state } });
  };
  const queue = [...input.meals];
  const worker = async () => {
    while (queue.length && !ac.signal.aborted) {
      const meal = queue.shift()!;
      update(meal, { state: 'loading' });
      try {
        const plan = await getWeekPlan();
        if (!plan || plan.id !== input.planId) return;
        const groups = missingGroups(plan, meal);
        let short = false;
        if (groups.length) {
          const ideas = await requestRecipes({
            apiKey: input.apiKey,
            model: input.model,
            request: input.request(meal, groups.length, plan.items.map((i) => i.name)),
            signal: ac.signal,
            timeoutMs: WEEK_TIMEOUT_MS,
          });
          if (ac.signal.aborted) return;
          short = (await fillMeal(input.planId, meal, ideas)) < groups.length;
        }
        update(meal, { state: 'done', short });
      } catch (e) {
        if (ac.signal.aborted) return;
        const ge = toGeminiError(e);
        update(meal, { state: 'failed', kind: ge.kind, detail: ge.detail || errorDetail(e) });
      }
    }
  };
  await Promise.all(Array.from({ length: PARALLEL }, worker));
  if (ctrl === ac && run) {
    ctrl = null;
    set({ ...run, active: false });
  }
}

/** Abbrechen: was schon da ist, bleibt im Plan */
export function cancelPlanRun(): void {
  ctrl?.abort();
  ctrl = null;
  if (!run) return;
  const meals = Object.fromEntries(Object.entries(run.meals).filter(([, r]) => r.state === 'done' || r.state === 'failed'));
  set({ ...run, meals, active: false });
}

/** Nach einem neuen oder gelöschten Plan */
export function clearPlanRun(): void {
  ctrl?.abort();
  ctrl = null;
  set(null);
}
