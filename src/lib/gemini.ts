// Gemini-Rezeptvorschlag (6.4): Prompt, JSON-Schema, Prüfung der Antwort, verständliche Fehler.
// Die KI liefert nur Name, Portionen, Zutaten und Schritte – Nährwerte rechnet Happen selbst (BLS, 4.9).
// Das SDK wird erst beim ersten Aufruf geladen (eigenes Bundle-Stück).
import { UNITS, type Unit } from '../data/units';

export const DEFAULT_GEMINI_MODEL = 'gemini-flash-latest';
/** Vorauswahl, solange die Modellliste noch nicht mit dem Schlüssel abgefragt wurde */
export const FALLBACK_MODELS = ['gemini-flash-latest', 'gemini-flash-lite-latest'];

export const WISHES = ['schnell', 'warm', 'Meal-Prep', 'vegetarisch'] as const;
export type Wish = (typeof WISHES)[number];

export interface RecipeIdeaIngredient {
  name: string;
  amount: number;
  unit: Unit;
}

export interface RecipeIdea {
  name: string;
  servings: number;
  prepMinutes: number | null;
  ingredients: RecipeIdeaIngredient[];
  steps: string[];
}

export interface RecipeRequest {
  mealLabel: string;
  /** Ziel pro Portion */
  perServing: { kcal: number; protein: number; fat?: number; carbs?: number };
  servings: number;
  exclusions: string[];
  wishes: Wish[];
  note?: string;
}

const UNIT_IDS = UNITS.map((u) => u.id);

/** Antwortformat (JSON Schema, von Gemini als responseJsonSchema unterstützt) */
export const RECIPE_SCHEMA = {
  type: 'object',
  properties: {
    name: { type: 'string', description: 'Kurzer deutscher Rezeptname' },
    servings: { type: 'integer', minimum: 1, maximum: 8 },
    prepMinutes: { type: 'integer', minimum: 1, maximum: 240, description: 'Gesamtzeit in Minuten' },
    ingredients: {
      type: 'array',
      minItems: 1,
      maxItems: 20,
      items: {
        type: 'object',
        properties: {
          name: { type: 'string', description: 'Zutat auf Deutsch, ohne Marke, möglichst wie im Supermarkt' },
          amount: { type: 'number', minimum: 0, description: 'Menge für alle Portionen zusammen' },
          unit: { type: 'string', enum: UNIT_IDS },
        },
        required: ['name', 'amount', 'unit'],
      },
    },
    steps: { type: 'array', minItems: 1, maxItems: 12, items: { type: 'string' } },
  },
  required: ['name', 'servings', 'prepMinutes', 'ingredients', 'steps'],
  propertyOrdering: ['name', 'servings', 'prepMinutes', 'ingredients', 'steps'],
} as const;

export const SYSTEM_INSTRUCTION = [
  'Du bist ein Kochassistent in einer Kalorienzähler-App in Deutschland.',
  'Schlage genau ein alltagstaugliches Rezept vor.',
  'Verwende gängige Zutaten aus deutschen Supermärkten, deutsche Namen ohne Marken und metrische Mengen.',
  'Gib Mengen in g oder ml an; EL, TL, Prise, Stück, Scheibe oder Zehe nur, wo es üblich ist.',
  'Mengen gelten für alle Portionen zusammen. Gib keine Nährwerte an.',
  'Schreibe die Zubereitung in kurzen Schritten auf Deutsch, in der Du-Form.',
].join(' ');

const round5 = (n: number) => Math.round(n / 5) * 5;

export function buildRecipePrompt(r: RecipeRequest): string {
  const p = r.perServing;
  const macros = [`etwa ${round5(p.kcal)} kcal`, `${Math.round(p.protein)} g Protein`];
  if (p.fat != null) macros.push(`${Math.round(p.fat)} g Fett`);
  if (p.carbs != null) macros.push(`${Math.round(p.carbs)} g Kohlenhydrate`);
  const lines = [
    `Mahlzeit: ${r.mealLabel}.`,
    `Portionen: ${r.servings}.`,
    `Pro Portion: ${macros.join(', ')}.`,
  ];
  if (r.exclusions.length) lines.push(`Nicht verwenden (auch nicht als Bestandteil): ${r.exclusions.join(', ')}.`);
  if (r.wishes.length) lines.push(`Wünsche: ${r.wishes.join(', ')}.`);
  const note = r.note?.trim().slice(0, 120);
  if (note) lines.push(`Zusätzlicher Wunsch: ${note}`);
  return lines.join('\n');
}

