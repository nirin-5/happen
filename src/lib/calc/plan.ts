// Tagesplan: führt Profil, Einstellungen, Gewicht und Sport zu Ziel und Makroziele zusammen.
import { ageOn, type ISODate } from '../date';
import type { MealId } from '../meals';
import {
  baseNeed,
  bmrCunningham,
  bmrMifflin,
  bmrRange,
  dailyTarget,
  deficitFromRate,
  isRateTooFast,
  type PalLevel,
} from './energy';
import { macroGoals, type MacroGoals } from './nutrients';

export interface PlanProfile {
  sex: 'male' | 'female';
  birthDate: ISODate;
  heightCm: number;
  goalWeightKg: number;
  palLevel: PalLevel;
  ratePerWeekKg: number;
  bmrFormula: 'mifflin' | 'cunningham';
  bodyFatPct?: number;
}

export interface PlanSettings {
  creditShare: number;
  mealSplit: Record<MealId, number>;
  proteinPerKg: number;
  proteinBasis: 'current' | 'goal';
  fatPct: number;
  fiberG: number;
  adaptiveEnabled: boolean;
  acceptedTdee: number | null;
}

export interface DayPlanInput {
  profile: PlanProfile;
  settings: PlanSettings;
  weightKg: number;
  date: ISODate;
  /** Sport netto heute (kcal über Ruheumsatz) */
  sportNetToday?: number;
  /** Ø Sport netto pro Tag der letzten 28 Tage (nur lernender Modus) */
  avgSportNet28?: number;
}

export interface DayPlan {
  age: number;
  bmr: number;
  bmrLow: number;
  bmrHigh: number;
  baseNeed: number;
  /** Verbrauch, von dem das Defizit abgezogen wird (Grundbedarf oder gelernter TDEE) */
  expenditure: number;
  adaptive: boolean;
  deficit: number;
  sportCredit: number;
  target: number;
  rawTarget: number;
  floored: boolean;
  rateTooFast: boolean;
  macros: MacroGoals;
  slotTargets: Record<MealId, number>;
}

export function computeBmr(p: PlanProfile, weightKg: number, age: number): number {
  if (p.bmrFormula === 'cunningham' && p.bodyFatPct != null && p.bodyFatPct > 0) {
    return bmrCunningham(weightKg, p.bodyFatPct);
  }
  return bmrMifflin(p.sex, weightKg, p.heightCm, age);
}

export function computeDayPlan({
  profile,
  settings,
  weightKg,
  date,
  sportNetToday = 0,
  avgSportNet28 = 0,
}: DayPlanInput): DayPlan {
  const age = ageOn(profile.birthDate, date);
  const bmr = computeBmr(profile, weightKg, age);
  const { low, high } = bmrRange(bmr);
  const base = baseNeed(bmr, profile.palLevel);
  const deficit = deficitFromRate(profile.ratePerWeekKg);
  const adaptive = settings.adaptiveEnabled && settings.acceptedTdee != null;

  // Klassisch: Grundbedarf − Defizit + Anteil × Sport netto.
  // Lernend (4.6): TDEE enthält das übliche Training → nur die Abweichung vom 28-Tage-Schnitt zählt.
  const expenditure = adaptive ? (settings.acceptedTdee as number) : base;
  const sportCredit = adaptive
    ? settings.creditShare * (sportNetToday - avgSportNet28)
    : settings.creditShare * Math.max(0, sportNetToday);
  const t = dailyTarget(expenditure, deficit, sportCredit);

  const proteinWeight = settings.proteinBasis === 'goal' ? profile.goalWeightKg : weightKg;
  const macros = macroGoals({
    targetKcal: t.target,
    weightKg: proteinWeight,
    proteinPerKg: settings.proteinPerKg,
    fatPct: settings.fatPct,
    fiberG: settings.fiberG,
  });

  const splitSum = Object.values(settings.mealSplit).reduce((a, b) => a + b, 0) || 100;
  const slotTargets = Object.fromEntries(
    (Object.keys(settings.mealSplit) as MealId[]).map((m) => [m, (t.target * settings.mealSplit[m]) / splitSum]),
  ) as Record<MealId, number>;

  return {
    age,
    bmr,
    bmrLow: low,
    bmrHigh: high,
    baseNeed: base,
    expenditure,
    adaptive,
    deficit,
    sportCredit,
    target: t.target,
    rawTarget: t.raw,
    floored: t.floored,
    rateTooFast: isRateTooFast(profile.ratePerWeekKg, weightKg),
    macros,
    slotTargets,
  };
}

/** Slot-Rest (6.1): min(Slot-Ziel − im Slot gegessen, Tagesziel − am Tag gegessen) */
export function slotRemaining(slotTarget: number, eatenInSlot: number, dayTarget: number, eatenToday: number): number {
  return Math.min(slotTarget - eatenInSlot, dayTarget - eatenToday);
}
