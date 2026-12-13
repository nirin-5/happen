// Wochenplan (Schnellmenü „+“): Gemini schlägt für sieben Tage je Mahlzeit ein Rezept vor.
// Happen ordnet die Zutaten zu und rechnet die Nährwerte selbst; der Plan bleibt gespeichert, bis ein neuer kommt.
import { useState } from 'react';
import { Link } from 'wouter';
import { Page } from '../../components/Page';
import { BottomSheet } from '../../components/BottomSheet';
import { Banner, Button, Card, Chip, EmptyState, IconCircle, Segmented } from '../../components/ui';
import { TextField } from '../../components/fields';
import { CalendarDots, CalendarPlus, CaretRight, CheckCircle, Sparkle, SpinnerGap, Trash, Warning, WifiSlash } from '../../components/icons';
import { useSettings } from '../../db/settings';
import {
  createWeekPlan,
  deleteWeekPlan,
  itemsOn,
  missingDates,
  PLAN_DAYS,
  planDates,
  useLoggedItems,
  usePlanNutrition,
  useWeekPlan,
} from '../../db/weekPlan';
import type { WeekPlan } from '../../db/types';
import { cancelPlanRun, clearPlanRun, usePlanRun, type MealRun, type PlanRun } from '../../app/weekPlanRun';
import { useOnline } from '../../app/useOnline';
import { useUi } from '../../app/UiContext';
import { usePlanStarter, type PlanStarter } from './usePlanStarter';
import { geminiErrorText, WISHES, type Wish } from '../../lib/gemini';
import { addDays, fmtDateShort, startOfWeek, todayISO, weekdayName, type ISODate } from '../../lib/date';
import { fmtInt } from '../../lib/format';
import { MEAL_BY_ID, MEALS, type MealId } from '../../lib/meals';

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const dayLabel = (d: ISODate) => `${capital(weekdayName(d))}, ${fmtDateShort(d)}`;

