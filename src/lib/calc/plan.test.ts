import { describe, expect, it } from 'vitest';
import { computeDayPlan, slotRemaining, type PlanProfile, type PlanSettings } from './plan';
import { DEFAULT_RATE } from './energy';

const profile: PlanProfile = {
  sex: 'male',
  birthDate: '1991-06-01',
  heightCm: 180,
  goalWeightKg: 75,
  palLevel: 2,
  ratePerWeekKg: DEFAULT_RATE,
  bmrFormula: 'mifflin',
};
const settings: PlanSettings = {
  creditShare: 0.5,
  mealSplit: { breakfast: 25, lunch: 35, dinner: 30, snack: 10 },
  proteinPerKg: 1.8,
  proteinBasis: 'current',
  fatPct: 30,
  fiberG: 30,
  adaptiveEnabled: true,
  acceptedTdee: null,
};

describe('Tagesplan', () => {
  it('klassisch: Grundbedarf − 500 + 50 % Sport', () => {
    // Alter 35 am 01.01.2027 → BMR 10·80 + 6,25·180 − 5·35 + 5 = 1755; × 1,4 = 2457
    const p = computeDayPlan({ profile, settings, weightKg: 80, date: '2027-01-01', sportNetToday: 729 });
    expect(p.age).toBe(35);
    expect(p.bmr).toBe(1755);
    expect(p.baseNeed).toBeCloseTo(2457, 6);
    expect(p.deficit).toBeCloseTo(500, 6);
    expect(p.sportCredit).toBeCloseTo(364.5, 6);
    expect(p.target).toBeCloseTo(2457 - 500 + 364.5, 6);
    expect(p.macros.protein).toBe(144);
    expect(p.slotTargets.lunch).toBeCloseTo(p.target * 0.35, 6);
  });
  it('lernender Modus: Gutschrift nur für Abweichung vom 28-Tage-Schnitt', () => {
    const s = { ...settings, acceptedTdee: 2600 };
    const training = computeDayPlan({ profile, settings: s, weightKg: 80, date: '2027-01-01', sportNetToday: 700, avgSportNet28: 200 });
    expect(training.adaptive).toBe(true);
    expect(training.sportCredit).toBe(250);
    expect(training.target).toBeCloseTo(2600 - 500 + 250, 6);
    const rest = computeDayPlan({ profile, settings: s, weightKg: 80, date: '2027-01-01', sportNetToday: 0, avgSportNet28: 200 });
    expect(rest.sportCredit).toBe(-100);
  });
  it('Protein auf Zielgewicht beziehen', () => {
    const p = computeDayPlan({ profile, settings: { ...settings, proteinBasis: 'goal' }, weightKg: 100, date: '2027-01-01' });
    expect(p.macros.protein).toBe(135);
  });
  it('Untergrenze 1.200 kcal', () => {
    const small: PlanProfile = { ...profile, sex: 'female', heightCm: 150, palLevel: 1, ratePerWeekKg: 1 };
    const p = computeDayPlan({ profile: small, settings, weightKg: 50, date: '2027-01-01' });
    expect(p.target).toBe(1200);
    expect(p.floored).toBe(true);
    expect(p.rateTooFast).toBe(true);
  });
  it('Slot-Rest', () => {
    expect(slotRemaining(700, 200, 2000, 1800)).toBe(200);
    expect(slotRemaining(700, 200, 2000, 600)).toBe(500);
  });
});
