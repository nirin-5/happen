// „Heute“ (9.6): Kalorienring, Makrobalken, vier Mahlzeiten-Karten, Sport-Karte. Gewicht trägt man über „+“ ein.
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Redirect, useLocation } from 'wouter';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Page } from '../components/Page';
import { CalorieRing } from '../components/CalorieRing';
import { MacroBars } from '../components/MacroBars';
import { Card, IconCircle } from '../components/ui';
import { Bookmark, CaretLeft, CaretRight, Check, Copy, Plus, Sparkle } from '../components/icons';
import { useDayEntries, totalKcal } from '../db/diary';
import { useDayContext } from '../db/plan';
import type { DiaryEntry } from '../db/types';
import { addDays, fmtDate, relativeDayLabel, todayISO, type ISODate } from '../lib/date';
import { fmtInt, fmtKcal } from '../lib/format';
import { MEALS, type MealDef, type MealId } from '../lib/meals';
import { sumNutrients } from '../lib/calc/nutrients';
import { slotRemaining } from '../lib/calc/plan';
import { useUi } from '../app/UiContext';
import { EntryRow } from './today/EntryRow';
import { TodayBanners } from './today/TodayBanners';
import { SportCard } from './today/SportCard';
import { CopySheet, type CopyRequest } from './today/CopySheet';
import { SaveTemplateSheet, type TemplateRequest } from './today/SaveTemplateSheet';
import { dayPath } from '../app/routes';
import { FEATURES } from '../app/features';
import { MIN_BUDGET } from '../lib/calc/suggest';


const TEMPLATE_NAME: Record<MealId, string> = {
  breakfast: 'Mein Frühstück',
  lunch: 'Mein Mittagessen',
  dinner: 'Mein Abendessen',
  snack: 'Meine Snacks',
};

