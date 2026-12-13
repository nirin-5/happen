// Essensvorschläge ohne KI (6.1–6.3): Restbudget je Mahlzeit, Kandidaten, Bewertung.
// Alles reine Funktionen; die Daten liefert src/db/suggest.ts.
import type { DiaryEntry, Exclusion, Food, MealTemplate, Nutrients, Recipe } from '../../db/types';
import type { MealId } from '../meals';
import type { HistoryItem } from '../history';
import { normalize } from '../search';
import { multiplyNutrients, scaleNutrients } from './nutrients';

// ---------- 6.1 Restbudget ----------

export interface Budget {
  kcal: number;
  protein: number;
  /** Mahlzeit oder Tag schon ausgeschöpft → Hinweis statt Vorschläge, höchstens leichte Optionen */
  over: boolean;
}

export function slotBudget(p: {
  dayTarget: number;
  slotShare: number;
  eatenDayKcal: number;
  eatenSlotKcal: number;
  proteinGoal: number;
  eatenDayProtein: number;
  eatenSlotProtein: number;
}): Budget {
  const kcal = Math.min(p.dayTarget * p.slotShare - p.eatenSlotKcal, p.dayTarget - p.eatenDayKcal);
  const protein = Math.max(0, Math.min(p.proteinGoal * p.slotShare - p.eatenSlotProtein, p.proteinGoal - p.eatenDayProtein));
  return { kcal: Math.max(0, kcal), protein, over: kcal < MIN_BUDGET };
}

/** Unter diesem Rest lohnen sich keine Mahlzeiten-Vorschläge mehr */
export const MIN_BUDGET = 80;

// ---------- Kandidaten ----------

export type SuggestionKind = 'recipe' | 'template' | 'frequent' | 'protein' | 'combo' | 'light';

/** Tagebuch-Eintrag ohne Datum und Mahlzeit (die kommen beim Eintragen dazu) */
export type EntryDraft = Omit<DiaryEntry, 'id' | 'createdAt' | 'date' | 'meal'>;

export interface Suggestion {
  key: string;
  kind: SuggestionKind;
  label: string;
  /** z. B. „1,5 Portionen“, „150 g“, „Vorlage · 3 Teile“ */
  amount: string;
  kcal: number;
  protein: number;
  score: number;
  entries: EntryDraft[];
}

/** Portionsfaktoren 0,5–2,0 in 0,25-Schritten (6.2) */
export const FACTORS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];

export function bestFactor(kcalPerUnit: number, targetKcal: number): number {
  if (kcalPerUnit <= 0) return 1;
  return FACTORS.reduce((best, f) => (Math.abs(kcalPerUnit * f - targetKcal) < Math.abs(kcalPerUnit * best - targetKcal) ? f : best), 1);
}

// ---------- 6.3 Ausschlussliste ----------

export function excludedBy(exclusions: Exclusion[], names: string[], foodIds: (string | undefined)[]): Exclusion | undefined {
  const normNames = names.map(normalize);
  return exclusions.find((x) => {
    if (x.foodId && foodIds.includes(x.foodId)) return true;
    const t = normalize(x.term);
    return t.length > 0 && normNames.some((n) => n.includes(t));
  });
}

// ---------- 6.3 Bewertung ----------

export interface ScoreContext {
  recent: boolean;
  mealMatch: boolean;
}

/**
 * kcal-Nähe zum Rest (±10 % ohne Abzug) wiegt am stärksten, dann Protein-Nähe,
 * Passung zur Mahlzeit und Abwechslung (Abzug, wenn in den letzten 3 Tagen gegessen).
 */
export function scoreSuggestion(kcal: number, protein: number, budget: Pick<Budget, 'kcal' | 'protein'>, ctx: ScoreContext): number {
  const dev = Math.abs(kcal - budget.kcal) / Math.max(budget.kcal, 1);
  const kcalScore = dev <= 0.1 ? 1 : Math.max(0, 1 - (dev - 0.1) * 2.5);
  let proteinScore = 1;
  if (budget.protein > 1) {
    const r = protein / budget.protein;
    proteinScore = r >= 1 ? Math.max(0, 1 - (r - 1) * 0.5) : r;
  }
  return 0.55 * kcalScore + 0.25 * proteinScore + 0.1 * (ctx.mealMatch ? 1 : 0) + 0.1 * (ctx.recent ? 0 : 1);
}

