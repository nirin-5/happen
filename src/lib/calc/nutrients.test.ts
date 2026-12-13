import { describe, expect, it } from 'vitest';
import { kcalFromMacros, macroGoals, scaleNutrients, sumNutrients } from './nutrients';

describe('Nährwerte skalieren und summieren', () => {
  const haferflocken = { kcal: 370, protein: 13.5, fat: 7, carbs: 58.7, fiber: 10, micros: { iron: 4.2 } };
  it('pro 100 g → Menge', () => {
    const n = scaleNutrients(haferflocken, 50);
    expect(n.kcal).toBe(185);
    expect(n.protein).toBeCloseTo(6.75, 6);
    expect(n.fiber).toBe(5);
    expect(n.micros?.iron).toBeCloseTo(2.1, 6);
  });
  it('fehlende optionale Werte bleiben undefined', () => {
    expect(scaleNutrients({ kcal: 100, protein: 1, fat: 1, carbs: 1 }, 200).fiber).toBeUndefined();
  });
  it('Summe', () => {
    const s = sumNutrients([
      { kcal: 100, protein: 10, fat: 1, carbs: 5 },
      { kcal: 250, protein: 5, fat: 10, carbs: 30, fiber: 4, micros: { iron: 1 } },
    ]);
    expect(s.kcal).toBe(350);
    expect(s.protein).toBe(15);
    expect(s.fiber).toBe(4);
    expect(s.micros?.iron).toBe(1);
  });
});

describe('Makroziele (4.7)', () => {
  it('Protein 1,8 g/kg, Fett 30 %, KH Rest, Ballaststoffe 30 g', () => {
    const g = macroGoals({ targetKcal: 2000, weightKg: 80, proteinPerKg: 1.8, fatPct: 30, fiberG: 30 });
    expect(g.protein).toBe(144);
    expect(g.fat).toBeCloseTo(66.667, 2);
    expect(g.carbs).toBeCloseTo((2000 - 576 - 600) / 4, 6);
    expect(g.fiber).toBe(30);
  });
  it('Kohlenhydrate nie negativ', () => {
    expect(macroGoals({ targetKcal: 1200, weightKg: 150, proteinPerKg: 2, fatPct: 40, fiberG: 30 }).carbs).toBe(0);
  });
  it('kcal aus Makros', () => {
    expect(kcalFromMacros(10, 10, 10)).toBe(170);
  });
});
