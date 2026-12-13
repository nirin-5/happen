// Mengenauswahl (9.6): Menge mit Zahlenblock, Portions-Chips, Live-Vorschau, Mahlzeit, „Hinzufügen“.
import { useEffect, useMemo, useRef, useState } from 'react';
import { BottomSheet } from '../../components/BottomSheet';
import { MacroBars } from '../../components/MacroBars';
import { Button, Chip, Segmented } from '../../components/ui';
import { NumberField } from '../../components/fields';
import { AnimatedNumber } from '../../components/AnimatedNumber';
import { Trash } from '../../components/icons';
import type { Food, Serving } from '../../db/types';
import type { MacroGoals } from '../../lib/calc/nutrients';
import { scaleNutrients } from '../../lib/calc/nutrients';
import { fmtInt } from '../../lib/format';
import { MEALS, type MealId } from '../../lib/meals';

export interface QuantityResult {
  grams: number;
  meal: MealId;
  serving?: { label: string; count: number };
}

const MEAL_SHORT: Record<MealId, string> = { breakfast: 'Frühstück', lunch: 'Mittag', dinner: 'Abend', snack: 'Snacks' };

export function sourceLabel(food: Pick<Food, 'source' | 'brand'>): string {
  if (food.brand) return food.brand;
  if (food.source === 'bls') return 'BLS';
  if (food.source === 'off') return 'Open Food Facts';
  return 'Eigenes Lebensmittel';
}

