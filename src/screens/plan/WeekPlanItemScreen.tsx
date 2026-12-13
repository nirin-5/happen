// Ein Rezept aus dem Wochenplan: Zutaten prüfen, eintragen, als Rezept speichern oder gegen ein anderes tauschen.
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'wouter';
import { Page } from '../../components/Page';
import { Banner, Button, EmptyState } from '../../components/ui';
import { ArrowClockwise, BookOpenText, CalendarDots, SpinnerGap, Warning } from '../../components/icons';
import { addIdeaEntry, saveIdeaAsRecipe, type MappedIngredient } from '../../db/gemini';
import { itemIdea, replacePlanItem, toPlanIngredients, updatePlanItem, useHydratedItem, useWeekPlan } from '../../db/weekPlan';
import { useExclusions } from '../../db/exclusions';
import { useRecipe } from '../../db/recipes';
import { deleteEntries } from '../../db/diary';
import { useDayContext } from '../../db/plan';
import { useOnline } from '../../app/useOnline';
import { useUi } from '../../app/UiContext';
import { dayPath } from '../../app/routes';
import { usePlanStarter } from './usePlanStarter';
import { IdeaDetail } from '../recipes/IdeaDetail';
import { errorDetail, geminiErrorText, requestRecipes, toGeminiError, type GeminiErrorKind } from '../../lib/gemini';
import { fmtDateShort, todayISO, weekdayName } from '../../lib/date';
import { MEAL_BY_ID, type MealId } from '../../lib/meals';

export function WeekPlanItemScreen({ id }: { id: string }) {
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

  const def = MEAL_BY_ID[item.meal];
  // Vergangene Tage nachtragen, sonst für heute (man kocht nicht immer am geplanten Tag)
  const entryDate = item.date < today ? item.date : today;
  const enterLabel = entryDate === today ? 'Für heute eintragen' : `Für ${weekdayName(entryDate)} eintragen`;

  const changeMapped = async (next: MappedIngredient[]) => {
    await updatePlanItem(plan.id, item.id, { ingredients: toPlanIngredients(next) });
  };

  const enter = async ({ servings, meal }: { servings: number; meal: MealId }) => {
    if (busy) return;
    setBusy(true);
    try {
      const e = await addIdeaEntry(itemIdea(item), mapped, servings, entryDate, meal);
      await updatePlanItem(plan.id, item.id, { entryId: e.id });
      toast(`${item.name} eingetragen`, { label: 'Rückgängig', onClick: () => deleteEntries([e.id]) });
      setPendingFly({ date: entryDate, meal, kcal: e.nutrients.kcal });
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
        request: starter.request(plan, item.meal, 1, plan.items.map((i) => i.name)),
        signal: ac.signal,
      });
      if (ac.signal.aborted) return;
      await replacePlanItem(plan.id, item.id, idea);
      window.scrollTo(0, 0);
      toast(`Neu im Plan: ${idea.name}`);
    } catch (e) {
      if (ac.signal.aborted || (e instanceof DOMException && e.name === 'AbortError')) return;
      const ge = toGeminiError(e);
      setSwapError({ kind: ge.kind, detail: ge.detail || errorDetail(e) });
    } finally {
      if (abortRef.current === ac) setSwapping(false);
    }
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
        <IdeaDetail
          idea={item}
          mapped={mapped}
          onMappedChange={changeMapped}
          meta={
            <span>
              {weekdayName(item.date)}, {fmtDateShort(item.date)}
            </span>
          }
          budgetKcal={starter ? starter.budget(item.meal).kcal : null}
          exclusions={exclusions ?? []}
          meal={item.meal}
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
              <Button
                variant="plain"
                icon={swapping ? SpinnerGap : ArrowClockwise}
                className={swapping ? 'btn--loading' : ''}
                onClick={swap}
                disabled={!online || !starter || swapping || busy}
              >
                {swapping ? 'Gemini sucht ein anderes Rezept …' : 'Anderes Rezept'}
              </Button>
            </>
          }
        />
      </div>
    </Page>
  );
}
