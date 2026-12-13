import { describe, expect, it } from 'vitest';
import {
  buildRecipePrompt,
  classifyError,
  GeminiError,
  geminiErrorText,
  parseRecipeIdea,
  parseUnit,
  pickTextModels,
  RECIPE_SCHEMA,
} from './gemini';
import { ingredientPhrase, ingredientQuery, ingredientSearchText, pickIngredientDoc } from './ingredientMatch';
import { makeDoc } from './search';

describe('Gemini: Prompt und Schema', () => {
  it('enthält Mahlzeit, Rest pro Portion, Ausschlussliste und Wünsche', () => {
    const p = buildRecipePrompt({
      mealLabel: 'Abendessen',
      perServing: { kcal: 648, protein: 41.6, fat: 20.2, carbs: 70.4 },
      servings: 2,
      exclusions: ['Pilze', 'Koriander'],
      wishes: ['schnell', 'warm'],
      note: '  mit Reis  ',
    });
    expect(p).toBe(
      [
        'Mahlzeit: Abendessen.',
        'Portionen: 2.',
        'Pro Portion: etwa 650 kcal, 42 g Protein, 20 g Fett, 70 g Kohlenhydrate.',
        'Nicht verwenden (auch nicht als Bestandteil): Pilze, Koriander.',
        'Wünsche: schnell, warm.',
        'Zusätzlicher Wunsch: mit Reis',
      ].join('\n'),
    );
  });

  it('erlaubt nur bekannte Einheiten und keine Nährwerte im Schema', () => {
    expect(RECIPE_SCHEMA.properties.ingredients.items.properties.unit.enum).toContain('EL');
    expect(Object.keys(RECIPE_SCHEMA.properties)).not.toContain('kcal');
  });
});

describe('Gemini: Antwort prüfen', () => {
  it('übernimmt ein gültiges Rezept und verwirft unbrauchbare Zutaten', () => {
    const idea = parseRecipeIdea(
      JSON.stringify({
        name: ' Linsen-Curry ',
        servings: 2,
        prepMinutes: 25,
        ingredients: [
          { name: 'Rote Linsen', amount: 160, unit: 'g' },
          { name: 'Kokosmilch, light', amount: 200, unit: 'ml' },
          { name: 'Olivenöl', amount: 1, unit: 'Esslöffel' },
          { name: 'Zauberstaub', amount: 1, unit: 'Hauch' },
          { name: '', amount: 3, unit: 'g' },
        ],
        steps: ['Zwiebel würfeln.', '', 'Alles köcheln lassen.'],
      }),
    );
    expect(idea).toEqual({
      name: 'Linsen-Curry',
      servings: 2,
      prepMinutes: 25,
      ingredients: [
        { name: 'Rote Linsen', amount: 160, unit: 'g' },
        { name: 'Kokosmilch, light', amount: 200, unit: 'ml' },
        { name: 'Olivenöl', amount: 1, unit: 'EL' },
      ],
      steps: ['Zwiebel würfeln.', 'Alles köcheln lassen.'],
    });
  });

  it('wirft bei kaputtem JSON oder ohne Zutaten', () => {
    expect(() => parseRecipeIdea('{"name": "x"')).toThrow(GeminiError);
    expect(() => parseRecipeIdea(JSON.stringify({ name: 'x', servings: 2, ingredients: [], steps: [] }))).toThrow(GeminiError);
    expect(() => parseRecipeIdea(undefined)).toThrow(GeminiError);
  });

  it('versteht Einheiten-Schreibweisen', () => {
    expect(parseUnit('Stk.')).toBe('Stück');
    expect(parseUnit('Teelöffel')).toBe('TL');
    expect(parseUnit('Zehen')).toBe('Zehe');
    expect(parseUnit('cup')).toBeNull();
  });
});

describe('Gemini: Fehler', () => {
  it('übersetzt HTTP-Status in verständliche Fehlerarten', () => {
    expect(classifyError({ status: 429, message: 'RESOURCE_EXHAUSTED' })).toBe('quota');
    expect(classifyError({ status: 400, message: 'API key not valid. Please pass a valid API key.' })).toBe('key');
    expect(classifyError({ status: 403, message: 'permission denied' })).toBe('key');
    expect(classifyError({ status: 404, message: 'models/x is not found' })).toBe('model');
    expect(classifyError({ status: 503, message: 'The model is overloaded' })).toBe('overloaded');
    expect(classifyError(new TypeError('Failed to fetch'))).toBe('offline');
    expect(geminiErrorText('quota', 'm')).toMatch(/Kontingent/);
    expect(geminiErrorText('model', 'gemini-x')).toContain('„gemini-x“');
  });

  it('wählt Flash-Textmodelle aus der Modellliste, -latest zuerst', () => {
    expect(
      pickTextModels([
        { name: 'models/gemini-3.8-flash', supportedActions: ['generateContent', 'countTokens'] },
        { name: 'models/gemini-flash-latest', supportedActions: ['generateContent'] },
        { name: 'models/gemini-3.8-flash-tts', supportedActions: ['generateContent'] },
        { name: 'models/gemini-3.8-pro', supportedActions: ['generateContent'] },
        { name: 'models/text-embedding-9', supportedActions: ['embedContent'] },
        { name: 'models/gemini-flash-lite-latest', supportedActions: ['generateContent'] },
        { name: 'models/gemini-3.5-flash', supportedActions: ['generateContent'] },
      ]),
    ).toEqual(['gemini-flash-latest', 'gemini-flash-lite-latest', 'gemini-3.8-flash', 'gemini-3.5-flash']);
  });
});

describe('Zutaten zuordnen', () => {
  const docs = [
    makeDoc({ id: 'bls:V418200', name: 'Hähnchenbrust, gebraten', source: 'bls', kcal: 143 }),
    makeDoc({ id: 'bls:V418100', name: 'Hähnchenbrust, roh', source: 'bls', kcal: 102 }),
    makeDoc({ id: 'off:1', name: 'Hähnchenbrust Filet', brand: 'Marke', source: 'off', kcal: 105 }),
    makeDoc({ id: 'bls:G210100', name: 'Zwiebel, roh', source: 'bls', kcal: 28 }),
  ];

  it('Suchbegriff ohne Zusätze, Phrase fürs Gedächtnis', () => {
    expect(ingredientQuery('Zwiebel (rot), fein gewürfelt')).toBe('zwiebel');
    expect(ingredientPhrase('Frische Petersilie')).toBe('petersilie');
    expect(ingredientSearchText('Dill, frisch')).toBe('Dill');
    expect(ingredientSearchText('Paprika (rot)')).toBe('Paprika');
  });

  it('bevorzugt rohe BLS-Lebensmittel, außer die Zutat ist gegart', () => {
    expect(pickIngredientDoc('Hähnchenbrustfilet', docs.slice(0, 3))?.id).toBe('bls:V418100');
    expect(pickIngredientDoc('Hähnchenbrust, gebraten', docs.slice(0, 3))?.id).toBe('bls:V418200');
    expect(pickIngredientDoc('Zwiebel', [])).toBeNull();
  });
});
