// Rezeptanfrage mit nachgebildeter Gemini-Bibliothek: Denk-Einstellung, Rückfall, Zeitlimit, Abbruch
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const generateContent = vi.fn();
const versions: (string | undefined)[] = [];
vi.mock('@google/genai', () => ({
  GoogleGenAI: class {
    constructor(opts: { apiVersion?: string }) {
      versions.push(opts.apiVersion);
    }
    models = {
      generateContent: (req: unknown) => generateContent(req, versions[versions.length - 1]),
    };
  },
  ThinkingLevel: { LOW: 'LOW' },
  Modality: { TEXT: 'TEXT', IMAGE: 'IMAGE' },
}));

import { FORMAT_HINT, GeminiError, RECIPES_SCHEMA, REQUEST_TIMEOUT_MS, requestRecipeImage, requestRecipes } from './gemini';

const IDEA = JSON.stringify({
  name: 'Linsensuppe',
  servings: 2,
  prepMinutes: 25,
  ingredients: [{ name: 'Linsen, rot', amount: 150, unit: 'g' }],
  steps: ['Kochen.'],
});
const request = { mealLabel: 'Mittagessen', perServing: { kcal: 600, protein: 30 }, servings: 2, exclusions: [], wishes: [], note: '' };
const run = (signal?: AbortSignal) => requestRecipes({ apiKey: 'AIza-test', model: 'gemini-flash-latest', request, signal });

/** wie fetch: hängt, bis abgebrochen wird */
const hangUntilAborted = (signal: AbortSignal) =>
  new Promise((_, reject) => {
    const fail = () => reject(new DOMException('aborted', 'AbortError'));
    if (signal.aborted) fail();
    signal.addEventListener('abort', fail);
  });

beforeEach(() => {
  generateContent.mockReset();
  versions.length = 0;
});
afterEach(() => vi.useRealTimers());

