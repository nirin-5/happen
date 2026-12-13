import { describe, expect, it } from 'vitest';
import { trendChange, trendOn, weightTrend } from './trend';

describe('Gewichtstrend', () => {
  it('glättet mit α = 0,1 und startet beim ersten Messwert', () => {
    const s = weightTrend(
      [
        { date: '2026-12-01', kg: 80 },
        { date: '2026-12-02', kg: 81 },
        { date: '2026-12-03', kg: 79 },
      ],
      0.1,
    );
    expect(s.map((p) => p.trend)).toEqual([80, 80.1, expect.closeTo(79.99, 6)]);
  });

  it('lässt den Trend an fehlenden Tagen stehen und rechnet danach normal weiter', () => {
    const s = weightTrend(
      [
        { date: '2026-12-01', kg: 80 },
        { date: '2026-12-04', kg: 78 },
      ],
      0.1,
      '2026-12-06',
    );
    expect(s).toHaveLength(6);
    expect(s[1]).toEqual({ date: '2026-12-02', kg: null, trend: 80 });
    expect(s[2].trend).toBe(80);
    expect(s[3].trend).toBeCloseTo(79.8, 6);
    expect(s[5]).toMatchObject({ kg: null, trend: expect.closeTo(79.8, 6) });
  });

  it('sortiert unsortierte Eingaben', () => {
    const s = weightTrend(
      [
        { date: '2026-12-03', kg: 79 },
        { date: '2026-12-01', kg: 80 },
      ],
      0.5,
    );
    expect(s[0].date).toBe('2026-12-01');
    expect(s[2].trend).toBeCloseTo(79.5, 6);
  });

  it('liefert Trend und Wochenveränderung', () => {
    const w = Array.from({ length: 15 }, (_, i) => ({ date: `2026-12-${String(i + 1).padStart(2, '0')}`, kg: 80 - i * 0.1 }));
    const s = weightTrend(w, 0.1);
    expect(trendOn(s, '2026-11-30')).toBeUndefined();
    expect(trendOn(s, '2026-12-20')).toBe(s[s.length - 1].trend);
    const change = trendChange(s, '2026-12-15');
    expect(change).toBeLessThan(0);
    expect(trendChange(s, '2026-12-03')).toBeNull();
  });

  it('ist leer ohne Messwerte', () => {
    expect(weightTrend([], 0.1)).toEqual([]);
  });
});
