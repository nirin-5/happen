import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const requestRecipes = vi.fn();
vi.mock('../lib/gemini', async (orig) => ({ ...(await orig<typeof import('../lib/gemini')>()), requestRecipes: (o: unknown) => requestRecipes(o) }));

import { resetAll } from '../db/reset';
import { createWeekPlan, getWeekPlan, missingDates } from '../db/weekPlan';
import { GeminiError, type RecipeIdea } from '../lib/gemini';
import { getPlanRun, startPlanRun } from './weekPlanRun';

const idea = (name: string): RecipeIdea => ({ name, servings: 2, prepMinutes: 10, ingredients: [{ name: 'Reis', amount: 100, unit: 'g' }], steps: [] });

beforeEach(async () => {
  await resetAll();
  requestRecipes.mockReset();
});

describe('Wochenplan erstellen', () => {
  it('fragt je Mahlzeit sieben Rezepte an, hält Fehler pro Mahlzeit fest', async () => {
    const plan = await createWeekPlan({ start: '2026-12-14', meals: ['lunch', 'dinner'], servings: 2, wishes: [], note: '' });
    requestRecipes.mockImplementation(async ({ request }: { request: { mealLabel: string; count: number } }) => {
      if (request.mealLabel === 'Abendessen') throw new GeminiError('quota');
      return Array.from({ length: request.count }, (_, i) => idea(`${request.mealLabel} ${i + 1}`));
    });
    const seen: { meal: string; count: number }[] = [];
    await startPlanRun({
      planId: plan.id,
      meals: plan.meals,
      apiKey: 'AIza-test',
      model: 'gemini-flash-latest',
      request: (meal, count, avoid) => {
        seen.push({ meal, count });
        return { mealLabel: meal === 'lunch' ? 'Mittagessen' : 'Abendessen', perServing: { kcal: 600, protein: 30 }, servings: 2, exclusions: [], wishes: [], count, week: true, avoid };
      },
    });
    expect(seen).toEqual([
      { meal: 'lunch', count: 7 },
      { meal: 'dinner', count: 7 },
    ]);
    const run = getPlanRun()!;
    expect(run.active).toBe(false);
    expect(run.meals.lunch).toEqual({ state: 'done', short: false });
    expect(run.meals.dinner).toMatchObject({ state: 'failed', kind: 'quota' });
    const saved = (await getWeekPlan())!;
    expect(missingDates(saved, 'lunch')).toEqual([]);
    expect(missingDates(saved, 'dinner')).toHaveLength(7);
    expect(requestRecipes.mock.calls[0][0].timeoutMs).toBeGreaterThan(90_000);
  });

  it('meldet, wenn Gemini weniger Rezepte liefert als Tage frei sind', async () => {
    const plan = await createWeekPlan({ start: '2026-12-14', meals: ['lunch'], servings: 1, wishes: [], note: '' });
    requestRecipes.mockResolvedValue([idea('A'), idea('B')]);
    await startPlanRun({
      planId: plan.id,
      meals: ['lunch'],
      apiKey: 'k',
      model: 'm',
      request: (_meal, count) => ({ mealLabel: 'Mittagessen', perServing: { kcal: 600, protein: 30 }, servings: 1, exclusions: [], wishes: [], count }),
    });
    expect(getPlanRun()!.meals.lunch).toEqual({ state: 'done', short: true });
    expect(missingDates((await getWeekPlan())!, 'lunch')).toHaveLength(5);
  });

  it('für zwei Tage gekocht und gestrichene Tage: weniger Rezepte, alle freien Tage belegt', async () => {
    const plan = await createWeekPlan({
      start: '2026-12-14',
      meals: ['dinner'],
      servings: 2,
      wishes: [],
      note: '',
      cookDays: 2,
      skipped: [{ date: '2026-12-19', meal: 'dinner' }],
    });
    requestRecipes.mockImplementation(async ({ request }: { request: { count: number } }) =>
      Array.from({ length: request.count }, (_, i) => idea(`R${i + 1}`)),
    );
    const counts: number[] = [];
    await startPlanRun({
      planId: plan.id,
      meals: ['dinner'],
      apiKey: 'k',
      model: 'm',
      request: (_meal, count) => {
        counts.push(count);
        return { mealLabel: 'Abendessen', perServing: { kcal: 600, protein: 30 }, servings: 2, exclusions: [], wishes: [], count };
      },
    });
    expect(counts).toEqual([3]); // 6 freie Tage, je zwei
    expect(getPlanRun()!.meals.dinner).toEqual({ state: 'done', short: false });
    const saved = (await getWeekPlan())!;
    expect(missingDates(saved, 'dinner')).toEqual([]);
    expect(saved.items.map((i) => i.servings)).toEqual([4, 4, 4]);
  });
});