// ---------- Kandidaten erzeugen (6.2) ----------

export interface RecipeCandidate {
  recipe: Pick<Recipe, 'id' | 'name' | 'tags' | 'ingredients'>;
  perServing: Nutrients;
  microsKnown: boolean;
}

export interface SuggestInput {
  meal: MealId;
  budget: Budget;
  recipes: RecipeCandidate[];
  templates: MealTemplate[];
  /** Häufig in dieser Mahlzeit gegessen (rankFrequent) */
  frequent: HistoryItem[];
  /** Kandidaten für Einzel-Lebensmittel (eigene, häufige und kuratierte BLS-Einträge) */
  foods: Food[];
  /** refIds bzw. Namen, die in den letzten 3 Tagen gegessen wurden */
  recent: Set<string>;
  exclusions: Exclusion[];
  /** Protein-Lücke dominiert (6.2 Punkt 3) */
  proteinFocus: boolean;
}

export const MEAL_TAG: Record<MealId, string> = { breakfast: 'Frühstück', lunch: 'Mittag', dinner: 'Abend', snack: 'Snack' };

const fmtFactor = (f: number) => String(f).replace('.', ',');
const round5 = (g: number) => Math.round(g / 5) * 5;

export function proteinShare(n: Pick<Nutrients, 'kcal' | 'protein'>): number {
  return n.kcal > 0 ? (n.protein * 4) / n.kcal : 0;
}

/** proteinreich: mind. 8 g/100 g und mind. 30 % der kcal aus Protein */
export function isProteinFood(f: Food): boolean {
  return f.per100g.protein >= 8 && proteinShare(f.per100g) >= 0.3;
}

function foodDraft(f: Food, grams: number): EntryDraft {
  return {
    type: 'food',
    refId: f.id,
    grams,
    label: f.name,
    brand: f.brand,
    nutrients: scaleNutrients(f.per100g, grams),
    microsKnown: !!f.hasMicros,
  };
}

function unit(f: Food): string {
  return f.liquid ? 'ml' : 'g';
}

/** Menge für ein proteinreiches Lebensmittel: Protein-Lücke zu ~80 % füllen, kcal-Rest nicht überschreiten */
export function proteinPortion(f: Food, budget: Pick<Budget, 'kcal' | 'protein'>, maxGrams = 300): number | null {
  const byProtein = (budget.protein * 0.8) / (f.per100g.protein / 100);
  const byKcal = f.per100g.kcal > 0 ? (budget.kcal * 0.9) / (f.per100g.kcal / 100) : maxGrams;
  const g = round5(Math.min(byProtein, byKcal, maxGrams));
  return g >= 30 ? g : null;
}

