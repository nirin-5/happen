// Open Food Facts (API v3): Produkt per Barcode abrufen und in ein Lebensmittel umwandeln.
// Nur Abruf per EAN, keine Suche beim Tippen (Limit: 15 Produktabfragen pro Minute).
import type { Food, Nutrients, Serving } from '../db/types';

const OFF_URL = 'https://world.openfoodfacts.org/api/v3/product/';
const OFF_FIELDS = [
  'code',
  'product_name',
  'product_name_de',
  'generic_name_de',
  'brands',
  'quantity',
  'product_quantity',
  'product_quantity_unit',
  'serving_size',
  'serving_quantity',
  'nutrition_data_per',
  'nutriments',
].join(',');

export type OffFood = Omit<Food, 'updatedAt'>;

export type OffResult =
  | { kind: 'found'; food: OffFood }
  /** Produkt bekannt, aber Nährwerte fehlen oder sind unplausibel */
  | { kind: 'incomplete'; ean: string; name?: string; brand?: string }
  | { kind: 'not_found'; ean: string };

export class OffError extends Error {
  constructor(
    readonly reason: 'offline' | 'server' | 'rate',
    readonly waitSec = 0,
  ) {
    super(reason);
  }
}

// ---------- Barcode ----------

/** Prüfziffer für EAN-8, UPC-A (12), EAN-13 und GTIN-14 */
export function isValidGtin(digits: string): boolean {
  if (!/^\d+$/.test(digits) || ![8, 12, 13, 14].includes(digits.length)) return false;
  const nums = digits.split('').map(Number);
  const check = nums.pop()!;
  let sum = 0;
  nums.reverse().forEach((n, i) => {
    sum += n * (i % 2 === 0 ? 3 : 1);
  });
  return (10 - (sum % 10)) % 10 === check;
}

/** Eingabe säubern und prüfen. UPC-A (12 Stellen) wird wie bei Open Food Facts auf 13 Stellen ergänzt. */
export function normalizeEan(input: string): string | null {
  const d = input.replace(/\D/g, '');
  if (!isValidGtin(d)) return null;
  return d.length === 12 ? `0${d}` : d;
}

/** Schreibweisen, unter denen derselbe Code gespeichert sein kann */
export function eanVariants(ean: string): string[] {
  const out = new Set([ean]);
  if (ean.length === 13 && ean.startsWith('0')) out.add(ean.slice(1));
  if (ean.length === 12) out.add(`0${ean}`);
  return [...out];
}

// ---------- Umwandlung ----------

function num(v: unknown): number | undefined {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v.replace(',', '.')) : NaN;
  return Number.isFinite(n) ? n : undefined;
}

function text(v: unknown): string | undefined {
  return typeof v === 'string' && v.trim() ? v.trim() : undefined;
}

const round = (n: number, d = 1) => Math.round(n * 10 ** d) / 10 ** d;

function toGrams(amount: number | undefined, unit: string | undefined): number | undefined {
  if (amount == null || amount <= 0) return undefined;
  const u = (unit ?? 'g').toLowerCase();
  if (u === 'g' || u === 'ml') return amount;
  if (u === 'kg' || u === 'l') return amount * 1000;
  if (u === 'cl') return amount * 10;
  return undefined;
}

