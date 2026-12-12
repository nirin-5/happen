// Makrobalken (9.6): Protein/Ballaststoffe → Erreichen ist gut (Haken),
// Fett/KH → dunklerer Abschnitt zeigt den Überschuss.
import type { CSSProperties } from 'react';
import { CheckCircle } from './icons';
import { fmtInt } from '../lib/format';

export type MacroKey = 'protein' | 'fat' | 'carbs' | 'fiber';

export const MACRO_META: Record<MacroKey, { label: string; short: string; colorVar: string; kind: 'min' | 'max' }> = {
  protein: { label: 'Protein', short: 'P', colorVar: '--macro-protein', kind: 'min' },
  fat: { label: 'Fett', short: 'F', colorVar: '--macro-fat', kind: 'max' },
  carbs: { label: 'Kohlenhydrate', short: 'KH', colorVar: '--macro-carbs', kind: 'max' },
  fiber: { label: 'Ballaststoffe', short: 'B', colorVar: '--macro-fiber', kind: 'min' },
};

export interface MacroValue {
  key: MacroKey;
  value: number;
  goal: number;
}

export function MacroBars({ items, compact = false }: { items: MacroValue[]; compact?: boolean }) {
  return (
    <ul className={`macros ${compact ? 'macros--compact' : ''}`}>
      {items.map((m) => (
        <MacroBar key={m.key} macro={m.key} value={m.value} goal={m.goal} compact={compact} />
      ))}
    </ul>
  );
}

function MacroBar({
  macro,
  value,
  goal,
  compact,
}: {
  macro: MacroKey;
  value: number;
  goal: number;
  compact: boolean;
}) {
  const meta = MACRO_META[macro];
  const reached = goal > 0 && value >= goal;
  const over = meta.kind === 'max' && goal > 0 && value > goal;
  const scale = over ? value : goal;
  const base = scale > 0 ? (Math.min(value, goal) / scale) * 100 : 0;
  const extra = over ? ((value - goal) / scale) * 100 : 0;
  const style = { '--bar-color': `var(${meta.colorVar})` } as CSSProperties;
  const label = `${meta.label}: ${fmtInt(value)} von ${fmtInt(goal)} Gramm${
    reached && meta.kind === 'min' ? ', erreicht' : over ? `, ${fmtInt(value - goal)} Gramm über Ziel` : ''
  }`;

  return (
    <li className="macro" style={style} aria-label={label}>
      <div className="macro__head" aria-hidden>
        <span className="macro__name">{compact ? meta.short : meta.label}</span>
        <span className="macro__value num">
          {meta.kind === 'min' && reached && <CheckCircle size={16} weight="fill" className="macro__check" />}
          {fmtInt(value)}
          {!compact && <span className="macro__goal"> / {fmtInt(goal)} g</span>}
        </span>
      </div>
      <div className="macro__track" aria-hidden>
        <span className="macro__fill" style={{ width: `${base}%` }} />
        {extra > 0 && <span className="macro__fill macro__fill--over" style={{ width: `${extra}%` }} />}
      </div>
    </li>
  );
}
