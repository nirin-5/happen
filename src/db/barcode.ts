// Barcode → Lebensmittel: zuerst lokal (eigene und schon abgerufene Produkte), dann Open Food Facts.
import { db } from './db';
import { saveFood } from './foods';
import type { Food } from './types';
import { eanVariants, fetchOffProduct, OffError } from '../lib/off';

export type BarcodeLookup =
  | { kind: 'found'; food: Food; cached: boolean }
  | { kind: 'not_found'; ean: string; name?: string; brand?: string }
  | { kind: 'error'; ean: string; reason: 'offline' | 'server' | 'rate'; waitSec?: number };

/** Lokal gespeichertes Lebensmittel zu einem Barcode; eigene vor Open Food Facts */
export async function findFoodByEan(ean: string): Promise<Food | undefined> {
  const list = await db.foods.where('ean').anyOf(eanVariants(ean)).toArray();
  return list.sort((a, b) => (a.source === 'custom' ? -1 : 0) - (b.source === 'custom' ? -1 : 0))[0];
}

export async function lookupBarcode(ean: string, signal?: AbortSignal): Promise<BarcodeLookup> {
  const local = await findFoodByEan(ean);
  if (local) return { kind: 'found', food: local, cached: true };
  try {
    const r = await fetchOffProduct(ean, signal);
    if (r.kind === 'found') {
      const food = await saveFood(r.food);
      return { kind: 'found', food, cached: false };
    }
    if (r.kind === 'incomplete') return { kind: 'not_found', ean, name: r.name, brand: r.brand };
    return { kind: 'not_found', ean };
  } catch (e) {
    if (e instanceof OffError) return { kind: 'error', ean, reason: e.reason, waitSec: e.waitSec };
    throw e;
  }
}