const UNIT_ALIASES: Record<string, Unit> = {
  g: 'g',
  gramm: 'g',
  gr: 'g',
  kg: 'kg',
  ml: 'ml',
  l: 'l',
  liter: 'l',
  el: 'EL',
  essloffel: 'EL',
  tl: 'TL',
  teeloffel: 'TL',
  prise: 'Prise',
  stuck: 'Stück',
  stk: 'Stück',
  scheibe: 'Scheibe',
  scheiben: 'Scheibe',
  zehe: 'Zehe',
  zehen: 'Zehe',
  wurfel: 'Würfel',
  dose: 'Dose',
  packung: 'Packung',
  becher: 'Becher',
};

export function parseUnit(raw: unknown): Unit | null {
  if (typeof raw !== 'string') return null;
  if ((UNIT_IDS as string[]).includes(raw)) return raw as Unit;
  const key = raw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z]/g, '');
  return UNIT_ALIASES[key] ?? null;
}

const clean = (s: unknown, max: number) => (typeof s === 'string' ? s.replace(/\s+/g, ' ').trim().slice(0, max) : '');

/** Antworttext prüfen und in ein Rezept übersetzen; wirft GeminiError('invalid') bei Unbrauchbarem */
export function parseRecipeIdea(text: string | undefined): RecipeIdea {
  let raw: unknown;
  try {
    raw = JSON.parse(text ?? '');
  } catch {
    throw new GeminiError('invalid');
  }
  if (!raw || typeof raw !== 'object') throw new GeminiError('invalid');
  const o = raw as Record<string, unknown>;
  const name = clean(o.name, 80);
  const servings = Math.round(Number(o.servings));
  const ingredients: RecipeIdeaIngredient[] = [];
  for (const it of Array.isArray(o.ingredients) ? o.ingredients.slice(0, 20) : []) {
    if (!it || typeof it !== 'object') continue;
    const i = it as Record<string, unknown>;
    const iname = clean(i.name, 60);
    const amount = Number(i.amount);
    const unit = parseUnit(i.unit);
    if (!iname || !Number.isFinite(amount) || amount < 0 || !unit) continue;
    ingredients.push({ name: iname, amount: Math.round(amount * 100) / 100, unit });
  }
  const steps = (Array.isArray(o.steps) ? o.steps : []).map((s) => clean(s, 400)).filter(Boolean).slice(0, 12);
  const prep = Math.round(Number(o.prepMinutes));
  if (!name || !(servings >= 1 && servings <= 12) || ingredients.length === 0) throw new GeminiError('invalid');
  return { name, servings, prepMinutes: prep > 0 && prep <= 600 ? prep : null, ingredients, steps };
}

// ---------- Fehler ----------

export type GeminiErrorKind = 'key' | 'model' | 'quota' | 'overloaded' | 'offline' | 'invalid' | 'blocked' | 'unknown';

export class GeminiError extends Error {
  constructor(
    public kind: GeminiErrorKind,
    public status?: number,
  ) {
    super(kind);
    this.name = 'GeminiError';
  }
}

/** HTTP-Status und Meldung des SDK in eine Fehlerart übersetzen */
export function classifyError(e: unknown): GeminiErrorKind {
  if (e instanceof GeminiError) return e.kind;
  if (e instanceof DOMException && e.name === 'AbortError') return 'unknown';
  const status = typeof (e as { status?: unknown })?.status === 'number' ? (e as { status: number }).status : undefined;
  const msg = String((e as { message?: unknown })?.message ?? e).toLowerCase();
  if (status === 429 || msg.includes('resource_exhausted') || msg.includes('quota')) return 'quota';
  if (status === 401 || status === 403 || msg.includes('api key') || msg.includes('api_key')) return 'key';
  if (status === 404) return 'model';
  if (status === 500 || status === 503 || status === 504 || msg.includes('overloaded') || msg.includes('unavailable')) return 'overloaded';
  if (e instanceof TypeError || msg.includes('failed to fetch') || msg.includes('network')) return 'offline';
  return 'unknown';
}

