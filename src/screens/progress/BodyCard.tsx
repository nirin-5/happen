// Körpermaße (2.6 F2): letzter Stand mit Veränderung zur ersten Messung, Verlauf als Tabelle (Kachel im Fortschritt).
import { Link } from 'wouter';
import { Ruler, Plus } from '../../components/icons';
import { EmptyState } from '../../components/ui';
import { TableView } from '../../components/charts/TableView';
import { useBodyMeasures } from '../../db/profile';
import type { BodyMeasure } from '../../db/types';
import { fmtDate, fmtDateShort, todayISO } from '../../lib/date';
import { fmtDec1, fmtSignedDec1 } from '../../lib/format';
import type { TileDef } from './Progress';

export const MEASURES: { key: keyof Omit<BodyMeasure, 'date'>; label: string; unit: string }[] = [
  { key: 'waistCm', label: 'Bauchumfang', unit: 'cm' },
  { key: 'hipCm', label: 'Hüftumfang', unit: 'cm' },
  { key: 'chestCm', label: 'Brustumfang', unit: 'cm' },
  { key: 'bodyFatPct', label: 'Körperfett', unit: '%' },
];

/** Kachel „Körpermaße“ für den Fortschritt; null, solange noch geladen wird */
export function useBodyTile(): TileDef | null {
  const list = useBodyMeasures();
  if (!list) return null;
  const latest = list[list.length - 1];
  const waist = latest?.waistCm != null ? latest : undefined;
  const firstWaist = list.find((x) => x.waistCm != null);
  const waistDiff = waist && firstWaist && firstWaist.date !== waist.date ? waist.waistCm! - firstWaist.waistCm! : null;
  const headline = latest ? MEASURES.find((m) => latest[m.key] != null) : undefined;

  const detail = !latest ? (
    <EmptyState icon={Ruler} text="Optional: Bauch-, Hüft- und Brustumfang oder Körperfett. Zeigt Fortschritt, auch wenn die Waage stagniert." />
  ) : (
    <>
      <dl className="kv">
        {MEASURES.map((m) => {
          const v = latest[m.key];
          if (v == null) return null;
          const first = list.find((x) => x[m.key] != null);
          const diff = first && first.date !== latest.date ? v - (first[m.key] as number) : null;
          return (
            <div key={m.key}>
              <dt>{m.label}</dt>
              <dd className="num">
                {fmtDec1(v)} {m.unit}
                {diff != null && (
                  <span className="muted small">
                    {' '}
                    ({fmtSignedDec1(diff)} {m.unit} seit {fmtDateShort(first!.date)})
                  </span>
                )}
              </dd>
            </div>
          );
        })}
      </dl>
      <p className="muted small">
        Zuletzt gemessen am{' '}
        <Link href={`/koerpermasse/${latest.date}`} className="link">
          {fmtDate(latest.date)}
        </Link>
      </p>
      <TableView
        caption="Körpermaße"
        head={['Datum', ...MEASURES.map((m) => `${m.label} (${m.unit})`)]}
        rows={[...list].reverse().map((b) => [fmtDate(b.date), ...MEASURES.map((m) => (b[m.key] != null ? fmtDec1(b[m.key] as number) : '–'))])}
      />
    </>
  );

  return {
    id: 'body',
    title: 'Körper\u00admaße',
    icon: Ruler,
    circleVar: '--meal-snack',
    iconVar: '--meal-snack-icon',
    value: waist ? fmtDec1(waist.waistCm!) : headline && latest ? fmtDec1(latest[headline.key] as number) : '–',
    unit: waist ? 'cm' : headline?.unit,
    sub: waist
      ? waistDiff != null
        ? `Bauch, ${fmtSignedDec1(waistDiff)} cm seit ${fmtDateShort(firstWaist!.date)}`
        : 'Bauchumfang'
      : headline
        ? headline.label
        : 'noch nicht gemessen',
    good: waistDiff != null && waistDiff < 0,
    action: (
      <Link href={`/koerpermasse/${todayISO()}`} className="btn btn--plain btn--small tile__action">
        <Plus size={16} weight="bold" aria-hidden /> Eintragen
      </Link>
    ),
    detail,
  };
}
