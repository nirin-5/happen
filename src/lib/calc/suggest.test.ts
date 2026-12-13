import { describe, expect, it } from 'vitest';
import {
  bestFactor,
  buildCombo,
  excludedBy,
  foodRole,
  lightOptions,
  scoreSuggestion,
  slotBudget,
  suggestMeals,
  type SuggestInput,
} from './suggest';
import type { DiaryEntry, Food } from '../../db/types';
import type { HistoryItem } from '../history';

const food = (id: string, name: string, kcal: number, protein: number, fat: number, carbs: number, extra: Partial<Food> = {}): Food => ({
  id,
  source: 'bls',
  name,
  per100g: { kcal, protein, fat, carbs },
  servings: [],
  hasMicros: true,
  updatedAt: 0,
  ...extra,
});

const huhn = food('bls:V418200', 'Hähnchenbrust, gebraten', 143, 29, 2.6, 0);
const quark = food('bls:M163000', 'Speisequark, mager', 67, 12, 0.3, 4);
const kartoffel = food('bls:K120000', 'Kartoffeln, gekocht', 74, 1.9, 0.1, 15.3);
const reis = food('bls:C350000', 'Reis, gekocht', 120, 2.5, 0.3, 26);
const gurke = food('bls:G620000', 'Gurke, roh', 14, 0.6, 0.2, 2.1);
const gouda = food('bls:Q510000', 'Gouda', 356, 25, 28, 0);
const saft = food('bls:F612000', 'Orangensaft', 43, 0.7, 0.1, 8.8, { liquid: true });

describe('Restbudget (6.1)', () => {
  it('nimmt das Kleinere aus Mahlzeiten- und Tagesrest', () => {
    const b = slotBudget({ dayTarget: 2000, slotShare: 0.35, eatenDayKcal: 900, eatenSlotKcal: 100, proteinGoal: 150, eatenDayProtein: 40, eatenSlotProtein: 10 });
    expect(b.kcal).toBe(600); // min(700 − 100, 2000 − 900)
    expect(b.protein).toBeCloseTo(42.5); // min(52,5 − 10, 150 − 40)
    expect(b.over).toBe(false);
    const late = slotBudget({ dayTarget: 2000, slotShare: 0.3, eatenDayKcal: 1950, eatenSlotKcal: 0, proteinGoal: 150, eatenDayProtein: 160, eatenSlotProtein: 0 });
    expect(late.kcal).toBe(50);
    expect(late.protein).toBe(0);
    expect(late.over).toBe(true);
  });
});

describe('Bewertung (6.3)', () => {
  it('Portionsfaktor 0,5–2,0 in 0,25-Schritten', () => {
    expect(bestFactor(400, 600)).toBe(1.5);
    expect(bestFactor(400, 100)).toBe(0.5);
    expect(bestFactor(200, 900)).toBe(2);
    expect(bestFactor(400, 520)).toBe(1.25);
  });

  it('kcal-Nähe wiegt am stärksten, ±10 % ohne Abzug', () => {
    const budget = { kcal: 600, protein: 40 };
    const ctx = { recent: false, mealMatch: false };
    expect(scoreSuggestion(640, 40, budget, ctx)).toBeCloseTo(scoreSuggestion(600, 40, budget, ctx));
    expect(scoreSuggestion(900, 40, budget, ctx)).toBeLessThan(scoreSuggestion(600, 10, budget, ctx));
    expect(scoreSuggestion(600, 40, budget, { recent: true, mealMatch: false })).toBeLessThan(scoreSuggestion(600, 40, budget, ctx));
    expect(scoreSuggestion(600, 40, budget, { recent: false, mealMatch: true })).toBeGreaterThan(scoreSuggestion(600, 40, budget, ctx));
  });

  it('Ausschlussliste: Begriffe (ohne Umlaut-Probleme) und Lebensmittel-IDs', () => {
    expect(excludedBy([{ id: 'x', term: 'hahnchen' }], ['Hähnchenbrust, gebraten'], [])).toBeTruthy();
    expect(excludedBy([{ id: 'x', term: 'Pilze' }], ['Hähnchenbrust'], [])).toBeUndefined();
    expect(excludedBy([{ id: 'x', term: 'Gouda', foodId: 'bls:Q510000' }], ['Käsebrot'], ['bls:Q510000'])).toBeTruthy();
  });
});

