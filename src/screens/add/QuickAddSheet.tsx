// Quick-Add (E7): nur kcal, optional Makros, mit Bezeichnung.
import { useEffect, useRef, useState } from 'react';
import { BottomSheet } from '../../components/BottomSheet';
import { Button, Segmented } from '../../components/ui';
import { NumberField, TextField } from '../../components/fields';
import { Trash } from '../../components/icons';
import type { Nutrients } from '../../db/types';
import { kcalFromMacros } from '../../lib/calc/nutrients';
import { fmtInt } from '../../lib/format';
import { MEAL_OPTIONS, type MealId } from '../../lib/meals';

export interface QuickAddValue {
  label: string;
  nutrients: Nutrients;
  meal: MealId;
}

export const QUICK_DEFAULT_LABEL = 'Schnelleintrag';

export function QuickAddSheet({
  open,
  mode = 'add',
  meal: initialMeal,
  initial,
  onClose,
  onSubmit,
  onDelete,
}: {
  open: boolean;
  mode?: 'add' | 'edit';
  meal: MealId;
  initial?: { label: string; nutrients: Nutrients };
  onClose: () => void;
  onSubmit: (v: QuickAddValue) => void;
  onDelete?: () => void;
}) {
  const [label, setLabel] = useState('');
  const [kcal, setKcal] = useState<number | null>(null);
  const [protein, setProtein] = useState<number | null>(null);
  const [fat, setFat] = useState<number | null>(null);
  const [carbs, setCarbs] = useState<number | null>(null);
  const [meal, setMeal] = useState<MealId>(initialMeal);
  const kcalRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    const n = initial?.nutrients;
    setLabel(initial?.label === QUICK_DEFAULT_LABEL ? '' : (initial?.label ?? ''));
    setKcal(n ? Math.round(n.kcal) : null);
    // 0 bei Makros heißt bei Schnelleinträgen „nicht angegeben“
    setProtein(n?.protein || null);
    setFat(n?.fat || null);
    setCarbs(n?.carbs || null);
    setMeal(initialMeal);
  }, [open, initial, initialMeal]);

  const valid = kcal != null && kcal > 0 && kcal <= 5000 && [protein, fat, carbs].every((v) => v == null || (v >= 0 && v <= 500));
  const macroKcal = protein != null || fat != null || carbs != null ? kcalFromMacros(protein ?? 0, fat ?? 0, carbs ?? 0) : null;
  const mismatch = kcal != null && macroKcal != null && macroKcal > kcal * 1.15 + 20;

  const submit = () => {
    if (!valid) return;
    onSubmit({
      label: label.trim() || QUICK_DEFAULT_LABEL,
      meal,
      nutrients: { kcal: kcal!, protein: protein ?? 0, fat: fat ?? 0, carbs: carbs ?? 0 },
    });
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={mode === 'add' ? 'Quick-Add' : 'Schnelleintrag bearbeiten'}
      size="half"
      initialFocus={kcalRef}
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
      <div className="stack">
        <NumberField inputRef={kcalRef} label="Energie" unit="kcal" digits={0} integer value={kcal} onChange={setKcal} min={1} max={5000} className="quick__kcal" />
        <TextField label="Bezeichnung (optional)" value={label} onChange={setLabel} placeholder="z. B. Kuchen beim Bäcker" maxLength={60} />
        <div>
          <p className="field__label">Makros (optional)</p>
          <div className="form-grid form-grid--3">
            <NumberField label="Protein" unit="g" value={protein} onChange={setProtein} min={0} max={500} />
            <NumberField label="Fett" unit="g" value={fat} onChange={setFat} min={0} max={500} />
            <NumberField label="Kohlenh." unit="g" value={carbs} onChange={setCarbs} min={0} max={500} />
          </div>
          {mismatch && (
            <p className="field__hint">Hinweis: Die Makros ergeben schon etwa {fmtInt(macroKcal!)} kcal.</p>
          )}
        </div>
        <div className="field">
          <span className="field__label">Mahlzeit</span>
          <Segmented label="Mahlzeit" value={meal} onChange={setMeal} options={MEAL_OPTIONS} />
        </div>
      </div>
    </BottomSheet>
  );
}
