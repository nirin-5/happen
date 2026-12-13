// Rezept eintragen (R3): Portionen, auch Bruchteile (0,5 / 1,5), mit Live-Vorschau.
import { useEffect, useRef, useState } from 'react';
import { BottomSheet } from '../../components/BottomSheet';
import { MacroBars } from '../../components/MacroBars';
import { AnimatedNumber } from '../../components/AnimatedNumber';
import { Button, Chip, Segmented } from '../../components/ui';
import { NumberField } from '../../components/fields';
import { Trash } from '../../components/icons';
import type { RecipeWithNutrition } from '../../db/recipes';
import type { MacroGoals } from '../../lib/calc/nutrients';
import { multiplyNutrients } from '../../lib/calc/nutrients';
import { missingText, PORTION_STEPS } from '../../lib/calc/recipe';
import { fmtDec2, fmtInt } from '../../lib/format';
import { MEAL_OPTIONS, type MealId } from '../../lib/meals';

export function RecipePortionSheet({
  open,
  item,
  meal: initialMeal,
  initialServings,
  macroGoals,
  mode = 'add',
  onClose,
  onSubmit,
  onDelete,
}: {
  open: boolean;
  item: RecipeWithNutrition | null;
  meal: MealId;
  initialServings?: number;
  macroGoals?: MacroGoals;
  mode?: 'add' | 'edit';
  onClose: () => void;
  onSubmit: (r: { servings: number; meal: MealId }) => void;
  onDelete?: () => void;
}) {
  const [servings, setServings] = useState<number | null>(1);
  const [meal, setMeal] = useState<MealId>(initialMeal);
  const ref = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setServings(initialServings ?? 1);
    setMeal(initialMeal);
  }, [open, initialServings, initialMeal]);

  const valid = servings != null && servings > 0 && servings <= 20;
  const n = item ? multiplyNutrients(item.nutrition.perServing, valid ? servings! : 0) : null;
  const missing = item ? missingText(item.nutrition.missing.length) : null;

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={item?.recipe.name ?? ''}
      size="half"
      initialFocus={ref}
      footer={
        <div className="btn-row">
          {mode === 'edit' && onDelete && (
            <Button variant="danger" icon={Trash} onClick={onDelete} className="btn--shrink">
              Löschen
            </Button>
          )}
          <Button onClick={() => valid && onSubmit({ servings: servings!, meal })} disabled={!valid}>
            {mode === 'add' ? 'Hinzufügen' : 'Speichern'}
          </Button>
        </div>
      }
    >
      {item && n && (
        <div className="stack qty">
          <p className="muted secondary qty__source num">
            Rezept · {fmtInt(item.nutrition.perServing.kcal)} kcal pro Portion
            {mode === 'add' && ` · ergibt ${fmtDec2(item.recipe.servings)} ${item.recipe.servings === 1 ? 'Portion' : 'Portionen'}`}
          </p>
          <div className="qty__amount">
            <NumberField inputRef={ref} ariaLabel="Portionen" value={servings} onChange={setServings} digits={2} unit={servings === 1 ? 'Portion' : 'Portionen'} />
            <div className="qty__preview" aria-live="polite">
              <AnimatedNumber value={n.kcal} className="qty__kcal" />
              <span className="muted small">kcal</span>
            </div>
          </div>
          <div className="chip-row chip-row--wrap" role="group" aria-label="Portionen">
            {PORTION_STEPS.map((p) => (
              <Chip key={p} selected={servings === p} onClick={() => setServings(p)}>
                {fmtDec2(p)}
              </Chip>
            ))}
          </div>
          {missing && <p className="field__hint">{missing} – die kcal sind dadurch zu niedrig.</p>}
          <MacroBars
            compact
            items={[
              { key: 'protein', value: n.protein, goal: macroGoals?.protein ?? 0 },
              { key: 'fat', value: n.fat, goal: macroGoals?.fat ?? 0 },
              { key: 'carbs', value: n.carbs, goal: macroGoals?.carbs ?? 0 },
              { key: 'fiber', value: n.fiber ?? 0, goal: macroGoals?.fiber ?? 0 },
            ]}
          />
          <div className="field">
            <span className="field__label">Mahlzeit</span>
            <Segmented label="Mahlzeit" value={meal} onChange={setMeal} options={MEAL_OPTIONS} />
          </div>
        </div>
      )}
    </BottomSheet>
  );
}