export function Today({ date: dateParam }: { date?: ISODate }) {
  const today = todayISO();
  const date = dateParam ?? today;
  const [, navigate] = useLocation();
  const ctx = useDayContext(date);
  const entries = useDayEntries(date);
  const { pendingFly, setPendingFly } = useUi();
  const reduce = useReducedMotion();
  const ringRef = useRef<HTMLDivElement>(null);
  const mealRefs = useRef<Partial<Record<MealId, HTMLDivElement | null>>>({});
  const [expanded, setExpanded] = useState<Partial<Record<MealId, boolean>>>({});
  const [fly, setFly] = useState<{ kcal: number; from: DOMRect; to: DOMRect; meal: MealId } | null>(null);
  const [pulse, setPulse] = useState<MealId | null>(null);
  const [copyReq, setCopyReq] = useState<CopyRequest | null>(null);
  const [tplReq, setTplReq] = useState<TemplateRequest | null>(null);

  const goTo = (d: ISODate) => navigate(dayPath(d, today));

  // Wischen links/rechts wechselt den Tag
  const touch = useRef<{ x: number; y: number; t: number } | null>(null);
  const onTouchStart = (e: React.TouchEvent) => {
    if ((e.target as HTMLElement).closest('[data-noswipe]')) return;
    const t = e.touches[0];
    touch.current = { x: t.clientX, y: t.clientY, t: Date.now() };
  };
  const onTouchEnd = (e: React.TouchEvent) => {
    const start = touch.current;
    touch.current = null;
    if (!start) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.6 && Date.now() - start.t < 600) {
      goTo(addDays(date, dx < 0 ? 1 : -1));
    }
  };

  // Nach dem Eintragen: „+420“ fliegt von der Mahlzeit zum Ring, Karte pulsiert
  useEffect(() => {
    if (!pendingFly || pendingFly.date !== date || !entries) return;
    const meal = pendingFly.meal;
    setPendingFly(null);
    setExpanded((x) => ({ ...x, [meal]: true }));
    const run = () => {
      const from = mealRefs.current[meal]?.getBoundingClientRect();
      const to = ringRef.current?.getBoundingClientRect();
      setPulse(meal);
      window.setTimeout(() => setPulse(null), 700);
      if (!reduce && from && to) setFly({ kcal: pendingFly.kcal, from, to, meal });
    };
    requestAnimationFrame(() => requestAnimationFrame(run));
  }, [pendingFly, date, entries, reduce, setPendingFly]);

  const totals = useMemo(() => sumNutrients((entries ?? []).map((e) => e.nutrients)), [entries]);
  const byMeal = useMemo(() => {
    const m: Record<MealId, DiaryEntry[]> = { breakfast: [], lunch: [], dinner: [], snack: [] };
    for (const e of entries ?? []) m[e.meal].push(e);
    return m;
  }, [entries]);

  if (ctx === null) return <Redirect to="/willkommen" replace />;

  const title = relativeDayLabel(date, today);
  const plan = ctx?.plan;
  const eaten = totals.kcal;

  return (
    <Page
      title={title}
      className="today"
      above={
        date !== today && (
          <button type="button" className="today-back" onClick={() => navigate('/')}>
            <CaretLeft size={18} weight="bold" aria-hidden />
            Heute
          </button>
        )
      }
      titleExtra={
        <div className="date-nav" data-noswipe>
          <button type="button" className="icon-btn" aria-label="Vorheriger Tag" onClick={() => goTo(addDays(date, -1))}>
            <CaretLeft size={20} weight="bold" />
          </button>
          <label className="date-nav__date">
            <span className="num">{fmtDate(date)}</span>
            <input
              type="date"
              className="date-nav__input"
              value={date}
              max={addDays(today, 7)}
              aria-label="Datum wählen"
              onChange={(e) => e.target.value && goTo(e.target.value)}
            />
          </label>
          <button type="button" className="icon-btn" aria-label="Nächster Tag" onClick={() => goTo(addDays(date, 1))}>
            <CaretRight size={20} weight="bold" />
          </button>
        </div>
      }
    >
      <div className="stack" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
        <TodayBanners date={date} />

        <Card className="hero">
          <div ref={ringRef}>
            <CalorieRing goal={plan ? Math.round(plan.target) : 0} eaten={eaten} sportCredit={plan ? plan.sportCredit : 0} />
          </div>
        </Card>

        {plan && (
          <Card>
            <MacroBars
              items={[
                { key: 'protein', value: totals.protein, goal: plan.macros.protein },
                { key: 'fat', value: totals.fat, goal: plan.macros.fat },
                { key: 'carbs', value: totals.carbs, goal: plan.macros.carbs },
                { key: 'fiber', value: totals.fiber ?? 0, goal: plan.macros.fiber },
              ]}
            />
          </Card>
        )}

        {MEALS.map((m) => {
          const list = byMeal[m.id];
          const mealKcal = totalKcal(list);
          const rest = plan ? slotRemaining(plan.slotTargets[m.id], mealKcal, plan.target, eaten) : 0;
          return (
            <MealCard
              key={m.id}
              meal={m}
              entries={list}
              kcal={mealKcal}
              rest={rest}
              slotTarget={plan?.slotTargets[m.id] ?? 0}
              expanded={!!expanded[m.id]}
              pulse={pulse === m.id}
              cardRef={(el) => (mealRefs.current[m.id] = el)}
              onToggle={() => setExpanded((x) => ({ ...x, [m.id]: !x[m.id] }))}
              onAdd={() => navigate(`/hinzufuegen/${date}/${m.id}`)}
              onSuggest={() => navigate(`/vorschlaege/${date}/${m.id}`)}
              showSuggest={date >= today}
              onCopyMeal={() => setCopyReq({ title: `${m.label} kopieren`, entries: list })}
              onSaveMeal={() => setTplReq({ entries: list, name: TEMPLATE_NAME[m.id] })}
              onCopyEntry={(e) => setCopyReq({ title: `„${e.label}“ kopieren`, entries: [e] })}
              onSaveEntry={(e) => setTplReq({ entries: [e], name: e.label })}
            />
          );
        })}

        {entries && entries.length > 0 && (
          <div className="day-actions">
            <button type="button" className="text-btn" onClick={() => setCopyReq({ title: 'Ganzen Tag kopieren', entries, wholeDay: true })}>
              <Copy size={18} weight="fill" aria-hidden />
              Ganzen Tag kopieren
            </button>
          </div>
        )}

        <SportCard date={date} credit={plan?.sportCredit ?? 0} adaptive={!!plan?.adaptive} />
      </div>

      <AnimatePresence>
        {fly && (
          <motion.div
            key="fly"
            className="fly-chip num"
            style={{ left: fly.from.right - 96, top: fly.from.top + fly.from.height / 2 - 18 } as CSSProperties}
            initial={{ x: 0, y: 0, scale: 0.6, opacity: 0 }}
            animate={{
              x: fly.to.left + fly.to.width / 2 - (fly.from.right - 96) - 40,
              y: fly.to.top + fly.to.height / 2 - (fly.from.top + fly.from.height / 2),
              scale: [0.6, 1.1, 0.7],
              opacity: [0, 1, 1, 0],
            }}
            transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
            onAnimationComplete={() => setFly(null)}
            aria-hidden
          >
            +{fmtInt(fly.kcal)}
          </motion.div>
        )}
      </AnimatePresence>
      <CopySheet request={copyReq} onClose={() => setCopyReq(null)} />
      <SaveTemplateSheet request={tplReq} onClose={() => setTplReq(null)} />
    </Page>
  );
}

