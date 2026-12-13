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
    // Namen aus dem BLS 4.0
    ['Kaffee (Getränk) mit Milch 3,5 % Fett', true],
    ['Natürliches Mineralwasser', true],
    ['Haferdrink ungesüßt', true],
    ['H-Vollmilch 3,5 % Fett, ultrahocherhitzt', true],
    ['Gemüsebrühe', true],
    ['Rotwein trocken', true],
    ['Qualitätsschaumwein, Sekt, halbtrocken', true],
    ['Schwein Herz, roh', false],
    ['Rucola roh', false],
    ['Wassermelone roh', false],
    ['Weintraube roh', false],
    ['Bierschinken', false],
    ['Vollmilchpulver', false],
    ['Getränkepulver kakaohaltig', false],
    ['Salzlakenkäse aus Kuhmilch, mind. 45 % Fett i. Tr.', false],
    ['Schafmilch-Camembert paniert, frittiert', false],
    ['Gemüse Bouillon/Brühe/Suppe (Brühwürfel, Pulver)', false],
    ['Kaffee (Getränk) entkoffeiniert, aus Instantpulver', true],
    ['Hafer ganzes Korn, roh', false],
    ['Whisky/Whiskey', true],
    ['Radler (Pilsner Bier mit Zitronenlimonade)', true],
    ['Weinbrand/Brandy', true],
  ])('%s → %s', (name, expected) => {
    expect(isLikelyLiquid(name)).toBe(expected);
  });
});
