// Hinzufügen / Suche (9.6): Vollbild, Suchfeld oben, Reiter Zuletzt · Häufig · Rezepte · Vorlagen.
// Scanner und Quick-Add öffnen sich auf dieser Seite (auch direkt aus dem Schnellmenü).
import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'wouter';
import { Chip, EmptyState, Segmented, Banner } from '../../components/ui';
import {
  Barcode,
  Bookmark,
  BookOpenText,
  CaretLeft,
  ClockCounterClockwise,
  CookingPot,
  Database,
  Lightning,
  MagnifyingGlass,
  Plus,
  Star,
  XCircle,
} from '../../components/icons';
import { addEntry, deleteEntries, entryFromFood, useHistoryEntries, useUsageCounts } from '../../db/diary';
import { getFood, updateFoodServings, useFoodSearchIndex } from '../../db/foods';
import { lookupBarcode } from '../../db/barcode';
import { applyTemplate, templateKcal, useTemplates } from '../../db/templates';
import { useDayContext } from '../../db/plan';
import { addRecipeEntry, getRecipeWithNutrition, useRecipes, type RecipeWithNutrition } from '../../db/recipes';
import type { DiaryEntry, Food, MealTemplate } from '../../db/types';
import { useUi } from '../../app/UiContext';
import { useBlsStatus } from '../../app/BlsLoader';
import { dayPath } from '../../app/routes';
import { FEATURES } from '../../app/features';
import { fmtDate, minutesOfDay, type ISODate } from '../../lib/date';
import { fmtInt } from '../../lib/format';
import { collectHistory, rankFrequent, rankRecent, type HistoryItem } from '../../lib/history';
import { MEAL_BY_ID, MEALS, type MealId } from '../../lib/meals';
import { normalizeEan } from '../../lib/off';
import { normalize, type SearchDoc } from '../../lib/search';
import { missingText } from '../../lib/calc/recipe';
import { RecipePortionSheet } from '../recipes/RecipePortionSheet';
import { QuantitySheet, sourceLabel } from './QuantitySheet';
import { QuickAddSheet } from './QuickAddSheet';
import { lookupMessage, Scanner } from './Scanner';
import { entryAmountText } from '../today/EntryRow';

type Tab = 'recent' | 'frequent' | 'recipes' | 'templates';
export type AddStart = 'search' | 'scan' | 'quick';

/** Rezept-Tags, die zu einer Mahlzeit passen (Vorschläge im Reiter „Rezepte“ zuerst) */
const MEAL_TAG: Record<MealId, string> = { breakfast: 'Frühstück', lunch: 'Mittag', dinner: 'Abend', snack: 'Snack' };

const IN_MEAL: Record<MealId, string> = {
  breakfast: 'Zuletzt zum Frühstück',
  lunch: 'Zuletzt zum Mittagessen',
  dinner: 'Zuletzt zum Abendessen',
  snack: 'Zuletzt als Snack',
};

