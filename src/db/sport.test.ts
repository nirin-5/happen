import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from './db';
import { addActivity, saveWorkoutTemplate, updateActivity } from './sport';
import { sportNetForDate } from './plan';
import { bmrMifflin } from '../lib/calc/energy';
import type { Profile } from './types';

const profile = {
  id: 'me',
  sex: 'male',
  birthDate: '1986-12-13',
  heightCm: 180,
  weightKg: 82,
  goalWeightKg: 76,
  palLevel: 2,
  ratePerWeekKg: 0.45,
  bmrFormula: 'mifflin',
  dietStart: '2026-12-01',
  updatedAt: 1,
} as Profile;

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
  await db.profile.put(profile);
  await db.weights.put({ date: '2026-12-10', kg: 80 });
});

describe('Sport-Einträge', () => {
  it('rechnen mit dem Gewicht und Grundumsatz des Tages', async () => {
    const log = await addActivity({ date: '2026-12-13', activityId: 'fussball', minutes: 90, level: 'medium' });
    const bmr = bmrMifflin('male', 80, 180, 40);
    expect(log).toMatchObject({ code: '15610', met: 7, kcalGross: 840 });
    expect(log.kcalNet).toBe(Math.round(840 - (bmr / 24) * 1.5));
    expect((await sportNetForDate('2026-12-13')).net).toBe(log.kcalNet);
  });

  it('berechnen beim Bearbeiten neu und behalten die Erstellzeit', async () => {
    const log = await addActivity({ date: '2026-12-13', activityId: 'laufen', minutes: 30, level: 'light' });
    const upd = await updateActivity(log.id, { date: '2026-12-13', activityId: 'laufen', minutes: 30, level: 'high' });
    expect(upd).toMatchObject({ id: log.id, createdAt: log.createdAt, code: '12090', met: 12, kcalGross: 480 });
  });

  it('legen Vorlagen nicht doppelt an', async () => {
    const t = { activityId: 'fussball', minutes: 90, level: 'medium' as const };
    expect(await saveWorkoutTemplate(t)).toBe('saved');
    expect(await saveWorkoutTemplate(t)).toBe('exists');
    expect(await db.workoutTemplates.count()).toBe(1);
  });
});
