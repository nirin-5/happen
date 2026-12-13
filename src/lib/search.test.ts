import { describe, expect, it } from 'vitest';
import { FoodSearch, makeDoc, normalize, rankDocs } from './search';

const docs = [
  makeDoc({ id: 'bls:1', name: 'Vollmilch 3,5 % Fett', source: 'bls', kcal: 64 }),
  makeDoc({ id: 'bls:2', name: 'Käse, Gouda 45 % Fett i. Tr.', source: 'bls', kcal: 356 }),
  makeDoc({ id: 'bls:3', name: 'Apfel roh', source: 'bls', kcal: 54 }),
  makeDoc({ id: 'bls:4', name: 'Apfelkuchen (Rührteig)', source: 'bls', kcal: 260 }),
  makeDoc({ id: 'bls:5', name: 'Brötchen, Weizen', source: 'bls', kcal: 270 }),
  makeDoc({ id: 'custom:1', name: 'Magerquark', brand: 'Milsani', source: 'custom', kcal: 67 }),
  makeDoc({ id: 'bls:6', name: 'Joghurt natur 3,5 % Fett', source: 'bls', kcal: 66 }),
  makeDoc({ id: 'bls:7', name: 'Straße', source: 'bls', kcal: 0 }),
];

describe('Normalisierung', () => {
  it('Umlaute, ß, Groß/Klein', () => {
    expect(normalize('Käse-Brötchen')).toBe('kase brotchen');
    expect(normalize('Kaese')).toBe(normalize('Käse'));
    expect(normalize('Straße')).toBe('strasse');
    expect(normalize('MÜSLI')).toBe(normalize('muesli'));
  });
});

describe('Suche', () => {
  it('findet Teilwörter in Komposita', () => {
    expect(rankDocs(docs, 'milch').map((d) => d.id)).toContain('bls:1');
  });
  it('Umlaut-Schreibweisen gleichwertig', () => {
    expect(rankDocs(docs, 'kaese')[0].id).toBe('bls:2');
    expect(rankDocs(docs, 'brotchen')[0].id).toBe('bls:5');
  });
  it('kürzere, genauere Treffer zuerst', () => {
    expect(rankDocs(docs, 'apfel').map((d) => d.id)).toEqual(['bls:3', 'bls:4']);
  });
  it('Marke wird mitdurchsucht', () => {
    expect(rankDocs(docs, 'milsani')[0].id).toBe('custom:1');
  });
  it('häufig genutzte Lebensmittel werden bevorzugt', () => {
    const usage = new Map([['bls:4', 10]]);
    expect(rankDocs(docs, 'apfel', { usage })[0].id).toBe('bls:4');
  });
  it('alle Suchwörter müssen vorkommen', () => {
    expect(rankDocs(docs, 'joghurt fett').map((d) => d.id)).toEqual(['bls:6']);
    expect(rankDocs(docs, 'joghurt kuchen')).toEqual([]);
  });
  it('Tippfehler über unscharfe Suche', () => {
    const s = new FoodSearch(docs);
    expect(s.search('jogurt').map((d) => d.id)).toContain('bls:6');
  });
});
