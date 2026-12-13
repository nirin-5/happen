// Lebensmittel: BLS-Daten laden, eigene Lebensmittel, Suche.
import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, newId } from './db';
import { emit, subscribe } from './events';
import { getSettings, setSetting } from './settings';
import type { Food, MicroKey, Micros, Nutrients, Serving } from './types';
import { FoodSearch, makeDoc, type SearchDoc } from '../lib/search';
import { MICRO_KEYS } from '../data/micros';
import { isLikelyLiquid } from '../lib/liquids';

export const BLS_VERSION = '4.0';

interface BlsFile {
  version: string;
  fields: string[];
  foods: [string, string, string, (number | null)[]][];
}

export type BlsStatus = 'ready' | 'missing' | 'error';

function blsRowToFood(row: BlsFile['foods'][number], fields: string[], servings?: Serving[]): Food {
  const [code, name, nameEn, values] = row;
  const get = (k: string) => {
    const i = fields.indexOf(k);
    return i >= 0 ? values[i] : null;
  };
  const micros: Micros = {};
  for (const k of MICRO_KEYS) {
    const v = get(k);
    if (v != null) micros[k as MicroKey] = v;
  }
  const opt = (k: string) => get(k) ?? undefined;
  const per100g: Nutrients = {
    kcal: get('kcal') ?? 0,
    protein: get('protein') ?? 0,
    fat: get('fat') ?? 0,
    carbs: get('carbs') ?? 0,
    fiber: opt('fiber'),
    sugar: opt('sugar'),
    satFat: opt('satFat'),
    salt: opt('salt'),
    micros,
  };
  return {
    id: `bls:${code}`,
    source: 'bls',
    name,
    nameEn: nameEn || undefined,
    per100g,
    servings: servings ?? [],
    hasMicros: true,
    liquid: isLikelyLiquid(name),
    updatedAt: 0,
  };
}

/** Lädt die gebündelten BLS-Daten beim ersten Start in IndexedDB. */
export async function ensureBlsLoaded(onProgress?: (fraction: number) => void): Promise<BlsStatus> {
  const settings = await getSettings();
  if (settings.blsVersion === BLS_VERSION) return 'ready';
  let data: BlsFile;
  try {
    const res = await fetch(`${import.meta.env.BASE_URL}data/bls-${BLS_VERSION}.json`);
    if (!res.ok) return 'missing';
    data = await res.json();
  } catch {
    return 'missing';
  }
  try {
    const existing = await db.foods.where('source').equals('bls').toArray();
    const servingsById = new Map(existing.map((f) => [f.id, f.servings]));
    const foods = data.foods.map((r) => blsRowToFood(r, data.fields, servingsById.get(`bls:${r[0]}`)));
    const chunk = 800;
    for (let i = 0; i < foods.length; i += chunk) {
      await db.foods.bulkPut(foods.slice(i, i + chunk));
      onProgress?.(Math.min(1, (i + chunk) / foods.length));
    }
    await setSetting('blsVersion', BLS_VERSION);
    emit('foods');
    return 'ready';
  } catch (e) {
    console.error('BLS-Import fehlgeschlagen', e);
    return 'error';
  }
}

export async function getFood(id: string): Promise<Food | undefined> {
  return db.foods.get(id);
}

export function useFood(id: string | undefined): Food | undefined | null {
  return useLiveQuery(async () => (id ? ((await db.foods.get(id)) ?? null) : null), [id]);
}

export function useCustomFoods(): Food[] | undefined {
  return useLiveQuery(async () => {
    const list = await db.foods.where('source').anyOf('custom', 'off').toArray();
    return list.sort((a, b) => a.name.localeCompare(b.name, 'de'));
  }, []);
}

export function useFoodCount(): number | undefined {
  return useLiveQuery(() => db.foods.count(), []);
}

export async function saveFood(food: Omit<Food, 'id' | 'updatedAt'> & { id?: string }): Promise<Food> {
  const full: Food = { ...food, id: food.id ?? newId(food.source), updatedAt: Date.now() };
  await db.foods.put(full);
  emit('foods');
  return full;
}

export async function updateFoodServings(id: string, servings: Serving[]): Promise<void> {
  await db.foods.update(id, { servings, updatedAt: Date.now() });
  emit('foods');
}

export async function deleteFood(id: string): Promise<void> {
  await db.foods.delete(id);
  emit('foods');
}

export async function getFoodsByIds(ids: string[]): Promise<Map<string, Food>> {
  const list = await db.foods.bulkGet(ids);
  return new Map(list.filter((f): f is Food => !!f).map((f) => [f.id, f]));
}

// ---------- Suche ----------

let searchPromise: Promise<FoodSearch> | null = null;
subscribe('foods', () => {
  searchPromise = null;
});

async function buildSearch(): Promise<FoodSearch> {
  const docs: SearchDoc[] = [];
  await db.foods.each((f) => {
    docs.push(makeDoc({ id: f.id, name: f.name, brand: f.brand, source: f.source, kcal: f.per100g.kcal, liquid: f.liquid }));
  });
  return new FoodSearch(docs);
}

export function getFoodSearch(): Promise<FoodSearch> {
  searchPromise ??= buildSearch();
  return searchPromise;
}

/** Suchindex laden und bei Änderungen neu aufbauen */
export function useFoodSearchIndex(): FoodSearch | null {
  const [index, setIndex] = useState<FoodSearch | null>(null);
  useEffect(() => {
    let alive = true;
    const load = () => getFoodSearch().then((s) => alive && setIndex(s));
    load();
    const unsub = subscribe('foods', load);
    return () => {
      alive = false;
      unsub();
    };
  }, []);
  return index;
}
