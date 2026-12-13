// Makroverteilung als hoher Segmentbalken (ein Ganzes in Teilen), Anteile im Block, Legende darunter.
export interface Segment {
  key: string;
  label: string;
  /** Anteil 0–1 */
  share: number;
  /** gerundete Prozent für die Anzeige */
  pct: number;
  color: string;
  detail: string;
}

export function SegmentedBar({ segments, ariaLabel }: { segments: Segment[]; ariaLabel: string }) {
  const visible = segments.filter((s) => s.share > 0);
  return (
    <div className="segbar">
      <div className="segbar__bar" role="img" aria-label={`${ariaLabel}: ${segments.map((s) => `${s.label} ${s.pct} %`).join(', ')}`}>
        {visible.map((s) => (
          <div key={s.key} className="segbar__part" style={{ flexGrow: s.share, background: `var(${s.color})` }}>
            {s.share >= 0.12 && <span className="segbar__pct num">{s.pct} %</span>}
          </div>
        ))}
      </div>
      <ul className="segbar__legend">
        {segments.map((s) => (
          <li key={s.key}>
            <span className="segbar__swatch" style={{ background: `var(${s.color})` }} aria-hidden />
            <span className="segbar__name">{s.label}</span>
            <span className="segbar__detail num">{s.detail}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
