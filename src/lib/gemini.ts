// Gemini-Rezeptvorschlag (6.4): Prompt, JSON-Schema, Prüfung der Antwort, verständliche Fehler.
// Die KI liefert nur Name, Portionen, Zutaten und Schritte – Nährwerte rechnet Happen selbst (BLS, 4.9).
// Das SDK wird erst beim ersten Aufruf geladen (eigenes Bundle-Stück).
import { UNITS, type Unit } from '../data/units';

export const DEFAULT_GEMINI_MODEL = 'gemini-flash-latest';
/** Vorauswahl, solange die Modellliste noch nicht mit dem Schlüssel abgefragt wurde */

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

export type GeminiErrorKind =
  | 'key'
  | 'model'
  | 'quota'
  | 'overloaded'
  | 'offline'
  | 'network'
  | 'timeout'
  | 'reload'
  | 'invalid'
  | 'blocked'
  | 'unknown';

export class GeminiError extends Error {
  constructor(
    public kind: GeminiErrorKind,
    public status?: number,
    /** technische Kurzbeschreibung für die Anzeige („TypeError: Load failed“) */
    public detail?: string,
  ) {
    super(kind);
    this.name = 'GeminiError';
  }
}

const statusOf = (e: unknown) => (typeof (e as { status?: unknown })?.status === 'number' ? (e as { status: number }).status : undefined);

/** Technische Kurzbeschreibung eines Fehlers – ohne API-Schlüssel */
export function errorDetail(e: unknown): string {
  if (e instanceof GeminiError) return e.detail ?? '';
  const name = String((e as { name?: unknown })?.name ?? '');
  const status = statusOf(e);
  let msg = String((e as { message?: unknown })?.message ?? e);
  // Google liefert JSON: {"error":{"code":400,"message":"…","status":"INVALID_ARGUMENT"}}
  const json = msg.indexOf('{');
  if (json >= 0) {
    try {
      const err = (JSON.parse(msg.slice(json)) as { error?: { message?: string; status?: string } }).error;
      if (err?.message) msg = [err.status, err.message].filter(Boolean).join(': ');
    } catch {
      // kein JSON – Meldung so lassen
    }
  }
  return [name && name !== 'Error' ? name : '', status ? `HTTP ${status}` : '', msg]
    .filter(Boolean)
    .join(': ')
    .replace(/AIza[0-9A-Za-z_-]+/g, 'AIza…')
    .replace(/[?&]key=[^&\s]+/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 240);
}

// Meldungen der Browser: Safari „Load failed“, Chrome „Failed to fetch“, Firefox „NetworkError …“
const NETWORK = /load failed|failed to fetch|networkerror|network connection was lost|internet connection appears to be offline|network request failed|could not connect|err_[a-z_]+/;
// Programmteil (Gemini-Bibliothek) nicht ladbar – meist direkt nach einem Update
const CHUNK = /importing a module script failed|dynamically imported module|loading chunk|module script/;
const TIMEOUT = /timed out|zeitüberschreitung/;

/** HTTP-Status und Meldung des SDK in eine Fehlerart übersetzen */
export function classifyError(e: unknown): GeminiErrorKind {
  if (e instanceof GeminiError) return e.kind;
  if (e instanceof DOMException && e.name === 'AbortError') return 'unknown';
  const status = statusOf(e);
  const msg = String((e as { message?: unknown })?.message ?? e).toLowerCase();
  if (status === 429 || msg.includes('resource_exhausted') || msg.includes('quota')) return 'quota';
  if (status === 401 || status === 403 || msg.includes('api key') || msg.includes('api_key')) return 'key';
  if (status === 404) return 'model';
  if (status === 500 || status === 503 || status === 504 || msg.includes('overloaded') || msg.includes('unavailable')) return 'overloaded';
  if (CHUNK.test(msg)) return 'reload';
  if (TIMEOUT.test(msg)) return 'timeout';
  if (NETWORK.test(msg)) return typeof navigator !== 'undefined' && navigator.onLine === false ? 'offline' : 'network';
  return 'unknown';
}

export function toGeminiError(e: unknown): GeminiError {
  return e instanceof GeminiError ? e : new GeminiError(classifyError(e), statusOf(e), errorDetail(e));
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
      return 'Du bist offline. Rezeptideen gibt es nur mit Internetverbindung.';
    case 'network':
      return 'Die Verbindung zu Gemini ist abgebrochen. Lass Happen geöffnet, bis das Rezept da ist, und versuch es noch einmal. Klappt es weiterhin nicht, blockiert vielleicht ein Inhaltsblocker, VPN oder DNS-Filter die Adresse generativelanguage.googleapis.com.';
    case 'timeout':
      return `Gemini hat nicht rechtzeitig geantwortet. Versuch es noch einmal – oder wähle unter Mehr → Gemini ein schnelleres Modell (z. B. „gemini-flash-lite-latest“).`;
    case 'reload':
      return 'Ein Teil der App konnte nicht geladen werden – das passiert manchmal direkt nach einem Update. Lade Happen neu.';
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
  const sdk = await import('@google/genai');
  return { ai: new sdk.GoogleGenAI({ apiKey }), sdk };
}

/** Obergrenze für eine Rezeptanfrage; danach Abbruch mit verständlicher Meldung */
export const REQUEST_TIMEOUT_MS = 90_000;

/** 400 ohne Schlüsselproblem: Google kennt eine Einstellung der Anfrage nicht */
const isBadRequest = (e: unknown) => statusOf(e) === 400 && !/api key|api_key/i.test(String((e as { message?: unknown })?.message ?? ''));

