// Ein Rezept aus dem Wochenplan: Zutaten prüfen, eintragen, als Rezept speichern, gegen ein anderes tauschen,
// für mehrere Tage nutzen (Reste) oder den Platz streichen. Mit Tag und Mahlzeit in der Adresse: ein Reste-Platz.
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'wouter';
import { Page } from '../../components/Page';
import { BottomSheet } from '../../components/BottomSheet';
import { Banner, Button, EmptyState } from '../../components/ui';
import { SwitchRow } from '../../components/fields';
import { ArrowClockwise, BookOpenText, CalendarDots, CalendarPlus, CookingPot, Prohibit, SpinnerGap, Warning } from '../../components/icons';
import { addIdeaEntry, saveIdeaAsRecipe, type MappedIngredient } from '../../db/gemini';
import {
  addItemAt,
  itemIdea,
  itemSlots,
  markLogged,
  planDates,
  replacePlanItem,
  restoreWeekPlan,
  setRepeatSlots,
  skipSlots,
  slotKey,
  slotOrder,
  slotState,
  toPlanIngredients,
  updatePlanItem,
  useHydratedItem,
  useWeekPlan,
} from '../../db/weekPlan';
import type { PlanSlot, WeekPlan, WeekPlanItem } from '../../db/types';
import { useExclusions } from '../../db/exclusions';
import { useRecipe } from '../../db/recipes';
import { deleteEntries } from '../../db/diary';
import { useDayContext } from '../../db/plan';
import { useOnline } from '../../app/useOnline';
import { useUi } from '../../app/UiContext';
import { dayPath } from '../../app/routes';
import { goBack } from '../../app/navStack';
import { usePlanStarter } from './usePlanStarter';
import { IdeaDetail } from '../recipes/IdeaDetail';
import { errorDetail, geminiErrorText, requestRecipes, toGeminiError, type GeminiErrorKind } from '../../lib/gemini';
import { fmtDateShort, todayISO, weekdayName, type ISODate } from '../../lib/date';
import { isMealId, MEAL_BY_ID, type MealId } from '../../lib/meals';

/** „Montag“, bei mehreren Mahlzeiten im Plan „Montag (Abendessen)“ */
const slotName = (plan: WeekPlan, s: PlanSlot) => (plan.meals.length > 1 ? `${weekdayName(s.date)} (${MEAL_BY_ID[s.meal].label})` : weekdayName(s.date));

