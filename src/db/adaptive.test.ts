import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from './db';
import { addEntries } from './diary';
import { saveProfile } from './profile';
import { getSettings, setSettings } from './settings';
import { decideCheckIn, loadCheckIn, markConfettiShown, resetTdee, undoCheckIn } from './adaptive';
import { adjustTdee } from '../lib/calc/adaptive';
import { DEFAULT_RATE } from '../lib/calc/energy';
import { dateRange, diffDays } from '../lib/date';

const DIET_START = '2026-11-02';

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
  await saveProfile({
    sex: 'male',
    birthDate: '1991-06-01',
    heightCm: 180,
    weightKg: 90,
    goalWeightKg: 80,
    palLevel: 2,
    ratePerWeekKg: DEFAULT_RATE,
    bmrFormula: 'mifflin',
    dietStart: DIET_START,
  });
  // Trend = Gewicht (α = 1), damit die Erwartung exakt ist
  await setSettings({ trendAlpha: 1 });
  const dates = dateRange(DIET_START, '2026-12-01');
  await db.weights.bulkPut(dates.map((date) => ({ date, kg: 90 - 0.1 * diffDays(DIET_START, date) })));
  await addEntries(
    dates.map((date) => ({
      date,
      meal: 'lunch' as const,
      type: 'quick' as const,
      label: 'Quick-Add',
      nutrients: { kcal: 2000, protein: 120, fat: 70, carbs: 220 },
    })),
  );
});

describe('Wochen-Check-in', () => {
  it('schätzt aus den drei Wochen nach der ersten Woche und dämpft den Startwert', async () => {
    const c = await loadCheckIn('2026-12-02');
    expect(c).not.toBeNull();
    if (!c || !c.result.ok) throw new Error('keine Schätzung');
    expect(c.weekStart).toBe('2026-11-30');
    expect(c.windowEnd).toBe('2026-11-29');
    expect(c.result.estimate.windowStart).toBe('2026-11-09');
    expect(c.result.estimate.rawTdee).toBeCloseTo(2770, 6);
    expect(c.isStart).toBe(true);
    expect(c.previous).toBe(c.start.value);
    expect(c.start.sport).toBe(0);
    expect(c.next).toBe(adjustTdee(c.previous, 2770, 0.3, 150));
    expect(c.nextTarget).toBe(Math.round((c.next as number) - c.deficit));
    expect(c.due).toBe(true);
    expect(c.confetti).toBe(true);
    // Trend 87,1 kg (letzte Wiegung 01.12.), 0,7 kg/Woche → 7,1 / 0,7 = 10,1 → etwa 11 Wochen bis 80 kg
    expect(c.weeksToGoal).toBe(11);
  });

  it('Übernehmen speichert den Wert, Rückgängig stellt alles wieder her', async () => {
    const c = await loadCheckIn('2026-12-02');
    const d = await decideCheckIn(c!, true);
    expect(d).not.toBeNull();
    expect((await getSettings()).acceptedTdee).toBe(c!.next);
    const after = await loadCheckIn('2026-12-02');
    expect(after!.due).toBe(false);
    expect(after!.record?.accepted).toBe(true);
    expect(after!.isStart).toBe(false);
    expect(after!.nextCheckIn).toBe('2026-12-07');

    await undoCheckIn(d!);
    expect((await getSettings()).acceptedTdee).toBeNull();
    expect((await loadCheckIn('2026-12-02'))!.due).toBe(true);
  });

  it('Alten Wert behalten ändert den Verbrauch nicht', async () => {
    const c = await loadCheckIn('2026-12-02');
    await decideCheckIn(c!, false);
    expect((await getSettings()).acceptedTdee).toBeNull();
    const after = await loadCheckIn('2026-12-02');
    expect(after!.due).toBe(false);
    expect(after!.history[0]).toMatchObject({ accepted: false, tdee: c!.previous, previous: c!.previous });
  });

  it('Konfetti höchstens einmal pro Woche, Zurücksetzen auf den Startwert', async () => {
    await markConfettiShown('2026-11-30');
    expect((await loadCheckIn('2026-12-02'))!.confetti).toBe(false);
    await setSettings({ acceptedTdee: 2600 });
    expect(await resetTdee()).toBe(2600);
    expect((await getSettings()).acceptedTdee).toBeNull();
  });

  it('zu früh: kein Check-in, nächster Termin nach drei Wochen', async () => {
    const c = await loadCheckIn('2026-11-18');
    expect(c!.result).toMatchObject({ ok: false, reason: 'too-early' });
    expect(c!.due).toBe(false);
    expect(c!.nextCheckIn).toBe('2026-11-23');
  });

  it('ausgeschaltet: nie fällig', async () => {
    await setSettings({ adaptiveEnabled: false });
    expect((await loadCheckIn('2026-12-02'))!.due).toBe(false);
  });
});
