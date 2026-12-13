// Nährwert-Rechnungen: Skalieren, Summieren, Makroziele (4.7).
import type { MicroKey, Micros, Nutrients } from '../../db/types';

export const EMPTY_NUTRIENTS: Nutrients = { kcal: 0, protein: 0, fat: 0, carbs: 0, fiber: 0 };

const OPTIONAL_KEYS = ['fiber', 'sugar', 'satFat', 'salt'] as const;

/** Nährwerte pro 100 g auf eine Menge in Gramm umrechnen */
export function scaleNutrients(per100g: Nutrients, grams: number): Nutrients {
  return multiplyNutrients(per100g, grams / 100);
}

export function multiplyNutrients(n: Nutrients, factor: number): Nutrients {
  const out: Nutrients = {
    kcal: n.kcal * factor,
    protein: n.protein * factor,
    fat: n.fat * factor,
    carbs: n.carbs * factor,
  };
  for (const k of OPTIONAL_KEYS) if (n[k] != null) out[k] = (n[k] as number) * factor;
  if (n.micros) {
    const m: Micros = {};
    for (const [k, v] of Object.entries(n.micros)) if (v != null) m[k as MicroKey] = v * factor;
    out.micros = m;
  }
  return out;
}

/** Summe mehrerer Nährwert-Objekte. Fehlende optionale Werte zählen als 0. */
export function sumNutrients(list: Nutrients[]): Nutrients {
  const out: Nutrients = { kcal: 0, protein: 0, fat: 0, carbs: 0, fiber: 0, sugar: 0, satFat: 0, salt: 0, micros: {} };
  for (const n of list) {
    out.kcal += n.kcal;
    out.protein += n.protein;
    out.fat += n.fat;
    out.carbs += n.carbs;
    for (const k of OPTIONAL_KEYS) out[k] = (out[k] ?? 0) + (n[k] ?? 0);
    if (n.micros) {
      for (const [k, v] of Object.entries(n.micros)) {
        if (v == null) continue;
        const key = k as MicroKey;
        out.micros![key] = (out.micros![key] ?? 0) + v;
      }
    }
  }
  return out;
}

export interface MacroGoals {
  protein: number;
  fat: number;
  carbs: number;
  fiber: number;
}

export interface MacroGoalInput {
  targetKcal: number;
  weightKg: number;
  proteinPerKg: number;
  fatPct: number;
  fiberG: number;
}

/** Makroziele: Protein g/kg, Fett % der kcal, Kohlenhydrate = Rest, Ballaststoffe fest */
export function macroGoals({ targetKcal, weightKg, proteinPerKg, fatPct, fiberG }: MacroGoalInput): MacroGoals {
  const protein = weightKg * proteinPerKg;
  const fat = (targetKcal * fatPct) / 100 / 9;
  const carbs = Math.max(0, (targetKcal - protein * 4 - fat * 9) / 4);
  return { protein, fat, carbs, fiber: fiberG };
}

/** Kalorien aus Makros (für Quick-Add-Plausibilität) */
export function kcalFromMacros(protein: number, fat: number, carbs: number): number {
  return protein * 4 + fat * 9 + carbs * 4;
}

export function roundNutrients(n: Nutrients, digits = 1): Nutrients {
  const f = 10 ** digits;
  const r = (v: number) => Math.round(v * f) / f;
  const out = multiplyNutrients(n, 1);
  out.kcal = Math.round(out.kcal);
  out.protein = r(out.protein);
  out.fat = r(out.fat);
  out.carbs = r(out.carbs);
  for (const k of OPTIONAL_KEYS) if (out[k] != null) out[k] = r(out[k] as number);
  if (out.micros) for (const k of Object.keys(out.micros) as MicroKey[]) out.micros[k] = Math.round(out.micros[k]! * 1000) / 1000;
  return out;
}
