// Ein Gemini-Rezept im Detail (Rezeptidee und Wochenplan): Nährwerte, Zutaten zum Prüfen, Zubereitung,
// Eintragen mit Portionen. Weitere Knöpfe (Speichern, anderes Rezept …) kommen vom Bildschirm.
import { useState, type ReactNode } from 'react';
import { Banner, Button, Card } from '../../components/ui';
import { Check, Clock, Plus, Prohibit, Warning } from '../../components/icons';
import { ideaNutrition, mappedFromIngredient, toRecipeIngredient, type MappedIngredient } from '../../db/gemini';
import type { Exclusion } from '../../db/types';
import type { RecipeIdea } from '../../lib/gemini';
import { excludedBy } from '../../lib/calc/suggest';
import { scaleNutrients, type MacroGoals } from '../../lib/calc/nutrients';
import { fmtDec2, fmtGrams, fmtInt, fmtSigned } from '../../lib/format';
import type { MealId } from '../../lib/meals';
import { ingredientSearchText } from '../../lib/ingredientMatch';
import { IngredientSheet } from './IngredientSheet';
import { RecipePortionSheet } from './RecipePortionSheet';
import { ExcludeSheet } from './ExcludeSheet';

const SOURCE_TAG: Record<MappedIngredient['source'], string> = {
  memory: 'gemerkt',
  search: 'Vorschlag',
  user: 'gewählt',
  none: 'fehlt',
};

export function IdeaDetail({
  idea,
  mapped,
  onMappedChange,
  meta,
  budgetKcal,
  exclusions,
  meal,
  macroGoals,
  busy,
  enterLabel = 'Direkt eintragen',
  onEnter,
  actions,
}: {
  idea: Pick<RecipeIdea, 'name' | 'servings' | 'prepMinutes' | 'steps'>;
  mapped: MappedIngredient[];
  onMappedChange: (next: MappedIngredient[]) => void | Promise<void>;
  /** zusätzliche Angabe in der Kopfzeile, z. B. der Tag im Wochenplan */
  meta?: ReactNode;
  budgetKcal: number | null;
  exclusions: Exclusion[];
  meal: MealId;
  macroGoals?: MacroGoals;
  busy: boolean;
  enterLabel?: string;
  onEnter: (r: { servings: number; meal: MealId }) => Promise<void>;
  /** Knöpfe unter „Eintragen“ */
  actions?: ReactNode;
}) {
  const [editing, setEditing] = useState<number | null>(null);
  const [excluding, setExcluding] = useState<string | null>(null);
  const [portionOpen, setPortionOpen] = useState(false);

  const nutrition = ideaNutrition(mapped, idea.servings);
  const allMapped = mapped.length > 0 && mapped.every((m) => m.food && m.grams > 0);
  const hit = excludedBy(
    exclusions,
    mapped.flatMap((m) => [m.name, m.food?.name ?? '']),
    mapped.map((m) => m.food?.id),
  );

  return (
    <div className="stack">
      <Card className="stack">
        <div>
          <h2 className="idea__name">{idea.name}</h2>
          <p className="muted secondary idea__meta">
            {meta}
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
        {budgetKcal != null && <FitLine kcal={nutrition.perServing.kcal} target={budgetKcal} />}
        <p className="muted small">Nährwerte rechnet Happen aus den zugeordneten Lebensmitteln (BLS), nicht die KI.</p>
      </Card>

      {nutrition.missing.length > 0 && (
        <Banner tone="warning" icon={Warning}>
          {nutrition.missing.length === 1 ? '1 Zutat fehlt' : `${nutrition.missing.length} Zutaten fehlen`} in den Nährwerten. Tippe sie
          an, um ein Lebensmittel und die Menge zu wählen.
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
            <li key={`${m.name}-${i}`} className="idea-ings__row">
              <button type="button" className="idea-ing" onClick={() => setEditing(i)}>
                <span className="idea-ing__main">
                  <span className="idea-ing__title">
                    {fmtDec2(m.amount)} {m.unit} {m.name}
                  </span>
                  <span className={`idea-ing__sub ${m.food && m.grams > 0 ? '' : 'idea-ing__sub--missing'}`}>
                    {m.food ? `${m.food.name} · ${m.grams > 0 ? fmtGrams(m.grams) : 'Gramm fehlen'}` : 'Nicht zugeordnet – tippen zum Wählen'}
                  </span>
                </span>
                <span className="idea-ing__side">
                  <span className={`idea-ing__tag idea-ing__tag--${m.source}`}>{SOURCE_TAG[m.source]}</span>
                  {m.food && m.grams > 0 && (
                    <span className="idea-ing__kcal num">{fmtInt(scaleNutrients(m.food.per100g, m.grams).kcal)} kcal</span>
                  )}
                </span>
              </button>
              <button
                type="button"
                className="icon-btn idea-ings__exclude"
                aria-label={`„${m.name}“ auf die Ausschlussliste`}
                onClick={() => setExcluding(m.name)}
              >
                <Prohibit size={20} />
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
          {enterLabel}
        </Button>
        {!allMapped && <p className="muted small center">Zum Eintragen braucht jede Zutat ein Lebensmittel und eine Menge.</p>}
        {actions}
      </div>

      <ExcludeSheet ingredient={excluding} onClose={() => setExcluding(null)} />
      <IngredientSheet
        open={editing != null}
        initial={
          editing != null && mapped[editing]
            ? { ...toRecipeIngredient(mapped[editing]), name: mapped[editing].food?.name ?? ingredientSearchText(mapped[editing].name) }
            : undefined
        }
        startInPick={editing != null && !!mapped[editing] && !mapped[editing].food}
        onClose={() => setEditing(null)}
        onSave={async (ing) => {
          const i = editing;
          if (i == null) return;
          const next = await mappedFromIngredient(ing, mapped[i]);
          await onMappedChange(mapped.map((x, k) => (k === i ? next : x)));
          setEditing(null);
        }}
        onRemove={async () => {
          const i = editing;
          await onMappedChange(mapped.filter((_, k) => k !== i));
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
        macroGoals={macroGoals}
        onClose={() => setPortionOpen(false)}
        onSubmit={async (r) => {
          await onEnter(r);
          setPortionOpen(false);
        }}
      />
    </div>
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