describe('Rezeptanfrage', () => {
  it('bittet um wenig Nachdenken', async () => {
    generateContent.mockResolvedValue({ text: IDEA });
    const [idea] = await run();
    expect(idea.name).toBe('Linsensuppe');
    expect(generateContent.mock.calls[0][0].config.thinkingConfig).toEqual({ thinkingLevel: 'LOW' });
    expect(generateContent.mock.calls[0][0].config.responseJsonSchema).toBe(RECIPES_SCHEMA);
  });

  it('fragt ohne Denk-Einstellung nach, wenn das Modell sie ablehnt', async () => {
    generateContent
      .mockRejectedValueOnce(Object.assign(new Error('Thinking level is not supported for this model.'), { status: 400 }))
      .mockResolvedValueOnce({ text: IDEA });
    await expect(run()).resolves.toMatchObject([{ name: 'Linsensuppe' }]);
    expect(generateContent).toHaveBeenCalledTimes(2);
    expect(generateContent.mock.calls[1][0].config.thinkingConfig).toBeUndefined();
  });

  it('weicht zuletzt auf die Schnittstelle v1beta aus', async () => {
    const unknownField = Object.assign(new Error('{"error":{"code":400,"message":"Invalid JSON payload received. Unknown name \\"responseJsonSchema\\"","status":"INVALID_ARGUMENT"}}'), { status: 400 });
    generateContent.mockRejectedValueOnce(unknownField).mockRejectedValueOnce(unknownField).mockResolvedValueOnce({ text: IDEA });
    await expect(run()).resolves.toMatchObject([{ name: 'Linsensuppe' }]);
    expect(generateContent.mock.calls.map((c) => c[1])).toEqual([undefined, undefined, 'v1beta']);
  });

  it('meldet Googles Begründung, wenn alle Versuche scheitern', async () => {
    const unknownField = Object.assign(new Error('{"error":{"code":400,"message":"Unknown name \\"x\\"","status":"INVALID_ARGUMENT"}}'), { status: 400, name: 'ApiError' });
    generateContent.mockRejectedValue(unknownField);
    const e = (await run().catch((x: unknown) => x)) as GeminiError;
    expect(e.kind).toBe('unknown');
    expect(e.detail).toBe('ApiError: HTTP 400: INVALID_ARGUMENT: Unknown name "x"');
    expect(generateContent).toHaveBeenCalledTimes(6);
  });

  it('fragt ohne Schema weiter, wenn Google das Schema zu groß findet', async () => {
    const tooManyStates = Object.assign(
      new Error('{"error":{"code":400,"message":"The specified schema produces a constraint that has too many states for serving.","status":"INVALID_ARGUMENT"}}'),
      { status: 400, name: 'ApiError' },
    );
    generateContent.mockRejectedValueOnce(tooManyStates).mockResolvedValueOnce({ text: '```json\n' + JSON.stringify({ recipes: [JSON.parse(IDEA)] }) + '\n```' });
    await expect(run()).resolves.toMatchObject([{ name: 'Linsensuppe' }]);
    expect(generateContent).toHaveBeenCalledTimes(2);
    const second = generateContent.mock.calls[1][0];
    expect(second.config.responseJsonSchema).toBeUndefined();
    expect(second.config.responseMimeType).toBe('application/json');
    expect(second.contents).toContain(FORMAT_HINT);
    expect(generateContent.mock.calls[0][0].contents).not.toContain(FORMAT_HINT);
  });

  it('fragt bei falschem Schlüssel nicht doppelt', async () => {
    generateContent.mockRejectedValue(Object.assign(new Error('API key not valid.'), { status: 400 }));
    await expect(run()).rejects.toMatchObject({ kind: 'key' });
    expect(generateContent).toHaveBeenCalledTimes(1);
  });

  it('Safari-Netzwerkabbruch wird verständlich gemeldet, mit Details', async () => {
    generateContent.mockRejectedValue(new TypeError('Load failed'));
    const e = (await run().catch((x: unknown) => x)) as GeminiError;
    expect(e).toBeInstanceOf(GeminiError);
    expect(e.kind).toBe('network');
    expect(e.detail).toBe('TypeError: Load failed');
  });

  it('bricht nach dem Zeitlimit ab', async () => {
    vi.useFakeTimers();
    generateContent.mockImplementation(
      ({ config }: { config: { abortSignal: AbortSignal } }) => hangUntilAborted(config.abortSignal),
    );
    const p = run().catch((x: unknown) => x);
    await vi.advanceTimersByTimeAsync(REQUEST_TIMEOUT_MS + 10);
    expect(await p).toMatchObject({ kind: 'timeout' });
  });

  it('Abbrechen durch den Nutzer bleibt ein Abbruch', async () => {
    const ac = new AbortController();
    generateContent.mockImplementation(
      ({ config }: { config: { abortSignal: AbortSignal } }) => hangUntilAborted(config.abortSignal),
    );
    const p = run(ac.signal).catch((x: unknown) => x);
    await Promise.resolve();
    ac.abort();
    const e = (await p) as DOMException;
    expect(e).toBeInstanceOf(DOMException);
    expect(e.name).toBe('AbortError');
  });
});

describe('Bild zum Rezept', () => {
  const idea = { name: 'Linsensuppe', ingredients: [{ name: 'Linsen, rot', amount: 150, unit: 'g' as const }] };
  const image = { candidates: [{ content: { parts: [{ text: 'Hier ist dein Bild' }, { inlineData: { mimeType: 'image/png', data: 'iVBOR' } }] } }] };

  it('liefert das Bild als data-URL und bittet um Bild und Text', async () => {
    generateContent.mockResolvedValue(image);
    const url = await requestRecipeImage({ apiKey: 'AIza-test', model: 'gemini-9-flash-image', idea });
    expect(url).toBe('data:image/png;base64,iVBOR');
    const config = generateContent.mock.calls[0][0].config;
    expect(config.responseModalities).toEqual(['TEXT', 'IMAGE']);
    expect(config.imageConfig).toEqual({ aspectRatio: '4:3' });
  });

  it('fragt ohne Seitenverhältnis nach, wenn das Modell es nicht kennt', async () => {
    generateContent.mockRejectedValueOnce(Object.assign(new Error('Unknown name "imageConfig"'), { status: 400 })).mockResolvedValueOnce(image);
    await expect(requestRecipeImage({ apiKey: 'AIza-test', model: 'gemini-9-flash-image', idea })).resolves.toMatch(/^data:image\/png/);
    expect(generateContent.mock.calls[1][0].config.imageConfig).toBeUndefined();
  });

  it('ohne Bild in der Antwort: unbrauchbar', async () => {
    generateContent.mockResolvedValue({ candidates: [{ content: { parts: [{ text: 'Leider nicht' }] } }] });
    await expect(requestRecipeImage({ apiKey: 'AIza-test', model: 'gemini-9-flash-image', idea })).rejects.toMatchObject({ kind: 'invalid' });
  });
});
