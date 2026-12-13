// Fortschritt (9.6): Logtreue, Zeitraum-Umschalter und kleine Kacheln mit Kennzahl und Mini-Verlauf.
// Ein Tipp auf eine Kachel klappt sie zur ausführlichen Ansicht mit Diagramm und Tabelle auf (immer nur eine).
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, Redirect } from 'wouter';
import { LayoutGroup, motion, useReducedMotion } from 'motion/react';
import { Page } from '../../components/Page';
import { Card, EmptyState, IconCircle, Segmented } from '../../components/ui';
import { CaretDown, ChartPieSlice, Egg, Fire, Pill, Plus, Scales, TrendDown, TrendUp, type Icon } from '../../components/icons';
import { WeightChart, type WeightPoint } from '../../components/charts/WeightChart';
import { BarTargetChart, type BarDatum } from '../../components/charts/BarTargetChart';
import { SegmentedBar } from '../../components/charts/SegmentedBar';
import { TableView } from '../../components/charts/TableView';
import { TooltipRow } from '../../components/charts/ChartShell';
import { MiniBars, MiniShare, Sparkline } from '../../components/charts/Mini';
import { useProgress, type ProgressData } from '../../db/progress';
import { bucketize, macroShare, RANGES, roundShares, weekLog, type Bucket, type RangeKey } from '../../lib/calc/progress';
import { trendChange, trendOn } from '../../lib/calc/trend';
import { paceWeeks, trendPace } from '../../lib/calc/adaptive';
import { addDays, dateRange, fmtDate, fmtDateShort, startOfWeek, todayISO, weekdayName, type ISODate } from '../../lib/date';
import { fmtCount, fmtDec1, fmtInt, fmtSignedDec1 } from '../../lib/format';
import { useBodyTile } from './BodyCard';
import { MicroDetail, microSummary } from './MicroSection';

const RANGE_OPTIONS = (Object.keys(RANGES) as RangeKey[]).map((k) => ({ value: k, label: RANGES[k].label }));

/** Eine Kachel: kurz eine Kennzahl, aufgeklappt die ausführliche Ansicht */
export interface TileDef {
  id: string;
  title: string;
  icon: Icon;
  circleVar: string;
  iconVar: string;
  value: string;
  /** Einheit, kleiner hinter der Zahl */
  unit?: string;
  sub?: string;
  /** Unterzeile in Erfolgsfarbe (immer mit Text, nie nur Farbe) */
  good?: boolean;
  /** Mini-Verlauf, nur Dekoration – die Zahlen stehen als Text in der Kachel */
  mini?: ReactNode;
  /** Aktion im aufgeklappten Kopf, z. B. „Eintragen“ */
  action?: ReactNode;
  detail: ReactNode;
}

export function Progress() {
  const today = todayISO();
  const [range, setRange] = useState<RangeKey>('1m');
  const [open, setOpen] = useState<string | null>(null);
  const data = useProgress(range, today);
  const body = useBodyTile();
  if (data === null) return <Redirect to="/willkommen" replace />;

  // Körpermaße oben rechts neben dem Gewicht; erst anzeigen, wenn alles geladen ist (sonst springt die Reihenfolge)
  const tiles: TileDef[] =
    data && body
      ? [weightTile(data, range, today), body, kcalTile(data, range), proteinTile(data, range), macroTile(data, range), microTile(data, range)].filter(
          (t): t is TileDef => !!t,
        )
      : [];

  return (
    <Page title="Fortschritt">
      <div className="stack">
        {data && <LogCard data={data} today={today} />}
        <Segmented label="Zeitraum" value={range} onChange={setRange} options={RANGE_OPTIONS} />
        <LayoutGroup>
          <div className="tiles">
            {tiles.map((t) => (
              <ProgressTile key={t.id} tile={t} open={open === t.id} onToggle={() => setOpen((o) => (o === t.id ? null : t.id))} />
            ))}
          </div>
        </LayoutGroup>
      </div>
    </Page>
  );
}

