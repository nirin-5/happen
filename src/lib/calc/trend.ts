// Gewichtstrend (4.5): exponentiell geglätteter Durchschnitt.
// Trend_t = Trend_(t−1) + α × (Gewicht_t − Trend_(t−1)); fehlende Tage: Trend bleibt stehen.
import { addDays, dateRange, type ISODate } from '../date';

export interface TrendPoint {
  date: ISODate;
  /** gewogener Wert an diesem Tag, sonst null */
  kg: number | null;
  trend: number;
}

/**
 * Tagesreihe vom ersten Messwert bis `end`. Startwert des Trends ist der erste Messwert.
 * Mehrere Werte am selben Tag gibt es nicht (Schlüssel ist das Datum).
 */
export function weightTrend(weights: { date: ISODate; kg: number }[], alpha: number, end?: ISODate): TrendPoint[] {
  if (weights.length === 0) return [];
  const sorted = [...weights].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const byDate = new Map(sorted.map((w) => [w.date, w.kg]));
  const last = end && end > sorted[sorted.length - 1].date ? end : sorted[sorted.length - 1].date;
  const a = Math.min(1, Math.max(0.01, alpha));
  let trend = sorted[0].kg;
  return dateRange(sorted[0].date, last).map((date) => {
    const kg = byDate.get(date) ?? null;
    if (kg != null) trend = trend + a * (kg - trend);
    return { date, kg, trend };
  });
}

/** Trendwert an einem Tag (letzter bekannter Stand), undefined vor dem ersten Messwert */
export function trendOn(series: TrendPoint[], date: ISODate): number | undefined {
  let lo = 0;
  let hi = series.length - 1;
  let found: TrendPoint | undefined;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (series[mid].date <= date) {
      found = series[mid];
      lo = mid + 1;
    } else hi = mid - 1;
  }
  return found?.trend;
}

/** Veränderung des Trends gegenüber `days` Tagen vorher (z. B. zur Vorwoche) */
export function trendChange(series: TrendPoint[], date: ISODate, days = 7): number | null {
  const now = trendOn(series, date);
  const before = trendOn(series, addDays(date, -days));
  if (now == null || before == null) return null;
  return now - before;
}
