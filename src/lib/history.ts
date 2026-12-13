// „Zuletzt“ und „Häufig“ (E5): aus dem eigenen Tagebuch, sortiert nach Mahlzeit und Tageszeit.
import type { DiaryEntry } from '../db/types';
import type { MealId } from './meals';

export interface HistoryItem {
  key: string;
  /** neuester Eintrag, bevorzugt aus der gewählten Mahlzeit (liefert Menge und Portion) */
  entry: DiaryEntry;
  count: number;
  mealCount: number;
  lastAt: number;
  score: number;
}

/** Gleiches Lebensmittel / gleicher Schnelleintrag → gleicher Schlüssel */
export function historyKey(e: DiaryEntry): string {
  if (e.type === 'quick') return `quick:${e.label.trim().toLowerCase()}:${Math.round(e.nutrients.kcal)}`;
  return e.refId ? `${e.type}:${e.refId}` : `${e.type}:${e.label.trim().toLowerCase()}`;
}

function minutesOf(ts: number): number {
  const d = new Date(ts);
  return d.getHours() * 60 + d.getMinutes();
}

function clockDistance(a: number, b: number): number {
  const d = Math.abs(a - b) % 1440;
  return Math.min(d, 1440 - d);
}

/**
 * Fasst Einträge pro Lebensmittel zusammen. Gewicht je Vorkommen:
 * gleiche Mahlzeit 1, andere Mahlzeit 0,25; eingetragen ±2 h um die jetzige Uhrzeit ×1,25.
 */
export function collectHistory(entries: DiaryEntry[], meal: MealId, nowMinutes: number): HistoryItem[] {
  const map = new Map<string, HistoryItem>();
  for (const e of entries) {
    const key = historyKey(e);
    const same = e.meal === meal;
    const weight = (same ? 1 : 0.25) * (clockDistance(minutesOf(e.createdAt), nowMinutes) <= 120 ? 1.25 : 1);
    const item = map.get(key);
    if (!item) {
      map.set(key, { key, entry: e, count: 1, mealCount: same ? 1 : 0, lastAt: e.createdAt, score: weight });
      continue;
    }
    item.count += 1;
    item.score += weight;
    if (same) item.mealCount += 1;
    item.lastAt = Math.max(item.lastAt, e.createdAt);
    const currentSame = item.entry.meal === meal;
    if ((same && !currentSame) || (same === currentSame && e.createdAt > item.entry.createdAt)) item.entry = e;
  }
  return [...map.values()];
}

/** Zuletzt: zuerst, was in dieser Mahlzeit gegessen wurde (neueste zuerst), dann der Rest */
export function rankRecent(items: HistoryItem[], limit = 30): { inMeal: HistoryItem[]; other: HistoryItem[] } {
  const byRecent = [...items].sort((a, b) => b.lastAt - a.lastAt).slice(0, limit);
  return { inMeal: byRecent.filter((i) => i.mealCount > 0), other: byRecent.filter((i) => i.mealCount === 0) };
}

/** Häufig: mindestens zweimal gegessen, nach Gewicht (Mahlzeit, Tageszeit) sortiert */
export function rankFrequent(items: HistoryItem[], limit = 30): HistoryItem[] {
  return items
    .filter((i) => i.count >= 2)
    .sort((a, b) => b.score - a.score || b.lastAt - a.lastAt)
    .slice(0, limit);
}