/** „Montag, Dienstag und Mittwoch“ */
function slotList(plan: WeekPlan, slots: PlanSlot[]): string {
  const names = slots.map((s) => slotName(plan, s));
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} und ${names[names.length - 1]}` : (names[0] ?? '');
}

export function WeekPlanItemScreen({ id, date, meal }: { id: string; date?: string; meal?: string }) {
  const [, navigate] = useLocation();
  const { toast, setPendingFly } = useUi();
  const online = useOnline();
  const plan = useWeekPlan();
  const item = plan?.items.find((i) => i.id === id);
  const mapped = useHydratedItem(item, plan?.updatedAt);
  const starter = usePlanStarter();
  const exclusions = useExclusions();
  const today = todayISO();
  const ctx = useDayContext(today);
  const recipe = useRecipe(item?.recipeId);
  const [busy, setBusy] = useState(false);
  const [swapping, setSwapping] = useState(false);
  const [swapError, setSwapError] = useState<{ kind: GeminiErrorKind; detail: string } | null>(null);
  const [repeatOpen, setRepeatOpen] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  useEffect(() => () => abortRef.current?.abort(), []);

  if (plan === undefined || (item && mapped === undefined)) return <Page title="Wochenplan" back="/wochenplan" noTabbar>{null}</Page>;
  if (!plan || !item || !mapped) {
    return (
      <Page title="Wochenplan" back="/wochenplan" noTabbar>
        <EmptyState
          icon={CalendarDots}
          text="Dieses Rezept steht nicht mehr im Wochenplan."
          action={
            <Link href="/wochenplan" className="btn btn--primary">
              Zum Wochenplan
            </Link>
          }
        />
      </Page>
    );
  }

  // Platz aus der Adresse, wenn er zu diesem Rezept gehört; sonst der Kochtag
  const slots = itemSlots(item);
  const asked = date && meal && isMealId(meal) ? slots.find((s) => s.date === date && s.meal === meal) : undefined;
  const slot = asked ?? slots[0];
  const isRepeat = slot !== slots[0];
  const def = MEAL_BY_ID[slot.meal];
  // Vergangene Tage nachtragen, sonst für heute (man kocht nicht immer am geplanten Tag)
  const entryDate = slot.date < today ? slot.date : today;
  const enterLabel = entryDate === today ? 'Für heute eintragen' : `Für ${weekdayName(entryDate)} eintragen`;

  const changeMapped = async (next: MappedIngredient[]) => {
    await updatePlanItem(plan.id, item.id, { ingredients: toPlanIngredients(next) });
  };

  const enter = async ({ servings, meal: m }: { servings: number; meal: MealId }) => {
    if (busy) return;
    setBusy(true);
    try {
      const e = await addIdeaEntry(itemIdea(item), mapped, servings, entryDate, m);
      await markLogged(plan.id, item.id, slot, e.id);
      toast(`${item.name} eingetragen`, { label: 'Rückgängig', onClick: () => deleteEntries([e.id]) });
      setPendingFly({ date: entryDate, meal: m, kcal: e.nutrients.kcal });
      navigate(dayPath(entryDate));
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const r = await saveIdeaAsRecipe(itemIdea(item), mapped, item.meal);
      await updatePlanItem(plan.id, item.id, { recipeId: r.id });
      toast(`„${r.name}“ gespeichert`, { label: 'Öffnen', onClick: () => navigate(`/rezepte/${r.id}`) });
    } finally {
      setBusy(false);
    }
  };

  /** Anderes Rezept: am Kochtag tauschen (Reste-Plätze bleiben), an einem Reste-Platz dort neu kochen */
  const swap = async () => {
    if (!starter || swapping) return;
    abortRef.current?.abort();
    const ac = new AbortController();
    abortRef.current = ac;
    setSwapping(true);
    setSwapError(null);
    try {
      const [idea] = await requestRecipes({
        apiKey: starter.apiKey,
        model: starter.model,
        request: starter.request(plan, slot.meal, 1, plan.items.map((i) => i.name), !isRepeat && slots.length > 1),
        signal: ac.signal,
      });
      if (ac.signal.aborted) return;
      if (isRepeat) {
        const newId = await addItemAt(plan.id, slot, idea);
        navigate(`/wochenplan/${newId}`, { replace: true });
      } else {
        await replacePlanItem(plan.id, item.id, idea);
        window.scrollTo(0, 0);
      }
      toast(`Neu im Plan: ${idea.name}`);
    } catch (e) {
      if (ac.signal.aborted || (e instanceof DOMException && e.name === 'AbortError')) return;
      const ge = toGeminiError(e);
      setSwapError({ kind: ge.kind, detail: ge.detail || errorDetail(e) });
    } finally {
      if (abortRef.current === ac) setSwapping(false);
    }
  };

  const strike = async () => {
    const before = plan;
    await skipSlots(plan.id, [slot]);
    toast(`${slotName(plan, slot)} gestrichen`, { label: 'Rückgängig', onClick: () => restoreWeekPlan(before) });
    goBack(navigate, '/wochenplan');
  };

  return (
    <Page title={def.label} back="/wochenplan" noTabbar>
      <div className="stack">
        {swapError && (
          <Banner tone={swapError.kind === 'quota' ? 'warning' : 'danger'} icon={Warning}>
            {geminiErrorText(swapError.kind, starter?.model ?? '')}
            {swapError.detail && <span className="banner__detail">Details: {swapError.detail}</span>}
          </Banner>
        )}
        {slots.length > 1 && (
          <Banner tone="info" icon={CookingPot}>
            {isRepeat ? `Reste, gekocht am ${slotName(plan, slots[0])}. ` : ''}
            Die Mengen reichen für {slots.length} Mahlzeiten: {slotList(plan, slots)}.
          </Banner>
        )}
        <IdeaDetail
          idea={item}
          mapped={mapped}
          onMappedChange={changeMapped}
          meta={
            <span>
              {weekdayName(slot.date)}, {fmtDateShort(slot.date)}
            </span>
          }
          budgetKcal={starter ? starter.budget(slot.meal).kcal : null}
          exclusions={exclusions ?? []}
          meal={slot.meal}
          macroGoals={ctx?.plan.macros}
          busy={busy || swapping}
          enterLabel={enterLabel}
          onEnter={enter}
          actions={
            <>
              {recipe ? (
                <Button variant="secondary" icon={BookOpenText} onClick={() => navigate(`/rezepte/${recipe.recipe.id}`)}>
                  Gespeichertes Rezept öffnen
                </Button>
              ) : (
                <Button variant="secondary" icon={BookOpenText} onClick={save} disabled={busy || swapping}>
                  Als Rezept speichern
                </Button>
              )}
              {!isRepeat && (
                <Button variant="plain" icon={CalendarPlus} onClick={() => setRepeatOpen(true)} disabled={busy || swapping}>
                  Für mehrere Tage nutzen
                </Button>
              )}
              <Button
                variant="plain"
                icon={swapping ? SpinnerGap : ArrowClockwise}
                className={swapping ? 'btn--loading' : ''}
                onClick={swap}
                disabled={!online || !starter || swapping || busy}
              >
                {swapping ? 'Gemini sucht ein anderes Rezept …' : isRepeat ? 'Hier etwas anderes kochen' : 'Anderes Rezept'}
              </Button>
              <Button variant="plain" icon={Prohibit} onClick={strike} disabled={busy || swapping}>
                {isRepeat ? 'Reste streichen' : 'Streichen, z. B. auswärts essen'}
              </Button>
            </>
          }
        />
      </div>
      <RepeatSheet open={repeatOpen} plan={plan} item={item} onClose={() => setRepeatOpen(false)} />
    </Page>
  );
}

/** Für mehrere Tage nutzen: spätere Plätze wählen, an denen es Reste gibt; gilt erst mit „Übernehmen“ */
function RepeatSheet({ open, plan, item, onClose }: { open: boolean; plan: WeekPlan; item: WeekPlanItem; onClose: () => void }) {
  const { toast } = useUi();
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [wasOpen, setWasOpen] = useState(false);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setPicked(new Set((item.alsoOn ?? []).map(slotKey)));
  }
  const later: PlanSlot[] = planDates(plan)
    .flatMap((date: ISODate) => plan.meals.map((meal) => ({ date, meal })))
    .filter((s) => slotOrder(s, item) > 0);

  const sub = (s: PlanSlot) => {
    const st = slotState(plan, s);
    const on = picked.has(slotKey(s));
    if (st.kind === 'repeat' && st.item.id === item.id) return on ? 'Reste von diesem Rezept' : 'wird wieder frei';
    if (!on) return st.kind === 'cook' ? st.item.name : st.kind === 'repeat' ? `Reste: ${st.item.name}` : st.kind === 'skipped' ? 'gestrichen' : 'noch frei';
    if (st.kind === 'cook') return `ersetzt „${st.item.name}“`;
    if (st.kind === 'repeat') return `statt Resten von „${st.item.name}“`;
    return st.kind === 'skipped' ? 'statt gestrichen' : 'Reste von diesem Rezept';
  };

  const apply = async () => {
    const before = plan;
    const slots = later.filter((s) => picked.has(slotKey(s)));
    await setRepeatSlots(plan.id, item.id, slots);
    onClose();
    toast(slots.length ? `${item.name}: für ${slots.length + 1} Mahlzeiten` : `${item.name}: nur noch einmal`, {
      label: 'Rückgängig',
      onClick: () => restoreWeekPlan(before),
    });
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="Für mehrere Tage nutzen"
      size="full"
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
        <p className="secondary">
          Einmal kochen, mehrmals essen: Wähle, wann es die Reste gibt. Happen rechnet die Mengen hoch. Gekochtes hält sich im
          Kühlschrank meist zwei bis drei Tage.
        </p>
        {later.length === 0 ? (
          <p className="muted">Nach diesem Platz ist im Plan nichts mehr frei.</p>
        ) : (
          <div className="list-group__items">
            {later.map((s) => {
              const k = slotKey(s);
              return (
                <SwitchRow
                  key={k}
                  label={`${weekdayName(s.date)}, ${fmtDateShort(s.date)}${plan.meals.length > 1 ? ` · ${MEAL_BY_ID[s.meal].label}` : ''}`}
                  sub={sub(s)}
                  checked={picked.has(k)}
                  onChange={(v) => {
                    const next = new Set(picked);
                    if (v) next.add(k);
                    else next.delete(k);
                    setPicked(next);
                  }}
                />
              );
            })}
          </div>
        )}
      </div>
    </BottomSheet>
  );
}