export function AddFood({ date, meal: mealParam, start = 'search' }: { date: ISODate; meal: MealId; start?: AddStart }) {
  const [, navigate] = useLocation();
  const { toast, setPendingFly, pendingFoodId, setPendingFoodId } = useUi();
  const [meal, setMeal] = useState<MealId>(mealParam);
  const [query, setQuery] = useState('');
  const [debounced, setDebounced] = useState('');
  const [tab, setTab] = useState<Tab>('recent');
  const [selected, setSelected] = useState<Food | null>(null);
  const [selectedServing, setSelectedServing] = useState<{ grams?: number; serving?: { label: string; count: number } }>({});
  // Aus dem Schnellmenü direkt in Scanner/Quick-Add; „Schließen“ führt dann zurück
  const [scanOpen, setScanOpen] = useState(() => start === 'scan' && !pendingFoodId);
  const [quick, setQuick] = useState<{ initial?: Pick<DiaryEntry, 'label' | 'nutrients'> } | null>(() => (start === 'quick' ? {} : null));
  const viaRoute = useRef(start !== 'search');
  const [busyEan, setBusyEan] = useState<string | null>(null);
  const [recipeSel, setRecipeSel] = useState<{ item: RecipeWithNutrition; servings?: number } | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const index = useFoodSearchIndex();
  const usage = useUsageCounts();
  const historyEntries = useHistoryEntries(90);
  const templates = useTemplates();
  const recipes = useRecipes();
  const ctx = useDayContext(date);
  const bls = useBlsStatus();

  useEffect(() => {
    const t = window.setTimeout(() => setDebounced(query), 120);
    return () => window.clearTimeout(t);
  }, [query]);

  // nach „Eigenes Lebensmittel anlegen“ direkt die Mengenauswahl öffnen
  useEffect(() => {
    if (!pendingFoodId) return;
    const id = pendingFoodId;
    setPendingFoodId(null);
    getFood(id).then((f) => f && openFood(f));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingFoodId]);

  const results = useMemo<SearchDoc[]>(
    () => (index && debounced.trim() ? index.search(debounced, { usage, limit: 60 }) : []),
    [index, debounced, usage],
  );

  const lists = useMemo(() => {
    if (!historyEntries) return undefined;
    const usable = historyEntries.filter((e) => e.type !== 'recipe' || FEATURES.recipes);
    const items = collectHistory(usable, meal, minutesOfDay());
    return { recent: rankRecent(items, 40), frequent: rankFrequent(items, 40) };
  }, [historyEntries, meal]);

  const sortedTemplates = useMemo(
    () => (templates ? [...templates].sort((a, b) => Number(b.meal === meal) - Number(a.meal === meal)) : undefined),
    [templates, meal],
  );

  const sortedRecipes = useMemo(
    () => (recipes ? [...recipes].sort((a, b) => Number(b.recipe.tags.includes(MEAL_TAG[meal])) - Number(a.recipe.tags.includes(MEAL_TAG[meal]))) : undefined),
    [recipes, meal],
  );

  const recipeHits = useMemo(() => {
    const q = normalize(debounced.trim());
    if (!q || !recipes || !FEATURES.recipes) return [];
    return recipes.filter(({ recipe }) => normalize(recipe.name).includes(q)).slice(0, 5);
  }, [recipes, debounced]);

  const ean = /^\d{8,14}$/.test(query.trim()) ? normalizeEan(query) : null;

  const openFood = (food: Food, preset: { grams?: number; serving?: { label: string; count: number } } = {}) => {
    inputRef.current?.blur();
    setSelectedServing(preset);
    setSelected(food);
  };

  const openDoc = async (doc: SearchDoc) => {
    const f = await getFood(doc.id);
    if (f) openFood(f);
  };

  const openHistory = async (e: DiaryEntry) => {
    if (e.type === 'quick') {
      viaRoute.current = false;
      setQuick({ initial: { label: e.label, nutrients: e.nutrients } });
      return;
    }
    if (e.type === 'food' && e.refId) {
      const f = await getFood(e.refId);
      if (f) openFood(f, { grams: e.grams, serving: e.servingLabel && e.servings ? { label: e.servingLabel, count: e.servings } : undefined });
      else toast('Dieses Lebensmittel gibt es nicht mehr.');
    }
    if (e.type === 'recipe' && e.refId) {
      const r = await getRecipeWithNutrition(e.refId);
      if (r) openRecipe(r, e.servings);
      else toast('Dieses Rezept gibt es nicht mehr.');
    }
  };

  const openRecipe = (item: RecipeWithNutrition, servings?: number) => {
    inputRef.current?.blur();
    setRecipeSel({ item, servings });
  };

  const finish = (m: MealId, kcal: number) => {
    setPendingFly({ date, meal: m, kcal });
    navigate(dayPath(date), { replace: true });
  };

  const submit = async (food: Food, grams: number, m: MealId, serving?: { label: string; count: number }) => {
    const entry = await addEntry(entryFromFood(food, grams, date, m, serving));
    setSelected(null);
    toast(`${food.name} hinzugefügt`);
    finish(m, entry.nutrients.kcal);
  };

  const enterTemplate = async (t: MealTemplate) => {
    const added = await applyTemplate(t, date, meal);
    toast(`Vorlage „${t.name}“ eingetragen`, { label: 'Rückgängig', onClick: () => deleteEntries(added.map((e) => e.id)) });
    finish(meal, added.reduce((s, e) => s + e.nutrients.kcal, 0));
  };

  const createFromBarcode = (code: string, name?: string) => {
    setScanOpen(false);
    navigate(`/lebensmittel/barcode/${code}${name ? `/${encodeURIComponent(name)}` : ''}`);
  };

  const lookupTyped = async (code: string) => {
    if (busyEan) return;
    setBusyEan(code);
    let r: Awaited<ReturnType<typeof lookupBarcode>>;
    try {
      r = await lookupBarcode(code);
    } catch {
      toast('Das hat nicht geklappt. Versuch es noch einmal.');
      return;
    } finally {
      setBusyEan(null);
    }
    if (r.kind === 'found') openFood(r.food);
    else if (r.kind === 'not_found') {
      toast('Kein Produkt zu diesem Barcode gefunden. Leg es als eigenes Lebensmittel an.');
      createFromBarcode(code, r.name);
    } else toast(lookupMessage(r));
  };

  const closeScanner = () => (viaRoute.current ? history.back() : setScanOpen(false));
  const closeQuick = () => (viaRoute.current ? history.back() : setQuick(null));

  const showList = query.trim().length > 0;
  const tabs = (
    [
      { value: 'recent', label: 'Zuletzt', show: true },
      { value: 'frequent', label: 'Häufig', show: FEATURES.frequent },
      { value: 'recipes', label: 'Rezepte', show: FEATURES.recipes },
      { value: 'templates', label: 'Vorlagen', show: FEATURES.templates },
    ] as const
  )
    .filter((t) => t.show)
    .map(({ value, label }) => ({ value: value as Tab, label }));

  const recipeRow = (item: RecipeWithNutrition, icon: boolean) => {
    const { recipe, nutrition } = item;
    const missing = missingText(nutrition.missing.length);
    return (
      <li key={recipe.id}>
        <button type="button" className="result" onClick={() => openRecipe(item)}>
          {icon && (
            <span className="result__icon" aria-hidden>
              <CookingPot size={22} />
            </span>
          )}
          <span className="result__main">
            <span className="result__name">{recipe.name}</span>
            <span className="result__sub">
              {icon ? 'Rezept · ' : ''}pro Portion{missing ? ` · ${missing}` : ''}
            </span>
          </span>
          <span className="result__kcal num">
            {fmtInt(nutrition.perServing.kcal)}
            <span className="result__unit">kcal</span>
          </span>
        </button>
      </li>
    );
  };

  const historyRows = (items: HistoryItem[], showCount: boolean) => (
    <ul className="result-list">
      {items.map((i) => (
        <li key={i.key}>
          <button type="button" className="result" onClick={() => openHistory(i.entry)}>
            <span className="result__main">
              <span className="result__name">{i.entry.label}</span>
              <span className="result__sub num">
                {i.entry.type === 'quick' ? 'Quick-Add' : entryAmountText(i.entry)}
                {showCount ? ` · ${fmtInt(i.count)}×` : ` · ${MEAL_BY_ID[i.entry.meal].label}`}
              </span>
            </span>
            <span className="result__kcal num">
              {fmtInt(i.entry.nutrients.kcal)}
              <span className="result__unit">kcal</span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  );

  return (
    <main className="page page--no-tabbar add">
      <h1 className="visually-hidden">Essen hinzufügen</h1>
      <header className="add__header">
        <button type="button" className="icon-btn icon-btn--accent" aria-label="Zurück" onClick={() => history.back()}>
          <CaretLeft size={24} weight="bold" />
        </button>
        <div className="add__title">
          <label className="add__meal">
            <span className="visually-hidden">Mahlzeit</span>
            <select className="add__meal-select" value={meal} onChange={(e) => setMeal(e.target.value as MealId)}>
              {MEALS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </label>
          <span className="muted small num">{fmtDate(date)}</span>
        </div>
      </header>

      <div className="search" role="search">
        <MagnifyingGlass size={20} className="search__icon" aria-hidden />
        <input
          ref={inputRef}
          className="search__input"
          type="search"
          inputMode="search"
          enterKeyHint="search"
          autoFocus={start === 'search'}
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          placeholder="Lebensmittel suchen"
          aria-label="Lebensmittel suchen"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        {query && (
          <button type="button" className="search__clear" aria-label="Suche leeren" onClick={() => setQuery('')}>
            <XCircle size={20} weight="fill" />
          </button>
        )}
        {FEATURES.scan && (
          <button
            type="button"
            className="search__scan"
            aria-label="Barcode scannen"
            onClick={() => {
              viaRoute.current = false;
              inputRef.current?.blur();
              setScanOpen(true);
            }}
          >
            <Barcode size={24} />
          </button>
        )}
      </div>

      <div className="chip-row chip-row--wrap add__actions">
        <Chip icon={Plus} onClick={() => navigate(`/lebensmittel/neu/${encodeURIComponent(query.trim())}`)}>
          Eigenes Lebensmittel
        </Chip>
        {FEATURES.quickAdd && (
          <Chip
            icon={Lightning}
            onClick={() => {
              viaRoute.current = false;
              setQuick({});
            }}
          >
            Quick-Add
          </Chip>
        )}
      </div>

      {bls.state === 'missing' && (
        <Banner tone="info" icon={Database}>
          Die Lebensmitteldatenbank (BLS) ist noch nicht installiert. Bis dahin findest du hier deine eigenen Lebensmittel.
        </Banner>
      )}

      {showList ? (
        <ul className="result-list" aria-label="Suchergebnisse">
          {ean && FEATURES.scan && (
            <li>
              <button type="button" className="result" onClick={() => lookupTyped(ean)} disabled={!!busyEan}>
                <span className="result__icon" aria-hidden>
                  <Barcode size={22} />
                </span>
                <span className="result__main">
                  <span className="result__name">{busyEan ? 'Suche Produkt …' : 'Produkt zu diesem Barcode suchen'}</span>
                  <span className="result__sub num">EAN {ean} · Open Food Facts</span>
                </span>
              </button>
            </li>
          )}
          {recipeHits.map((r) => recipeRow(r, true))}
          {results.map((d) => (
            <li key={d.id}>
              <button type="button" className="result" onClick={() => openDoc(d)}>
                <span className="result__main">
                  <span className="result__name">{d.name}</span>
                  <span className="result__sub">{sourceLabel({ source: d.source as Food['source'], brand: d.brand })}</span>
                </span>
                <span className="result__kcal num">
                  {fmtInt(d.kcal)}
                  <span className="result__unit">kcal/100 {d.liquid ? 'ml' : 'g'}</span>
                </span>
              </button>
            </li>
          ))}
          {index && results.length === 0 && recipeHits.length === 0 && !ean && debounced === query && (
            <li>
              <EmptyState
                icon={MagnifyingGlass}
                text={`Nichts gefunden für „${query}“. Leg es als eigenes Lebensmittel an.`}
                action={
                  <button type="button" className="btn btn--secondary" onClick={() => navigate(`/lebensmittel/neu/${encodeURIComponent(query.trim())}`)}>
                    Lebensmittel anlegen
                  </button>
                }
              />
            </li>
          )}
        </ul>
      ) : (
        <>
          {tabs.length > 1 ? (
            <Segmented label="Liste" value={tab} onChange={setTab} options={tabs} />
          ) : (
            <h2 className="section-title">Zuletzt</h2>
          )}

          {tab === 'recent' &&
            (lists && lists.recent.inMeal.length + lists.recent.other.length > 0 ? (
              <div className="stack">
                {lists.recent.inMeal.length > 0 && (
                  <section>
                    <h2 className="list-heading">{IN_MEAL[meal]}</h2>
                    {historyRows(lists.recent.inMeal, false)}
                  </section>
                )}
                {lists.recent.other.length > 0 && (
                  <section>
                    <h2 className="list-heading">{lists.recent.inMeal.length > 0 ? 'Andere Mahlzeiten' : 'Zuletzt gegessen'}</h2>
                    {historyRows(lists.recent.other, false)}
                  </section>
                )}
              </div>
            ) : (
              lists && <EmptyState icon={ClockCounterClockwise} text="Hier erscheint, was du zuletzt gegessen hast." />
            ))}

          {tab === 'frequent' &&
            (lists && lists.frequent.length > 0 ? (
              <section>
                <h2 className="list-heading">Passend zu {MEAL_BY_ID[meal].label} und Uhrzeit</h2>
                {historyRows(lists.frequent, true)}
              </section>
            ) : (
              lists && <EmptyState icon={Star} text="Was du öfter isst, erscheint hier – passend zur Mahlzeit und Uhrzeit." />
            ))}

          {tab === 'recipes' &&
            (sortedRecipes && sortedRecipes.length > 0 ? (
              <ul className="result-list" aria-label="Rezepte">
                {sortedRecipes.map((r) => recipeRow(r, false))}
              </ul>
            ) : (
              sortedRecipes && (
                <EmptyState
                  icon={BookOpenText}
                  text="Noch keine Rezepte. Leg eins an – Happen rechnet die Nährwerte pro Portion aus den Zutaten."
                  action={
                    <button type="button" className="btn btn--secondary" onClick={() => navigate('/rezepte/neu')}>
                      Rezept anlegen
                    </button>
                  }
                />
              )
            ))}

          {tab === 'templates' &&
            (sortedTemplates && sortedTemplates.length > 0 ? (
              <ul className="result-list" aria-label="Vorlagen">
                {sortedTemplates.map((t) => (
                  <li key={t.id}>
                    <button type="button" className="result" onClick={() => enterTemplate(t)}>
                      <span className="result__main">
                        <span className="result__name">{t.name}</span>
                        <span className="result__sub">{t.items.map((i) => i.label).join(', ')}</span>
                      </span>
                      <span className="result__kcal num">
                        {fmtInt(templateKcal(t))}
                        <span className="result__unit">kcal</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              sortedTemplates && (
                <EmptyState
                  icon={Bookmark}
                  text="Noch keine Vorlagen. Auf der Heute-Seite kannst du eine Mahlzeit mit „Als Vorlage speichern“ ablegen – hier trägst du sie dann mit einem Tipp ein."
                />
              )
            ))}
        </>
      )}

      <QuantitySheet
        open={!!selected}
        food={selected}
        meal={meal}
        initialGrams={selectedServing.grams}
        initialServing={selectedServing.serving}
        macroGoals={ctx?.plan.macros}
        onClose={() => setSelected(null)}
        onAddServing={(s) => {
          if (!selected) return;
          const servings = [...selected.servings, s];
          updateFoodServings(selected.id, servings).then(() => {
            setSelected({ ...selected, servings });
            toast(`Portion „${s.label}“ gespeichert`);
          });
        }}
        onSubmit={(r) => selected && submit(selected, r.grams, r.meal, r.serving)}
      />
      <RecipePortionSheet
        open={!!recipeSel}
        item={recipeSel?.item ?? null}
        meal={meal}
        initialServings={recipeSel?.servings}
        macroGoals={ctx?.plan.macros}
        onClose={() => setRecipeSel(null)}
        onSubmit={async ({ servings, meal: m }) => {
          if (!recipeSel) return;
          const entry = await addRecipeEntry(recipeSel.item, servings, date, m);
          setRecipeSel(null);
          toast(`${recipeSel.item.recipe.name} hinzugefügt`);
          finish(m, entry.nutrients.kcal);
        }}
      />
      <QuickAddSheet
        open={!!quick}
        meal={meal}
        initial={quick?.initial}
        onClose={closeQuick}
        onSubmit={async (v) => {
          const entry = await addEntry({ date, meal: v.meal, type: 'quick', label: v.label, nutrients: v.nutrients, microsKnown: false });
          setQuick(null);
          toast(`${v.label} hinzugefügt`);
          finish(v.meal, entry.nutrients.kcal);
        }}
      />
      {FEATURES.scan && (
        <Scanner
          open={scanOpen}
          onClose={closeScanner}
          onFound={(food) => {
            setScanOpen(false);
            openFood(food);
          }}
          onCreate={createFromBarcode}
        />
      )}
      <p className="visually-hidden" aria-live="polite">
        {showList ? `${results.length + recipeHits.length} Treffer` : ''} {MEAL_BY_ID[meal].label}
      </p>
    </main>
  );
}