function ProgressTile({ tile, open, onToggle }: { tile: TileDef; open: boolean; onToggle: () => void }) {
  const ref = useRef<HTMLElement>(null);
  const reduce = useReducedMotion();
  const detailId = `tile-${tile.id}-detail`;
  const titleId = `tile-${tile.id}-title`;
  // aufgeklappte Kachel in Sicht holen
  useEffect(() => {
    if (!open) return;
    const t = window.setTimeout(() => ref.current?.scrollIntoView({ block: 'start', behavior: reduce ? 'auto' : 'smooth' }), 60);
    return () => window.clearTimeout(t);
  }, [open, reduce]);

  return (
    <motion.section
      ref={ref}
      layout={reduce ? false : 'position'}
      transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
      className={`card tile ${open ? 'tile--open' : ''}`}
      aria-labelledby={titleId}
    >
      <div className="tile__head">
        <button type="button" className="tile__toggle" aria-expanded={open} aria-controls={detailId} onClick={onToggle}>
          <span className="tile__top">
            <IconCircle icon={tile.icon} circleVar={tile.circleVar} iconVar={tile.iconVar} size={32} />
            <span className="tile__title" id={titleId}>
              {tile.title}
            </span>
            <CaretDown size={16} weight="bold" className="tile__caret" aria-hidden />
          </span>
          {!open && (
            <span className="tile__summary">
              <span className="tile__value num">
                {tile.value}
                {tile.unit && <span className="tile__unit"> {tile.unit}</span>}
              </span>
              {tile.sub && <span className={`tile__sub num ${tile.good ? 'tile__sub--good' : ''}`}>{tile.sub}</span>}
              {tile.mini && (
                <span className="tile__mini" aria-hidden>
                  {tile.mini}
                </span>
              )}
            </span>
          )}
        </button>
        {open && tile.action}
      </div>
      {open && (
        <motion.div
          id={detailId}
          className="tile__detail stack"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: reduce ? 0.01 : 0.25, delay: reduce ? 0 : 0.08 }}
        >
          {tile.detail}
        </motion.div>
      )}
    </motion.section>
  );
}

// ---------- Logtreue ----------

function LogCard({ data, today }: { data: ProgressData; today: ISODate }) {
  const days = weekLog(data.loggedThisWeek, today);
  const count = days.filter((d) => d.logged).length;
  return (
    <Card className="log-card">
      <div className="log-card__text">
        <h2 className="log-card__title">Diese Woche</h2>
        <p className="secondary num">{fmtInt(count)} von 7 Tagen protokolliert</p>
      </div>
      <ol className="log-dots" aria-label="Protokollierte Tage dieser Woche">
        {days.map((d) => {
          const wd = weekdayName(d.date, true).replace('.', '');
          const state = d.logged == null ? 'kommt noch' : d.logged ? 'protokolliert' : 'nicht protokolliert';
          return (
            <li key={d.date} className={`log-dot ${d.logged ? 'log-dot--on' : ''} ${d.logged == null ? 'log-dot--future' : ''}`}>
              <span className="log-dot__mark" aria-hidden />
              <span className="log-dot__day" aria-hidden>
                {wd.slice(0, 2)}
              </span>
              <span className="visually-hidden">
                {weekdayName(d.date)}: {state}
              </span>
            </li>
          );
        })}
      </ol>
    </Card>
  );
}

// ---------- Gewicht ----------

