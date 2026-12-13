import { describe, expect, it } from 'vitest';
import {
  baseNeed,
  bmrCunningham,
  bmrMifflin,
  bmrRange,
  dailyTarget,
  DEFAULT_RATE,
  deficitFromRate,
  isRateTooFast,
  palValue,
  rateFromDeficit,
  weeksToGoal,
} from './energy';

describe('Grundumsatz (4.1)', () => {
  it('Mifflin-St Jeor Männer und Frauen', () => {
    // 80 kg, 180 cm, 35 Jahre: 800 + 1125 − 175 + 5 = 1755
    expect(bmrMifflin('male', 80, 180, 35)).toBe(1755);
    // 65 kg, 168 cm, 30 Jahre: 650 + 1050 − 150 − 161 = 1389
    expect(bmrMifflin('female', 65, 168, 30)).toBe(1389);
  });
  it('Bereich ±10 %', () => {
    const r = bmrRange(1780);
    expect(r.low).toBeCloseTo(1602, 6);
    expect(r.high).toBeCloseTo(1958, 6);
  });
  it('Cunningham mit fettfreier Masse', () => {
    // 80 kg, 20 % Körperfett → 64 kg FFM → 500 + 1408 = 1908
    expect(bmrCunningham(80, 20)).toBeCloseTo(1908, 6);
  });
});

describe('Grundbedarf (4.2)', () => {
  it('PAL-Stufen nach DGE', () => {
    expect([1, 2, 3, 4, 5].map((l) => palValue(l as 1))).toEqual([1.2, 1.4, 1.6, 1.8, 2.0]);
  });
  it('BMR × PAL ohne Sport', () => {
    expect(baseNeed(1780, 2)).toBeCloseTo(2492, 6);
  });
});

describe('Tagesziel und Sicherheitsregeln (4.3)', () => {
  it('Defizit aus Tempo: 0,5 kg/Woche ≈ 550 kcal/Tag', () => {
    expect(deficitFromRate(0.5)).toBeCloseTo(550, 6);
    expect(rateFromDeficit(550)).toBeCloseTo(0.5, 6);
  });
  it('Standardvorschlag 500 kcal/Tag', () => {
    expect(deficitFromRate(DEFAULT_RATE)).toBeCloseTo(500, 6);
  });
  it('Warnung über 1 % des Körpergewichts pro Woche', () => {
    expect(isRateTooFast(0.8, 80)).toBe(false);
    expect(isRateTooFast(0.85, 80)).toBe(true);
  });
  it('Tagesziel = Grundbedarf − Defizit + Sportgutschrift', () => {
    expect(dailyTarget(2492, 500, 365)).toEqual({ target: 2357, raw: 2357, floored: false });
  });
  it('nie unter 1.200 kcal', () => {
    const r = dailyTarget(1500, 550);
    expect(r.target).toBe(1200);
    expect(r.floored).toBe(true);
    expect(r.raw).toBe(950);
  });
  it('Wochen bis zum Ziel', () => {
    expect(weeksToGoal(90, 80, 0.5)).toBe(20);
    expect(weeksToGoal(80, 80, 0.5)).toBeNull();
  });
});
