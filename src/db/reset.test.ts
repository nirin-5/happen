import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from './db';
import { resetAll, resetEntries } from './reset';
import { getSettings, setSettings } from './settings';
import type { DiaryEntry, Food, Profile } from './types';

const profile = { id: 'me', sex: 'female', birthDate: '1990-05-17', heightCm: 170, weightKg: 70, goalWeightKg: 64, updatedAt: 1 } as Profile;
const bls: Food = { id: 'bls:C133000', source: 'bls', name: 'Haferflocken', per100g: { kcal: 368, protein: 13.5, fat: 7, carbs: 58.7 }, servings: [{ label: 'EL', grams: 10 }], updatedAt: 0 };
const custom: Food = { id: 'custom:1', source: 'custom', name: 'Omas Kuchen', per100g: { kcal: 320, protein: 5, fat: 15, carbs: 40 }, servings: [], updatedAt: 2 };
const entry = { id: 'e1', date: '2026-12-10', meal: 'breakfast', type: 'quick', label: 'Müsli', nutrients: { kcal: 300, protein: 9, fat: 6, carbs: 50 }, createdAt: 1 } as DiaryEntry;

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
  await db.profile.put(profile);
  await db.foods.bulkPut([bls, custom]);
  await db.diaryEntries.put(entry);
  await db.weights.put({ date: '2026-12-10', kg: 69.5 });
  await db.bodyMeasures.put({ date: '2026-12-10', waistCm: 80 });
  await db.activityLogs.put({ id: 'a1', date: '2026-12-10', activityId: 'laufen', level: 'medium', minutes: 30, met: 9, kcalGross: 300, kcalNet: 260, code: '12050', createdAt: 1 } as never);
  await db.workoutTemplates.put({ id: 'wt:1', activityId: 'laufen', minutes: 30, level: 'medium' });
  await db.recipes.put({ id: 'r1', name: 'Porridge', servings: 1, ingredients: [], steps: '', updatedAt: 1 } as never);
  await setSettings({ creditShare: 0.7, acceptedTdee: 2300, geminiKey: 'geheim', theme: 'emaille', blsVersion: '4.0' });
});

describe('Zurücksetzen', () => {
  it('nur Einträge: Tagebuch, Sport, Gewicht und Maße weg, Profil, Rezepte und Einstellungen bleiben', async () => {
    await resetEntries();
    expect(await db.diaryEntries.count()).toBe(0);
    expect(await db.weights.count()).toBe(0);
    expect(await db.bodyMeasures.count()).toBe(0);
    expect(await db.activityLogs.count()).toBe(0);
    expect(await db.profile.get('me')).toBeTruthy();
    expect(await db.recipes.count()).toBe(1);
    expect(await db.workoutTemplates.count()).toBe(1);
    expect(await db.foods.count()).toBe(2);
    const s = await getSettings();
    expect(s.creditShare).toBe(0.7);
    expect(s.acceptedTdee).toBeNull();
  });

  it('alles: eigene Daten und Einstellungen weg, BLS, Design und Gemini-Schlüssel bleiben', async () => {
    await resetAll();
    expect(await db.profile.count()).toBe(0);
    expect(await db.recipes.count()).toBe(0);
    expect(await db.workoutTemplates.count()).toBe(0);
    expect(await db.diaryEntries.count()).toBe(0);
    expect((await db.foods.toArray()).map((f) => [f.id, f.servings.length])).toEqual([['bls:C133000', 0]]);
    const s = await getSettings();
    expect(s.creditShare).toBe(0.5);
    expect(s.geminiKey).toBe('geheim');
    expect(s.theme).toBe('emaille');
    expect(s.blsVersion).toBe('4.0');
  });
});