function weightTile(data: ProgressData, range: RangeKey, today: ISODate): TileDef {
  const { trend, weights, profile } = data;
  const byDate = new Map(weights.map((w) => [w.date, w.kg]));
  const dates = dateRange(data.start, data.end);
  const points: WeightPoint[] = dates.map((date) => ({ date, kg: byDate.get(date) ?? null, trend: trendOn(trend, date) ?? null }));
  const current = trendOn(trend, today);
  const change = trendChange(trend, today, 7);
  const losing = profile.goalWeightKg < (current ?? profile.weightKg);
  const good = change != null && Math.abs(change) >= 0.05 && (losing ? change < 0 : change > 0);
  const inRange = weights.filter((w) => w.date >= data.start && w.date <= data.end);
  const toGoal = current != null ? current - profile.goalWeightKg : null;
  // Tempo jede Woche neu (bis zum letzten Sonntag), keine Prognoselinie (4.6.8)
  const weeks = current != null ? paceWeeks(current, profile.goalWeightKg, trendPace(trend, addDays(startOfWeek(today), -1))) : null;

  const detail =
    current == null ? (
      <EmptyState icon={Scales} text="Noch keine Gewichtswerte. Am aussagekräftigsten ist es täglich morgens vor dem Frühstück." />
    ) : (
      <>
        <div className="stat">
          <span className="stat__value">{fmtDec1(current)} kg</span>
          <span className="stat__label">Trend</span>
          {change != null && (
            <span className={`stat__delta num ${good ? 'stat__delta--good' : ''}`}>
              {change < -0.05 ? <TrendDown size={16} weight="bold" aria-hidden /> : change > 0.05 ? <TrendUp size={16} weight="bold" aria-hidden /> : null}
              {fmtSignedDec1(change)} kg zur Vorwoche
            </span>
          )}
        </div>
        {toGoal != null && Math.abs(toGoal) >= 0.1 && (
          <p className="muted secondary num">
            {losing ? `noch ${fmtDec1(toGoal)} kg bis zum Ziel (${fmtDec1(profile.goalWeightKg)} kg)` : `Ziel ${fmtDec1(profile.goalWeightKg)} kg`}
            {weeks != null && weeks > 0 && ` · bei aktuellem Tempo etwa ${fmtInt(weeks)} ${weeks === 1 ? 'Woche' : 'Wochen'}`}
          </p>
        )}
        <WeightChart
          points={points}
          goalKg={profile.goalWeightKg}
          xLabel={(d) => (range === '1w' ? weekdayName(d, true).replace('.', '') : fmtDateShort(d))}
        />
        <p className="chart-legend" aria-hidden>
          <span className="chart-legend__item">
            <span className="chart-legend__dot" /> gewogen
          </span>
          <span className="chart-legend__item">
            <span className="chart-legend__line" /> Trend
          </span>
        </p>
        <TableView
          caption={`Gewicht, ${RANGES[range].long}`}
          head={['Datum', 'Gewogen', 'Trend']}
          rows={[...inRange].reverse().map((w) => [fmtDate(w.date), `${fmtDec1(w.kg)} kg`, `${fmtDec1(trendOn(trend, w.date) ?? w.kg)} kg`])}
        />
      </>
    );

  return {
    id: 'weight',
    title: 'Gewicht',
    icon: Scales,
    circleVar: '--weight-circle',
    iconVar: '--weight-icon',
    value: current != null ? fmtDec1(current) : '–',
    unit: current != null ? 'kg' : undefined,
    sub: current == null ? 'noch keine Werte' : change != null ? `${fmtSignedDec1(change)} kg zur Vorwoche` : 'Trend',
    good,
    mini: current != null ? <Sparkline values={points.map((p) => p.trend)} /> : undefined,
    action: (
      <Link href={`/gewicht/${today}`} className="btn btn--plain btn--small tile__action">
        <Plus size={16} weight="bold" aria-hidden /> Eintragen
      </Link>
    ),
    detail,
  };
}

// ---------- Kalorien und Protein ----------

function bucketLabel(b: Bucket, by: 'day' | 'week', range: RangeKey): string {
  if (by === 'week') return fmtDateShort(b.start);
  return range === '1w' ? weekdayName(b.start, true).replace('.', '') : fmtDateShort(b.start);
}

function bucketTitle(b: Bucket, by: 'day' | 'week'): string {
  return by === 'week' ? `Woche ab ${fmtDate(b.start)}` : `${weekdayName(b.start)}, ${fmtDate(b.start)}`;
}