export function suggestMeals(input: SuggestInput, limit = 5): Suggestion[] {
  const { budget, meal, exclusions, recent } = input;
  const out: Suggestion[] = [];
  const seen = new Set<string>();
  const push = (s: Omit<Suggestion, 'score'>, ctx: ScoreContext) => {
    if (seen.has(s.key) || s.kcal <= 0) return;
    seen.add(s.key);
    out.push({ ...s, score: scoreSuggestion(s.kcal, s.protein, budget, ctx) });
  };

  // 1. eigene Rezepte, Portionsfaktor passend zum Rest
  for (const r of input.recipes) {
    const names = [r.recipe.name, ...r.recipe.ingredients.map((i) => i.name)];
    if (excludedBy(exclusions, names, r.recipe.ingredients.map((i) => i.foodId))) continue;
    if (r.perServing.kcal <= 0) continue;
    const f = bestFactor(r.perServing.kcal, budget.kcal);
    const n = multiplyNutrients(r.perServing, f);
    push(
      {
        key: `recipe:${r.recipe.id}`,
        kind: 'recipe',
        label: r.recipe.name,
        amount: `${fmtFactor(f)} ${f === 1 ? 'Portion' : 'Portionen'}`,
        kcal: n.kcal,
        protein: n.protein,
        entries: [{ type: 'recipe', refId: r.recipe.id, servings: f, label: r.recipe.name, nutrients: n, microsKnown: r.microsKnown }],
      },
      { recent: recent.has(r.recipe.id), mealMatch: r.recipe.tags.includes(MEAL_TAG[meal]) },
    );
  }

  // 1b. gespeicherte Mahlzeiten (Vorlagen), alle Teile mit demselben Faktor
  for (const t of input.templates) {
    if (!t.items.length) continue;
    if (excludedBy(exclusions, [t.name, ...t.items.map((i) => i.label)], t.items.map((i) => i.refId))) continue;
    const kcal = t.items.reduce((s, i) => s + i.nutrients.kcal, 0);
    const f = bestFactor(kcal, budget.kcal);
    const entries: EntryDraft[] = t.items.map((i) => ({
      type: i.type,
      refId: i.refId,
      grams: i.grams != null ? Math.round(i.grams * f) : undefined,
      servings: i.servings != null ? i.servings * f : undefined,
      servingLabel: i.servingLabel,
      label: i.label,
      brand: i.brand,
      nutrients: multiplyNutrients(i.nutrients, f),
      microsKnown: i.microsKnown,
    }));
    push(
      {
        key: `template:${t.id}`,
        kind: 'template',
        label: t.name,
        amount: `${f === 1 ? '' : `${fmtFactor(f)} × · `}${t.items.length === 1 ? '1 Teil' : `${t.items.length} Teile`}`,
        kcal: kcal * f,
        protein: entries.reduce((s, e) => s + e.nutrients.protein, 0),
        entries,
      },
      { recent: t.items.some((i) => i.refId && recent.has(i.refId)), mealMatch: t.meal === meal },
    );
  }

  // 2. häufig Gegessenes in dieser Mahlzeit, in der üblichen Menge
  for (const h of input.frequent) {
    const e = h.entry;
    if (h.mealCount < 2) continue;
    if (excludedBy(exclusions, [e.label], [e.refId])) continue;
    push(
      {
        key: h.key,
        kind: 'frequent',
        label: e.label,
        amount: frequentAmount(e),
        kcal: e.nutrients.kcal,
        protein: e.nutrients.protein,
        entries: [draftFromEntry(e)],
      },
      { recent: recent.has(e.refId ?? e.label), mealMatch: true },
    );
  }

  // 3. einzelne proteinreiche Lebensmittel, wenn die Protein-Lücke dominiert
  if (input.proteinFocus) {
    for (const f of input.foods) {
      if (!isProteinFood(f) || excludedBy(exclusions, [f.name], [f.id])) continue;
      const g = proteinPortion(f, budget);
      if (g == null) continue;
      const d = foodDraft(f, g);
      push(
        { key: `protein:${f.id}`, kind: 'protein', label: f.name, amount: `${g} ${unit(f)}`, kcal: d.nutrients.kcal, protein: d.nutrients.protein, entries: [d] },
        { recent: recent.has(f.id), mealMatch: false },
      );
    }
  }

  return out.sort((a, b) => b.score - a.score).slice(0, limit);
}

