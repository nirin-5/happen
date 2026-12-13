import { describe, expect, it } from 'vitest';
import { adjustTdee, describeEstimate, estimateTdee, paceWeeks, startTdee, trendPace, type AdaptiveDay } from './adaptive';
import { weightTrend } from './trend';
import { addDays, dateRange, diffDays, type ISODate } from '../date';

const DIET_START = '2026-11-02'; // Montag
const END = '2026-11-29'; // Sonntag, 3 Wochen nach der ignorierten ersten Woche

/** täglich gewogen, −0,1 kg/Tag; α = 1 → Trend = Gewicht */
function linearTrend(from: ISODate, to: ISODate, startKg = 90, perDay = -0.1, skip: (d: ISODate) => boolean = () => false) {
  const weights = dateRange(from, to)
    .filter((d) => !skip(d))
    .map((date) => ({ date, kg: startKg + perDay * diffDays(from, date) }));
  return weightTrend(weights, 1, to);
}

function days(from: ISODate, to: ISODate, kcal = 2000, target = 2000, missing: (d: ISODate) => boolean = () => false): AdaptiveDay[] {
  return dateRange(from, to).map((date) => ({ date, logged: !missing(date), kcal: missing(date) ? 0 : kcal, target }));
}

describe('Lernender Verbrauch: Schätzung', () => {
  it('TDEE_roh = Ø Zufuhr − ΔTrend × 7.700 / Tage, erste Woche ignoriert', () => {
    const r = estimateTdee({ days: days(DIET_START, END), trend: linearTrend(DIET_START, END), end: END, dietStart: DIET_START });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const e = r.estimate;
    expect(e.windowStart).toBe('2026-11-09');
    expect(e.usedWeeks).toBe(3);
    expect(e.usedDays).toBe(21);
    expect(e.avgIntake).toBe(2000);
    expect(e.trendPerWeek).toBeCloseTo(-0.7, 6);
    // 2000 + 0,7 × 7700 / 7 = 2770
    expect(e.rawTdee).toBeCloseTo(2770, 6);
    expect(describeEstimate(e)).toBe(
      'Du hast im Schnitt 2.000 kcal am Tag gegessen und 0,7 kg Trend pro Woche verloren. Daraus ergibt sich ein Verbrauch von etwa 2.770 kcal.',
    );
  });

  it('nutzt höchstens 4 Wochen', () => {
    const end = '2026-12-20';
    const r = estimateTdee({ days: days(DIET_START, end), trend: linearTrend(DIET_START, end), end, dietStart: DIET_START });
    expect(r.ok && r.estimate.weeks.length).toBe(4);
    expect(r.ok && r.estimate.windowStart).toBe('2026-11-23');
  });

  it('überspringt Wochen, in denen mehr als 3 Tage fehlen', () => {
    const missing = (d: ISODate) => d >= '2026-11-16' && d <= '2026-11-19'; // 4 Tage fehlen in Woche 2
    const r = estimateTdee({ days: days(DIET_START, END, 2000, 2000, missing), trend: linearTrend(DIET_START, END), end: END, dietStart: DIET_START });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.estimate.weeks.map((w) => w.used)).toEqual([true, false, true]);
    expect(r.estimate.usedDays).toBe(14);
    expect(r.estimate.rawTdee).toBeCloseTo(2770, 6);
  });

  it('zählt Tage unter der Hälfte des Tagesziels nicht als vollständig', () => {
    // An 3 Tagen je Woche nur 800 kcal bei Ziel 2000 → unvollständig, Woche bleibt mit 4 Tagen gültig
    const partial = (d: ISODate) => [0, 1, 2].includes(diffDays('2026-11-09', d) % 7);
    const list = days(DIET_START, END).map((d) => (partial(d.date) ? { ...d, kcal: 800 } : d));
    const r = estimateTdee({ days: list, trend: linearTrend(DIET_START, END), end: END, dietStart: DIET_START });
    expect(r.ok && r.estimate.usedDays).toBe(12);
    expect(r.ok && r.estimate.avgIntake).toBe(2000);
  });

  it('braucht eine Wiegung pro Woche', () => {
    const noWeighIn = (d: ISODate) => d >= '2026-11-16' && d <= '2026-11-22';
    const r = estimateTdee({ days: days(DIET_START, END), trend: linearTrend(DIET_START, END, 90, -0.1, noWeighIn), end: END, dietStart: DIET_START });
    expect(r.ok && r.estimate.weeks.map((w) => w.weighIns)).toEqual([7, 0, 7]);
    expect(r.ok && r.estimate.usedWeeks).toBe(2);
  });

  it('zu früh: weniger als zwei Wochen nach der ersten Woche', () => {
    const end = '2026-11-15';
    const r = estimateTdee({ days: days(DIET_START, end), trend: linearTrend(DIET_START, end), end, dietStart: DIET_START });
    expect(r).toMatchObject({ ok: false, reason: 'too-early', earliestEnd: '2026-11-22' });
  });

  it('zu wenig Daten: nur eine brauchbare Woche', () => {
    const missing = (d: ISODate) => d < '2026-11-23' && diffDays('2026-11-09', d) % 7 < 4;
    const r = estimateTdee({ days: days(DIET_START, END, 2000, 2000, missing), trend: linearTrend(DIET_START, END), end: END, dietStart: DIET_START });
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.reason).toBe('too-few');
    expect(r.weeks.map((w) => w.completeDays)).toEqual([3, 3, 7]);
  });
});

describe('Lernender Verbrauch: Anpassung', () => {
  it('dämpft mit 0,3 und begrenzt auf ±150 kcal', () => {
    expect(adjustTdee(2500, 2770, 0.3, 150)).toBe(2581);
    expect(adjustTdee(2500, 3500, 0.3, 150)).toBe(2650);
    expect(adjustTdee(2500, 1500, 0.3, 150)).toBe(2350);
    expect(adjustTdee(2500, 2500, 0.3, 150)).toBe(2500);
  });

  it('Startwert = Grundbedarf + Ø Sport netto', () => {
    expect(startTdee(2457, 104.4)).toBe(2561);
    expect(startTdee(2457, -20)).toBe(2457);
  });
});

describe('Tempo bis zum Ziel', () => {
  it('rechnet mit dem Trend der letzten vier Wochen, sonst kürzer', () => {
    const end = '2026-11-29';
    expect(trendPace(linearTrend(DIET_START, end), end)).toBeCloseTo(-0.7, 6);
    const short = linearTrend(addDays(end, -15), end);
    expect(trendPace(short, end)).toBeCloseTo(-0.7, 6);
    expect(trendPace(linearTrend(addDays(end, -5), end), end)).toBeNull();
  });

  it('„etwa X Wochen“ nur, wenn der Trend Richtung Ziel zeigt', () => {
    expect(paceWeeks(85, 80, -0.5)).toBe(10);
    expect(paceWeeks(85, 80, -0.3)).toBe(17);
    expect(paceWeeks(85, 80, 0.2)).toBeNull();
    expect(paceWeeks(85, 80, -0.03)).toBeNull();
    expect(paceWeeks(80.05, 80, -0.5)).toBe(0);
    expect(paceWeeks(60, 63, 0.25)).toBe(12);
  });
});
