// Neues Rezept vorschlagen (6.4): Gemini liefert Name, Zutaten und Schritte; Happen ordnet die Zutaten
// BLS/eigenen Lebensmitteln zu (Vorschlag, Nutzer bestätigt) und rechnet die Nährwerte selbst.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation } from 'wouter';
import { Page } from '../../components/Page';
import { Banner, Button, Card, Chip, EmptyState, Segmented } from '../../components/ui';
import { TextField } from '../../components/fields';
import { ArrowClockwise, BookOpenText, Check, Clock, Plus, Robot, Sparkle, SpinnerGap, Warning, WifiSlash } from '../../components/icons';
import { useSettings } from '../../db/settings';
import { useDayContext } from '../../db/plan';
import { useExclusions } from '../../db/exclusions';
import { deleteEntries } from '../../db/diary';
import {
  addIdeaEntry,
  ideaNutrition,
  mappedFromIngredient,
  resolveIdea,
  saveIdeaAsRecipe,
  toRecipeIngredient,
  useIdeaBudget,
  type MappedIngredient,
} from '../../db/gemini';
import { useOnline } from '../../app/useOnline';
import { useUi } from '../../app/UiContext';
import { dayPath } from '../../app/routes';
import {
  DEFAULT_GEMINI_MODEL,
  errorDetail,
  geminiErrorText,
  requestRecipe,
  toGeminiError,
  WISHES,
  type GeminiErrorKind,
  type RecipeIdea,
  type Wish,
} from '../../lib/gemini';
import { excludedBy } from '../../lib/calc/suggest';
import { scaleNutrients } from '../../lib/calc/nutrients';
import { minutesOfDay, todayISO, type ISODate } from '../../lib/date';
import { fmtDec2, fmtGrams, fmtInt, fmtSigned } from '../../lib/format';
import { MEAL_BY_ID, MEAL_OPTIONS, mealForTime, type MealId } from '../../lib/meals';
import { IngredientSheet } from './IngredientSheet';
import { RecipePortionSheet } from './RecipePortionSheet';
import { ingredientSearchText } from '../../lib/ingredientMatch';

type Phase = 'form' | 'loading' | 'result' | 'error';

const SOURCE_TAG: Record<MappedIngredient['source'], string> = {
  memory: 'gemerkt',
  search: 'Vorschlag',
  user: 'gewählt',
  none: 'fehlt',
};