/**
 * Versuche von ausführlich bis schlicht. Ein Rezept braucht kein langes Nachdenken – das spart Wartezeit
 * (lange stille Verbindungen bricht iOS gern ab). Lehnt Google eine Einstellung ab, geht es ohne sie weiter,
 * zuletzt über die ältere Schnittstelle v1beta.
 */
const ATTEMPTS: { lowThinking: boolean; apiVersion?: string }[] = [
  { lowThinking: true },
  { lowThinking: false },
  { lowThinking: true, apiVersion: 'v1beta' },
  { lowThinking: false, apiVersion: 'v1beta' },
];

export async function requestRecipe(opts: { apiKey: string; model: string; request: RecipeRequest; signal?: AbortSignal }): Promise<RecipeIdea> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new GeminiError('offline');
  const ctrl = new AbortController();
  const forward = () => ctrl.abort();
  if (opts.signal?.aborted) ctrl.abort();
  else opts.signal?.addEventListener('abort', forward, { once: true });
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    ctrl.abort();
  }, REQUEST_TIMEOUT_MS);
  try {
    const { ai, sdk } = await client(opts.apiKey);
    if (ctrl.signal.aborted) throw new DOMException('abgebrochen', 'AbortError');
    const call = (a: (typeof ATTEMPTS)[number]) =>
      (a.apiVersion ? new sdk.GoogleGenAI({ apiKey: opts.apiKey, apiVersion: a.apiVersion }) : ai).models.generateContent({
        model: opts.model,
        contents: buildRecipePrompt(opts.request),
        config: {
          systemInstruction: SYSTEM_INSTRUCTION,
          responseMimeType: 'application/json',
          responseJsonSchema: RECIPE_SCHEMA,
          temperature: 1,
          ...(a.lowThinking ? { thinkingConfig: { thinkingLevel: sdk.ThinkingLevel.LOW } } : {}),
          abortSignal: ctrl.signal,
        },
      });
    let res: Awaited<ReturnType<typeof call>> | undefined;
    let lastError: unknown;
    for (const attempt of ATTEMPTS) {
      try {
        res = await call(attempt);
        break;
      } catch (e) {
        if (!isBadRequest(e)) throw e;
        lastError = e;
      }
    }
    if (!res) throw lastError;
    if (!res.text) throw new GeminiError(res.promptFeedback?.blockReason ? 'blocked' : 'invalid');
    return parseRecipeIdea(res.text);
  } catch (e) {
    if (timedOut) throw new GeminiError('timeout', undefined, `keine Antwort nach ${REQUEST_TIMEOUT_MS / 1000} s`);
    if (opts.signal?.aborted) throw new DOMException('abgebrochen', 'AbortError');
    if (e instanceof DOMException && e.name === 'AbortError') throw e;
    throw toGeminiError(e);
  } finally {
    clearTimeout(timer);
    opts.signal?.removeEventListener('abort', forward);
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
    const { ai } = await client(apiKey);
    const pager = await ai.models.list({ config: { pageSize: 100 } });
    const all: { name?: string; supportedActions?: string[] }[] = [];
    for await (const m of pager) all.push(m);
    return pickTextModels(all);
  } catch (e) {
    throw toGeminiError(e);
  }
}

// ---------- Modellprüfung: nur Modelle anbieten, die wirklich antworten ----------

/** Höchstens so viele Modelle ausprobieren – jede Probe ist eine kleine Anfrage aus dem Kontingent */
export const MAX_PROBES = 8;
const PROBE_TIMEOUT_MS = 30_000;

export type ProbeResult = 'ok' | GeminiErrorKind;

/** Nutzbar: hat geantwortet oder war nur gerade überlastet (503) */
export function usableModels(results: [string, ProbeResult][]): string[] {
  return results.filter(([, r]) => r === 'ok' || r === 'overloaded').map(([m]) => m);
}

/** Kein Modell nutzbar: der aussagekräftigste Grund */
export function probeFailure(results: ProbeResult[]): GeminiErrorKind {
  for (const k of ['key', 'offline', 'network', 'reload'] as const) if (results.includes(k)) return k;
  if (results.length && results.every((r) => r === 'quota')) return 'quota';
  return 'model';
}

/**
 * Schlüssel prüfen und jedes Flash-Modell mit einer winzigen Anfrage ausprobieren.
 * Gibt die nutzbaren Modelle in der Reihenfolge der Liste zurück.
 */
export async function checkModels(apiKey: string, onProgress?: (done: number, total: number) => void): Promise<{ usable: string[]; tested: number }> {
  const candidates = (await listTextModels(apiKey)).slice(0, MAX_PROBES);
  if (!candidates.length) throw new GeminiError('model', undefined, 'keine Flash-Modelle in der Liste');
  const { ai } = await client(apiKey);
  const probe = async (model: string): Promise<ProbeResult> => {
    try {
      await ai.models.generateContent({
        model,
        contents: 'Antworte nur mit: ok',
        config: { abortSignal: AbortSignal.timeout(PROBE_TIMEOUT_MS) },
      });
      return 'ok';
    } catch (e) {
      return e instanceof DOMException && (e.name === 'TimeoutError' || e.name === 'AbortError') ? 'timeout' : classifyError(e);
    }
  };
  const results = new Map<string, ProbeResult>();
  const queue = [...candidates];
  let done = 0;
  onProgress?.(0, candidates.length);
  // drei gleichzeitig: schneller, ohne das Minutenlimit eines Modells zu reizen
  const worker = async () => {
    while (queue.length) {
      const m = queue.shift()!;
      results.set(m, await probe(m));
      onProgress?.(++done, candidates.length);
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  const ordered = candidates.map((m) => [m, results.get(m)!] as [string, ProbeResult]);
  const usable = usableModels(ordered);
  if (!usable.length) throw new GeminiError(probeFailure(ordered.map(([, r]) => r)));
  return { usable, tested: candidates.length };
}
