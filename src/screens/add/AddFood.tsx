// Hinzufügen / Suche (9.6): Vollbild, Suchfeld oben, Reiter Zuletzt · Häufig · Rezepte · Vorlagen.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'wouter';
import { Chip, EmptyState, Segmented, Banner } from '../../components/ui';
import { Barcode, CaretLeft, ClockCounterClockwise, Database, Lightning, MagnifyingGlass, Plus, XCircle } from '../../components/icons';
import { addEntry, entryFromFood, useRecentItems, useUsageCounts } from '../../db/diary';
import { getFood, updateFoodServings, useFoodSearchIndex } from '../../db/foods';
import { useDayContext } from '../../db/plan';
import type { DiaryEntry, Food } from '../../db/types';
import { useUi } from '../../app/UiContext';
import { useBlsStatus } from '../../app/BlsLoader';
import { dayPath } from '../../app/routes';
import { FEATURES } from '../../app/features';
import { fmtDate, type ISODate } from '../../lib/date';
import { fmtInt } from '../../lib/format';
import { MEAL_BY_ID, MEALS, type MealId } from '../../lib/meals';
import type { SearchDoc } from '../../lib/search';
import { QuantitySheet, sourceLabel } from './QuantitySheet';
import { entryAmountText } from '../today/EntryRow';

type Tab = 'recent' | 'frequent' | 'recipes' | 'templates';

export function AddFood({ date, meal: mealParam }: { date: ISODate; meal: MealId }) {
  const [, navigate] = useLocation();
  const { toast, setPendingFly, pendingFoodId, setPendingFoodId } = useUi();
  const [meal, setMeal] = useState<MealId>(mealParam);
  const [query, setQuery] = useState('');
  const [debounced, setDebounced] = useState('');
  const [tab, setTab] = useState<Tab>('recent');
  const [selected, setSelected] = useState<Food | null>(null);
  const [selectedServing, setSelectedServing] = useState<{ grams?: number; serving?: { label: string; count: number } }>({});
  const inputRef = useRef<HTMLInputElement>(null);
  const index = useFoodSearchIndex();
  const usage = useUsageCounts();
  const recent = useRecentItems(40);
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

  const openFood = (food: Food, preset: { grams?: number; serving?: { label: string; count: number } } = {}) => {
    inputRef.current?.blur();
    setSelectedServing(preset);
    setSelected(food);
  };

  const openDoc = async (doc: SearchDoc) => {
    const f = await getFood(doc.id);
    if (f) openFood(f);
  };

  const openRecent = async (e: DiaryEntry) => {
    if (e.type === 'food' && e.refId) {
      const f = await getFood(e.refId);
      if (f) openFood(f, { grams: e.grams, serving: e.servingLabel && e.servings ? { label: e.servingLabel, count: e.servings } : undefined });
    }
  };

  const submit = async (food: Food, grams: number, m: MealId, serving?: { label: string; count: number }) => {
    const entry = await addEntry(entryFromFood(food, grams, date, m, serving));
    setSelected(null);
    setPendingFly({ date, meal: m, kcal: entry.nutrients.kcal });
    toast(`${food.name} hinzugefügt`);
    navigate(dayPath(date), { replace: true });
  };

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
          autoFocus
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
          <button type="button" className="search__scan" aria-label="Barcode scannen" onClick={() => navigate(`/scannen/${date}/${meal}`)}>
            <Barcode size={24} />
          </button>
        )}
      </div>

      <div className="chip-row add__actions">
        <Chip icon={Plus} onClick={() => navigate(`/lebensmittel/neu/${encodeURIComponent(query.trim())}`)}>
          Eigenes Lebensmittel
        </Chip>
        {FEATURES.quickAdd && (
          <Chip icon={Lightning} onClick={() => navigate(`/schnell/${date}/${meal}`)}>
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
          {index && results.length === 0 && debounced === query && (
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
            (recent && recent.length > 0 ? (
              <ul className="result-list">
                {recent.map((e) => (
                  <li key={e.id}>
                    <button type="button" className="result" onClick={() => openRecent(e)}>
                      <span className="result__main">
                        <span className="result__name">{e.label}</span>
                        <span className="result__sub num">
                          {entryAmountText(e)} · {MEAL_BY_ID[e.meal].label}
                        </span>
                      </span>
                      <span className="result__kcal num">{fmtInt(e.nutrients.kcal)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState icon={ClockCounterClockwise} text="Hier erscheint, was du zuletzt gegessen hast." />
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
      <p className="visually-hidden" aria-live="polite">
        {showList ? `${results.length} Treffer` : ''} {MEAL_BY_ID[meal].label}
      </p>
    </main>
  );
}
