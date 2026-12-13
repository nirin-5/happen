// Wochenplan (Schnellmenü „+“): Gemini schlägt für sieben Tage je Mahlzeit ein Rezept vor.
// Happen ordnet die Zutaten zu und rechnet die Nährwerte selbst; der Plan bleibt gespeichert, bis ein neuer kommt.
import { useState } from 'react';
import { Link } from 'wouter';
import { Page } from '../../components/Page';
import { BottomSheet } from '../../components/BottomSheet';
import { Banner, Button, Card, Chip, EmptyState, IconCircle, Segmented } from '../../components/ui';
import { SwitchRow, TextField } from '../../components/fields';
import { CalendarDots, CalendarPlus, CaretRight, CheckCircle, PencilSimple, Sparkle, SpinnerGap, Trash, Warning, WifiSlash } from '../../components/icons';
import { useSettings } from '../../db/settings';
import {
  createWeekPlan,
  deleteWeekPlan,
  itemSlots,
  missingDates,
  PLAN_DAYS,
  planDates,
  restoreWeekPlan,
  skipSlots,
  slotKey,
  slotState,
  unskipSlots,
  useLoggedSlots,
  usePlanNutrition,
  useWeekPlan,
} from '../../db/weekPlan';
import type { PlanSlot, WeekPlan } from '../../db/types';
import type { RecipeNutrition } from '../../lib/calc/recipe';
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
/** „Mo 14.“ */
const shortDay = (d: ISODate) => `${weekdayName(d, true).replace('.', '')} ${Number(d.slice(8))}.`;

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
  const [startOpt, setStartOptRaw] = useState<'today' | 'monday'>('today');
  const [meals, setMeals] = useState<MealId[]>(existing?.meals ?? ['lunch', 'dinner']);
  const [servings, setServings] = useState<'1' | '2' | '4'>(
    existing && [1, 2, 4].includes(existing.servings) ? (String(existing.servings) as '1' | '2' | '4') : '2',
  );
  const [wishes, setWishes] = useState<Wish[]>((existing?.wishes ?? []).filter((w): w is Wish => (WISHES as readonly string[]).includes(w)));
  const [note, setNote] = useState(existing?.note ?? '');
  const [cookDays, setCookDays] = useState<'1' | '2'>(existing?.cookDays === 2 ? '2' : '1');
  /** abgewählte Tage: dort wird nicht gekocht (z. B. auswärts essen) */
  const [offDays, setOffDays] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const start = startOpt === 'today' ? today : monday;
  const dates = planDates({ start, days: PLAN_DAYS });
  const activeDays = PLAN_DAYS - offDays.length;
  const perMeal = Math.ceil(activeDays / Number(cookDays));

  const setStartOpt = (v: 'today' | 'monday') => {
    setStartOptRaw(v);
    setOffDays([]);
  };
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
      const skipped = offDays.flatMap((i) => meals.map((meal) => ({ date: dates[i], meal })));
      const plan = await createWeekPlan({ start, meals, servings: Number(servings), wishes, note: note.trim(), skipped, cookDays: Number(cookDays) });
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
        Gemini schlägt Rezepte für die Woche vor – passend zu deinem Ziel und ohne deine ausgeschlossenen Zutaten. Die Nährwerte rechnet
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
          <p className="field__label" id="plan-days">
            Tage
          </p>
          <div className="chip-row chip-row--wrap" role="group" aria-labelledby="plan-days">
            {dates.map((d, i) => (
              <Chip key={d} selected={!offDays.includes(i)} onClick={() => setOffDays(offDays.includes(i) ? offDays.filter((x) => x !== i) : [...offDays, i])}>
                {shortDay(d)}
              </Chip>
            ))}
          </div>
          <p className="muted small plan-form__hint">Abgewählte Tage bleiben frei, zum Beispiel wenn du auswärts isst.</p>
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
            Kochen
          </p>
          <Segmented
            label="Kochen"
            value={cookDays}
            onChange={setCookDays}
            options={[
              { value: '1', label: 'Jeden Tag frisch' },
              { value: '2', label: 'Für 2 Tage' },
            ]}
          />
          {cookDays === '2' && (
            <p className="muted small plan-form__hint">Jedes Rezept reicht auch für den nächsten Tag – die Mengen rechnet Happen hoch.</p>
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
        <Button icon={Sparkle} onClick={create} disabled={!online || !starter || !meals.length || !activeDays || busy}>
          Wochenplan erstellen
        </Button>
        <p className="muted small">
          {meals.length === 0
            ? 'Wähle mindestens eine Mahlzeit.'
            : activeDays === 0
              ? 'Wähle mindestens einen Tag.'
              : `${meals.length === 1 ? 'Eine Anfrage' : `${meals.length} Anfragen`} an Gemini für ${meals.length * perMeal} Rezepte – das dauert ein bis zwei Minuten.`}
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
  const logged = useLoggedSlots(plan);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [editDay, setEditDay] = useState<ISODate | null>(null);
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
          {(plan.cookDays ?? 1) > 1 ? ' · für 2 Tage gekocht' : ''}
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
          {missing.map((x) => `${MEAL_BY_ID[x.meal].label}: ${x.count === 1 ? '1 Tag ohne Rezept' : `${x.count} Tage ohne Rezept`}`).join(' · ')}.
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
        {dates.map((d) => (
          <li key={d} className={`plan-day ${d < today ? 'plan-day--past' : ''}`}>
            <div className="plan-day__head">
              <h2 className="plan-day__title">
                <span className="plan-day__name">{capital(weekdayName(d))}</span>
                <span className="plan-day__date num">{fmtDateShort(d)}</span>
                {d === today && <span className="tag plan-day__today">Heute</span>}
              </h2>
              <button type="button" className="icon-btn plan-day__edit" aria-label={`${dayLabel(d)} anpassen`} onClick={() => setEditDay(d)}>
                <PencilSimple size={20} />
              </button>
            </div>
            <div className="list-group__items">
              {plan.meals.map((meal) => (
                <SlotRow
                  key={meal}
                  plan={plan}
                  slot={{ date: d, meal }}
                  nutrition={nutrition}
                  logged={logged.has(slotKey({ date: d, meal }))}
                  pending={!!active && (run?.meals[meal]?.state === 'loading' || run?.meals[meal]?.state === 'waiting')}
                  onEditDay={() => setEditDay(d)}
                />
              ))}
            </div>
          </li>
        ))}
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

      <DaySheet plan={plan} date={editDay} onClose={() => setEditDay(null)} />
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

/** Eine Mahlzeit an einem Tag: eigenes Rezept, Reste, gestrichen oder noch frei */
function SlotRow({
  plan,
  slot,
  nutrition,
  logged,
  pending,
  onEditDay,
}: {
  plan: WeekPlan;
  slot: PlanSlot;
  nutrition: Map<string, RecipeNutrition> | undefined;
  logged: boolean;
  pending: boolean;
  onEditDay: () => void;
}) {
  const def = MEAL_BY_ID[slot.meal];
  const state = slotState(plan, slot);
  // bei nur einer Mahlzeit im Plan steht sie schon oben im Kopf
  const mealLabel = plan.meals.length > 1 ? def.label : null;
  const circle = <IconCircle icon={def.icon} circleVar={def.circleVar} iconVar={def.iconVar} size={32} />;

  if (state.kind === 'skipped') {
    return (
      <button type="button" className="list-row list-row--icon plan-item plan-item--skipped" onClick={onEditDay}>
        {circle}
        <span className="list-row__main">
          <span className="plan-item__name plan-item__name--empty">Gestrichen</span>
          <span className="list-row__sub">{[mealLabel, 'zum Einplanen tippen'].filter(Boolean).join(' · ')}</span>
        </span>
      </button>
    );
  }
  if (state.kind === 'missing') {
    return (
      <div className="list-row list-row--icon plan-item plan-item--empty">
        {circle}
        <span className="list-row__main">
          <span className="plan-item__name plan-item__name--empty">{pending ? 'Entsteht …' : 'Noch kein Rezept'}</span>
          <span className="list-row__sub">{def.label}</span>
        </span>
      </div>
    );
  }

  const { item } = state;
  const n = nutrition?.get(item.id);
  const slots = itemSlots(item);
  const sameDays = new Set(slots.map((s) => s.date)).size === slots.length;
  const facts = [
    mealLabel,
    state.kind === 'repeat'
      ? `Reste von ${weekdayName(item.date)}${item.meal !== slot.meal ? ` (${MEAL_BY_ID[item.meal].label})` : ''}`
      : slots.length > 1
        ? `für ${slots.length} ${sameDays ? 'Tage' : 'Mahlzeiten'}`
        : null,
    n ? `${n.missing.length ? 'ca. ' : ''}${fmtInt(n.perServing.kcal)} kcal` : null,
    state.kind === 'cook' && item.prepMinutes != null ? `${fmtInt(item.prepMinutes)} min` : null,
  ].filter(Boolean);
  const href = state.kind === 'repeat' ? `/wochenplan/${item.id}/${slot.date}/${slot.meal}` : `/wochenplan/${item.id}`;
  return (
    <Link href={href} className={`list-row list-row--icon plan-item ${state.kind === 'repeat' ? 'plan-item--repeat' : ''}`}>
      {circle}
      <span className="list-row__main">
        <span className="plan-item__name">{item.name}</span>
        <span className="list-row__sub num">{facts.join(' · ')}</span>
      </span>
      {logged && (
        <span className="plan-item__done">
          <CheckCircle size={20} weight="fill" aria-hidden />
          <span className="visually-hidden">eingetragen</span>
        </span>
      )}
      <CaretRight size={16} className="list-row__chevron" aria-hidden />
    </Link>
  );
}

/** Tag anpassen: Mahlzeiten streichen (auswärts essen) oder wieder einplanen; gilt erst mit „Übernehmen“ */
function DaySheet({ plan, date, onClose }: { plan: WeekPlan; date: ISODate | null; onClose: () => void }) {
  const { toast } = useUi();
  const [cooking, setCooking] = useState<Partial<Record<MealId, boolean>>>({});
  const [lastDate, setLastDate] = useState<ISODate | null>(null);
  // beim Öffnen den aktuellen Stand übernehmen
  if (date !== lastDate) {
    setLastDate(date);
    if (date) setCooking(Object.fromEntries(plan.meals.map((m) => [m, slotState(plan, { date, meal: m }).kind !== 'skipped'])));
  }
  const allOff = plan.meals.every((m) => cooking[m] === false);

  const apply = async () => {
    if (!date) return;
    const before = plan;
    const toSkip = plan.meals.filter((m) => cooking[m] === false && slotState(plan, { date, meal: m }).kind !== 'skipped');
    const toRestore = plan.meals.filter((m) => cooking[m] !== false && slotState(plan, { date, meal: m }).kind === 'skipped');
    if (toSkip.length) await skipSlots(plan.id, toSkip.map((meal) => ({ date, meal })));
    if (toRestore.length) await unskipSlots(plan.id, toRestore.map((meal) => ({ date, meal })));
    onClose();
    if (toSkip.length) toast(`${dayLabel(date)}: ${toSkip.length === plan.meals.length ? 'ganzer Tag' : mealList(toSkip)} gestrichen`, { label: 'Rückgängig', onClick: () => restoreWeekPlan(before) });
    else if (toRestore.length) toast(`${dayLabel(date)}: wieder eingeplant`);
  };

  const sub = (m: MealId) => {
    if (!date) return '';
    const st = slotState(plan, { date, meal: m });
    if (cooking[m] === false) {
      if (st.kind === 'skipped') return 'gestrichen';
      const next = st.kind === 'cook' ? itemSlots(st.item)[1] : undefined;
      return next && st.kind === 'cook' ? `wird gestrichen – ${st.item.name} kochst du dann am ${weekdayName(next.date)}` : 'wird gestrichen';
    }
    switch (st.kind) {
      case 'cook': {
        const days = itemSlots(st.item).length;
        return days > 1 ? `${st.item.name} · für ${days} Tage` : st.item.name;
      }
      case 'repeat':
        return `Reste: ${st.item.name}`;
      case 'skipped':
        return 'wird wieder eingeplant – das Rezept kommt mit „Fehlende Rezepte erstellen“';
      default:
        return 'noch kein Rezept';
    }
  };

  return (
    <BottomSheet
      open={date != null}
      onClose={onClose}
      title={date ? dayLabel(date) : ''}
      footer={
        <div className="btn-col">
          <Button onClick={apply}>Übernehmen</Button>
          <Button variant="plain" onClick={onClose}>
            Abbrechen
          </Button>
        </div>
      }
    >
      <div className="stack">
        <p className="secondary">Isst du auswärts? Schalte die Mahlzeit aus – sie bleibt frei und bekommt kein Rezept.</p>
        <div className="list-group__items">
          {plan.meals.map((m) => (
            <SwitchRow key={m} label={MEAL_BY_ID[m].label} sub={sub(m)} checked={cooking[m] !== false} onChange={(v) => setCooking({ ...cooking, [m]: v })} />
          ))}
        </div>
        <Button variant="secondary" onClick={() => setCooking(Object.fromEntries(plan.meals.map((m) => [m, allOff])))}>
          {allOff ? 'Ganzen Tag einplanen' : 'Ganzen Tag streichen'}
        </Button>
      </div>
    </BottomSheet>
  );
}
