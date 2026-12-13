// Datensicherung: Export aller eigenen Daten als JSON, Prüfung und Wiederherstellung.
// BLS-Lebensmittel sind Teil der App und werden nicht exportiert, nur selbst angelegte Portionen dazu.
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from './db';
import { emit } from './events';
import { DEFAULT_SETTINGS, getSettings, setSetting, setSettings, type Settings } from './settings';
import type { Serving } from './types';

export const BACKUP_FORMAT = 'happen-backup';
export const BACKUP_VERSION = 1;
/** Erinnerung, wenn die letzte Sicherung älter ist */
export const BACKUP_INTERVAL_DAYS = 7;
const DAY_MS = 86_400_000;

const TABLES = [
  'profile',
  'foods',
  'diaryEntries',
  'recipes',
  'mealTemplates',
  'activityLogs',
  'workoutTemplates',
  'weights',
  'bodyMeasures',
  'exclusions',
  'tdeeHistory',
  'ingredientMap',
  'weekPlans',
] as const;
type TableName = (typeof TABLES)[number];

/** Gerätebezogene Einstellungen, die nicht in die Sicherung gehören (der Gemini-Schlüssel bleibt nur auf dem Gerät) */
export const LOCAL_ONLY_SETTINGS: (keyof Settings)[] = ['geminiKey', 'geminiModels', 'geminiCheckedAt', 'blsVersion', 'persistRequested', 'lastBackupAt', 'backupBannerSnoozedUntil'];

export interface BackupFile {
  format: typeof BACKUP_FORMAT;
  version: number;
  appVersion: string;
  exportedAt: string;
  data: Record<TableName, unknown[]>;
  settings: Partial<Settings>;
  /** eigene Portionen zu BLS-Lebensmitteln */
  blsServings: { id: string; servings: Serving[] }[];
}

export class BackupError extends Error {}

export async function createBackup(appVersion: string, now = new Date()): Promise<BackupFile> {
  return db.transaction('r', [...TABLES.map((t) => db[t]), db.settings], async () => {
    const data = {} as Record<TableName, unknown[]>;
    for (const t of TABLES) {
      data[t] = t === 'foods' ? await db.foods.where('source').notEqual('bls').toArray() : await db[t].toArray();
    }
    const blsServings = (await db.foods.where('source').equals('bls').toArray())
      .filter((f) => f.servings.length > 0)
      .map((f) => ({ id: f.id, servings: f.servings }));
    const all = await getSettings();
    const settings: Partial<Settings> = {};
    for (const k of Object.keys(all) as (keyof Settings)[]) {
      if (!LOCAL_ONLY_SETTINGS.includes(k)) (settings as Record<string, unknown>)[k] = all[k];
    }
    return { format: BACKUP_FORMAT, version: BACKUP_VERSION, appVersion, exportedAt: now.toISOString(), data, settings, blsServings };
  });
}

export function backupFileName(now = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `happen-backup-${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}.json`;
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isStr = (v: unknown): v is string => typeof v === 'string';

/** Mindestprüfung je Tabelle, damit eine fremde oder beschädigte Datei nichts kaputt macht */
const ROW_CHECKS: Partial<Record<TableName, (r: Record<string, unknown>) => boolean>> = {
  profile: (r) => r.id === 'me' && isNum(r.heightCm) && isNum(r.weightKg),
  foods: (r) => isStr(r.id) && isStr(r.name) && isObj(r.per100g) && isNum(r.per100g.kcal) && Array.isArray(r.servings),
  diaryEntries: (r) => isStr(r.id) && isStr(r.date) && isStr(r.meal) && isObj(r.nutrients) && isNum(r.nutrients.kcal),
  weights: (r) => isStr(r.date) && isNum(r.kg),
  activityLogs: (r) => isStr(r.id) && isStr(r.date) && isNum(r.minutes),
  recipes: (r) =>
    isStr(r.id) &&
    isStr(r.name) &&
    isNum(r.servings) &&
    Array.isArray(r.ingredients) &&
    r.ingredients.every((i: unknown) => isObj(i) && isStr(i.name) && isNum(i.grams)),
  mealTemplates: (r) =>
    isStr(r.id) &&
    isStr(r.name) &&
    Array.isArray(r.items) &&
    r.items.every((i: unknown) => isObj(i) && isStr(i.label) && isObj(i.nutrients) && isNum(i.nutrients.kcal)),
  exclusions: (r) => isStr(r.id) && isStr(r.term) && (r.foodId === undefined || isStr(r.foodId)),
  weekPlans: (r) =>
    isStr(r.id) &&
    isStr(r.start) &&
    isNum(r.days) &&
    Array.isArray(r.meals) &&
    Array.isArray(r.items) &&
    r.items.every((i: unknown) => isObj(i) && isStr(i.id) && isStr(i.date) && isStr(i.meal) && isStr(i.name) && Array.isArray(i.ingredients)),
};

export function parseBackup(text: string): BackupFile {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new BackupError('Die Datei ist keine gültige Happen-Sicherung (kein JSON).');
  }
  if (!isObj(raw) || raw.format !== BACKUP_FORMAT) throw new BackupError('Die Datei ist keine Happen-Sicherung.');
  if (!isNum(raw.version) || raw.version > BACKUP_VERSION)
    throw new BackupError('Diese Sicherung stammt aus einer neueren Happen-Version. Bitte aktualisiere die App zuerst.');
  if (!isObj(raw.data)) throw new BackupError('Die Sicherung ist unvollständig.');
  const data = {} as Record<TableName, unknown[]>;
  for (const t of TABLES) {
    const rows = raw.data[t] ?? [];
    if (!Array.isArray(rows)) throw new BackupError(`Die Sicherung ist beschädigt (${t}).`);
    const check = ROW_CHECKS[t];
    for (const r of rows) {
      if (!isObj(r) || (check && !check(r))) throw new BackupError(`Die Sicherung enthält einen ungültigen Datensatz (${t}).`);
    }
    // ältere Sicherungen: Rezeptbilder gibt es nicht mehr
    data[t] = t === 'recipes' ? rows.map(({ image: _image, ...r }) => r) : rows;
  }
  const settings: Partial<Settings> = {};
  if (isObj(raw.settings)) {
    for (const [k, v] of Object.entries(raw.settings)) {
      if (k in DEFAULT_SETTINGS && !LOCAL_ONLY_SETTINGS.includes(k as keyof Settings)) (settings as Record<string, unknown>)[k] = v;
    }
  }
  const blsServings = Array.isArray(raw.blsServings)
    ? raw.blsServings.filter((x): x is { id: string; servings: Serving[] } => isObj(x) && isStr(x.id) && Array.isArray(x.servings))
    : [];
  return {
    format: BACKUP_FORMAT,
    version: raw.version,
    appVersion: isStr(raw.appVersion) ? raw.appVersion : '?',
    exportedAt: isStr(raw.exportedAt) ? raw.exportedAt : '',
    data,
    settings,
    blsServings,
  };
}

