// Säulen je Tag/Woche mit Ziel als gestrichelter Referenzlinie (kcal vs. Ziel, Protein).
import type { ReactNode } from 'react';
import { ChartShell, barPath } from './ChartShell';

export interface BarDatum {
  value: number | null;
  target: number;
}

interface Props {
  data: BarDatum[];
  /** Farb-Token je Säule, z. B. --ring-ok */
  color: (d: BarDatum) => string;
  fmtY: (v: number) => string;
  xLabel: (i: number) => string;
  targetLabel: string;
  ariaLabel: string;
  tooltip: (i: number) => ReactNode | null;
}

export function BarTargetChart({ data, color, fmtY, xLabel, targetLabel, ariaLabel, tooltip }: Props) {
  const max = Math.max(1, ...data.map((d) => Math.max(d.value ?? 0, d.target)));
  return (
    <ChartShell
      n={data.length}
      yMin={0}
      yMax={max * 1.05}
      fmtY={fmtY}
      xLabel={xLabel}
      ariaLabel={ariaLabel}
      hasData={(i) => data[i].value != null}
      tooltip={tooltip}
    >
      {(g) => {
        const w = Math.max(2, Math.min(24, g.band - 2));
        // gestrichelte Stufenlinie des Ziels (kann von Tag zu Tag wechseln, z. B. durch Sport)
        let d = '';
        data.forEach((b, i) => {
          const x0 = g.x(i) - g.band / 2;
          const x1 = g.x(i) + g.band / 2;
          const yy = g.y(b.target);
          d += `${i === 0 ? 'M' : 'L'}${x0.toFixed(1)},${yy.toFixed(1)}H${x1.toFixed(1)}`;
        });
        const last = data[data.length - 1];
        return (
          <>
            {data.map((b, i) =>
              b.value != null && b.value > 0 ? (
                <path
                  key={i}
                  d={barPath(g.x(i) - w / 2, g.plotBottom, g.y(b.value), w)}
                  className={`chart__bar ${g.active === i ? 'chart__bar--active' : ''}`}
                  style={{ fill: `var(${color(b)})` }}
                />
              ) : null,
            )}
            <path d={d} className="chart__ref" />
            {last && (
              <text x={g.plotRight} y={g.y(last.target) - 5} className="chart__ref-label" textAnchor="end">
                {targetLabel}
              </text>
            )}
          </>
        );
      }}
    </ChartShell>
  );
}
