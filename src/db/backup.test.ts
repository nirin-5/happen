import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from './db';
import {
  BackupError,
  backupFileName,
  createBackup,
  isBackupDue,
  parseBackup,
  restoreBackup,
  summarizeBackup,
} from './backup';
import { getSettings, setSettings } from './settings';
import type { DiaryEntry, Food, Profile } from './types';

const DAY = 86_400_000;

const profile: Profile = {
  id: 'me',
  sex: 'male',
  birthDate: '1990-05-17',
  heightCm: 182,
  weightKg: 92.4,
  goalWeightKg: 82,
  palLevel: 2,
  ratePerWeekKg: 0.45,
  bmrFormula: 'mifflin',
  dietStart: '2026-12-01',
  updatedAt: 1,
} as Profile;

const blsFood: Food = {
  id: 'bls:C133000',
  source: 'bls',
  name: 'Haferflocken',
  per100g: { kcal: 368, protein: 13.5, fat: 7, carbs: 58.7 },
  servings: [{ label: 'EL', grams: 10 }],
  updatedAt: 0,
};
const customFood: Food = {
  id: 'custom:1',
  source: 'custom',
  name: 'Omas Kuchen',
  per100g: { kcal: 320, protein: 5, fat: 15, carbs: 40 },
  servings: [],
  updatedAt: 2,
};
const entry: DiaryEntry = {
  id: 'e1',
  date: '2026-12-10',
  meal: 'breakfast',
  type: 'food',
  refId: 'bls:C133000',
  grams: 60,
  label: 'Haferflocken',
  nutrients: { kcal: 221, protein: 8.1, fat: 4.2, carbs: 35.2 },
  createdAt: 1000,
} as DiaryEntry;

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
  await db.profile.put(profile);
  await db.foods.bulkPut([blsFood, { ...blsFood, id: 'bls:X', name: 'Apfel', servings: [] }, customFood]);
  await db.diaryEntries.put(entry);
  await db.weights.put({ date: '2026-12-10', kg: 92.1 });
  await setSettings({ creditShare: 0.6, geminiKey: 'geheim', blsVersion: '4.0', lastBackupAt: 5 });
});

describe('Backup', () => {
  it('exportiert eigene Daten ohne BLS-Lebensmittel und ohne Gemini-Schlüssel', async () => {
    const b = await createBackup('1.0.0', new Date('2026-12-13T10:00:00Z'));
    expect(b.format).toBe('happen-backup');
    expect(b.data.foods.map((f) => (f as Food).id)).toEqual(['custom:1']);
    expect(b.blsServings).toEqual([{ id: 'bls:C133000', servings: [{ label: 'EL', grams: 10 }] }]);
    expect(b.settings.creditShare).toBe(0.6);
    expect(JSON.stringify(b)).not.toContain('geheim');
    expect(b.settings).not.toHaveProperty('blsVersion');
    expect(b.data.diaryEntries).toHaveLength(1);
    expect(b.exportedAt).toBe('2026-12-13T10:00:00.000Z');
  });

  it('übersteht Export → Löschen → Import unverändert', async () => {
    const b = await createBackup('1.0.0');
    const text = JSON.stringify(b);
    // andere Daten anlegen, die ersetzt werden sollen
    await db.diaryEntries.put({ ...entry, id: 'e2', date: '2026-12-11' });
    await db.foods.update('bls:C133000', { servings: [] });
    await db.foods.put({ ...customFood, id: 'custom:2', name: 'Weg damit' });
    await setSettings({ creditShare: 0.2 });

    await restoreBackup(parseBackup(text));

    expect((await db.diaryEntries.toArray()).map((e) => e.id)).toEqual(['e1']);
    expect((await db.foods.get('bls:C133000'))?.servings).toEqual([{ label: 'EL', grams: 10 }]);
    expect(await db.foods.get('custom:2')).toBeUndefined();
    expect(await db.foods.get('bls:X')).toBeDefined();
    const s = await getSettings();
    expect(s.creditShare).toBe(0.6);
    expect(s.geminiKey).toBe('geheim');
    expect(s.blsVersion).toBe('4.0');
    expect(await db.profile.get('me')).toMatchObject({ heightCm: 182 });
  });

  it('lehnt fremde, beschädigte und zu neue Dateien mit verständlicher Meldung ab', () => {
    expect(() => parseBackup('kein json')).toThrow(BackupError);
    expect(() => parseBackup('{"format":"anders"}')).toThrow('keine Happen-Sicherung');
    expect(() => parseBackup('{"format":"happen-backup","version":99,"data":{}}')).toThrow('neueren Happen-Version');
    const bad = { format: 'happen-backup', version: 1, data: { diaryEntries: [{ id: 'x', date: '2026-01-01' }] } };
    expect(() => parseBackup(JSON.stringify(bad))).toThrow('ungültigen Datensatz');
  });

  it('übernimmt keine unbekannten oder gerätebezogenen Einstellungen', () => {
    const f = { format: 'happen-backup', version: 1, data: {}, settings: { geminiKey: 'x', foo: 1, fatPct: 25 } };
    const b = parseBackup(JSON.stringify(f));
    expect(b.settings).toEqual({ fatPct: 25 });
  });

  it('fasst den Inhalt zusammen', async () => {
    const s = summarizeBackup(await createBackup('1.0.0'));
    expect(s).toMatchObject({ entries: 1, days: 1, foods: 1, weights: 1, hasProfile: true });
  });

  it('benennt die Datei mit Datum', () => {
    expect(backupFileName(new Date(2026, 11, 3))).toBe('happen-backup-2026-12-03.json');
  });
});

describe('Backup-Erinnerung', () => {
  const now = Date.UTC(2026, 11, 13);
  it('erscheint nach mehr als 7 Tagen seit der letzten Sicherung', () => {
    expect(isBackupDue({ lastBackupAt: now - 8 * DAY, firstDataAt: 0, snoozedUntil: null, now })).toBe(true);
    expect(isBackupDue({ lastBackupAt: now - 6 * DAY, firstDataAt: 0, snoozedUntil: null, now })).toBe(false);
  });
  it('zählt ohne Sicherung ab dem ersten Eintrag', () => {
    expect(isBackupDue({ lastBackupAt: null, firstDataAt: now - 2 * DAY, snoozedUntil: null, now })).toBe(false);
    expect(isBackupDue({ lastBackupAt: null, firstDataAt: now - 9 * DAY, snoozedUntil: null, now })).toBe(true);
    expect(isBackupDue({ lastBackupAt: null, firstDataAt: null, snoozedUntil: null, now })).toBe(false);
  });
  it('lässt sich auf später verschieben', () => {
    expect(isBackupDue({ lastBackupAt: now - 30 * DAY, firstDataAt: 0, snoozedUntil: now + 1000, now })).toBe(false);
  });
});