function kcalTile(data: ProgressData, range: RangeKey): TileDef {
  const by = RANGES[range].bucket;
  const buckets = bucketize(data.stats, by);
  const logged = data.stats.filter((s) => s.logged);
  const base = { id: 'kcal', title: 'Kalorien', icon: Fire, circleVar: '--accent-soft', iconVar: '--accent-ink' };
  if (logged.length === 0) {
    return { ...base, value: '–', sub: 'noch nichts protokolliert', detail: <p className="muted secondary">Im gewählten Zeitraum ist noch nichts protokolliert.</p> };
  }
  const avg = logged.reduce((s, d) => s + d.kcal, 0) / logged.length;
  const avgTarget = logged.reduce((s, d) => s + d.target, 0) / logged.length;
  const within = logged.filter((d) => d.kcal <= d.target).length;
  const bars: BarDatum[] = buckets.map((b) => ({ value: b.kcal, target: b.target }));
  const last = buckets[buckets.length - 1];
  return {
    ...base,
    value: `Ø ${fmtInt(avg)}`,
    unit: 'kcal',
    sub: `${fmtInt(within)} von ${fmtCount(logged.length, 'Tag', 'Tagen')} im Ziel`,
    mini: <MiniBars items={bars} color={(v, t) => (v > t ? '--ring-over' : '--ring-ok')} />,
    detail: (
      <>
        <p className="secondary num">
          Ø <strong>{fmtInt(avg)} kcal</strong> an {fmtCount(logged.length, 'Tag', 'Tagen')} · Ziel Ø {fmtInt(avgTarget)} kcal · {fmtInt(within)}{' '}
          davon im Ziel{by === 'week' ? ' · Säulen zeigen Wochenmittel' : ''}
        </p>
        <BarTargetChart
          data={bars}
          color={(d) => (d.value != null && d.value > d.target ? '--ring-over' : '--ring-ok')}
          fmtY={(v) => fmtInt(v)}
          xLabel={(i) => bucketLabel(buckets[i], by, range)}
          targetLabel={`Ziel ${fmtInt(last.target)}`}
          ariaLabel="Gegessene Kalorien im Vergleich zum Ziel"
          tooltip={(i) => {
            const b = buckets[i];
            if (b.kcal == null) return null;
            const diff = b.kcal - b.target;
            return (
              <>
                <div className="chart__tip-date">{bucketTitle(b, by)}</div>
                <TooltipRow color={diff > 0 ? '--ring-over' : '--ring-ok'} value={`${fmtInt(b.kcal)} kcal`} label={by === 'week' ? 'Ø gegessen' : 'gegessen'} />
                <TooltipRow color="--text-2" dashed value={`${fmtInt(b.target)} kcal`} label="Ziel" />
                <div className="chart__tip-note">{diff > 0 ? `${fmtInt(diff)} kcal über Ziel` : 'im Ziel'}</div>
              </>
            );
          }}
        />
        <p className="chart-legend" aria-hidden>
          <span className="chart-legend__item">
            <span className="chart-legend__swatch chart-legend__swatch--ok" /> im Ziel
          </span>
          <span className="chart-legend__item">
            <span className="chart-legend__swatch chart-legend__swatch--over" /> über Ziel
          </span>
          <span className="chart-legend__item">
            <span className="chart-legend__ref" /> Ziel
          </span>
        </p>
        <TableView
          caption={`Kalorien, ${RANGES[range].long}`}
          head={[by === 'week' ? 'Woche ab' : 'Tag', by === 'week' ? 'Ø gegessen' : 'Gegessen', 'Ziel']}
          rows={[...buckets]
            .reverse()
            .filter((b) => b.kcal != null)
            .map((b) => [fmtDate(b.start), `${fmtInt(b.kcal!)} kcal`, `${fmtInt(b.target)} kcal`])}
        />
      </>
    ),
  };
}

function proteinTile(data: ProgressData, range: RangeKey): TileDef | null {
  const by = RANGES[range].bucket;
  const buckets = bucketize(data.stats, by);
  const logged = data.stats.filter((s) => s.logged);
  if (logged.length === 0) return null;
  const avg = logged.reduce((s, d) => s + d.protein, 0) / logged.length;
  const reached = logged.filter((d) => d.protein >= d.proteinGoal * 0.95).length;
  const last = buckets[buckets.length - 1];
  const bars: BarDatum[] = buckets.map((b) => ({ value: b.protein, target: b.proteinGoal }));
  return {
    id: 'protein',
    title: 'Protein',
    icon: Egg,
    circleVar: '--meal-dinner',
    iconVar: '--meal-dinner-icon',
    value: `Ø ${fmtInt(avg)}`,
    unit: 'g',
    sub: `Ziel ${fmtInt(last.proteinGoal)} g, ${fmtInt(reached)}× erreicht`,
    mini: <MiniBars items={bars} color={() => '--macro-protein'} />,
    detail: (
      <>
        <p className="secondary num">
          Ø <strong>{fmtInt(avg)} g</strong> pro Tag · Ziel {fmtInt(last.proteinGoal)} g · an {fmtInt(reached)} von {fmtInt(logged.length)} Tagen
          erreicht{by === 'week' ? ' · Säulen zeigen Wochenmittel' : ''}
        </p>
        <BarTargetChart
          data={bars}
          color={() => '--macro-protein'}
          fmtY={(v) => fmtInt(v)}
          xLabel={(i) => bucketLabel(buckets[i], by, range)}
          targetLabel={`Ziel ${fmtInt(last.proteinGoal)} g`}
          ariaLabel="Protein im Vergleich zum Ziel"
          tooltip={(i) => {
            const b = buckets[i];
            if (b.protein == null) return null;
            return (
              <>
                <div className="chart__tip-date">{bucketTitle(b, by)}</div>
                <TooltipRow color="--macro-protein" value={`${fmtInt(b.protein)} g`} label={by === 'week' ? 'Ø Protein' : 'Protein'} />
                <TooltipRow color="--text-2" dashed value={`${fmtInt(b.proteinGoal)} g`} label="Ziel" />
              </>
            );
          }}
        />
        <TableView
          caption={`Protein, ${RANGES[range].long}`}
          head={[by === 'week' ? 'Woche ab' : 'Tag', 'Protein', 'Ziel']}
          rows={[...buckets]
            .reverse()
            .filter((b) => b.protein != null)
            .map((b) => [fmtDate(b.start), `${fmtInt(b.protein!)} g`, `${fmtInt(b.proteinGoal)} g`])}
        />
      </>
    ),
  };
}