export function RecipeIdeaScreen({ date, meal: mealParam }: { date?: ISODate; meal?: MealId }) {
  const today = todayISO();
  const day = date ?? today;
  const [, navigate] = useLocation();
  const { toast, setPendingFly } = useUi();
  const settings = useSettings();
  const online = useOnline();
  const ctx = useDayContext(day);
  const exclusions = useExclusions();
  const [meal, setMeal] = useState<MealId>(mealParam ?? mealForTime(minutesOfDay(), settings.mealTimes));
  const splitSum = ctx ? Object.values(ctx.settings.mealSplit).reduce((a, b) => a + b, 0) || 100 : 100;
  const plan = ctx ? { target: ctx.plan.target, macros: ctx.plan.macros, slotShare: ctx.settings.mealSplit[meal] / splitSum } : null;
  const budget = useIdeaBudget(date ?? null, meal, plan);

  const [servings, setServings] = useState<'1' | '2' | '4'>('2');
  const [wishes, setWishes] = useState<Wish[]>([]);
  const [note, setNote] = useState('');
  const [phase, setPhase] = useState<Phase>('form');
  const [error, setError] = useState<{ kind: GeminiErrorKind; detail: string } | null>(null);
  const [idea, setIdea] = useState<RecipeIdea | null>(null);
  const [mapped, setMapped] = useState<MappedIngredient[]>([]);
  const [editing, setEditing] = useState<number | null>(null);
  const [portionOpen, setPortionOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  useEffect(() => () => abortRef.current?.abort(), []);

  const model = settings.geminiModel || DEFAULT_GEMINI_MODEL;
  const hasKey = !!settings.geminiKey;
  const back = date && mealParam ? `/vorschlaege/${date}/${mealParam}` : '/rezepte';
  const terms = useMemo(() => [...new Set((exclusions ?? []).map((x) => x.term.trim()).filter(Boolean))], [exclusions]);

  const toggleWish = (w: Wish) => {
    const on = !wishes.includes(w);
    setWishes(on ? [...wishes, w] : wishes.filter((x) => x !== w));
    if (w === 'Meal-Prep' && on) setServings('4');
  };

  const generate = async () => {
    if (!budget || !hasKey) return;
    abortRef.current?.abort();
    const ac = new AbortController();
    abortRef.current = ac;
    setPhase('loading');
    setError(null);
    try {
      const res = await requestRecipe({
        apiKey: settings.geminiKey,
        model,
        request: { mealLabel: MEAL_BY_ID[meal].label, perServing: budget, servings: Number(servings), exclusions: terms, wishes, note },
        signal: ac.signal,
      });
      const m = await resolveIdea(res);
      if (ac.signal.aborted) return;
      setIdea(res);
      setMapped(m);
      setPhase('result');
      window.scrollTo({ top: 0 });
    } catch (e) {
      if (ac.signal.aborted || (e instanceof DOMException && e.name === 'AbortError')) {
        setPhase('form');
        return;
      }
      const ge = toGeminiError(e);
      setError({ kind: ge.kind, detail: ge.detail || errorDetail(e) });
      setPhase('error');
    }
  };

  const cancel = () => {
    abortRef.current?.abort();
    setPhase('form');
  };

  const nutrition = idea ? ideaNutrition(mapped, idea.servings) : null;
  const allMapped = mapped.length > 0 && mapped.every((m) => m.food && m.grams > 0);
  const hit = idea
    ? excludedBy(
        exclusions ?? [],
        mapped.flatMap((m) => [m.name, m.food?.name ?? '']),
        mapped.map((m) => m.food?.id),
      )
    : undefined;

  const saveRecipe = async () => {
    if (!idea || busy) return;
    setBusy(true);
    try {
      const r = await saveIdeaAsRecipe(idea, mapped, meal);
      toast(`„${r.name}“ gespeichert`);
      navigate(`/rezepte/${r.id}`, { replace: true });
    } finally {
      setBusy(false);
    }
  };

  const enter = async ({ servings: s, meal: m }: { servings: number; meal: MealId }) => {
    if (!idea || busy) return;
    setBusy(true);
    try {
      const e = await addIdeaEntry(idea, mapped, s, day, m);
      setPortionOpen(false);
      toast(`${idea.name} eingetragen`, { label: 'Rückgängig', onClick: () => deleteEntries([e.id]) });
      setPendingFly({ date: day, meal: m, kcal: e.nutrients.kcal });
      navigate(dayPath(day), { replace: true });
    } finally {
      setBusy(false);
    }
  };

  if (!hasKey) {
    return (
      <Page title="Rezeptidee" back={back} noTabbar>
        <EmptyState
          icon={Robot}
          text="Für neue Rezeptideen braucht Happen einen kostenlosen Gemini-Schlüssel von Google."
          action={
            <Link href="/mehr/gemini" className="btn btn--primary">
              Gemini einrichten
            </Link>
          }
        />
      </Page>
    );
  }

  return (
    <Page title="Rezeptidee" back={back} noTabbar>
      {phase === 'result' && idea && nutrition ? (
        <div className="stack">
          <Card className="stack">
            <div>
              <h2 className="idea__name">{idea.name}</h2>
              <p className="muted secondary idea__meta">
                <span>{idea.servings === 1 ? '1 Portion' : `${idea.servings} Portionen`}</span>
                {idea.prepMinutes != null && (
                  <span>
                    <Clock size={16} aria-hidden /> {fmtInt(idea.prepMinutes)} min
                  </span>
                )}
                <span>Idee von Gemini</span>
              </p>
            </div>
            <div className="stat">
              <span className="stat__value num">{fmtInt(nutrition.perServing.kcal)} kcal</span>
              <span className="stat__label">pro Portion</span>
            </div>
            <p className="secondary num">
              {fmtInt(nutrition.perServing.protein)} g Protein · {fmtInt(nutrition.perServing.fat)} g Fett ·{' '}
              {fmtInt(nutrition.perServing.carbs)} g Kohlenhydrate
            </p>
            {budget && <FitLine kcal={nutrition.perServing.kcal} target={budget.kcal} />}
            <p className="muted small">Nährwerte rechnet Happen aus den zugeordneten Lebensmitteln (BLS), nicht die KI.</p>
          </Card>

          {nutrition.missing.length > 0 && (
            <Banner tone="warning" icon={Warning}>
              {nutrition.missing.length === 1 ? '1 Zutat fehlt' : `${nutrition.missing.length} Zutaten fehlen`} in den Nährwerten. Tippe
              sie an, um ein Lebensmittel und die Menge zu wählen.
            </Banner>
          )}
          {hit && (
            <Banner tone="warning" icon={Warning}>
              Enthält „{hit.term}“ von deiner Ausschlussliste. Ersetze die Zutat oder lass dir ein anderes Rezept vorschlagen.
            </Banner>
          )}

          <section className="list-group" aria-labelledby="idea-ing">
            <h2 className="list-group__title" id="idea-ing">
              Zutaten · tippen zum Prüfen
            </h2>
            <ul className="idea-ings">
              {mapped.map((m, i) => (
                <li key={`${m.name}-${i}`}>
                  <button type="button" className="idea-ing" onClick={() => setEditing(i)}>
                    <span className="idea-ing__main">
                      <span className="idea-ing__title">
                        {fmtDec2(m.amount)} {m.unit} {m.name}
                      </span>
                      <span className={`idea-ing__sub ${m.food && m.grams > 0 ? '' : 'idea-ing__sub--missing'}`}>
                        {m.food
                          ? `${m.food.name} · ${m.grams > 0 ? fmtGrams(m.grams) : 'Gramm fehlen'}`
                          : 'Nicht zugeordnet – tippen zum Wählen'}
                      </span>
                    </span>
                    <span className="idea-ing__side">
                      <span className={`idea-ing__tag idea-ing__tag--${m.source}`}>{SOURCE_TAG[m.source]}</span>
                      {m.food && m.grams > 0 && (
                        <span className="idea-ing__kcal num">{fmtInt(scaleNutrients(m.food.per100g, m.grams).kcal)} kcal</span>
                      )}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            <p className="list-group__footer">„Vorschlag“: von Happen gesucht, bitte kurz prüfen. „gemerkt“: so hast du es schon einmal zugeordnet.</p>
          </section>

          {idea.steps.length > 0 && (
            <Card className="stack">
              <h2 className="section-head__title">Zubereitung</h2>
              <ol className="plain-steps">
                {idea.steps.map((s, i) => (
                  <li key={i}>{s}</li>
                ))}
              </ol>
            </Card>
          )}

          <div className="btn-col">
            <Button icon={Plus} onClick={() => setPortionOpen(true)} disabled={!allMapped || busy}>
              Direkt eintragen
            </Button>
            {!allMapped && <p className="muted small center">Zum Eintragen braucht jede Zutat ein Lebensmittel und eine Menge.</p>}
            <Button variant="secondary" icon={BookOpenText} onClick={saveRecipe} disabled={busy}>
              Als Rezept speichern
            </Button>
            <Button variant="plain" icon={ArrowClockwise} onClick={generate} disabled={!online || busy}>
              Anderes Rezept
            </Button>
          </div>

          <IngredientSheet
            open={editing != null}
            initial={editing != null ? { ...toRecipeIngredient(mapped[editing]), name: mapped[editing].food?.name ?? ingredientSearchText(mapped[editing].name) } : undefined}
            startInPick={editing != null && !mapped[editing].food}
            onClose={() => setEditing(null)}
            onSave={async (ing) => {
              const i = editing;
              if (i == null) return;
              const next = await mappedFromIngredient(ing, mapped[i]);
              setMapped((list) => list.map((x, k) => (k === i ? next : x)));
              setEditing(null);
            }}
            onRemove={() => {
              const i = editing;
              setMapped((list) => list.filter((_, k) => k !== i));
              setEditing(null);
            }}
          />
          <RecipePortionSheet
            open={portionOpen}
            item={{
              recipe: { id: 'idea', name: idea.name, servings: idea.servings, ingredients: [], tags: [], source: 'gemini', updatedAt: 0 },
              nutrition,
            }}
            meal={meal}
            macroGoals={ctx?.plan.macros}
            onClose={() => setPortionOpen(false)}
            onSubmit={enter}
          />
        </div>
      ) : phase === 'loading' ? (
        <Card className="idea-loading" aria-live="polite">
          <SpinnerGap size={36} className="spinner idea-loading__icon" aria-hidden />
          <p className="idea-loading__text">Gemini sucht ein passendes Rezept …</p>
          <p className="muted small">Das kann etwas dauern – lass Happen so lange geöffnet. Danach ordnet Happen die Zutaten Lebensmitteln zu.</p>
          <Button variant="secondary" onClick={cancel}>
            Abbrechen
          </Button>
        </Card>
      ) : (
        <div className="stack">
          {!online && (
            <Banner tone="info" icon={WifiSlash}>
              Du bist offline. Rezeptideen gibt es nur mit Internetverbindung.
            </Banner>
          )}
          {phase === 'error' && error && (
            <Banner tone={error.kind === 'quota' ? 'warning' : 'danger'} icon={Warning}>
              {geminiErrorText(error.kind, model)}
              {(error.kind === 'key' || error.kind === 'model' || error.kind === 'timeout') && (
                <>
                  {' '}
                  <Link href="/mehr/gemini" className="banner__link">
                    Zu den Einstellungen
                  </Link>
                </>
              )}
              {error.kind === 'reload' && (
                <>
                  {' '}
                  <button type="button" className="banner__link" onClick={() => window.location.reload()}>
                    Neu laden
                  </button>
                </>
              )}
              {error.detail && <span className="banner__detail">Details: {error.detail}</span>}
            </Banner>
          )}
          <Card className="stack">
            {!mealParam && <Segmented label="Mahlzeit" value={meal} onChange={setMeal} options={MEAL_OPTIONS} />}
            <div className="idea-budget">
              <span className="muted secondary">
                {budget?.fromRest ? 'Noch offen' : 'Ziel'} · {MEAL_BY_ID[meal].label}
                {budget?.fromRest && date === today ? ' heute' : ''}
              </span>
              {budget ? (
                <span className="idea-budget__value num">
                  {fmtInt(Math.round(budget.kcal / 10) * 10)} kcal · {fmtInt(budget.protein)} g Protein
                </span>
              ) : (
                <span className="idea-budget__value">…</span>
              )}
              <span className="muted small">pro Portion</span>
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
              <p className="field__label" id="wish-label">
                Wünsche
              </p>
              <div className="chip-row chip-row--wrap" role="group" aria-labelledby="wish-label">
                {WISHES.map((w) => (
                  <Chip key={w} selected={wishes.includes(w)} onClick={() => toggleWish(w)}>
                    {w}
                  </Chip>
                ))}
              </div>
            </div>
            <TextField label="Eigener Wunsch (optional)" value={note} onChange={setNote} placeholder="z. B. mit Reis, ohne Backofen" maxLength={120} />
            {terms.length > 0 && (
              <p className="muted small">
                Ausgeschlossen: {terms.join(', ')} ·{' '}
                <Link href="/mehr/ausschluss" className="link">
                  ändern
                </Link>
              </p>
            )}
            <Button icon={Sparkle} onClick={generate} disabled={!online || !budget}>
              {phase === 'error' ? 'Noch einmal versuchen' : 'Rezept vorschlagen'}
            </Button>
          </Card>
          <p className="muted small center">
            Modell: {model} ·{' '}
            <Link href="/mehr/gemini" className="link">
              Gemini-Einstellungen
            </Link>
          </p>
        </div>
      )}
    </Page>
  );
}

function FitLine({ kcal, target }: { kcal: number; target: number }) {
  const diff = kcal - target;
  const ok = Math.abs(diff) <= target * 0.1;
  return (
    <p className="idea-fit secondary num">
      {ok && <Check size={18} weight="bold" aria-hidden />}
      {ok
        ? `Passt zu deinem Ziel pro Portion (${fmtInt(Math.round(target / 10) * 10)} kcal)`
        : `${fmtSigned(diff)} kcal gegenüber deinem Ziel pro Portion (${fmtInt(Math.round(target / 10) * 10)} kcal) – mit der Portionsgröße beim Eintragen anpassbar`}
    </p>
  );
}
