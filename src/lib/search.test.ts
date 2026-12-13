import { describe, expect, it } from 'vitest';
import { FoodSearch, makeDoc, normalize, rankDocs, tokenVariants } from './search';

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

describe('Suche mit BLS-4.0-Namen', () => {
  const bls = [
    makeDoc({ id: 'bls:C133000', name: 'Hafer Flocken', source: 'bls', kcal: 368 }),
    makeDoc({ id: 'bls:D701700', name: 'Haferflocken-Nussplätzchen', source: 'bls', kcal: 517 }),
    makeDoc({ id: 'bls:X092040', name: 'Haferflocken gesüßt, mit Milch 3,5 % Fett und Fruchtmischung', source: 'bls', kcal: 147 }),
    makeDoc({ id: 'bls:E111000', name: 'Hühnerei roh', source: 'bls', kcal: 137 }),
    makeDoc({ id: 'bls:P100000', name: 'Eiswein', source: 'bls', kcal: 141 }),
    makeDoc({ id: 'bls:E400000', name: 'Teigwaren eifrei, roh', source: 'bls', kcal: 350 }),
    makeDoc({ id: 'bls:E400100', name: 'Reisnudeln roh', source: 'bls', kcal: 365 }),
    makeDoc({ id: 'bls:M111300', name: 'Vollmilch frisch, 3,5 % Fett, pasteurisiert', source: 'bls', kcal: 62 }),
    makeDoc({ id: 'bls:U000001', name: 'Schwein Herz, roh', source: 'bls', kcal: 110 }),
    makeDoc({ id: 'bls:P200000', name: 'Rotwein', source: 'bls', kcal: 68 }),
    makeDoc({ id: 'bls:Y771510', name: 'Kräuterquark (aus Magerquark)', source: 'bls', kcal: 80 }),
    makeDoc({ id: 'bls:M160000', name: 'Speisequark Magerstufe, Magerquark < 10 % Fett i. Tr.', source: 'bls', kcal: 66 }),
    makeDoc({ id: 'bls:G100000', name: 'Tomate roh', source: 'bls', kcal: 22 }),
  ];
  const top = (q: string) => rankDocs(bls, q)[0]?.id;

  it('Wortgrenzen im BLS-Namen: „Haferflocken“ findet „Hafer Flocken“ zuerst', () => {
    expect(top('Haferflocken')).toBe('bls:C133000');
  });
  it('Alltagswörter: Ei → Hühnerei, Nudeln → Teigwaren', () => {
    expect(top('Ei')).toBe('bls:E111000');
    expect(top('Eier')).toBe('bls:E111000');
    expect(top('Nudeln')).toBe('bls:E400000');
  });
  it('Zuschnitt-Angaben am Wortende', () => {
    expect(tokenVariants('hahnchenbrustfilet')).toContain('hahnchenbrust');
    expect(tokenVariants('zwiebelwurfel')).toContain('zwiebel');
    expect(tokenVariants('filet')).toEqual(['filet']);
  });
  it('Mehrzahl findet Einzahl', () => {
    expect(top('Tomaten')).toBe('bls:G100000');
  });
  it('Kompositum mit gleichem Kern: Milch findet Vollmilch', () => {
    expect(rankDocs(bls, 'milch').map((d) => d.id)).toContain('bls:M111300');
  });
  it('Grundlebensmittel vor Gerichten', () => {
    expect(top('Magerquark')).toBe('bls:M160000');
  });
  it('„Schwein“ ist kein Wein', () => {
    const ids = rankDocs(bls, 'Wein').map((d) => d.id);
    expect(ids.slice(0, 2).sort()).toEqual(['bls:P100000', 'bls:P200000']);
    expect(ids.indexOf('bls:U000001')).toBeGreaterThan(1);
  });
});

