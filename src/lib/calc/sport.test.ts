import { describe, expect, it } from 'vitest';
import { customKcal, sportCredit, sportKcal } from './sport';
import { ACTIVITIES, CUSTOM_ACTIVITY, activityName } from '../../data/activities';

describe('Sportkalorien', () => {
  it('rechnet das Beispiel aus dem Konzept: 80 kg, BMR 1.780, 90 min Fußball mittel', () => {
    const { gross, net } = sportKcal(7.0, 80, 90, 1780);
    expect(gross).toBeCloseTo(840, 5);
    expect(net).toBeCloseTo(728.75, 2);
    expect(Math.round(sportCredit(net, 0.5))).toBe(364);
  });

  it('zieht nur den Ruheumsatz der Trainingszeit ab', () => {
    // 60 min bei MET 1 ≈ Ruhe: netto nahe 0, nie negativ
    expect(sportKcal(1, 70, 60, 1800).net).toBe(0);
    expect(sportKcal(5, 70, 0, 1800)).toEqual({ gross: 0, net: 0 });
  });

  it('begrenzt den Gutschrift-Anteil auf 0–100 %', () => {
    expect(sportCredit(400, 1.5)).toBe(400);
    expect(sportCredit(400, -1)).toBe(0);
    expect(sportCredit(-50, 0.5)).toBe(0);
  });
});

describe('Aktivitätskatalog', () => {
  it('hat je Aktivität drei verschiedene Compendium-Codes mit steigendem MET', () => {
    for (const a of ACTIVITIES) {
      const { light, medium, high } = a.levels;
      expect(new Set([light.code, medium.code, high.code]).size).toBe(3);
      for (const l of [light, medium, high]) expect(l.code).toMatch(/^\d{5}$/);
      expect(light.met).toBeLessThan(medium.met);
      expect(medium.met).toBeLessThan(high.met);
    }
  });

  it('enthält die geprüften Werte aus dem Compendium 2024', () => {
    const fussball = ACTIVITIES.find((a) => a.id === 'fussball')!;
    expect(fussball.levels.medium).toMatchObject({ code: '15610', met: 7.0 });
    const laufen = ACTIVITIES.find((a) => a.id === 'laufen')!;
    expect(laufen.levels.high).toMatchObject({ code: '12090', met: 12.0 });
  });
});

describe('Eigenes Training', () => {
  it('nimmt die aktiven kcal als netto und rechnet den Ruheumsatz für brutto dazu', () => {
    const { gross, net } = customKcal(420, 60, 1800);
    expect(net).toBe(420);
    expect(gross).toBeCloseTo(495, 5);
    expect(customKcal(-10, 30, 1800).net).toBe(0);
  });

  it('heißt wie eingegeben oder „Eigenes Training“', () => {
    expect(activityName({ activityId: CUSTOM_ACTIVITY, name: '  Spinning ' })).toBe('Spinning');
    expect(activityName({ activityId: CUSTOM_ACTIVITY })).toBe('Eigenes Training');
    expect(activityName({ activityId: 'krafttraining' })).toBe('Krafttraining');
  });

  it('der Katalog hat 11 Sportarten, dazu kommt das eigene Training', () => {
    expect(ACTIVITIES).toHaveLength(11);
    expect(ACTIVITIES.some((a) => a.id === CUSTOM_ACTIVITY)).toBe(false);
  });
});
