import { describe, expect, it } from 'vitest';
import { convertibleUnits, findUnitRule, gramsFor } from './units';

const f = (name: string, liquid = false, servings: { label: string; grams: number }[] = []) => ({ name, liquid, servings });

describe('Einheitentabelle', () => {
  it('rechnet Löffel zutatenspezifisch um (1 EL Öl ≠ 1 EL Mehl)', () => {
    expect(gramsFor(1, 'EL', f('Olivenöl'))?.grams).toBe(13.5);
    expect(gramsFor(1, 'EL', f('Weizenmehl, Type 405'))?.grams).toBeCloseTo(7.8, 1);
    expect(gramsFor(2, 'TL', f('Zucker'))?.grams).toBeCloseTo(8.4, 6);
    expect(gramsFor(1, 'TL', f('Speisesalz, jodiert'))?.grams).toBe(6);
    expect(gramsFor(1, 'TL', f('Butter'))?.grams).toBe(4.7);
    expect(gramsFor(1, 'EL', f('Honig'))?.basis).toBe('table');
  });

  it('wählt spezifische Zeilen vor allgemeinen', () => {
    expect(findUnitRule('Puderzucker')?.name).toBe('Puderzucker');
    expect(findUnitRule('Erdnussbutter')?.name).toBe('Erdnussbutter');
    expect(findUnitRule('Eigelb, roh')?.name).toBe('Eigelb');
    expect(findUnitRule('Hühnerei, gekocht')?.name).toBe('Ei');
    expect(findUnitRule('Reis, parboiled, roh')?.name).toBe('Reis, roh');
    expect(findUnitRule('Eisbergsalat')).toBeUndefined();
    expect(findUnitRule('Zitronensaft')).toBeUndefined();
    expect(findUnitRule('Vollmilchschokolade')).toBeUndefined();
  });

  it('Stückgewichte aus dem Lebensmittel haben Vorrang vor der Tabelle', () => {
    expect(gramsFor(2, 'Stück', f('Hühnerei'))?.grams).toBe(100);
    expect(gramsFor(1, 'Becher', f('Skyr', false, [{ label: 'Becher', grams: 150 }]))).toEqual({ grams: 150, basis: 'food', note: 'Portion des Lebensmittels' });
    expect(gramsFor(1, 'Stück', f('Zwiebel'))).toBeNull();
    expect(gramsFor(1, 'Würfel', f('Hefe, frisch'))?.grams).toBe(42);
  });

  it('ml über Dichte, bei Getränken 1 ml ≈ 1 g, bei unbekannten festen Lebensmitteln gar nicht', () => {
    expect(gramsFor(250, 'ml', f('Vollmilch, 3,5 % Fett', true))?.grams).toBeCloseTo(257.8, 1);
    expect(gramsFor(0.5, 'l', f('Mineralwasser', true))?.grams).toBe(500);
    expect(gramsFor(1, 'EL', f('Orangensaft', true))?.grams).toBe(15);
    expect(gramsFor(100, 'ml', f('Haferflocken'))?.grams).toBeCloseTo(34.2, 1);
    expect(gramsFor(100, 'ml', f('Brokkoli'))).toBeNull();
    expect(gramsFor(1, 'kg', f('Kartoffeln'))).toEqual({ grams: 1000, basis: 'exact' });
  });

  it('Prise ist ein Schätzwert', () => {
    const r = gramsFor(1, 'Prise', f('Salz'));
    expect(r?.basis).toBe('estimate');
    expect(r?.grams).toBeCloseTo(0.375, 3);
  });

  it('listet umrechenbare Einheiten', () => {
    expect(convertibleUnits(f('Olivenöl'))).toEqual(['g', 'kg', 'ml', 'l', 'EL', 'TL', 'Prise']);
    expect(convertibleUnits(f('Hühnerei'))).toContain('Stück');
  });
});
