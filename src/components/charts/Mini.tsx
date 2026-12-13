// Mini-Verläufe für die Fortschritt-Kacheln: ohne Achsen und ohne Werte, nur die Form.
// Immer aria-hidden – die Zahlen stehen als Text in der Kachel.

/** Linie über den Zeitraum (Lücken werden überbrückt) */
export function Sparkline({ values }: { values: (number | null)[] }) {
  const pts = values.map((v, i) => [i, v] as const).filter((p): p is readonly [number, number] => p[1] != null);
  if (pts.length < 2) return null;
  const ys = pts.map((p) => p[1]);
  const min = Math.min(...ys);
  const max = Math.max(...ys);
  const span = max - min || 1;
  const w = Math.max(1, values.length - 1);
  const H = 28;
  const pad = 3;
  const d = pts.map(([i, v]) => `${((i / w) * 100).toFixed(2)},${(pad + (1 - (v - min) / span) * (H - 2 * pad)).toFixed(2)}`).join(' ');
  return (
    <svg className="mini mini--line" viewBox={`0 0 100 ${H}`} preserveAspectRatio="none" focusable="false">
      <polyline points={d} className="mini__line" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

/** Säulen mit Ziellinie; leere Tage bleiben leer */
export function MiniBars({
  items,
  color,
}: {
  items: { value: number | null; target: number }[];
  color: (value: number, target: number) => string;
}) {
  if (!items.length) return null;
  const max = Math.max(1, ...items.map((b) => Math.max(b.value ?? 0, b.target))) * 1.08;
  const H = 28;
  const step = 4;
  const W = items.length * step;
  const target = items[items.length - 1].target;
  return (
    <svg className="mini mini--bars" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" focusable="false">
      {items.map((b, i) => {
        if (b.value == null || b.value <= 0) return null;
        const h = Math.max(1.5, (b.value / max) * H);
        return <rect key={i} x={i * step} y={H - h} width={step - 1} height={h} style={{ fill: `var(${color(b.value, b.target)})` }} />;
      })}
      <line x1={0} x2={W} y1={H - (target / max) * H} y2={H - (target / max) * H} className="mini__ref" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

/** Anteile als ein Balken, Teile durch eine Lücke getrennt */
export function MiniShare({ parts }: { parts: { share: number; color: string }[] }) {
  const total = parts.reduce((s, p) => s + Math.max(0, p.share), 0) || 1;
  return (
    <span className="mini mini--share">
      {parts
        .filter((p) => p.share > 0)
        .map((p, i) => (
          <span key={i} className="mini__part" style={{ flexGrow: p.share / total, background: `var(${p.color})` }} />
        ))}
    </span>
  );
}
