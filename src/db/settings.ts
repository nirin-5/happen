// Einstellungen als Schlüssel/Wert-Paare mit typisierten Standardwerten.
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from './db';
import { DEFAULT_MEAL_TIMES, type MealId, type MealTimeBounds } from '../lib/meals';
import type { MicroKey } from './types';
import type { ThemeId } from '../lib/themes';

export interface Settings {
  /** Anteil der Sport-Nettokalorien, der aufs Tagesziel kommt (0–1) */
  creditShare: number;
  /** Prozentverteilung des Tagesziels auf die Mahlzeiten */
  mealSplit: Record<MealId, number>;
  mealTimes: MealTimeBounds;
  proteinPerKg: number;
  proteinBasis: 'current' | 'goal';
  fatPct: number;
  fiberG: number;
  /** Glättung des Gewichtstrends */
  trendAlpha: number;
  microSelection: MicroKey[];
  zincPhytate: 'low' | 'medium' | 'high';
  /** lernender Verbrauch */
  adaptiveEnabled: boolean;
  adaptiveDamping: number;
  adaptiveMaxChange: number;
  /** zuletzt bestätigter Verbrauch (TDEE); null = noch Startwert aus dem Profil */
  acceptedTdee: number | null;
  geminiKey: string;
  geminiModel: string;
  /** Modelle, die bei der letzten Prüfung mit dem Schlüssel funktioniert haben */
  geminiModels: string[];
  geminiCheckedAt: number | null;
  /** Bildmodell, das bei der Prüfung geantwortet hat; leer = keins */
  geminiImageModel: string;
  /** Bilder zu Rezeptideen erzeugen */
  geminiImages: boolean;
  lastBackupAt: number | null;
  backupBannerSnoozedUntil: number | null;
  blsVersion: string | null;
  persistRequested: boolean;
  lastConfettiWeek: string | null;
  /** Design der App (Mehr → Design) */
  theme: ThemeId;
  /** Hinweis auf die neuen Designs schon gesehen */
  designHintSeen: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  creditShare: 0.5,
  mealSplit: { breakfast: 25, lunch: 35, dinner: 30, snack: 10 },
  mealTimes: DEFAULT_MEAL_TIMES,
  proteinPerKg: 1.8,
  proteinBasis: 'current',
  fatPct: 30,
  fiberG: 30,
  trendAlpha: 0.1,
  microSelection: ['vitD', 'vitB12', 'folate', 'vitC', 'iron', 'calcium', 'magnesium', 'zinc', 'iodine', 'potassium', 'sodium'],
  zincPhytate: 'medium',
  adaptiveEnabled: true,
  adaptiveDamping: 0.3,
  adaptiveMaxChange: 150,
  acceptedTdee: null,
  geminiKey: '',
  geminiModel: 'gemini-flash-latest',
  geminiModels: [],
  geminiCheckedAt: null,
  geminiImageModel: '',
  geminiImages: true,
  lastBackupAt: null,
  backupBannerSnoozedUntil: null,
  blsVersion: null,
  persistRequested: false,
  lastConfettiWeek: null,
  theme: 'kuerbis',
  designHintSeen: false,
};

export async function getSettings(): Promise<Settings> {
  const rows = await db.settings.toArray();
  const out: Record<string, unknown> = { ...DEFAULT_SETTINGS };
  for (const r of rows) if (r.key in DEFAULT_SETTINGS) out[r.key] = r.value;
  return out as unknown as Settings;
}

export async function setSetting<K extends keyof Settings>(key: K, value: Settings[K]): Promise<void> {
  await db.settings.put({ key, value });
}

export async function setSettings(patch: Partial<Settings>): Promise<void> {
  await db.settings.bulkPut(Object.entries(patch).map(([key, value]) => ({ key, value })));
}

/** Live-Einstellungen; liefert bis zum ersten Lesen die Standardwerte. */
export function useSettings(): Settings {
  return useLiveQuery(getSettings, [], DEFAULT_SETTINGS);
}