export function parseOffResponse(json: unknown, ean: string): OffResult {
  const j = (json ?? {}) as { status?: string; result?: { id?: string }; product?: Record<string, unknown> };
  const p = j.product;
  if (!p || j.result?.id === 'product_not_found' || j.status === 'failure') return { kind: 'not_found', ean };

  const name = text(p.product_name_de) ?? text(p.product_name) ?? text(p.generic_name_de);
  const brand = text(p.brands)?.split(',')[0]?.trim() || undefined;
  const n = (p.nutriments ?? {}) as Record<string, unknown>;

  let kcal = num(n['energy-kcal_100g']);
  if (kcal == null) {
    const kj = num(n['energy-kj_100g']) ?? num(n['energy_100g']);
    if (kj != null) kcal = kj / 4.184;
  }
  const protein = num(n.proteins_100g);
  const fat = num(n.fat_100g);
  const carbs = num(n.carbohydrates_100g);
  const sodium = num(n.sodium_100g);
  const salt = num(n.salt_100g) ?? (sodium != null ? sodium * 2.5 : undefined);

  const macrosKnown = protein != null && fat != null && carbs != null;
  const plausible =
    kcal != null &&
    kcal >= 0 &&
    kcal <= 950 &&
    [protein, fat, carbs].every((v) => v == null || (v >= 0 && v <= 100)) &&
    (macrosKnown ? protein + fat + carbs <= 105 : kcal === 0);
  if (!name || !plausible) return { kind: 'incomplete', ean, name, brand };

  const per100g: Nutrients = {
    kcal: round(kcal!, 0),
    protein: round(protein ?? 0),
    fat: round(fat ?? 0),
    carbs: round(carbs ?? 0),
    fiber: num(n.fiber_100g),
    sugar: num(n.sugars_100g),
    satFat: num(n['saturated-fat_100g']),
    salt: salt != null ? round(salt, 2) : undefined,
  };

  const unit = text(p.product_quantity_unit)?.toLowerCase();
  const quantity = text(p.quantity) ?? '';
  const liquid =
    unit === 'ml' || unit === 'cl' || unit === 'l' || text(p.nutrition_data_per) === '100ml' || /\d\s*(ml|cl|l)\b/i.test(quantity);

  const servings: Serving[] = [];
  const serving = num(p.serving_quantity);
  if (serving != null && serving > 0 && serving <= 2000) servings.push({ label: 'Portion', grams: round(serving) });
  const pack = toGrams(num(p.product_quantity), unit);
  if (pack != null && pack <= 5000 && !servings.some((s) => Math.abs(s.grams - pack) < 0.5)) {
    servings.push({ label: 'Packung', grams: round(pack) });
  }

  return {
    kind: 'found',
    food: {
      id: `off:${ean}`,
      source: 'off',
      name,
      brand,
      ean,
      liquid,
      per100g,
      servings,
      hasMicros: false,
    },
  };
}

// ---------- Abruf ----------

/** Gleitendes Fenster: höchstens `max` Abrufe pro `windowMs` */
export class RateLimiter {
  private stamps: number[] = [];
  constructor(
    private readonly max = 15,
    private readonly windowMs = 60_000,
  ) {}

  /** 0 = Abruf erlaubt (und gezählt), sonst Wartezeit in ms */
  take(now = Date.now()): number {
    this.stamps = this.stamps.filter((t) => now - t < this.windowMs);
    if (this.stamps.length >= this.max) return this.windowMs - (now - this.stamps[0]);
    this.stamps.push(now);
    return 0;
  }
}

const limiter = new RateLimiter();

export async function fetchOffProduct(ean: string, signal?: AbortSignal): Promise<OffResult> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new OffError('offline');
  const wait = limiter.take();
  if (wait > 0) throw new OffError('rate', Math.ceil(wait / 1000));
  let res: Response;
  try {
    // App-Kennung laut OFF-Doku; bewusst ohne Kontaktdaten
    res = await fetch(`${OFF_URL}${encodeURIComponent(ean)}?fields=${OFF_FIELDS}`, {
      headers: { 'X-User-Agent': `Happen/${__APP_VERSION__}` },
      signal,
    });
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e;
    throw new OffError('offline');
  }
  if (res.status === 404) return { kind: 'not_found', ean };
  if (res.status === 429) throw new OffError('rate', 60);
  if (!res.ok) throw new OffError('server');
  try {
    return parseOffResponse(await res.json(), ean);
  } catch {
    throw new OffError('server');
  }
}
