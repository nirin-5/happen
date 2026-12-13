// Fortschritt (9.6): Logtreue, Zeitraum-Umschalter, Gewicht + Trend, kcal vs. Ziel, Protein, Makroverteilung, Mikros, Körpermaße.
import { useState } from 'react';
import { Link, Redirect } from 'wouter';
import { Page } from '../../components/Page';
import { Card, Segmented } from '../../components/ui';
import { Plus, Scales, TrendDown, TrendUp } from '../../components/icons';
import { WeightChart, type WeightPoint } from '../../components/charts/WeightChart';
import { BarTargetChart, type BarDatum } from '../../components/charts/BarTargetChart';
import { SegmentedBar } from '../../components/charts/SegmentedBar';
import { TableView } from '../../components/charts/TableView';
import { TooltipRow } from '../../components/charts/ChartShell';
import { useProgress, type ProgressData } from '../../db/progress';
import { bucketize, macroShare, RANGES, roundShares, weekLog, type Bucket, type RangeKey } from '../../lib/calc/progress';
import { trendChange, trendOn } from '../../lib/calc/trend';
import { paceWeeks, trendPace } from '../../lib/calc/adaptive';
import { addDays, dateRange, fmtDate, fmtDateShort, startOfWeek, todayISO, weekdayName, type ISODate } from '../../lib/date';
import { fmtCount, fmtDec1, fmtInt, fmtSignedDec1 } from '../../lib/format';
import { BodyCard } from './BodyCard';
import { MicroSection } from './MicroSection';
import { EmptyState } from '../../components/ui';

const RANGE_OPTIONS = (Object.keys(RANGES) as RangeKey[]).map((k) => ({ value: k, label: RANGES[k].label }));

export function Progress() {
  const today = todayISO();
  const [range, setRange] = useState<RangeKey>('1m');
  const data = useProgress(range, today);
  if (data === null) return <Redirect to="/willkommen" replace />;

  return (
    <Page title="Fortschritt">
      <div className="stack">
        {data && <LogCard data={data} today={today} />}
        <Segmented label="Zeitraum" value={range} onChange={setRange} options={RANGE_OPTIONS} />
        {data && (
          <>
            <WeightSection data={data} range={range} today={today} />
            <KcalSection data={data} range={range} />
            <ProteinSection data={data} range={range} />
            <MacroSection data={data} range={range} />
            <MicroSection micros={data.micros} range={range} />
          </>
        )}
        <BodyCard />
      </div>
    </Page>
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

function WeightSection({ data, range, today }: { data: ProgressData; range: RangeKey; today: ISODate }) {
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

  return (
    <section className="card stack" aria-labelledby="w-title">
      <div className="section-head">
        <h2 className="section-head__title" id="w-title">
          Gewicht
        </h2>
        <Link href={`/gewicht/${today}`} className="btn btn--plain btn--small section-head__action">
          <Plus size={16} weight="bold" aria-hidden /> Eintragen
        </Link>
      </div>
      {current == null ? (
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
      )}
    </section>
  );
}

// ---------- Kalorien und Protein ----------

function bucketLabel(b: Bucket, by: 'day' | 'week', range: RangeKey): string {
  if (by === 'week') return fmtDateShort(b.start);
  return range === '1w' ? weekdayName(b.start, true).replace('.', '') : fmtDateShort(b.start);
}

function bucketTitle(b: Bucket, by: 'day' | 'week'): string {
  return by === 'week' ? `Woche ab ${fmtDate(b.start)}` : `${weekdayName(b.start)}, ${fmtDate(b.start)}`;
}

function KcalSection({ data, range }: { data: ProgressData; range: RangeKey }) {
  const by = RANGES[range].bucket;
  const buckets = bucketize(data.stats, by);
  const logged = data.stats.filter((s) => s.logged);
  if (logged.length === 0) {
    return (
      <section className="card stack" aria-labelledby="k-title">
        <h2 className="section-head__title" id="k-title">
          Kalorien
        </h2>
        <p className="muted secondary">Im gewählten Zeitraum ist noch nichts protokolliert.</p>
      </section>
    );
  }
  const avg = logged.reduce((s, d) => s + d.kcal, 0) / logged.length;
  const avgTarget = logged.reduce((s, d) => s + d.target, 0) / logged.length;
  const within = logged.filter((d) => d.kcal <= d.target).length;
  const bars: BarDatum[] = buckets.map((b) => ({ value: b.kcal, target: b.target }));
  const last = buckets[buckets.length - 1];
  return (
    <section className="card stack" aria-labelledby="k-title">
      <h2 className="section-head__title" id="k-title">
        Kalorien {by === 'week' && <span className="muted secondary">· Wochenmittel</span>}
      </h2>
      <p className="secondary num">
        Ø <strong>{fmtInt(avg)} kcal</strong> an {fmtCount(logged.length, 'Tag', 'Tagen')} · Ziel Ø {fmtInt(avgTarget)} kcal ·{' '}
        {fmtInt(within)} davon im Ziel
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
          .map((b) => [by === 'week' ? fmtDate(b.start) : fmtDate(b.start), `${fmtInt(b.kcal!)} kcal`, `${fmtInt(b.target)} kcal`])}
      />
    </section>
  );
}

function ProteinSection({ data, range }: { data: ProgressData; range: RangeKey }) {
  const by = RANGES[range].bucket;
  const buckets = bucketize(data.stats, by);
  const logged = data.stats.filter((s) => s.logged);
  if (logged.length === 0) return null;
  const avg = logged.reduce((s, d) => s + d.protein, 0) / logged.length;
  const reached = logged.filter((d) => d.protein >= d.proteinGoal * 0.95).length;
  const last = buckets[buckets.length - 1];
  return (
    <section className="card stack" aria-labelledby="p-title">
      <h2 className="section-head__title" id="p-title">
        Protein {by === 'week' && <span className="muted secondary">· Wochenmittel</span>}
      </h2>
      <p className="secondary num">
        Ø <strong>{fmtInt(avg)} g</strong> pro Tag · Ziel {fmtInt(last.proteinGoal)} g · an {fmtInt(reached)} von {fmtInt(logged.length)}{' '}
        Tagen erreicht
      </p>
      <BarTargetChart
        data={buckets.map((b) => ({ value: b.protein, target: b.proteinGoal }))}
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
    </section>
  );
}

// ---------- Makroverteilung ----------

function MacroSection({ data, range }: { data: ProgressData; range: RangeKey }) {
  const m = macroShare(data.stats);
  if (!m) return null;
  const [p, f, c] = roundShares([m.share.protein, m.share.fat, m.share.carbs]);
  return (
    <section className="card stack" aria-labelledby="m-title">
      <h2 className="section-head__title" id="m-title">
        Makroverteilung
      </h2>
      <p className="muted secondary">
        Anteil an den Kalorien aus Makronährstoffen, Ø der {fmtCount(m.days, 'protokollierten Tag', 'protokollierten Tage')} (
        {RANGES[range].long})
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
    </section>
  );
}

