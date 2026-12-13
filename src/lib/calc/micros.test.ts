import { describe, expect, it } from 'vitest';
import { microSummary } from './micros';
import type { Nutrients } from '../../db/types';

const n = (kcal: number, micros: Nutrients['micros']): Nutrients => ({ kcal, protein: 0, fat: 0, carbs: 0, fiber: 0, micros });

describe('microSummary', () => {
  it('rechnet den Ø pro protokolliertem Tag in % der DGE-Referenz', () => {
    const s = microSummary(
      [
        { date: '2026-12-01', nutrients: n(1000, { vitC: 80, iron: 6 }), microsKnown: true },
        { date: '2026-12-01', nutrients: n(1000, { vitC: 40, iron: 4 }), microsKnown: true },
        { date: '2026-12-02', nutrients: n(2000, { vitC: 100, iron: 12 }), microsKnown: true },
      ],
      ['vitC', 'iron'],
      { sex: 'male', age: 40 },
    )!;
    expect(s.days).toBe(2);
    const c = s.items.find((i) => i.key === 'vitC')!;
    expect(c.avg).toBe(110);
    expect(c.reference).toBe(110);
    expect(c.ratio).toBe(1);
    expect(c.coverage).toBe(1);
    const fe = s.items.find((i) => i.key === 'iron')!;
    expect(fe.avg).toBe(11);
    expect(fe.ratio).toBe(1);
  });

  it('markiert fehlende Werte über die kcal-gewichtete Abdeckung', () => {
    const s = microSummary(
      [
        { date: '2026-12-01', nutrients: n(1500, { vitD: 2 }), microsKnown: true },
        { date: '2026-12-01', nutrients: n(500, undefined), microsKnown: false },
      ],
      ['vitD', 'iodine'],
      { sex: 'female', age: 30 },
    )!;
    expect(s.kcalWithoutMicros).toBeCloseTo(0.25);
    expect(s.items[0].coverage).toBeCloseTo(0.75);
    expect(s.items[1].coverage).toBe(0);
    expect(s.items[1].avg).toBe(0);
  });

  it('nutzt Geschlecht, Alter und Phytatzufuhr (Eisen Frauen, Zink)', () => {
    const e = [{ date: '2026-12-01', nutrients: n(2000, { iron: 8, zinc: 8 }), microsKnown: true }];
    const young = microSummary(e, ['iron', 'zinc'], { sex: 'female', age: 30, phytate: 'high' })!;
    expect(young.items[0].reference).toBe(16);
    expect(young.items[1].reference).toBe(10);
    const older = microSummary(e, ['iron'], { sex: 'female', age: 60 })!;
    expect(older.items[0].reference).toBe(14);
    expect(microSummary([], ['iron'], { sex: 'male', age: 30 })).toBeNull();
  });
});