/** „Mittagessen und Abendessen“ */
function mealList(meals: MealId[]): string {
  const names = meals.map((m) => MEAL_BY_ID[m].label);
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} und ${names[names.length - 1]}` : (names[0] ?? '');
}

export function WeekPlanScreen() {
  const settings = useSettings();
  const plan = useWeekPlan();
  const run = usePlanRun();
  const starter = usePlanStarter();
  const [editing, setEditing] = useState(false);

  if (!settings.geminiKey) {
    return (
      <Page title="Wochenplan" back noTabbar>
        <EmptyState
          icon={CalendarDots}
          text="Für den Wochenplan braucht Happen einen kostenlosen Gemini-Schlüssel von Google."
          action={
            <Link href="/mehr/gemini" className="btn btn--primary">
              Gemini einrichten
            </Link>
          }
        />
      </Page>
    );
  }
  if (plan === undefined) return <Page title="Wochenplan" back noTabbar>{null}</Page>;

  if (!plan || editing) {
    return (
      <Page title={plan ? 'Neuer Wochenplan' : 'Wochenplan'} back noTabbar>
        <PlanForm existing={plan} starter={starter} onDone={() => setEditing(false)} onCancel={plan ? () => setEditing(false) : undefined} />
      </Page>
    );
  }
  return (
    <Page title="Wochenplan" back noTabbar className="week-plan">
      <PlanView plan={plan} run={run?.planId === plan.id ? run : null} starter={starter} onNew={() => setEditing(true)} />
    </Page>
  );
}

// ---------- Neuer Plan ----------

function PlanForm({
  existing,
  starter,
  onDone,
  onCancel,
}: {
  existing: WeekPlan | null;
  starter: PlanStarter | null;
  onDone: () => void;
  onCancel?: () => void;
}) {
  const online = useOnline();
  const today = todayISO();
  const monday = addDays(startOfWeek(today), 7);
  const [startOpt, setStartOpt] = useState<'today' | 'monday'>('today');
  const [meals, setMeals] = useState<MealId[]>(existing?.meals ?? ['lunch', 'dinner']);
  const [servings, setServings] = useState<'1' | '2' | '4'>(
    existing && [1, 2, 4].includes(existing.servings) ? (String(existing.servings) as '1' | '2' | '4') : '2',
  );
  const [wishes, setWishes] = useState<Wish[]>((existing?.wishes ?? []).filter((w): w is Wish => (WISHES as readonly string[]).includes(w)));
  const [note, setNote] = useState(existing?.note ?? '');
  const [busy, setBusy] = useState(false);
  const start = startOpt === 'today' ? today : monday;

  const toggleMeal = (m: MealId) => setMeals(meals.includes(m) ? meals.filter((x) => x !== m) : [...meals, m]);
  const toggleWish = (w: Wish) => {
    const on = !wishes.includes(w);
    setWishes(on ? [...wishes, w] : wishes.filter((x) => x !== w));
    if (w === 'Meal-Prep' && on) setServings('4');
  };

  const create = async () => {
    if (!starter || !meals.length || busy) return;
    setBusy(true);
    try {
      clearPlanRun();
      const plan = await createWeekPlan({ start, meals, servings: Number(servings), wishes, note: note.trim() });
      starter.start(plan, plan.meals);
      onDone();
      window.scrollTo(0, 0);
    } finally {
      setBusy(false);
    }
  };

  const chosen = MEALS.filter((m) => meals.includes(m.id));
  return (
    <div className="stack">
      {!online && (
        <Banner tone="info" icon={WifiSlash}>
          Du bist offline. Den Wochenplan erstellt Gemini nur mit Internetverbindung.
        </Banner>
      )}
      <p className="secondary">
        Gemini schlägt für jeden Tag ein Rezept vor – passend zu deinem Ziel und ohne deine ausgeschlossenen Zutaten. Die Nährwerte rechnet
        Happen aus den zugeordneten Lebensmitteln.
      </p>
      <Card className="stack">
        <div>
          <p className="field__label" aria-hidden>
            Beginn
          </p>
          <Segmented
            label="Beginn"
            value={startOpt}
            onChange={setStartOpt}
            options={[
              { value: 'today', label: 'Ab heute' },
              { value: 'monday', label: `Ab Mo, ${fmtDateShort(monday)}` },
            ]}
          />
          <p className="muted small plan-form__hint">
            {PLAN_DAYS} Tage: {dayLabel(start)} bis {dayLabel(addDays(start, PLAN_DAYS - 1))}
          </p>
        </div>
        <div>
          <p className="field__label" id="plan-meals">
            Mahlzeiten
          </p>
          <div className="chip-row chip-row--wrap" role="group" aria-labelledby="plan-meals">
            {MEALS.map((m) => (
              <Chip key={m.id} selected={meals.includes(m.id)} onClick={() => toggleMeal(m.id)}>
                {m.label}
              </Chip>
            ))}
          </div>
          {starter && chosen.length > 0 && (
            <p className="muted small plan-form__hint num">
              Ziel pro Portion:{' '}
              {chosen.map((m, i) => (
                <span key={m.id}>
                  {i > 0 && ', '}
                  {m.label} {fmtInt(Math.round(starter.budget(m.id).kcal / 10) * 10)} kcal
                </span>
              ))}
            </p>
          )}
        </div>
        <div>
          <p className="field__label" aria-hidden>
            Portionen
          </p>
          <Segmented
            label="Portionen"
            value={servings}
            onChange={setServings}
            options={[
              { value: '1', label: '1' },
              { value: '2', label: '2' },
              { value: '4', label: '4' },
            ]}
          />
        </div>
        <div>
          <p className="field__label" id="plan-wishes">
            Wünsche
          </p>
          <div className="chip-row chip-row--wrap" role="group" aria-labelledby="plan-wishes">
            {WISHES.map((w) => (
              <Chip key={w} selected={wishes.includes(w)} onClick={() => toggleWish(w)}>
                {w}
              </Chip>
            ))}
          </div>
        </div>
        <TextField label="Eigener Wunsch (optional)" value={note} onChange={setNote} placeholder="z. B. viel Gemüse, wenig Aufwand" maxLength={120} />
        {starter && starter.terms.length > 0 && (
          <p className="muted small">
            Ausgeschlossen: {starter.terms.join(', ')} ·{' '}
            <Link href="/mehr/ausschluss" className="link">
              ändern
            </Link>
          </p>
        )}
        <Button icon={Sparkle} onClick={create} disabled={!online || !starter || !meals.length || busy}>
          Wochenplan erstellen
        </Button>
        <p className="muted small">
          {meals.length === 0
            ? 'Wähle mindestens eine Mahlzeit.'
            : `${meals.length === 1 ? 'Eine Anfrage' : `${meals.length} Anfragen`} an Gemini für ${meals.length * PLAN_DAYS} Rezepte – das dauert ein bis zwei Minuten.`}
          {existing ? ' Dein bisheriger Plan wird ersetzt.' : ''}
        </p>
      </Card>
      {onCancel && (
        <Button variant="plain" onClick={onCancel}>
          Abbrechen
        </Button>
      )}
    </div>
  );
}

// ---------- Plan ansehen ----------

const RUN_TEXT: Record<MealRun['state'], string> = {
  waiting: 'wartet',
  loading: 'Gemini schreibt …',
  done: 'fertig',
  failed: 'hat nicht geklappt',
};

function PlanView({ plan, run, starter, onNew }: { plan: WeekPlan; run: PlanRun | null; starter: PlanStarter | null; onNew: () => void }) {
  const settings = useSettings();
  const online = useOnline();
  const { toast } = useUi();
  const nutrition = usePlanNutrition(plan);
  const logged = useLoggedItems(plan);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const today = todayISO();
  const dates = planDates(plan);
  const active = !!run?.active;
  const missing = plan.meals.map((m) => ({ meal: m, count: missingDates(plan, m).length })).filter((x) => x.count > 0);
  const failures = Object.entries(run?.meals ?? {}).filter((e): e is [MealId, Extract<MealRun, { state: 'failed' }>] => e[1].state === 'failed');
  const over = addDays(plan.start, plan.days - 1) < today;

  const remove = async () => {
    clearPlanRun();
    await deleteWeekPlan(plan.id);
    setConfirmDelete(false);
    toast('Wochenplan gelöscht');
  };

  return (
    <div className="stack">
      <div className="plan-head">
        <p className="plan-head__range">
          {dayLabel(plan.start)} bis {dayLabel(dates[dates.length - 1])}
        </p>
        <p className="muted secondary">
          {mealList(plan.meals)} · {plan.servings === 1 ? '1 Portion' : `${plan.servings} Portionen`}
        </p>
      </div>

      {active && run && (
        <Card className="plan-run" aria-live="polite">
          <p className="plan-run__title">Gemini schreibt deinen Wochenplan</p>
          <ul className="plan-run__list">
            {plan.meals.map((m) => {
              const r = run.meals[m];
              const def = MEAL_BY_ID[m];
              return (
                <li key={m} className="plan-run__row">
                  <IconCircle icon={def.icon} circleVar={def.circleVar} iconVar={def.iconVar} size={32} />
                  <span className="plan-run__meal">{def.label}</span>
                  <span className={`plan-run__state plan-run__state--${r?.state ?? 'done'}`}>
                    {r?.state === 'loading' && <SpinnerGap size={16} className="spinner" aria-hidden />}
                    {r?.state === 'done' && <CheckCircle size={16} weight="fill" aria-hidden />}
                    {RUN_TEXT[r?.state ?? 'done']}
                  </span>
                </li>
              );
            })}
          </ul>
          <p className="muted small">Fertige Tage kannst du schon ansehen. Lass Happen so lange geöffnet.</p>
          <Button variant="secondary" onClick={cancelPlanRun}>
            Abbrechen
          </Button>
        </Card>
      )}

      {!active && missing.length > 0 && (
        <Banner
          tone="warning"
          icon={Warning}
          action={
            <Button variant="secondary" icon={Sparkle} onClick={() => starter?.start(plan, missing.map((x) => x.meal))} disabled={!online || !starter}>
              Fehlende Rezepte erstellen
            </Button>
          }
        >
          {missing.map((x) => `${MEAL_BY_ID[x.meal].label}: ${x.count === 1 ? '1 Rezept fehlt' : `${x.count} Rezepte fehlen`}`).join(' · ')}.
          {failures.length > 0 && (
            <>
              {' '}
              {geminiErrorText(failures[0][1].kind, settings.geminiModel)}
              <span className="banner__detail">Details: {failures[0][1].detail}</span>
            </>
          )}
        </Banner>
      )}

      {over && !active && (
        <Banner tone="info" icon={CalendarDots}>
          Diese Woche ist vorbei. Mit „Neuer Wochenplan“ geht es weiter.
        </Banner>
      )}

      <ol className="plan-days">
        {dates.map((d) => {
          const items = itemsOn(plan, d);
          return (
            <li key={d} className={`plan-day ${d < today ? 'plan-day--past' : ''}`}>
              <h2 className="plan-day__head">
                <span className="plan-day__name">{capital(weekdayName(d))}</span>
                <span className="plan-day__date num">{fmtDateShort(d)}</span>
                {d === today && <span className="tag plan-day__today">Heute</span>}
              </h2>
              <div className="list-group__items">
                {plan.meals.map((m) => {
                  const def = MEAL_BY_ID[m];
                  const item = items.find((i) => i.meal === m);
                  if (!item) {
                    const pending = active && run?.meals[m] && (run.meals[m]!.state === 'loading' || run.meals[m]!.state === 'waiting');
                    return (
                      <div key={m} className="list-row list-row--icon plan-item plan-item--empty">
                        <IconCircle icon={def.icon} circleVar={def.circleVar} iconVar={def.iconVar} size={32} />
                        <span className="list-row__main">
                          <span className="plan-item__name plan-item__name--empty">{pending ? 'Entsteht …' : 'Noch kein Rezept'}</span>
                          <span className="list-row__sub">{def.label}</span>
                        </span>
                      </div>
                    );
                  }
                  const n = nutrition?.get(item.id);
                  const facts = [
                    def.label,
                    n ? `${n.missing.length ? 'ca. ' : ''}${fmtInt(n.perServing.kcal)} kcal` : null,
                    item.prepMinutes != null ? `${fmtInt(item.prepMinutes)} min` : null,
                  ].filter(Boolean);
                  const done = logged.has(item.id);
                  return (
                    <Link key={m} href={`/wochenplan/${item.id}`} className="list-row list-row--icon plan-item">
                      <IconCircle icon={def.icon} circleVar={def.circleVar} iconVar={def.iconVar} size={32} />
                      <span className="list-row__main">
                        <span className="plan-item__name">{item.name}</span>
                        <span className="list-row__sub num">{facts.join(' · ')}</span>
                      </span>
                      {done && (
                        <span className="plan-item__done">
                          <CheckCircle size={20} weight="fill" aria-hidden />
                          <span className="visually-hidden">eingetragen</span>
                        </span>
                      )}
                      <CaretRight size={16} className="list-row__chevron" aria-hidden />
                    </Link>
                  );
                })}
              </div>
            </li>
          );
        })}
      </ol>

      <div className="btn-col">
        <Button variant="secondary" icon={CalendarPlus} onClick={onNew} disabled={active}>
          Neuer Wochenplan
        </Button>
        <Button variant="plain" icon={Trash} onClick={() => setConfirmDelete(true)}>
          Plan löschen
        </Button>
      </div>
      <p className="muted small center">Rezepte von Gemini. Die Nährwerte rechnet Happen aus den zugeordneten Lebensmitteln.</p>

      <BottomSheet
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        title="Wochenplan löschen?"
        footer={
          <div className="btn-col">
            <Button onClick={remove}>Löschen</Button>
            <Button variant="plain" onClick={() => setConfirmDelete(false)}>
              Abbrechen
            </Button>
          </div>
        }
      >
        <p className="secondary">Die Rezepte im Plan sind dann weg. Gespeicherte Rezepte und deine Einträge bleiben.</p>
      </BottomSheet>
    </div>
  );
}
