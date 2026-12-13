import { describe, expect, it } from 'vitest';
import { niceTicks, tickIndices } from './chart';

describe('Achsen', () => {
  it('liefert runde Werte, die den Bereich einschließen', () => {
    expect(niceTicks(0, 2140, 4)).toEqual([0, 1000, 2000, 3000]);
    const t = niceTicks(78.3, 81.6, 4);
    expect(t[0]).toBeLessThanOrEqual(78.3);
    expect(t[t.length - 1]).toBeGreaterThanOrEqual(81.6);
    expect(t).toEqual([78, 79, 80, 81, 82]);
  });
  it('verträgt einen einzelnen Wert', () => {
    expect(niceTicks(80, 80).length).toBeGreaterThan(1);
  });
  it('verteilt Beschriftungen und behält den letzten Index', () => {
    expect(tickIndices(7, 7)).toEqual([0, 1, 2, 3, 4, 5, 6]);
    const t = tickIndices(30, 5);
    expect(t[t.length - 1]).toBe(29);
    expect(t.length).toBeLessThanOrEqual(5);
  });
});