export function geminiErrorText(kind: GeminiErrorKind, model: string): string {
  switch (kind) {
    case 'key':
      return 'Google akzeptiert den API-Schlüssel nicht. Prüfe ihn unter Mehr → Gemini.';
    case 'model':
      return `Das Modell „${model}“ ist nicht (mehr) verfügbar. Wähle unter Mehr → Gemini ein anderes.`;
    case 'quota':
      return 'Das kostenlose Kontingent ist gerade aufgebraucht. Versuch es später noch einmal – das Tageslimit setzt Google täglich zurück.';
    case 'overloaded':
      return 'Gemini ist gerade überlastet. Versuch es in ein paar Minuten noch einmal.';
    case 'offline':
      return 'Keine Verbindung zu Gemini. Bist du online?';
    case 'invalid':
      return 'Die Antwort war unvollständig. Versuch es noch einmal.';
    case 'blocked':
      return 'Gemini hat zu diesem Wunsch kein Rezept geliefert. Formuliere ihn etwas anders.';
    default:
      return 'Das hat nicht geklappt. Versuch es noch einmal.';
  }
}

// ---------- Aufrufe (nur im Browser, mit dem lokal gespeicherten Schlüssel) ----------

async function client(apiKey: string) {
  const { GoogleGenAI } = await import('@google/genai');
  return new GoogleGenAI({ apiKey });
}

export async function requestRecipe(opts: { apiKey: string; model: string; request: RecipeRequest; signal?: AbortSignal }): Promise<RecipeIdea> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new GeminiError('offline');
  try {
    const ai = await client(opts.apiKey);
    const res = await ai.models.generateContent({
      model: opts.model,
      contents: buildRecipePrompt(opts.request),
      config: {
        systemInstruction: SYSTEM_INSTRUCTION,
        responseMimeType: 'application/json',
        responseJsonSchema: RECIPE_SCHEMA,
        temperature: 1,
        abortSignal: opts.signal,
      },
    });
    if (!res.text) throw new GeminiError(res.promptFeedback?.blockReason ? 'blocked' : 'invalid');
    return parseRecipeIdea(res.text);
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') throw e;
    if (opts.signal?.aborted) throw new DOMException('abgebrochen', 'AbortError');
    throw e instanceof GeminiError ? e : new GeminiError(classifyError(e), (e as { status?: number })?.status);
  }
}

/** Flash-Modelle, die Text erzeugen können – zur Auswahl in den Einstellungen */
export function pickTextModels(models: { name?: string; supportedActions?: string[] }[]): string[] {
  const skip = /(image|tts|audio|live|embedding|vision|robotics|computer|native)/;
  const ids = models
    .filter((m) => (m.supportedActions ?? []).includes('generateContent'))
    .map((m) => (m.name ?? '').replace(/^models\//, ''))
    .filter((id) => id.includes('flash') && !skip.test(id));
  const rank = (id: string) => (id === DEFAULT_GEMINI_MODEL ? 0 : id.endsWith('-latest') ? 1 : 2);
  return [...new Set(ids)].sort((a, b) => {
    const r = rank(a) - rank(b);
    if (r !== 0) return r;
    // Aliase alphabetisch, feste Versionen neueste zuerst
    return rank(a) === 1 ? a.localeCompare(b, 'en') : b.localeCompare(a, 'en', { numeric: true });
  });
}

/** Schlüssel prüfen und verfügbare Modelle abfragen */
export async function listTextModels(apiKey: string): Promise<string[]> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new GeminiError('offline');
  try {
    const ai = await client(apiKey);
    const pager = await ai.models.list({ config: { pageSize: 100 } });
    const all: { name?: string; supportedActions?: string[] }[] = [];
    for await (const m of pager) all.push(m);
    return pickTextModels(all);
  } catch (e) {
    throw e instanceof GeminiError ? e : new GeminiError(classifyError(e), (e as { status?: number })?.status);
  }
}