/** Tag oder Mahlzeit schon voll: leichte, proteinreiche Optionen (≤ 150 kcal) */
export function lightOptions(foods: Food[], exclusions: Exclusion[], limit = 3): Suggestion[] {
  return foods
    .filter((f) => isProteinFood(f) && f.per100g.kcal > 0 && !excludedBy(exclusions, [f.name], [f.id]))
    .map((f) => {
      const g = Math.max(50, Math.min(250, round5((120 / f.per100g.kcal) * 100)));
      const d = foodDraft(f, g);
      return {
        key: `light:${f.id}`,
        kind: 'light' as const,
        label: f.name,
        amount: `${g} ${unit(f)}`,
        kcal: d.nutrients.kcal,
        protein: d.nutrients.protein,
        score: proteinShare(f.per100g),
        entries: [d],
      };
    })
    .filter((s) => s.kcal <= 150)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

function frequentAmount(e: DiaryEntry): string {
  if (e.type === 'recipe') return `${fmtFactor(e.servings ?? 1)} ${e.servings === 1 ? 'Portion' : 'Portionen'}`;
  if (e.type === 'quick') return 'Schnelleintrag';
  if (e.servingLabel && e.servings) return `${fmtFactor(e.servings)} ${e.servingLabel}`;
  return `${Math.round(e.grams ?? 0)} g`;
}

function draftFromEntry(e: DiaryEntry): EntryDraft {
  const { id: _id, createdAt: _c, date: _d, meal: _m, ...rest } = e;
  return rest;
}

// ---------- 6.2 Punkt 4: Kombi auf Knopfdruck ----------

export type FoodRole = 'protein' | 'side' | 'veg';

/** Grobe Einteilung nach Nährwerten: Proteinquelle, sättigende Beilage, Gemüse/Obst */
export function foodRole(f: Food): FoodRole | null {
  const n = f.per100g;
  if (f.liquid) return null;
  if (isProteinFood(f)) return 'protein';
  const carbShare = n.kcal > 0 ? (n.carbs * 4) / n.kcal : 0;
  if (n.kcal <= 70 && n.kcal > 0) return 'veg';
  if (carbShare >= 0.55 && n.kcal >= 60) return 'side';
  return null;
}

/**
 * Greedy: Proteinquelle (~70 % der Protein-Lücke) + Gemüse/Obst (150 g) + Beilage für die restlichen kcal (bis 400 g);
 * fehlt danach noch Energie, wächst erst die Beilage (bis 500 g), dann die Proteinquelle (Protein ≤ 125 % des Rests).
 * `variant` wählt jeweils das n-te passende Lebensmittel (für „Andere Kombi“).
 */
export function buildCombo(foods: Food[], budget: Pick<Budget, 'kcal' | 'protein'>, exclusions: Exclusion[], variant = 0): Suggestion | null {
  const ok = foods.filter((f) => !excludedBy(exclusions, [f.name], [f.id]));
  const pick = (role: FoodRole) => {
    const list = ok.filter((f) => foodRole(f) === role);
    return list.length ? list[variant % list.length] : undefined;
  };
  const p = pick('protein');
  if (!p) return null;
  const parts: { food: Food; grams: number }[] = [];
  const pg = Math.max(50, Math.min(250, Math.round((budget.protein * 0.7) / (p.per100g.protein / 100) / 10) * 10));
  parts.push({ food: p, grams: pg });
  let kcal = (p.per100g.kcal * pg) / 100;
  const v = pick('veg');
  if (v && kcal + (v.per100g.kcal * 150) / 100 < budget.kcal) {
    parts.push({ food: v, grams: 150 });
    kcal += (v.per100g.kcal * 150) / 100;
  }
  const s = pick('side');
  const rest = budget.kcal - kcal;
  if (s && rest >= 60) {
    const sg = Math.max(30, Math.min(400, Math.round(rest / (s.per100g.kcal / 100) / 10) * 10));
    parts.push({ food: s, grams: sg });
  }
  if (parts.length < 2) return null;
  // Fehlen noch > 10 % der kcal: erst die Beilage bis 500 g, dann die Proteinquelle
  // (höchstens 250 g und höchstens 125 % des Protein-Rests), damit kcal und Protein passen
  const kcalOf = () => parts.reduce((a, x) => a + (x.food.per100g.kcal * x.grams) / 100, 0);
  const side = s ? parts.find((x) => x.food === s) : undefined;
  if (side && budget.kcal - kcalOf() > budget.kcal * 0.1) {
    const add = (budget.kcal - kcalOf()) / (side.food.per100g.kcal / 100);
    side.grams = Math.min(500, Math.round((side.grams + add) / 10) * 10);
  }
  if (budget.kcal - kcalOf() > budget.kcal * 0.1) {
    const otherProtein = parts.slice(1).reduce((a, x) => a + (x.food.per100g.protein * x.grams) / 100, 0);
    const maxP = Math.min(250, (budget.protein * 1.25 - otherProtein) / (p.per100g.protein / 100));
    const extra = (budget.kcal - kcalOf()) / (p.per100g.kcal / 100);
    parts[0].grams = Math.max(pg, Math.floor(Math.min(maxP, pg + extra) / 10) * 10);
  }
  const entries = parts.map((x) => foodDraft(x.food, x.grams));
  const total = entries.reduce((a, e) => a + e.nutrients.kcal, 0);
  const protein = entries.reduce((a, e) => a + e.nutrients.protein, 0);
  return {
    key: `combo:${parts.map((x) => x.food.id).join('+')}`,
    kind: 'combo',
    label: parts.map((x) => shortName(x.food.name)).join(' + '),
    amount: parts.map((x) => `${x.grams} ${unit(x.food)}`).join(' · '),
    kcal: total,
    protein,
    score: scoreSuggestion(total, protein, budget, { recent: false, mealMatch: false }),
    entries,
  };
}

/** „Hähnchenbrust, gebraten“ → „Hähnchenbrust“ */
export function shortName(name: string): string {
  return name.split(',')[0].trim();
}