describe('Vorschläge (6.2)', () => {
  const entry = (label: string, kcal: number, protein: number, refId: string): DiaryEntry => ({
    id: 'e',
    date: '2026-12-10',
    meal: 'lunch',
    type: 'food',
    refId,
    grams: 200,
    label,
    nutrients: { kcal, protein, fat: 0, carbs: 0 },
    createdAt: 0,
  });
  const base: SuggestInput = {
    meal: 'lunch',
    budget: { kcal: 650, protein: 50, over: false },
    recipes: [
      {
        recipe: { id: 'rcp:1', name: 'Hähnchen mit Kartoffeln', tags: ['Mittag'], ingredients: [{ name: 'Hähnchenbrust', foodId: huhn.id, amount: 450, unit: 'g', grams: 450 }] },
        perServing: { kcal: 461, protein: 50, fat: 4, carbs: 51 },
        microsKnown: true,
      },
      {
        recipe: { id: 'rcp:2', name: 'Pilzpfanne', tags: [], ingredients: [{ name: 'Champignons', amount: 300, unit: 'g', grams: 300 }] },
        perServing: { kcal: 300, protein: 12, fat: 15, carbs: 20 },
        microsKnown: true,
      },
    ],
    templates: [],
    frequent: [{ key: 'food:bls:K120000', entry: entry('Kartoffeln', 222, 6, kartoffel.id), count: 4, mealCount: 4, lastAt: 0, score: 4 } as HistoryItem],
    foods: [huhn, quark, kartoffel, gouda],
    recent: new Set(['rcp:2']),
    exclusions: [{ id: 'x', term: 'Champignon' }],
    proteinFocus: true,
  };

  it('skaliert Rezepte, filtert Ausschlüsse und sortiert nach Bewertung', () => {
    const s = suggestMeals(base);
    expect(s[0].key).toBe('recipe:rcp:1');
    expect(s[0].amount).toBe('1,5 Portionen');
    expect(s[0].kcal).toBeCloseTo(691.5);
    expect(s[0].entries[0]).toMatchObject({ type: 'recipe', refId: 'rcp:1', servings: 1.5 });
    expect(s.find((x) => x.key === 'recipe:rcp:2')).toBeUndefined();
    // Proteinquellen nur, wenn proteinreich (Gouda nicht: < 30 % der kcal aus Protein)
    expect(s.some((x) => x.key === 'protein:bls:V418200')).toBe(true);
    expect(s.some((x) => x.key === 'protein:bls:Q510000')).toBe(false);
    const h = s.find((x) => x.key === 'protein:bls:V418200')!;
    expect(h.amount).toBe('140 g'); // 80 % von 50 g Protein bei 29 g/100 g
    expect(s.some((x) => x.kind === 'frequent')).toBe(true);
    expect(s.length).toBeLessThanOrEqual(5);
  });

  it('ohne Protein-Fokus keine Einzel-Lebensmittel', () => {
    expect(suggestMeals({ ...base, proteinFocus: false }).some((x) => x.kind === 'protein')).toBe(false);
  });

  it('leichte Optionen bei vollem Budget (≤ 150 kcal, proteinreich)', () => {
    const l = lightOptions([huhn, quark, gouda, kartoffel], []);
    // sortiert nach Proteinanteil an den kcal (Hähnchen 81 %, Magerquark 72 %)
    expect(l.map((x) => x.label)).toEqual(['Hähnchenbrust, gebraten', 'Speisequark, mager']);
    expect(l.every((x) => x.kcal <= 150)).toBe(true);
  });
});

describe('Kombi auf Knopfdruck', () => {
  it('Einteilung nach Nährwerten', () => {
    expect(foodRole(huhn)).toBe('protein');
    expect(foodRole(kartoffel)).toBe('side');
    expect(foodRole(gurke)).toBe('veg');
    expect(foodRole(gouda)).toBeNull();
    expect(foodRole(saft)).toBeNull();
  });

  it('Proteinquelle + Gemüse + Beilage, passend zum Rest', () => {
    const c = buildCombo([huhn, kartoffel, gurke, reis], { kcal: 650, protein: 50 }, [])!;
    expect(c.entries.map((e) => e.refId)).toEqual([huhn.id, gurke.id, kartoffel.id]);
    // Start 120 g Hähnchen (70 % von 50 g Protein); Kartoffeln erst 400 g, dann auf 500 g;
    // der Rest kommt über das Hähnchen: 170 g, damit das Protein der Kombi ≤ 125 % des Rests bleibt
    expect(c.entries.map((e) => e.grams)).toEqual([170, 150, 500]);
    expect(c.protein).toBeLessThanOrEqual(50 * 1.25);
    expect(Math.abs(c.kcal - 650) / 650).toBeLessThan(0.1);
    const small = buildCombo([huhn, kartoffel, gurke], { kcal: 450, protein: 35 }, [])!;
    expect(small.entries.map((e) => e.grams)).toEqual([80, 150, 400]); // 431 kcal, innerhalb von 10 % → kein Auffüllen
    expect(Math.abs(small.kcal - 450) / 450).toBeLessThan(0.1);
    expect(c.label).toBe('Hähnchenbrust + Gurke + Kartoffeln');
    const other = buildCombo([huhn, kartoffel, gurke, reis], { kcal: 650, protein: 50 }, [], 1)!;
    expect(other.entries.map((e) => e.refId)).toContain(reis.id);
    expect(buildCombo([kartoffel, gurke], { kcal: 650, protein: 50 }, [])).toBeNull();
    expect(buildCombo([huhn, kartoffel, gurke], { kcal: 650, protein: 50 }, [{ id: 'x', term: 'Hähnchen' }])).toBeNull();
  });
});