function MealCard({
  meal,
  entries,
  kcal,
  rest,
  slotTarget,
  expanded,
  pulse,
  cardRef,
  onToggle,
  onAdd,
  onSuggest,
  showSuggest,
  onCopyMeal,
  onSaveMeal,
  onCopyEntry,
  onSaveEntry,
}: {
  meal: MealDef;
  entries: DiaryEntry[];
  kcal: number;
  rest: number;
  slotTarget: number;
  expanded: boolean;
  pulse: boolean;
  cardRef: (el: HTMLDivElement | null) => void;
  onToggle: () => void;
  onAdd: () => void;
  onSuggest: () => void;
  /** Vorschläge nur für heute und kommende Tage */
  showSuggest: boolean;
  onCopyMeal: () => void;
  onSaveMeal: () => void;
  onCopyEntry: (e: DiaryEntry) => void;
  onSaveEntry: (e: DiaryEntry) => void;
}) {
  const reduce = useReducedMotion();
  const reached = slotTarget > 0 && kcal >= slotTarget * 0.9;
  const listId = `meal-${meal.id}-entries`;
  const sub =
    entries.length === 0
      ? rest > 0
        ? `noch ${fmtKcal(rest)}`
        : 'noch nichts eingetragen'
      : rest > 0
        ? `${fmtKcal(kcal)} · noch ${fmtInt(rest)}`
        : fmtKcal(kcal);

  return (
    <motion.div
      ref={cardRef}
      className="card meal-card"
      animate={pulse && !reduce ? { scale: [1, 1.025, 1] } : { scale: 1 }}
      transition={{ duration: 0.45 }}
    >
      <div className="meal-card__head">
        <button
          type="button"
          className="meal-card__toggle"
          aria-expanded={expanded}
          aria-controls={listId}
          onClick={onToggle}
        >
          <IconCircle icon={meal.icon} circleVar={meal.circleVar} iconVar={meal.iconVar}>
            <AnimatePresence>
              {reached && (
                <motion.span
                  className="meal-card__check"
                  initial={reduce ? { opacity: 0 } : { scale: 0, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={reduce ? { duration: 0.15 } : { type: 'spring', stiffness: 500, damping: 18 }}
                >
                  <Check size={12} weight="bold" />
                </motion.span>
              )}
            </AnimatePresence>
          </IconCircle>
          <span className="meal-card__titles">
            <span className="meal-card__name">{meal.label}</span>
            <span className="meal-card__sub num">{sub}</span>
          </span>
          {entries.length > 0 && <span className="meal-card__count">{entries.length}</span>}
        </button>
        {FEATURES.suggestions && showSuggest && rest >= MIN_BUDGET && (
          <button type="button" className="icon-btn icon-btn--accent meal-card__suggest" aria-label={`${meal.label}: Vorschläge`} onClick={onSuggest}>
            <Sparkle size={22} weight="fill" />
          </button>
        )}
        <button type="button" className="icon-btn icon-btn--accent meal-card__add" aria-label={`${meal.label}: Essen hinzufügen`} onClick={onAdd}>
          <Plus size={26} weight="bold" />
        </button>
      </div>
      <AnimatePresence initial={false}>
        {expanded && (
          <motion.div
            id={listId}
            className="meal-card__entries"
            initial={reduce ? { opacity: 0 } : { height: 0, opacity: 0 }}
            animate={reduce ? { opacity: 1 } : { height: 'auto', opacity: 1 }}
            exit={reduce ? { opacity: 0 } : { height: 0, opacity: 0 }}
            transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
          >
            {entries.length === 0 ? (
              <div className="meal-card__empty">
                <p className="muted secondary">{meal.emptyText}</p>
                <button type="button" className="btn btn--secondary btn--small" onClick={onAdd}>
                  Essen hinzufügen
                </button>
              </div>
            ) : (
              <>
                <ul className="entry-list">
                  {entries.map((e) => (
                    <EntryRow key={e.id} entry={e} onCopy={onCopyEntry} onSaveTemplate={onSaveEntry} />
                  ))}
                </ul>
                <div className="meal-card__actions">
                  <button type="button" className="text-btn" onClick={onCopyMeal}>
                    <Copy size={18} weight="fill" aria-hidden />
                    Kopieren
                  </button>
                  {FEATURES.templates && (
                    <button type="button" className="text-btn" onClick={onSaveMeal}>
                      <Bookmark size={18} weight="fill" aria-hidden />
                      Als Vorlage speichern
                    </button>
                  )}
                </div>
              </>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
