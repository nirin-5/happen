import { describe, expect, it } from 'vitest';
// @ts-expect-error – reines JS-Modul ohne Typen
import { buildBls, convertUnit, parseHeader, parseValue, MICRO_FIELDS } from './bls-parse.mjs';
import { MICRO_META } from '../../src/data/micros';

describe('BLS-Import', () => {
  it('Spaltenkopf zerlegen', () => {
    expect(parseHeader('PROT625 Protein (Nx6,25) [g/100g]')).toMatchObject({ code: 'PROT625', unit: 'g' });
    expect(parseHeader('VITB6 Vitamin B6 [µg/100g]')).toMatchObject({ code: 'VITB6', unit: 'µg' });
    expect(parseHeader('F18:1CN9 Fettsäure C18:1 n-9 cis (Ölsäure) [g/100g]')).toMatchObject({ code: 'F18:1CN9' });
    expect(parseHeader('ENERCC Datenherkunft')).toBeNull();
  });
  it('Werte und Einheiten', () => {
    expect(parseValue('1,5')).toBe(1.5);
    expect(parseValue('')).toBeNull();
    expect(parseValue('-')).toBeNull();
    expect(parseValue(0)).toBe(0);
    expect(convertUnit(1200, 'µg', 'mg')).toBeCloseTo(1.2, 9);
  });
  it('Zieleinheiten stimmen mit der App überein', () => {
    for (const [key, , unit] of MICRO_FIELDS) expect(MICRO_META[key as keyof typeof MICRO_META].unit).toBe(unit);
  });
  it('kompaktes Format, fehlende Werte bleiben null, B6 µg → mg', () => {
    const rows = [
      [
        'BLS Code',
        'Lebensmittelbezeichnung',
        'Food name',
        'ENERCC Energie (Kilokalorien) [kcal/100g]',
        'ENERCC Datenherkunft',
        'ENERCC Referenz',
        'PROT625 Protein (Nx6,25) [g/100g]',
        'PROT625 Datenherkunft',
        'PROT625 Referenz',
        'FAT Fett [g/100g]',
        'CHO Kohlenhydrate, verfügbar [g/100g]',
        'FIBT Ballaststoffe, gesamt [g/100g]',
        'VITB6 Vitamin B6 [µg/100g]',
        'FE Eisen [mg/100g]',
      ],
      ['C131000', 'Hafer ganzes Korn, roh', 'Oats, whole grain, raw', 372, 'Formelberechnung', '', '12,4', 'Analyse', '', 7.1, 55.7, '', 960, 5.8],
      ['X000000', 'Ohne Energie', 'No energy', '', '', '', 1, '', '', 1, 1, 1, 1, 1],
    ];
    const r = buildBls(rows);
    expect(r.foods).toHaveLength(1);
    const [code, name, nameEn, values] = r.foods[0];
    expect([code, name, nameEn]).toEqual(['C131000', 'Hafer ganzes Korn, roh', 'Oats, whole grain, raw']);
    const get = (k: string) => values[r.fields.indexOf(k)];
    expect(get('kcal')).toBe(372);
    expect(get('protein')).toBe(12.4);
    expect(get('fiber')).toBeNull();
    expect(get('vitB6')).toBe(0.96);
    expect(get('iron')).toBe(5.8);
    expect(get('iodine')).toBeNull();
    expect(r.missingCodes).toContain('SUGAR');
  });
});
