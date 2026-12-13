import { describe, expect, it } from 'vitest';
import { bucketize, buildDayStats, macroShare, rangeDates, roundShares, weekLog, weightLookup, type DayStat } from './progress';

const profile = {
  sex: 'male' as const,
  birthDate: '1986-01-01',
  heightCm: 180,
  weightKg: 82,
  goalWeightKg: 76,
  palLevel: 2 as const,
  ratePerWeekKg: 0.45,
  bmrFormula: 'mifflin' as const,
};
const settings = {
  creditShare: 0.5,
  mealSplit: { breakfast: 25, lunch: 35, dinner: 30, snack: 10 },
  proteinPerKg: 1.8,
  proteinBasis: 'current' as const,
  fatPct: 30,
  fiberG: 30,
  adaptiveEnabled: true,
  acceptedTdee: null,
};
const n = (kcal: number, protein = 0) => ({ kcal, protein, fat: 0, carbs: 0 });

describe('Fortschritt', () => {
  it('berechnet Zeiträume einschließlich heute', () => {
    expect(rangeDates('1w', '2026-12-13')).toEqual({ start: '2026-12-07', end: '2026-12-13' });
    expect(rangeDates('1m', '2026-12-13').start).toBe('2026-11-14');
  });

  it('nimmt das Gewicht des Tages, sonst den ersten Wert, sonst das Profil', () => {
    const w = weightLookup([{ date: '2026-12-05', kg: 81 }, { date: '2026-12-01', kg: 82 }], 90);
    expect(w('2026-11-20')).toBe(82);
    expect(w('2026-12-03')).toBe(82);
    expect(w('2026-12-09')).toBe(81);
    expect(weightLookup([], 90)('2026-12-01')).toBe(90);
  });

  it('summiert Einträge je Tag und erhöht das Ziel an Sporttagen', () => {
    const stats = buildDayStats({
      start: '2026-12-10',
      end: '2026-12-12',
      entries: [
        { date: '2026-12-10', nutrients: n(500, 30) },
        { date: '2026-12-10', nutrients: n(700, 20) },
        { date: '2026-12-12', nutrients: n(1800, 100) },
      ],
      activities: [{ date: '2026-12-12', kcalNet: 600 }],
      weights: [],
      profile,
      settings,
    });
    expect(stats.map((s) => s.logged)).toEqual([true, false, true]);
    expect(stats[0]).toMatchObject({ kcal: 1200, protein: 50 });
    expect(stats[2].target - stats[1].target).toBeCloseTo(300, 0);
  });

  it('mittelt Wochen nur über protokollierte Tage', () => {
    const day = (date: string, logged: boolean, kcal: number): DayStat => ({
      date,
      logged,
      kcal,
      protein: kcal / 20,
      fat: 0,
      carbs: 0,
      fiber: 0,
      target: 2000,
      proteinGoal: 150,
    });
    const b = bucketize(
      [day('2026-12-07', true, 1800), day('2026-12-08', false, 0), day('2026-12-09', true, 2200), day('2026-12-14', false, 0)],
      'week',
    );
    expect(b).toHaveLength(2);
    expect(b[0]).toMatchObject({ start: '2026-12-07', loggedDays: 2, kcal: 2000, target: 2000 });
    expect(b[1]).toMatchObject({ start: '2026-12-14', loggedDays: 0, kcal: null });
  });

  it('rechnet die Makroverteilung über kcal (4/9/4)', () => {
    const s = macroShare([
      { date: '2026-12-01', logged: true, kcal: 0, protein: 100, fat: 100 / 9 * 4, carbs: 100, fiber: 20, target: 0, proteinGoal: 0 },
      { date: '2026-12-02', logged: false, kcal: 0, protein: 0, fat: 0, carbs: 0, fiber: 0, target: 0, proteinGoal: 0 },
    ])!;
    expect(s.days).toBe(1);
    expect(s.share.protein).toBeCloseTo(1 / 3, 6);
    expect(s.share.fat).toBeCloseTo(1 / 3, 6);
    expect(macroShare([])).toBeNull();
  });

  it('rundet Anteile auf genau 100 %', () => {
    expect(roundShares([1 / 3, 1 / 3, 1 / 3])).toEqual([34, 33, 33]);
    expect(roundShares([0.285, 0.31, 0.405]).reduce((a, b) => a + b)).toBe(100);
  });

  it('zeigt die Logtreue der laufenden Woche ohne Zukunft', () => {
    const w = weekLog(new Set(['2026-12-07', '2026-12-09']), '2026-12-10');
    expect(w.map((d) => d.logged)).toEqual([true, false, true, false, null, null, null]);
  });
});
