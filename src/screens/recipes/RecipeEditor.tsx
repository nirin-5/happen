// Rezept-Editor (R1): Name, Portionen, Zeit, Tags, Zutaten mit Einheiten, Zubereitung; Nährwerte live.
import { useEffect, useId, useState } from 'react';
import { useLocation } from 'wouter';
import { Page } from '../../components/Page';
import { Banner, Button, Card, Chip } from '../../components/ui';
import { NumberField, TextField } from '../../components/fields';
import { CaretRight, Plus, Trash, Warning } from '../../components/icons';
import { deleteRecipe, restoreRecipe, saveRecipe, useFoodsByIds, useRecipe } from '../../db/recipes';
import type { RecipeIngredient } from '../../db/types';
import { useUi } from '../../app/UiContext';
import { missingText, recipeNutrition } from '../../lib/calc/recipe';
import { fmtDec1, fmtInt } from '../../lib/format';
import { IngredientSheet } from './IngredientSheet';
import { ingredientAmountText } from './ingredientText';

export const PRESET_TAGS = ['Frühstück', 'Mittag', 'Abend', 'Snack', 'schnell', 'vegetarisch', 'proteinreich'];

interface Draft {
  name: string;
  servings: number | null;
  prepMinutes: number | null;
  tags: string[];
  ingredients: RecipeIngredient[];
  steps: string;
}

const EMPTY: Draft = { name: '', servings: 2, prepMinutes: null, tags: [], ingredients: [], steps: '' };

