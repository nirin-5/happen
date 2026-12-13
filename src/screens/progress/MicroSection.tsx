// Mikronährstoffe (4.8, F3): waagerechte Balken in % der DGE-Referenz, Ø pro protokolliertem Tag (Kachel im Fortschritt).
// Ein Wert, eine Farbe; die Zahlen stehen als Text daneben (keine Information nur über Farbe).
import { Link } from 'wouter';
import { Banner } from '../../components/ui';
import { Info, SlidersHorizontal } from '../../components/icons';
import type { MicroSummary } from '../../lib/calc/micros';
import { COVERAGE_OK } from '../../lib/calc/micros';
import { RANGES, type RangeKey } from '../../lib/calc/progress';
import { fmtCount, fmtDec1, fmtInt } from '../../lib/format';

/** Skala der Balken: 0–150 % der Referenz, 100 % als Markierung */
const SCALE = 1.5;

export function fmtMicro(v: number): string {
  return v < 10 ? fmtDec1(v) : fmtInt(v);
}

/** Kurzfassung für die Kachel: wie viele Nährstoffe ≥ 100 % der Referenz, welcher am niedrigsten */
export function microSummary(micros: MicroSummary): { reached: number; total: number; lowest: string | null } {
  const withData = micros.items.filter((m) => m.coverage > 0);
  const reached = withData.filter((m) => m.ratio >= 1).length;
  const low = [...withData].filter((m) => m.ratio < 1 && !m.upperOrientation).sort((a, b) => a.ratio - b.ratio)[0];
  return { reached, total: micros.items.length, lowest: low ? low.label : null };
}

export function MicroDetail({ micros, range }: { micros: MicroSummary; range: RangeKey }) {
  const missingShare = Math.round(micros.kcalWithoutMicros * 100);
  return (
    <>
      <Link href="/mehr/mikros" className="btn btn--plain btn--small micro__select">
        <SlidersHorizontal size={16} weight="bold" aria-hidden /> Nährstoffe auswählen
      </Link>
      <p className="muted secondary">
        Ø pro Tag in % der DGE-Referenz, {fmtCount(micros.days, 'protokollierter Tag', 'protokollierte Tage')} ({RANGES[range].long}).
        Einzelne Tage schwanken stark – der Schnitt zählt.
      </p>
      {missingShare >= 10 && (
        <Banner tone="info" icon={Info}>
          Für {missingShare} % deiner Kalorien fehlen Mikronährstoffdaten (z. B. Barcode-Produkte, Schnelleinträge). Die Werte
          sind deshalb eher zu niedrig.
        </Banner>
      )}
      {micros.items.length === 0 ? (
        <p className="muted secondary">
          Keine Nährstoffe ausgewählt.{' '}
          <Link href="/mehr/mikros" className="link">
            Auswahl öffnen
          </Link>
        </p>
      ) : (
        <ul className="micro-list" aria-label="Mikronährstoffe in Prozent der Referenz">
          {micros.items.map((m) => {
            const pct = Math.round(m.ratio * 100);
            const width = (Math.min(m.ratio, SCALE) / SCALE) * 100;
            const incomplete = m.coverage < COVERAGE_OK;
            const noData = m.coverage === 0;
            return (
              <li key={m.key} className="micro">
                <div className="micro__head">
                  <span className="micro__name">{m.label}</span>
                  <span className="micro__pct num">{noData ? '–' : `${fmtInt(pct)} %`}</span>
                </div>
                <div className="micro__track" aria-hidden>
                  {!noData && width > 0 && <div className="micro__bar" style={{ width: `${Math.max(width, 1.5)}%` }} />}
                  <div className="micro__ref" style={{ left: `${100 / SCALE}%` }} />
                </div>
                <p className="micro__sub num">
                  {noData ? 'Keine Daten in deinen Einträgen' : `Ø ${fmtMicro(m.avg)} ${m.unit}`} · Referenz {fmtMicro(m.reference)} {m.unit}
                  {m.type === 'Schätzwert' ? ' (Schätzwert)' : ''}
                  {m.upperOrientation ? ' · Orientierungswert, mehr ist nicht besser' : ''}
                  {incomplete && !noData ? ` · Daten für ${fmtInt(m.coverage * 100)} % der kcal` : ''}
                </p>
              </li>
            );
          })}
        </ul>
      )}
      <p className="muted small">
        Markierung = 100 % der Referenz. Referenzwerte: Deutsche Gesellschaft für Ernährung, nach Geschlecht und Alter.{' '}
        <Link href="/mehr/quellen" className="link">
          Quellen
        </Link>
      </p>
    </>
  );
}
