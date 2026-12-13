// Rezept-Detail (9.6): Zutatenliste, Nährwerte pro Portion und Rezept, Zubereitung, „Eintragen“.
import { useState } from 'react';
import { useLocation } from 'wouter';
import { Page } from '../../components/Page';
import { Banner, Button, Card } from '../../components/ui';
import { Clock, PencilSimple, Plus, Prohibit, Warning } from '../../components/icons';
import { addRecipeEntry, useRecipe } from '../../db/recipes';
import { useDayContext } from '../../db/plan';
import { useSettings } from '../../db/settings';
import type { Nutrients } from '../../db/types';
import { useUi } from '../../app/UiContext';
import { minutesOfDay, todayISO } from '../../lib/date';
import { fmtDec1, fmtDec2, fmtInt } from '../../lib/format';
import { missingText } from '../../lib/calc/recipe';
import { mealForTime } from '../../lib/meals';
import { RecipePortionSheet } from './RecipePortionSheet';
import { ingredientAmountText } from './ingredientText';
import { StepsList } from './StepsEditor';
import { parseSteps } from '../../lib/steps';
import { useExclusions } from '../../db/exclusions';
import { excludedBy } from '../../lib/calc/suggest';
import { ExcludeSheet } from './ExcludeSheet';

const ROWS: { key: keyof Nutrients; label: string; unit: string; dec?: boolean }[] = [
  { key: 'kcal', label: 'Energie', unit: 'kcal' },
  { key: 'protein', label: 'Protein', unit: 'g', dec: true },
  { key: 'fat', label: 'Fett', unit: 'g', dec: true },
  { key: 'satFat', label: 'davon gesättigt', unit: 'g', dec: true },
  { key: 'carbs', label: 'Kohlenhydrate', unit: 'g', dec: true },
  { key: 'sugar', label: 'davon Zucker', unit: 'g', dec: true },
  { key: 'fiber', label: 'Ballaststoffe', unit: 'g', dec: true },
  { key: 'salt', label: 'Salz', unit: 'g', dec: true },
];

export function RecipeDetail({ id }: { id: string }) {
  const item = useRecipe(id);
  const [, navigate] = useLocation();
  const { toast, setPendingFly } = useUi();
  const settings = useSettings();
  const today = todayISO();
  const ctx = useDayContext(today);
  const [adding, setAdding] = useState(false);
  const [excluding, setExcluding] = useState<string | null>(null);
  const exclusions = useExclusions();

  if (item === null) {
    return (
      <Page title="Rezept" back="/rezepte" noTabbar>
        <p className="muted">Dieses Rezept gibt es nicht mehr.</p>
      </Page>
    );
  }
  if (!item) return <Page title="Rezept" back="/rezepte" noTabbar>{null}</Page>;

  const { recipe, nutrition } = item;
  const steps = parseSteps(recipe.steps);
  const missing = missingText(nutrition.missing.length);
  const fmt = (v: number | undefined, dec?: boolean) => (v == null ? '–' : dec ? fmtDec1(v) : fmtInt(v));

  return (
    <Page
      title={recipe.name}
      back="/rezepte"
      noTabbar
      className="recipe"
      actions={
        <button type="button" className="icon-btn icon-btn--accent" aria-label="Rezept bearbeiten" onClick={() => navigate(`/rezepte/${id}/bearbeiten`)}>
          <PencilSimple size={24} weight="bold" />
        </button>
      }
    >
      <div className="stack">
        {recipe.image && (
          <figure className="recipe__figure">
            <img className="recipe__img" src={recipe.image} alt="" decoding="async" />
            {recipe.source === 'gemini' && <figcaption className="muted small">Bild von Gemini erzeugt</figcaption>}
          </figure>
        )}
        <div className="recipe__meta">
          <span className="num">
            {fmtDec2(recipe.servings)} {recipe.servings === 1 ? 'Portion' : 'Portionen'}
          </span>
          {recipe.prepMinutes ? (
            <span className="recipe-card__time num">
              <Clock size={14} weight="fill" aria-hidden /> {fmtInt(recipe.prepMinutes)} min
            </span>
          ) : null}
          {recipe.tags.map((t) => (
            <span key={t} className="tag">
              {t}
            </span>
          ))}
        </div>

        <Card className="recipe__hero">
          <span className="recipe__kcal num">{fmtInt(nutrition.perServing.kcal)}</span>
          <span className="muted">kcal pro Portion</span>
        </Card>

        {missing && (
          <Banner tone="warning" icon={Warning}>
            {missing}: {nutrition.missing.join(', ')}. Ordne sie im Editor einem Lebensmittel zu oder gib die Gramm an.
          </Banner>
        )}

        <h2 className="section-title">Nährwerte</h2>
        <Card>
          <table className="nutri-table">
            <thead>
              <tr>
                <th scope="col">
                  <span className="visually-hidden">Nährwert</span>
                </th>
                <th scope="col">pro Portion</th>
                <th scope="col">Rezept</th>
              </tr>
            </thead>
            <tbody>
              {ROWS.map((r) => (
                <tr key={r.key}>
                  <th scope="row">{r.label}</th>
                  <td className="num">
                    {fmt(nutrition.perServing[r.key] as number | undefined, r.dec)} {r.unit}
                  </td>
                  <td className="num">
                    {fmt(nutrition.total[r.key] as number | undefined, r.dec)} {r.unit}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!nutrition.microsKnown && <p className="muted small">Mikronährstoffe sind nicht für alle Zutaten bekannt.</p>}
        </Card>

        <h2 className="section-title">Zutaten</h2>
        <ul className="list-group__items ingredient-list">
          {recipe.ingredients.map((ing, i) => {
            const hit = exclusions ? excludedBy(exclusions, [ing.name], [ing.foodId]) : undefined;
            return (
              <li key={i} className="list-row">
                <span className="list-row__main">
                  <span className="list-row__title">{ing.name}</span>
                  <span className="list-row__sub num">{ingredientAmountText(ing)}</span>
                </span>
                {hit ? (
                  <span className="tag tag--warning">ausgeschlossen</span>
                ) : !ing.foodId || !(ing.grams > 0) ? (
                  <span className="tag tag--warning">ohne Nährwerte</span>
                ) : null}
                {!hit && (
                  <button type="button" className="icon-btn ingredient-list__exclude" aria-label={`„${ing.name}“ auf die Ausschlussliste`} onClick={() => setExcluding(ing.name)}>
                    <Prohibit size={20} />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
        <ExcludeSheet ingredient={excluding} onClose={() => setExcluding(null)} />

        {steps.length > 0 && (
          <>
            <h2 className="section-title">Zubereitung</h2>
            <Card>
              <StepsList steps={steps} />
            </Card>
          </>
        )}
      </div>

      <div className="page-footer">
        <Button block icon={Plus} onClick={() => setAdding(true)}>
          Eintragen
        </Button>
      </div>

      <RecipePortionSheet
        open={adding}
        item={item}
        meal={mealForTime(minutesOfDay(), settings.mealTimes)}
        macroGoals={ctx?.plan.macros}
        onClose={() => setAdding(false)}
        onSubmit={async ({ servings, meal }) => {
          const e = await addRecipeEntry(item, servings, today, meal);
          setAdding(false);
          setPendingFly({ date: today, meal, kcal: e.nutrients.kcal });
          toast(`${recipe.name} eingetragen`);
          navigate('/');
        }}
      />
    </Page>
  );
}
