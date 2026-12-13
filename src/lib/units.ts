// Mengen in Gramm umrechnen (Rezept-Zutaten): Gramm/kg exakt, Portionen des Lebensmittels,
// sonst die Einheitentabelle (src/data/units.ts).
import { ML_PER_EL, ML_PER_TL, PRISE_TL, UNIT_RULES, US_TBSP_ML, type Unit, type UnitRule } from '../data/units';
import type { Food } from '../db/types';
import { nameHead } from './foodName';

export type GramBasis = 'exact' | 'food' | 'table' | 'estimate';

export interface GramResult {
  grams: number;
  basis: GramBasis;
  /** Quelle der Umrechnung (für Hinweise) */
  note?: string;
}

const PIECE_UNITS: Unit[] = ['Stück', 'Scheibe', 'Zehe', 'Würfel', 'Dose', 'Packung', 'Becher'];

export function findUnitRule(name: string): UnitRule | undefined {
  const n = nameHead(name);
  return UNIT_RULES.find((r) => r.match.test(n));
}

function spoonGrams(rule: UnitRule, unit: 'EL' | 'TL'): number | undefined {
  if (unit === 'EL') return rule.el ?? (rule.tl != null ? rule.tl * 3 : undefined);
  return rule.tl ?? (rule.el != null ? rule.el / 3 : undefined);
}

function densityOf(rule: UnitRule | undefined): number | undefined {
  if (!rule) return undefined;
  if (rule.density != null) return rule.density;
  const el = spoonGrams(rule, 'EL');
  return el != null ? el / US_TBSP_ML : undefined;
}

/** Portion des Lebensmittels mit passender Bezeichnung („Packung“, „Becher 150 g“ …) */
function servingGrams(food: Pick<Food, 'servings'> | undefined, unit: Unit): number | undefined {
  const u = unit.toLowerCase();
  return food?.servings.find((s) => s.label.toLowerCase().startsWith(u))?.grams;
}

/**
 * Gramm für Menge + Einheit. `null`, wenn sich die Einheit für dieses Lebensmittel nicht
 * verlässlich umrechnen lässt – dann gibt man die Gramm selbst ein.
 */
export function gramsFor(amount: number, unit: Unit, food?: Pick<Food, 'name' | 'liquid' | 'servings'>): GramResult | null {
  if (!(amount >= 0)) return null;
  if (unit === 'g') return { grams: amount, basis: 'exact' };
  if (unit === 'kg') return { grams: amount * 1000, basis: 'exact' };
  const rule = food ? findUnitRule(food.name) : undefined;

  if (unit === 'ml' || unit === 'l') {
    const ml = unit === 'l' ? amount * 1000 : amount;
    const d = densityOf(rule);
    if (d != null) return { grams: ml * d, basis: 'table', note: rule!.source };
    if (food?.liquid) return { grams: ml, basis: 'table', note: '1 ml ≈ 1 g' };
    return null;
  }

  if (unit === 'EL' || unit === 'TL') {
    const g = rule ? spoonGrams(rule, unit) : undefined;
    if (g != null) return { grams: amount * g, basis: 'table', note: rule!.source };
    if (food?.liquid) return { grams: amount * (unit === 'EL' ? ML_PER_EL : ML_PER_TL), basis: 'table', note: `1 ${unit} = ${unit === 'EL' ? ML_PER_EL : ML_PER_TL} ml ≈ g` };
    return null;
  }

  if (unit === 'Prise') {
    const tl = rule ? spoonGrams(rule, 'TL') : undefined;
    return { grams: amount * (tl ?? 3) * PRISE_TL, basis: 'estimate', note: 'Prise = 1/16 TL' };
  }

  if (PIECE_UNITS.includes(unit)) {
    const fromFood = servingGrams(food, unit);
    if (fromFood != null) return { grams: amount * fromFood, basis: 'food', note: 'Portion des Lebensmittels' };
    const g = rule?.pieces?.[unit];
    if (g != null) return { grams: amount * g, basis: 'table', note: rule!.source };
  }
  return null;
}

/** Einheiten, die für dieses Lebensmittel ohne Eingabe umrechenbar sind (für die Auswahl zuerst) */
export function convertibleUnits(food: Pick<Food, 'name' | 'liquid' | 'servings'>): Unit[] {
  const all: Unit[] = ['g', 'kg', 'ml', 'l', 'EL', 'TL', 'Prise', ...PIECE_UNITS];
  return all.filter((u) => gramsFor(1, u, food) != null);
}