export function QuantitySheet({
  open,
  food,
  meal: initialMeal,
  initialGrams,
  initialServing,
  macroGoals,
  mode = 'add',
  onClose,
  onSubmit,
  onDelete,
  onAddServing,
}: {
  open: boolean;
  food: Food | null;
  meal: MealId;
  initialGrams?: number;
  initialServing?: { label: string; count: number };
  macroGoals?: MacroGoals;
  mode?: 'add' | 'edit';
  onClose: () => void;
  onSubmit: (r: QuantityResult) => void;
  onDelete?: () => void;
  onAddServing?: (s: Serving) => void;
}) {
  const unitG = food?.liquid ? 'ml' : 'g';
  const servings = useMemo<Serving[]>(() => food?.servings ?? [], [food]);
  // unit: null = Gramm, sonst Index der Portion
  const [unit, setUnit] = useState<number | null>(null);
  const [amount, setAmount] = useState<number | null>(100);
  const [meal, setMeal] = useState<MealId>(initialMeal);
  const [newServing, setNewServing] = useState(false);
  const amountRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open || !food) return;
    setMeal(initialMeal);
    setNewServing(false);
    const si = initialServing ? servings.findIndex((s) => s.label === initialServing.label) : -1;
    if (si >= 0) {
      setUnit(si);
      setAmount(initialServing!.count);
    } else if (initialGrams != null) {
      setUnit(null);
      setAmount(Math.round(initialGrams * 10) / 10);
    } else if (servings.length > 0) {
      setUnit(0);
      setAmount(1);
    } else {
      setUnit(null);
      setAmount(100);
    }
  }, [open, food, initialMeal, initialGrams, initialServing, servings]);

  const grams = amount == null ? 0 : unit == null ? amount : amount * (servings[unit]?.grams ?? 0);
  const n = food ? scaleNutrients(food.per100g, grams) : null;
  const valid = grams > 0 && grams <= 5000;

  const submit = () => {
    if (!food || !valid) return;
    onSubmit({
      grams,
      meal,
      serving: unit != null && amount != null ? { label: servings[unit].label, count: amount } : undefined,
    });
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={food?.name ?? ''}
      size="half"
      initialFocus={amountRef}
      footer={
        <div className="btn-row">
          {mode === 'edit' && onDelete && (
            <Button variant="danger" icon={Trash} onClick={onDelete} className="btn--shrink">
              Löschen
            </Button>
          )}
          <Button onClick={submit} disabled={!valid}>
            {mode === 'add' ? 'Hinzufügen' : 'Speichern'}
          </Button>
        </div>
      }
    >
      {food && n && (
        <div className="stack qty">
          <p className="muted secondary qty__source">
            {sourceLabel(food)} · {fmtInt(food.per100g.kcal)} kcal pro 100 {unitG}
          </p>

          <div className="qty__amount">
            <NumberField
              inputRef={amountRef}
              ariaLabel="Menge"
              value={amount}
              onChange={setAmount}
              digits={unit == null ? 0 : 2}
              unit={unit == null ? unitG : servings[unit]?.label}
            />
            <div className="qty__preview" aria-live="polite">
              <AnimatedNumber value={n.kcal} className="qty__kcal" />
              <span className="muted small">kcal</span>
            </div>
          </div>
          {unit != null && (
            <p className="muted small num">
              = {fmtInt(grams)} {unitG}
            </p>
          )}

          <div className="chip-row chip-row--wrap" role="group" aria-label="Einheit">
            <Chip
              selected={unit == null && amount === 100}
              onClick={() => {
                setUnit(null);
                setAmount(100);
              }}
            >
              100 {unitG}
            </Chip>
            {servings.map((s, i) => (
              <Chip
                key={s.label + i}
                selected={unit === i}
                onClick={() => {
                  setUnit(i);
                  setAmount(unit === i ? (amount ?? 1) : 1);
                }}
              >
                1 {s.label} ({fmtInt(s.grams)} {unitG})
              </Chip>
            ))}
            {unit != null && (
              <Chip
                onClick={() => {
                  setUnit(null);
                  setAmount(Math.round(grams));
                }}
              >
                in {unitG}
              </Chip>
            )}
            {onAddServing && !newServing && (
              <Chip onClick={() => setNewServing(true)}>+ Portion</Chip>
            )}
          </div>

          {newServing && onAddServing && (
            <NewServingForm
              unitG={unitG}
              defaultGrams={unit == null ? amount ?? undefined : undefined}
              onCancel={() => setNewServing(false)}
              onSave={(s) => {
                onAddServing(s);
                setNewServing(false);
              }}
            />
          )}

          <MacroBars
            compact
            items={[
              { key: 'protein', value: n.protein, goal: macroGoals?.protein ?? 0 },
              { key: 'fat', value: n.fat, goal: macroGoals?.fat ?? 0 },
              { key: 'carbs', value: n.carbs, goal: macroGoals?.carbs ?? 0 },
              { key: 'fiber', value: n.fiber ?? 0, goal: macroGoals?.fiber ?? 0 },
            ]}
          />
          {n.fiber == null && <p className="muted small">Ballaststoffe: keine Angabe</p>}

          <div className="field">
            <span className="field__label">Mahlzeit</span>
            <Segmented label="Mahlzeit" value={meal} onChange={setMeal} options={MEALS.map((m) => ({ value: m.id, label: MEAL_SHORT[m.id] }))} />
          </div>
        </div>
      )}
    </BottomSheet>
  );
}

function NewServingForm({
  unitG,
  defaultGrams,
  onSave,
  onCancel,
}: {
  unitG: string;
  defaultGrams?: number;
  onSave: (s: Serving) => void;
  onCancel: () => void;
}) {
  const [label, setLabel] = useState('');
  const [g, setG] = useState<number | null>(defaultGrams ?? null);
  const ok = label.trim().length > 0 && g != null && g > 0;
  return (
    <div className="new-serving">
      <div className="form-grid">
        <div className="field">
          <label className="field__label" htmlFor="serving-label">
            Bezeichnung
          </label>
          <input
            id="serving-label"
            className="input"
            placeholder="z. B. Scheibe"
            value={label}
            maxLength={30}
            onChange={(e) => setLabel(e.target.value)}
          />
        </div>
        <NumberField label={`Menge in ${unitG}`} value={g} onChange={setG} unit={unitG} />
      </div>
      <div className="btn-row">
        <Button variant="plain" onClick={onCancel}>
          Abbrechen
        </Button>
        <Button variant="secondary" disabled={!ok} onClick={() => ok && onSave({ label: label.trim(), grams: g! })}>
          Portion speichern
        </Button>
      </div>
      <p className="muted small">Beispiel: „Scheibe“ mit 30 {unitG}.</p>
    </div>
  );
}
