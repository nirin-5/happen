// Gewicht: Rohwerte als graue Punkte, Trend als Koralle-Linie, Zielgewicht als gestrichelte Referenz (9.6).
import { ChartShell, TooltipRow } from './ChartShell';
import { fmtDate, fmtDateShort, type ISODate } from '../../lib/date';
import { fmtDec1 } from '../../lib/format';

export interface WeightPoint {
  date: ISODate;
  kg: number | null;
  trend: number | null;
}

export function WeightChart({ points, goalKg, xLabel }: { points: WeightPoint[]; goalKg?: number; xLabel: (d: ISODate) => string }) {
  const vals = points.flatMap((p) => [p.kg, p.trend]).filter((v): v is number => v != null);
  if (vals.length === 0) return null;
  let min = Math.min(...vals);
  let max = Math.max(...vals);
  // Ziel nur zeigen, wenn es den Bereich nicht völlig verzerrt
  const showGoal = goalKg != null && goalKg >= min - 3 && goalKg <= max + 3;
  if (showGoal) {
    min = Math.min(min, goalKg!);
    max = Math.max(max, goalKg!);
  }
  const pad = Math.max(0.3, (max - min) * 0.08);
  const n = points.length;
  const dense = n > 40;

  return (
    <ChartShell
      n={n}
      yMin={min - pad}
      yMax={max + pad}
      fmtY={(v) => fmtDec1(v)}
      xLabel={(i) => xLabel(points[i].date)}
      ariaLabel="Gewicht und Trend"
      hasData={(i) => points[i].kg != null || points[i].trend != null}
      tooltip={(i) => {
        const p = points[i];
        if (p.kg == null && p.trend == null) return null;
        return (
          <>
            <div className="chart__tip-date">{fmtDate(p.date)}</div>
            {p.trend != null && <TooltipRow color="--accent" value={`${fmtDec1(p.trend)} kg`} label="Trend" />}
            {p.kg != null && <TooltipRow color="--chart-raw" value={`${fmtDec1(p.kg)} kg`} label="gewogen" />}
          </>
        );
      }}
    >
      {(g) => {
        const trendPts = points.map((p, i) => (p.trend != null ? `${g.x(i).toFixed(1)},${g.y(p.trend).toFixed(1)}` : null));
        const segments: string[] = [];
        let cur: string[] = [];
        for (const pt of trendPts) {
          if (pt) cur.push(pt);
          else if (cur.length) {
            segments.push(cur.join(' '));
            cur = [];
          }
        }
        if (cur.length) segments.push(cur.join(' '));
        const active = g.active != null ? points[g.active] : null;
        return (
          <>
            {showGoal && (
              <g>
                <line x1={g.plotLeft} x2={g.plotRight} y1={g.y(goalKg!)} y2={g.y(goalKg!)} className="chart__ref" />
                <text x={g.plotRight} y={g.y(goalKg!) - 5} className="chart__ref-label" textAnchor="end">
                  Ziel {fmtDec1(goalKg!)} kg
                </text>
              </g>
            )}
            {points.map((p, i) =>
              p.kg != null ? (
                <circle key={p.date} cx={g.x(i)} cy={g.y(p.kg)} r={dense ? 2.5 : 4} className={`chart__raw ${dense ? 'chart__raw--dense' : ''}`} />
              ) : null,
            )}
            {segments.map((s, k) => (
              <polyline key={k} points={s} className="chart__line chart__line--accent" />
            ))}
            {active?.trend != null && <circle cx={g.x(g.active!)} cy={g.y(active.trend)} r={5} className="chart__dot chart__dot--accent" />}
          </>
        );
      }}
    </ChartShell>
  );
}

export const shortDay = (d: ISODate) => fmtDateShort(d);