export interface BackupSummary {
  exportedAt: Date | null;
  entries: number;
  days: number;
  foods: number;
  weights: number;
  activities: number;
  recipes: number;
  hasProfile: boolean;
}

export function summarizeBackup(b: BackupFile): BackupSummary {
  const dates = new Set((b.data.diaryEntries as { date: string }[]).map((e) => e.date));
  const t = Date.parse(b.exportedAt);
  return {
    exportedAt: Number.isFinite(t) ? new Date(t) : null,
    entries: b.data.diaryEntries.length,
    days: dates.size,
    foods: b.data.foods.length,
    weights: b.data.weights.length,
    activities: b.data.activityLogs.length,
    recipes: b.data.recipes.length,
    hasProfile: b.data.profile.length > 0,
  };
}

/** Ersetzt alle eigenen Daten durch die Sicherung. BLS-Daten und gerätebezogene Einstellungen bleiben. */
export async function restoreBackup(b: BackupFile): Promise<void> {
  await db.transaction('rw', [...TABLES.map((t) => db[t]), db.settings], async () => {
    for (const t of TABLES) {
      if (t === 'foods') await db.foods.where('source').notEqual('bls').delete();
      else await db[t].clear();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      if (b.data[t].length) await (db[t] as any).bulkPut(b.data[t]);
    }
    for (const { id, servings } of b.blsServings) await db.foods.update(id, { servings });
    const keep = await db.settings.where('key').anyOf(LOCAL_ONLY_SETTINGS as string[]).toArray();
    await db.settings.clear();
    await db.settings.bulkPut(keep);
    await setSettings(b.settings);
  });
  emit('foods');
  emit('diary');
}

export async function markBackupDone(now = Date.now()): Promise<void> {
  await setSettings({ lastBackupAt: now, backupBannerSnoozedUntil: null });
}

export async function snoozeBackupReminder(now = Date.now()): Promise<void> {
  await setSetting('backupBannerSnoozedUntil', now + DAY_MS);
}

/**
 * Erinnerung fällig? Bezug ist die letzte Sicherung, ohne Sicherung der erste Eintrag –
 * so erscheint der Hinweis nicht schon am ersten Tag.
 */
export function isBackupDue(opts: { lastBackupAt: number | null; firstDataAt: number | null; snoozedUntil: number | null; now: number }): boolean {
  const { lastBackupAt, firstDataAt, snoozedUntil, now } = opts;
  if (snoozedUntil != null && now < snoozedUntil) return false;
  const ref = lastBackupAt ?? firstDataAt;
  if (ref == null) return false;
  return now - ref > BACKUP_INTERVAL_DAYS * DAY_MS;
}

export function daysSince(ts: number, now = Date.now()): number {
  return Math.floor((now - ts) / DAY_MS);
}

export interface BackupReminder {
  due: boolean;
  lastBackupAt: number | null;
}

export function useBackupReminder(): BackupReminder | undefined {
  return useLiveQuery(async () => {
    const s = await getSettings();
    const first = await db.diaryEntries.orderBy('createdAt').first();
    return {
      due: isBackupDue({
        lastBackupAt: s.lastBackupAt,
        firstDataAt: first?.createdAt ?? null,
        snoozedUntil: s.backupBannerSnoozedUntil,
        now: Date.now(),
      }),
      lastBackupAt: s.lastBackupAt,
    };
  }, []);
}

export interface DataCounts {
  entries: number;
  days: number;
  foods: number;
  weights: number;
}

export function useDataCounts(): DataCounts | undefined {
  return useLiveQuery(async () => {
    const [entries, dates, foods, weights] = await Promise.all([
      db.diaryEntries.count(),
      db.diaryEntries.orderBy('date').uniqueKeys(),
      db.foods.where('source').notEqual('bls').count(),
      db.weights.count(),
    ]);
    return { entries, days: dates.length, foods, weights };
  }, []);
}