// ---------- Makroverteilung ----------

function macroTile(data: ProgressData, range: RangeKey): TileDef | null {
  const m = macroShare(data.stats);
  if (!m) return null;
  const [p, f, c] = roundShares([m.share.protein, m.share.fat, m.share.carbs]);
  return {
    id: 'macros',
    title: 'Makros',
    icon: ChartPieSlice,
    circleVar: '--meal-breakfast',
    iconVar: '--meal-breakfast-icon',
    // schmale geschützte Leerzeichen: bricht nicht zwischen den Zahlen um
    value: [p, f, c].join('\u202f/\u202f'),
    unit: '%',
    sub: 'Protein / Fett / KH',
    mini: (
      <MiniShare
        parts={[
          { share: m.share.protein, color: '--macro-protein' },
          { share: m.share.fat, color: '--macro-fat' },
          { share: m.share.carbs, color: '--macro-carbs' },
        ]}
      />
    ),
    detail: (
      <>
        <p className="muted secondary">
          Anteil an den Kalorien aus Makronährstoffen, Ø der {fmtCount(m.days, 'protokollierten Tag', 'protokollierten Tage')} ({RANGES[range].long})
        </p>
        {/* Reihenfolge Protein · Fett · KH: Violett und Blau liegen nie nebeneinander */}
        <SegmentedBar
          ariaLabel="Makroverteilung"
          segments={[
            { key: 'protein', label: 'Protein', share: m.share.protein, pct: p, color: '--macro-protein', detail: `Ø ${fmtInt(m.grams.protein)} g · ${p} %` },
            { key: 'fat', label: 'Fett', share: m.share.fat, pct: f, color: '--macro-fat', detail: `Ø ${fmtInt(m.grams.fat)} g · ${f} %` },
            { key: 'carbs', label: 'Kohlenhydrate', share: m.share.carbs, pct: c, color: '--macro-carbs', detail: `Ø ${fmtInt(m.grams.carbs)} g · ${c} %` },
          ]}
        />
        <p className="secondary num">
          Ballaststoffe: Ø {fmtInt(m.grams.fiber)} g pro Tag (Ziel {fmtInt(data.settings.fiberG)} g)
        </p>
      </>
    ),
  };
}

// ---------- Mikronährstoffe ----------

function microTile(data: ProgressData, range: RangeKey): TileDef | null {
  if (!data.micros) return null;
  const s = microSummary(data.micros);
  return {
    id: 'micros',
    title: 'Mikros',
    icon: Pill,
    circleVar: '--meal-lunch',
    iconVar: '--meal-lunch-icon',
    value: s.total ? `${fmtInt(s.reached)} von ${fmtInt(s.total)}` : '–',
    sub: !s.total ? 'keine Auswahl' : s.lowest ? `im Ziel, ${s.lowest} am niedrigsten` : 'im Ziel',
    good: s.total > 0 && s.reached === s.total,
    mini: s.total ? (
      <MiniShare
        parts={[
          { share: s.reached, color: '--chart-micro' },
          { share: s.total - s.reached, color: '--fill-strong' },
        ]}
      />
    ) : undefined,
    detail: <MicroDetail micros={data.micros} range={range} />,
  };
}
