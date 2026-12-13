import { describe, expect, it } from 'vitest';
import { isLikelyLiquid } from './liquids';

describe('Getränke erkennen', () => {
  it.each([
    ['Vollmilch 3,5 % Fett', true],
    ['Apfelsaft', true],
    ['Kaffee, Getränk', true],
    ['Bier, hell', true],
    ['Vollmilchschokolade', false],
    ['Milchreis', false],
    ['Kakaopulver', false],
    ['Apfel roh', false],
    ['Joghurt natur', false],
  ])('%s → %s', (name, expected) => {
    expect(isLikelyLiquid(name)).toBe(expected);
  });
});
