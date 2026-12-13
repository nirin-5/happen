import { describe, expect, it } from 'vitest';
import {
  buildRecipePrompt,
  classifyError,
  errorDetail,
  GeminiError,
  geminiErrorText,
  imagePrompt,
  parseRecipeIdea,
  parseRecipeIdeas,
  parseUnit,
  pickImageModels,
  pickTextModels,
  probeFailure,
  RECIPE_SCHEMA,
  RECIPES_SCHEMA,
  SYSTEM_INSTRUCTION,
  usableModels,
} from './gemini';
import { exclusionTerm, ingredientPhrase, ingredientQueries, ingredientQuery, ingredientSearchText, matchIngredient, pickIngredientDoc } from './ingredientMatch';
import { makeDoc, rankDocs } from './search';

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

  it('nennt die Einheiten im Prompt und hält das Schema schlank, ohne Nährwerte', () => {
    expect(SYSTEM_INSTRUCTION).toContain('Erlaubte Einheiten: g, kg, ml, l, EL, TL');
    expect(Object.keys(RECIPE_SCHEMA.properties)).not.toContain('kcal');
    // Aufzählungen und Grenzen vervielfachen Googles Zustände („too many states for serving“)
    const json = JSON.stringify(RECIPES_SCHEMA);
    expect(json).not.toMatch(/"enum"|"minItems"|"maxItems"|"minimum"|"maximum"|"description"/);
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

  it('nimmt mehrere Vorschläge, lässt unbrauchbare und doppelte weg', () => {
    const ok = (name: string) => ({ name, servings: 2, prepMinutes: 20, ingredients: [{ name: 'Reis', amount: 150, unit: 'g' }], steps: ['Kochen.'] });
    const ideas = parseRecipeIdeas(JSON.stringify({ recipes: [ok('Curry'), { name: 'kaputt' }, ok('curry'), ok('Bowl'), ok('Suppe')] }));
    expect(ideas.map((i) => i.name)).toEqual(['Curry', 'Bowl', 'Suppe']);
    // ein einzelnes Rezept ohne Liste wird auch verstanden
    expect(parseRecipeIdeas(JSON.stringify(ok('Salat'))).map((i) => i.name)).toEqual(['Salat']);
    expect(() => parseRecipeIdeas(JSON.stringify({ recipes: [{ name: 'x' }] }))).toThrow(GeminiError);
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
    expect(geminiErrorText('quota', 'm')).toMatch(/Kontingent/);
    expect(geminiErrorText('model', 'gemini-x')).toContain('„gemini-x“');
  });

  it('unterscheidet Netzwerkabbruch, Zeitüberschreitung, Ladefehler und Programmfehler', () => {
    expect(classifyError(new TypeError('Failed to fetch'))).toBe('network');
    expect(classifyError(new TypeError('Load failed'))).toBe('network'); // Safari
    expect(classifyError(new TypeError('The network connection was lost.'))).toBe('network');
    expect(classifyError(new Error('The request timed out.'))).toBe('timeout');
    expect(classifyError(new TypeError('Importing a module script failed.'))).toBe('reload'); // Safari
    expect(classifyError(new TypeError('Failed to fetch dynamically imported module: /happen/assets/web-x.js'))).toBe('reload');
    // ein Programmfehler ist keine fehlende Verbindung
    expect(classifyError(new TypeError("undefined is not an object (evaluating 'a.b')"))).toBe('unknown');
  });

  it('zeigt technische Details ohne API-Schlüssel', () => {
    expect(errorDetail(new TypeError('Load failed'))).toBe('TypeError: Load failed');
    expect(errorDetail({ name: 'ApiError', status: 400, message: 'bad key AIzaSyA-geheim_123 in ?key=AIzaSyA-geheim_123' })).toBe(
      'ApiError: HTTP 400: bad key AIza… in',
    );
    expect(
      errorDetail({
        name: 'ApiError',
        status: 400,
        message: '{"error":{"code":400,"message":"API key not valid. Please pass a valid API key.","status":"INVALID_ARGUMENT"}}',
      }),
    ).toBe('ApiError: HTTP 400: INVALID_ARGUMENT: API key not valid. Please pass a valid API key.');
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

  it('findet Bildmodelle, Flash und fertige Versionen zuerst, ohne Imagen', () => {
    expect(
      pickImageModels([
        { name: 'models/gemini-3-pro-image-preview', supportedActions: ['generateContent'] },
        { name: 'models/gemini-2.5-flash-image-preview', supportedActions: ['generateContent'] },
        { name: 'models/gemini-2.5-flash-image', supportedActions: ['generateContent'] },
        { name: 'models/imagen-4.0-generate-001', supportedActions: ['predict'] },
        { name: 'models/gemini-flash-latest', supportedActions: ['generateContent'] },
      ]),
    ).toEqual(['gemini-2.5-flash-image', 'gemini-2.5-flash-image-preview', 'gemini-3-pro-image-preview']);
  });

  it('beschreibt das Bild nur mit Gericht und Hauptzutaten', () => {
    const p = imagePrompt({ name: 'Linsen-Curry', ingredients: [{ name: 'Rote Linsen', amount: 160, unit: 'g' }] });
    expect(p).toContain('"Linsen-Curry"');
    expect(p).toContain('Rote Linsen');
    expect(p).toMatch(/no text/i);
  });

  it('bietet nach der Prüfung nur Modelle an, die geantwortet haben', () => {
    expect(
      usableModels([
        ['gemini-flash-latest', 'ok'],
        ['gemini-2.0-flash', 'model'],
        ['gemini-3.8-flash', 'quota'],
        ['gemini-flash-lite-latest', 'overloaded'],
      ]),
    ).toEqual(['gemini-flash-latest', 'gemini-flash-lite-latest']);
  });

  it('nennt den passenden Grund, wenn kein Modell antwortet', () => {
    expect(probeFailure(['model', 'key', 'quota'])).toBe('key');
    expect(probeFailure(['quota', 'quota'])).toBe('quota');
    expect(probeFailure(['model', 'quota'])).toBe('model');
    expect(probeFailure(['network', 'model'])).toBe('network');
  });
});

describe('Zutaten zuordnen', () => {
  it('schlägt für die Ausschlussliste das Hauptwort in der Einzahl vor', () => {
    expect(exclusionTerm('rote Zwiebeln')).toBe('Zwiebel');
    expect(exclusionTerm('Tomaten, passiert')).toBe('Tomate');
    expect(exclusionTerm('Olivenöl extra')).toBe('Olivenöl');
    expect(exclusionTerm('Kartoffeln (festkochend)')).toBe('Kartoffel');
    expect(exclusionTerm('Hähnchenbrustfilet')).toBe('Hähnchenbrustfilet');
    expect(exclusionTerm('Schinken, gekocht')).toBe('Schinken');
    expect(exclusionTerm('Rote Linsen')).toBe('Linse');
    expect(exclusionTerm('Lachsfilet ohne Haut')).toBe('Lachsfilet');
    expect(exclusionTerm('Griechischer Joghurt')).toBe('Joghurt');
  });

  // Namen wie im BLS 4.0
  const docs = [
    makeDoc({ id: 'bls:V418200', name: 'Hähnchen Brustfilet, gebraten ohne Fett (Pfanne)', source: 'bls', kcal: 143 }),
    makeDoc({ id: 'bls:V418100', name: 'Hähnchen Brustfilet, roh', source: 'bls', kcal: 102 }),
    makeDoc({ id: 'off:1', name: 'Hähnchenbrust Filet', brand: 'Marke', source: 'off', kcal: 105 }),
    makeDoc({ id: 'bls:G210100', name: 'Speisezwiebel roh', source: 'bls', kcal: 28 }),
  ];

  it('Suchbegriff ohne Zusätze, Phrase fürs Gedächtnis', () => {
    expect(ingredientQuery('Zwiebel (rot), fein gewürfelt')).toBe('zwiebel');
    expect(ingredientQueries('Tomaten, passiert')).toEqual(['tomaten passiert', 'tomaten']);
    expect(ingredientQueries('Dill, frisch')).toEqual(['dill']);
    expect(ingredientQueries('Rote Zwiebel')).toEqual(['rote zwiebel', 'zwiebel', 'rote']);
    expect(ingredientPhrase('Frische Petersilie')).toBe('petersilie');
    expect(ingredientSearchText('Dill, frisch')).toBe('Dill');
    expect(ingredientSearchText('Paprika (rot)')).toBe('Paprika');
  });

  it('bevorzugt rohe BLS-Lebensmittel, außer die Zutat ist gegart', () => {
    expect(pickIngredientDoc('Hähnchenbrustfilet', docs.slice(0, 3))?.id).toBe('bls:V418100');
    expect(pickIngredientDoc('Hähnchenbrust, gebraten', docs.slice(0, 3))?.id).toBe('bls:V418200');
    expect(pickIngredientDoc('Zwiebel', docs)?.id).toBe('bls:G210100');
    expect(pickIngredientDoc('Zwiebel', [])).toBeNull();
  });

  it('kein Vorschlag, wenn das Wort nur als Wortteil vorkommt', () => {
    const dill = [makeDoc({ id: 'bls:T1', name: 'Krabben in Dillcreme, Präserve', source: 'bls', kcal: 309 })];
    expect(pickIngredientDoc('Dill, frisch', dill)).toBeNull();
  });

  it('jedes Wort muss passen, Gerichte nur notfalls', () => {
    const all = [
      makeDoc({ id: 'bls:Y1', name: 'Spanisch Fricco (Kartoffel-Eintopf mit Schweinefleisch, Naturjoghurt und saurer Sahne)', source: 'bls', kcal: 173 }),
      makeDoc({ id: 'bls:M1', name: 'Joghurt mild, mind. 3,5 % Fett', source: 'bls', kcal: 67 }),
      makeDoc({ id: 'bls:G1', name: 'Rote Bete roh', source: 'bls', kcal: 41 }),
      makeDoc({ id: 'bls:G2', name: 'Speisezwiebel roh', source: 'bls', kcal: 34 }),
    ];
    const search = (q: string) => rankDocs(all, q);
    expect(matchIngredient('Joghurt, natur', search)?.id).toBe('bls:M1');
    expect(matchIngredient('Rote Zwiebel', search)?.id).toBe('bls:G2');
  });

  it('allgemeine Wörter meinen das Übliche: Sahne ist Schlagsahne', () => {
    const all = [
      makeDoc({ id: 'bls:M1', name: 'Sauerrahm/Saure Sahne, mind. 10 % Fett', source: 'bls', kcal: 119 }),
      makeDoc({ id: 'bls:M2', name: 'Schlagsahne mind. 30 % Fett', source: 'bls', kcal: 308 }),
      makeDoc({ id: 'bls:M3', name: 'Butter gesalzen', source: 'bls', kcal: 732 }),
      makeDoc({ id: 'bls:M4', name: 'Butter mild gesäuert', source: 'bls', kcal: 747 }),
    ];
    expect(matchIngredient('Butter', (q) => rankDocs(all, q))?.id).toBe('bls:M4');
    expect(matchIngredient('Sahne', (q) => rankDocs(all, q))?.id).toBe('bls:M2');
    expect(matchIngredient('saure Sahne', (q) => rankDocs(all, q))?.id).toBe('bls:M1');
  });

  it('versucht erst den genauen Begriff, dann das Kernwort', () => {
    const all = [
      makeDoc({ id: 'bls:G1', name: 'Tomate roh', source: 'bls', kcal: 22 }),
      makeDoc({ id: 'bls:G2', name: 'Tomaten passiert/Tomatenpüree', source: 'bls', kcal: 29 }),
    ];
    const search = (q: string) => rankDocs(all, q);
    expect(matchIngredient('Tomaten, passiert', search)?.id).toBe('bls:G2');
    expect(matchIngredient('Tomaten, gewürfelt', search)?.id).toBe('bls:G1');
  });
});
