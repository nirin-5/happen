// Gemeinsamer Rahmen für Zeitreihen-Diagramme (SVG): Raster, Achsen, Fadenkreuz, Tooltip, Tastatur.
// Regeln (Dataviz): Haarlinien-Raster, eine y-Achse, Tooltip ergänzt nur (Tabellenansicht hat alle Werte).
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { niceTicks, tickIndices } from '../../lib/chart';

export interface ChartGeometry {
  width: number;
  plotTop: number;
  plotBottom: number;
  plotLeft: number;
  plotRight: number;
  /** Breite eines x-Abschnitts */
  band: number;
  /** Mitte des Abschnitts i */
  x: (i: number) => number;
  y: (v: number) => number;
  active: number | null;
}

interface Props {
  n: number;
  yMin: number;
  yMax: number;
  /** Achsenbeschriftung der y-Werte */
  fmtY: (v: number) => string;
  xLabel: (i: number) => string;
  maxXTicks?: number;
  height?: number;
  ariaLabel: string;
  /** Inhalt des Tooltips für Abschnitt i; null = kein Wert */
  tooltip: (i: number) => ReactNode | null;
  /** Abschnitte mit Daten (für Tastatur-Navigation) */
  hasData: (i: number) => boolean;
  children: (g: ChartGeometry) => ReactNode;
}

const AXIS_BAND = 22;
const TOP = 12;

function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(320);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    setWidth(el.clientWidth);
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width] as const;
}

function smallFontPx(): number {
  if (typeof document === 'undefined') return 13;
  const root = parseFloat(getComputedStyle(document.documentElement).fontSize) || 17;
  return root * 0.765;
}

export function ChartShell({ n, yMin, yMax, fmtY, xLabel, maxXTicks = 6, height = 168, ariaLabel, tooltip, hasData, children }: Props) {
  const [ref, width] = useWidth();
  const [active, setActive] = useState<number | null>(null);
  const font = smallFontPx();
  const ticks = niceTicks(yMin, yMax, 4);
  const lo = ticks[0] ?? yMin;
  const hi = ticks[ticks.length - 1] ?? yMax;
  const labelChars = Math.max(...ticks.map((t) => fmtY(t).length), 1);
  const plotLeft = Math.ceil(labelChars * font * 0.62) + 8;
  const plotRight = width - 4;
  const plotTop = TOP;
  const plotBottom = height - AXIS_BAND;
  const band = n > 0 ? (plotRight - plotLeft) / n : 0;
  const x = (i: number) => plotLeft + (i + 0.5) * band;
  const y = (v: number) => plotBottom - ((v - lo) / (hi - lo || 1)) * (plotBottom - plotTop);
  const xt = tickIndices(n, Math.max(2, Math.min(maxXTicks, Math.floor((plotRight - plotLeft) / (font * 4.2)))));

  // Tooltip schließen, wenn sich die Daten ändern
  useEffect(() => setActive(null), [n]);

  // Fadenkreuz rastet auf dem nächsten Abschnitt mit Daten ein
  const indexAt = (clientX: number, el: Element) => {
    const r = el.getBoundingClientRect();
    const px = ((clientX - r.left) / r.width) * (plotRight - plotLeft);
    const raw = Math.max(0, Math.min(n - 1, Math.floor(px / band)));
    for (let d = 0; d < n; d++) {
      if (raw - d >= 0 && hasData(raw - d)) return raw - d;
      if (raw + d < n && hasData(raw + d)) return raw + d;
    }
    return null;
  };

  const onKey = (e: React.KeyboardEvent) => {
    if (n === 0) return;
    const step = (from: number, dir: number) => {
      for (let i = from + dir; i >= 0 && i < n; i += dir) if (hasData(i)) return i;
      return from;
    };
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      const dir = e.key === 'ArrowLeft' ? -1 : 1;
      const start = active ?? (dir < 0 ? n : -1);
      setActive(step(start, dir));
    } else if (e.key === 'Escape') setActive(null);
  };

  const tip = active != null ? tooltip(active) : null;
  const tipLeft = active != null ? Math.min(Math.max(x(active), 70), width - 70) : 0;

  return (
    <div
      ref={ref}
      className="chart"
      role="group"
      aria-label={`${ariaLabel}. Mit den Pfeiltasten durch die Werte gehen.`}
      tabIndex={0}
      onKeyDown={onKey}
      onBlur={() => setActive(null)}
      data-noswipe
    >
      <svg width={width} height={height} className="chart__svg" aria-hidden>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={plotLeft} x2={plotRight} y1={y(t)} y2={y(t)} className="chart__grid" />
            <text x={plotLeft - 6} y={y(t)} className="chart__tick" textAnchor="end" dominantBaseline="middle">
              {fmtY(t)}
            </text>
          </g>
        ))}
        {xt.map((i) => (
          <text key={i} x={x(i)} y={height - 6} className="chart__tick" textAnchor={i === n - 1 && xt.length > 1 ? 'end' : 'middle'} dx={i === n - 1 && xt.length > 1 ? band / 2 : 0}>
            {xLabel(i)}
          </text>
        ))}
        {active != null && <line x1={x(active)} x2={x(active)} y1={plotTop - 4} y2={plotBottom} className="chart__crosshair" />}
        {children({ width, plotTop, plotBottom, plotLeft, plotRight, band, x, y, active })}
        <rect
          x={plotLeft}
          y={0}
          width={Math.max(0, plotRight - plotLeft)}
          height={plotBottom}
          className="chart__hit"
          onPointerDown={(e) => setActive(indexAt(e.clientX, e.currentTarget))}
          onPointerMove={(e) => (e.pointerType === 'mouse' || e.buttons > 0 || e.pointerType === 'touch') && setActive(indexAt(e.clientX, e.currentTarget))}
          onPointerLeave={(e) => e.pointerType === 'mouse' && setActive(null)}
        />
      </svg>
      {tip && (
        <div className="chart__tooltip" style={{ left: tipLeft }} role="status">
          {tip}
        </div>
      )}
    </div>
  );
}

/** Balken mit 4 px gerundetem Ende, eckig an der Grundlinie */
export function barPath(x: number, base: number, top: number, w: number): string {
  const h = base - top;
  if (h <= 0) return '';
  const r = Math.min(4, h, w / 2);
  return `M${x},${base}V${top + r}Q${x},${top} ${x + r},${top}H${x + w - r}Q${x + w},${top} ${x + w},${top + r}V${base}Z`;
}

export function TooltipRow({ color, value, label, dashed }: { color: string; value: ReactNode; label: string; dashed?: boolean }) {
  return (
    <div className="chart__tip-row">
      <svg width="14" height="6" aria-hidden className="chart__tip-key">
        <line x1="1" x2="13" y1="3" y2="3" style={{ stroke: `var(${color})` }} strokeDasharray={dashed ? '4 2' : undefined} />
      </svg>
      <strong className="num">{value}</strong>
      <span className="chart__tip-label">{label}</span>
    </div>
  );
}
