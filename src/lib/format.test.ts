import { describe, expect, it } from 'vitest';
import { fmtDec1, fmtGrams, fmtInt, fmtKcal, fmtSigned, parseDecimal, toInputValue } from './format';

describe('Zahlenformat de-DE', () => {
  it('Tausenderpunkt und Komma', () => {
    expect(fmtInt(1240)).toBe('1.240');
    expect(fmtKcal(2735)).toBe('2.735 kcal');
    expect(fmtDec1(0.5)).toBe('0,5');
    expect(fmtDec1(72)).toBe('72');
    expect(fmtInt(-0.4)).toBe('0');
  });
  it('Gramm', () => {
    expect(fmtGrams(4.25)).toBe('4,3 g');
    expect(fmtGrams(150)).toBe('150 g');
  });
  it('Vorzeichen', () => {
    expect(fmtSigned(120)).toBe('+120');
    expect(fmtSigned(-80)).toBe('−80');
    expect(fmtSigned(0)).toBe('0');
  });
  it('Eingaben mit Komma parsen', () => {
    expect(parseDecimal('1,5')).toBe(1.5);
    expect(parseDecimal(' 80.2 ')).toBe(80.2);
    expect(parseDecimal('')).toBeNull();
    expect(parseDecimal('abc')).toBeNull();
    expect(parseDecimal(',')).toBeNull();
    expect(toInputValue(80.25, 1)).toBe('80,3');
  });
});