export function RecipeEditor({ id }: { id?: string }) {
  const [, navigate] = useLocation();
  const { toast } = useUi();
  const existing = useRecipe(id);
  const [d, setD] = useState<Draft>(EMPTY);
  const [loaded, setLoaded] = useState(!id);
  const [editing, setEditing] = useState<number | 'new' | null>(null);
  const [customTag, setCustomTag] = useState('');
  const stepsId = useId();
  const foods = useFoodsByIds(d.ingredients.map((i) => i.foodId).filter((x): x is string => !!x));

  useEffect(() => {
    if (id && existing && !loaded) {
      const r = existing.recipe;
      setD({ name: r.name, servings: r.servings, prepMinutes: r.prepMinutes ?? null, tags: r.tags, ingredients: r.ingredients, steps: r.steps ?? '' });
      setLoaded(true);
    }
  }, [id, existing, loaded]);

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((p) => ({ ...p, [k]: v }));
  const servingsOk = d.servings != null && d.servings > 0 && d.servings <= 50;
  const valid = d.name.trim().length > 0 && servingsOk && d.ingredients.length > 0;
  const nutrition = foods ? recipeNutrition({ ingredients: d.ingredients, servings: servingsOk ? d.servings! : 1 }, foods) : null;
  const missing = nutrition ? missingText(nutrition.missing.length) : null;

  const toggleTag = (t: string) => set('tags', d.tags.includes(t) ? d.tags.filter((x) => x !== t) : [...d.tags, t]);
  const addCustomTag = () => {
    const t = customTag.trim().slice(0, 24);
    if (t && !d.tags.includes(t)) set('tags', [...d.tags, t]);
    setCustomTag('');
  };

  const save = async () => {
    if (!valid) return;
    const r = await saveRecipe({
      id: existing?.recipe.id,
      name: d.name.trim(),
      servings: d.servings!,
      prepMinutes: d.prepMinutes && d.prepMinutes > 0 ? Math.round(d.prepMinutes) : undefined,
      tags: d.tags,
      ingredients: d.ingredients,
      steps: d.steps.trim() || undefined,
      source: existing?.recipe.source ?? 'manual',
    });
    toast(id ? 'Rezept gespeichert' : `„${r.name}“ angelegt`);
    navigate(`/rezepte/${r.id}`, { replace: true });
  };

  const remove = async () => {
    if (!existing) return;
    const removed = await deleteRecipe(existing.recipe.id);
    navigate('/rezepte', { replace: true });
    if (removed) toast(`Rezept „${removed.name}“ gelöscht`, { label: 'Rückgängig', onClick: () => restoreRecipe(removed) });
  };

  if (id && existing === null) {
    return (
      <Page title="Rezept" back="/rezepte" noTabbar>
        <p className="muted">Dieses Rezept gibt es nicht mehr.</p>
      </Page>
    );
  }

  const custom = d.tags.filter((t) => !PRESET_TAGS.includes(t));

  return (
    <Page title={id ? 'Rezept bearbeiten' : 'Neues Rezept'} back noTabbar className="recipe-editor">
      <div className="stack">
        <Card className="stack">
          <TextField label="Name" value={d.name} onChange={(v) => set('name', v)} placeholder="z. B. Overnight Oats" autoFocus={!id} />
          <div className="form-grid">
            <NumberField label="Portionen" value={d.servings} onChange={(v) => set('servings', v)} digits={1} min={0.5} max={50} />
            <NumberField label="Zeit (optional)" unit="min" integer digits={0} value={d.prepMinutes} onChange={(v) => set('prepMinutes', v)} min={0} max={1440} />
          </div>
        </Card>

        <h2 className="section-title">Zutaten</h2>
        <Card className="stack">
          {d.ingredients.length === 0 ? (
            <p className="muted secondary">Füg die Zutaten hinzu – Mengen gehen auch in EL, TL, Stück oder ml.</p>
          ) : (
            <ul className="ingredient-edit" aria-label="Zutaten">
              {d.ingredients.map((ing, i) => {
                const food = ing.foodId ? foods?.get(ing.foodId) : undefined;
                const noData = !food || !(ing.grams > 0);
                return (
                  <li key={i}>
                    <button type="button" className="ingredient-edit__row" onClick={() => setEditing(i)}>
                      <span className="ingredient-edit__main">
                        <span className="ingredient-edit__name">{ing.name}</span>
                        <span className="ingredient-edit__sub num">{ingredientAmountText(ing)}</span>
                      </span>
                      {noData ? (
                        <span className="tag tag--warning">ohne Nährwerte</span>
                      ) : (
                        <span className="ingredient-edit__kcal num">{fmtInt((food.per100g.kcal * ing.grams) / 100)} kcal</span>
                      )}
                      <CaretRight size={16} weight="bold" className="ingredient-edit__chevron" aria-hidden />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          <Button variant="secondary" icon={Plus} onClick={() => setEditing('new')}>
            Zutat hinzufügen
          </Button>
        </Card>

        {nutrition && d.ingredients.length > 0 && (
          <Card className="recipe-sum" aria-live="polite">
            <div className="recipe-sum__main">
              <span className="recipe-sum__kcal num">{fmtInt(nutrition.perServing.kcal)}</span>
              <span className="muted">kcal pro Portion</span>
            </div>
            <p className="muted small num">
              {fmtDec1(nutrition.perServing.protein)} g Protein · {fmtDec1(nutrition.perServing.fat)} g Fett · {fmtDec1(nutrition.perServing.carbs)} g KH
            </p>
            {missing && (
              <p className="recipe-sum__missing small">
                <Warning size={16} weight="fill" aria-hidden /> {missing} – zählen nicht mit.
              </p>
            )}
          </Card>
        )}

        <h2 className="section-title">Tags</h2>
        <Card className="stack">
          <div className="chip-row chip-row--wrap" role="group" aria-label="Tags">
            {[...PRESET_TAGS, ...custom].map((t) => (
              <Chip key={t} selected={d.tags.includes(t)} onClick={() => toggleTag(t)}>
                {t}
              </Chip>
            ))}
          </div>
          <div className="tag-add">
            <TextField label="Eigener Tag" value={customTag} onChange={setCustomTag} maxLength={24} placeholder="z. B. Meal Prep" />
            <Button variant="secondary" className="btn--shrink" onClick={addCustomTag} disabled={!customTag.trim()}>
              Hinzufügen
            </Button>
          </div>
        </Card>

        <h2 className="section-title">Zubereitung</h2>
        <Card>
          <div className="field">
            <label className="field__label" htmlFor={stepsId}>
              Schritte (optional)
            </label>
            <textarea id={stepsId} className="input textarea" rows={5} maxLength={4000} value={d.steps} onChange={(e) => set('steps', e.target.value)} />
          </div>
        </Card>

        {!valid && d.name.trim() && d.ingredients.length === 0 && (
          <Banner tone="info" icon={Plus}>
            Ein Rezept braucht mindestens eine Zutat.
          </Banner>
        )}
        <Button block onClick={save} disabled={!valid}>
          {id ? 'Speichern' : 'Rezept anlegen'}
        </Button>
        {id && existing && (
          <Button block variant="danger" icon={Trash} onClick={remove}>
            Rezept löschen
          </Button>
        )}
      </div>

      <IngredientSheet
        open={editing !== null}
        initial={typeof editing === 'number' ? d.ingredients[editing] : undefined}
        onClose={() => setEditing(null)}
        onSave={(ing) => {
          set('ingredients', editing === 'new' ? [...d.ingredients, ing] : d.ingredients.map((x, j) => (j === editing ? ing : x)));
          setEditing(null);
        }}
        onRemove={
          typeof editing === 'number'
            ? () => {
                set('ingredients', d.ingredients.filter((_, j) => j !== editing));
                setEditing(null);
              }
            : undefined
        }
      />
    </Page>
  );
}
