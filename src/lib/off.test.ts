import { describe, expect, it } from 'vitest';
import { eanVariants, isValidGtin, normalizeEan, parseOffResponse, RateLimiter } from './off';

// gekürzte, echte Antworten der OFF-API v3 (Dezember 2026)
const nutella = {
  status: 'success',
  result: { id: 'product_found' },
  product: {
    code: '4008400402222',
    product_name: 'Nutella',
    product_name_de: 'Nutella',
    brands: 'Ferrero',
    quantity: '500 g',
    product_quantity: 500,
    product_quantity_unit: 'g',
    serving_size: '15 g',
    serving_quantity: 15,
    nutrition_data_per: '100g',
    nutriments: {
      'energy-kcal_100g': 539,
      energy_100g: 2252,
      proteins_100g: 6.3,
      fat_100g: 30.9,
      'saturated-fat_100g': 10.6,
      carbohydrates_100g: 57.5,
      sugars_100g: 56.3,
      salt_100g: 0.107,
    },
  },
};

const coke = {
  status: 'success',
  result: { id: 'product_found' },
  product: {
    product_name: 'Coca-Cola Original',
    brands: 'Coca-Cola, The Coca-Cola Company',
    quantity: '330 ml',
    product_quantity: '330',
    product_quantity_unit: 'ml',
    serving_size: '1 portion (330 ml)',
    serving_quantity: '330',
    nutriments: {
      'energy-kcal_100g': 44,
      proteins_100g: 0,
      fat_100g: 0,
      carbohydrates_100g: 10.9,
      sugars_100g: 10.9,
      salt_100g: 0,
    },
  },
};

describe('Barcode prüfen', () => {
  it('erkennt gültige Prüfziffern', () => {
    expect(isValidGtin('4008400402222')).toBe(true);
    expect(isValidGtin('5449000000996')).toBe(true);
    expect(isValidGtin('96385074')).toBe(true); // EAN-8
    expect(isValidGtin('4008400402223')).toBe(false);
    expect(isValidGtin('12345')).toBe(false);
  });

  it('säubert Eingaben und ergänzt UPC-A', () => {
    expect(normalizeEan(' 4008400 402222 ')).toBe('4008400402222');
    expect(normalizeEan('036000291452')).toBe('0036000291452');
    expect(normalizeEan('4008400402223')).toBeNull();
    expect(eanVariants('0036000291452')).toEqual(['0036000291452', '036000291452']);
  });
});

describe('OFF-Antwort umwandeln', () => {
  it('liest Nährwerte, Marke, Portion und Packung', () => {
    const r = parseOffResponse(nutella, '4008400402222');
    expect(r.kind).toBe('found');
    if (r.kind !== 'found') return;
    expect(r.food.id).toBe('off:4008400402222');
    expect(r.food.brand).toBe('Ferrero');
    expect(r.food.liquid).toBe(false);
    expect(r.food.per100g).toMatchObject({ kcal: 539, protein: 6.3, fat: 30.9, carbs: 57.5, sugar: 56.3, satFat: 10.6, salt: 0.11 });
    expect(r.food.per100g.fiber).toBeUndefined();
    expect(r.food.servings).toEqual([
      { label: 'Portion', grams: 15 },
      { label: 'Packung', grams: 500 },
    ]);
  });

  it('erkennt Getränke und doppelte Portionen', () => {
    const r = parseOffResponse(coke, '5449000000996');
    expect(r.kind).toBe('found');
    if (r.kind !== 'found') return;
    expect(r.food.liquid).toBe(true);
    expect(r.food.brand).toBe('Coca-Cola');
    expect(r.food.servings).toEqual([{ label: 'Portion', grams: 330 }]);
  });

  it('rechnet kJ um, wenn kcal fehlen, und Natrium in Salz', () => {
    const r = parseOffResponse(
      { status: 'success', product: { product_name: 'Test', nutriments: { energy_100g: 418.4, proteins_100g: 1, fat_100g: 1, carbohydrates_100g: 20, sodium_100g: 0.4 } } },
      '96385074',
    );
    expect(r.kind === 'found' && r.food.per100g.kcal).toBe(100);
    expect(r.kind === 'found' && r.food.per100g.salt).toBe(1);
  });

  it('meldet unvollständige und unbekannte Produkte', () => {
    expect(parseOffResponse({ status: 'failure', result: { id: 'product_not_found' } }, '1').kind).toBe('not_found');
    const r = parseOffResponse({ status: 'success', product: { product_name: 'Ohne Werte', brands: 'X', nutriments: {} } }, '2');
    expect(r).toEqual({ kind: 'incomplete', ean: '2', name: 'Ohne Werte', brand: 'X' });
    expect(parseOffResponse({ status: 'success', product: { product_name: 'Kaputt', nutriments: { 'energy-kcal_100g': 3000, proteins_100g: 1, fat_100g: 1, carbohydrates_100g: 1 } } }, '3').kind).toBe(
      'incomplete',
    );
  });
});

describe('Abruf-Limit', () => {
  it('erlaubt 15 Abrufe pro Minute', () => {
    const l = new RateLimiter(15, 60_000);
    for (let i = 0; i < 15; i++) expect(l.take(1000 + i)).toBe(0);
    expect(l.take(2000)).toBe(59_000);
    expect(l.take(61_000)).toBe(0);
  });
});
