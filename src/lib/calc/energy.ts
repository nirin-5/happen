// Energiebedarf (KONZEPT.md 4.1–4.3). Reine Funktionen ohne Seiteneffekte.

export const KCAL_PER_KG = 7700;
export const MIN_DAILY_TARGET = 1200;
export const DEFAULT_DEFICIT = 500;
export const BMR_ACCURACY = 0.1;

export type SexInput = 'male' | 'female';

/** Mifflin-St Jeor: 10 × kg + 6,25 × cm − 5 × Alter + 5 (Männer) bzw. − 161 (Frauen) */
export function bmrMifflin(sex: SexInput, weightKg: number, heightCm: number, age: number): number {
  return 10 * weightKg + 6.25 * heightCm - 5 * age + (sex === 'male' ? 5 : -161);
}

/** Cunningham: 500 + 22 × fettfreie Masse (kg) */
export function bmrCunningham(weightKg: number, bodyFatPct: number): number {
  const leanMass = weightKg * (1 - bodyFatPct / 100);
  return 500 + 22 * leanMass;
}

/** Anzeige als Bereich ±10 % */
export function bmrRange(bmr: number): { low: number; high: number } {
  return { low: bmr * (1 - BMR_ACCURACY), high: bmr * (1 + BMR_ACCURACY) };
}

/** PAL-Stufen nach DGE, ohne Sport */
export const PAL_LEVELS = [
  { level: 1, pal: 1.2, label: 'Kaum Bewegung', description: 'z. B. Homeoffice ohne Wege' },
  { level: 2, pal: 1.4, label: 'Sitzend', description: 'ausschließlich sitzende Tätigkeit (Büro)' },
  { level: 3, pal: 1.6, label: 'Überwiegend sitzend', description: 'etwas Gehen und Stehen' },
  { level: 4, pal: 1.8, label: 'Überwiegend gehend/stehend', description: 'z. B. Verkauf, Pflege, Handwerk' },
  { level: 5, pal: 2.0, label: 'Körperlich schwer', description: 'z. B. Bau, Landwirtschaft' },
] as const;

export type PalLevel = (typeof PAL_LEVELS)[number]['level'];

export function palValue(level: PalLevel): number {
  return PAL_LEVELS.find((p) => p.level === level)?.pal ?? 1.4;
}

/** Grundbedarf = BMR × PAL (ohne Sport) */
export function baseNeed(bmr: number, level: PalLevel): number {
  return bmr * palValue(level);
}

/** Defizit (kcal/Tag) = Tempo (kg/Woche) × 7700 / 7 */
export function deficitFromRate(ratePerWeekKg: number): number {
  return (ratePerWeekKg * KCAL_PER_KG) / 7;
}

/** Tempo (kg/Woche) aus Defizit (kcal/Tag) */
export function rateFromDeficit(deficitKcal: number): number {
  return (deficitKcal * 7) / KCAL_PER_KG;
}

/** Standard-Tempo: 500 kcal/Tag Defizit (S3-Leitlinie Adipositas: 500–600 kcal/Tag) */
export const DEFAULT_RATE = rateFromDeficit(DEFAULT_DEFICIT);

/** Warnung, wenn Tempo > 1 % des Körpergewichts pro Woche */
export function isRateTooFast(ratePerWeekKg: number, weightKg: number): boolean {
  return weightKg > 0 && ratePerWeekKg > weightKg * 0.01 + 1e-9;
}

export interface TargetResult {
  /** angezeigtes Tagesziel (nie unter 1.200 kcal) */
  target: number;
  /** rechnerisches Ziel ohne Untergrenze */
  raw: number;
  /** true, wenn die Untergrenze gegriffen hat → Hinweis „nur unter ärztlicher Begleitung“ */
  floored: boolean;
}

/** Tagesziel = Grundbedarf − Defizit + Sportgutschrift, nie unter 1.200 kcal */
export function dailyTarget(base: number, deficit: number, sportCredit = 0): TargetResult {
  const raw = base - deficit + sportCredit;
  return { target: Math.max(MIN_DAILY_TARGET, raw), raw, floored: raw < MIN_DAILY_TARGET };
}

/** Wochen bis zum Zielgewicht beim aktuellen Tempo (grob, jede Woche neu berechnet) */
export function weeksToGoal(currentKg: number, goalKg: number, ratePerWeekKg: number): number | null {
  if (ratePerWeekKg <= 0 || currentKg <= goalKg) return null;
  return Math.ceil((currentKg - goalKg) / ratePerWeekKg);
}
