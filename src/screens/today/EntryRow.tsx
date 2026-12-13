// Tagebuch-Eintrag: Tippen = bearbeiten, nach links wischen = löschen (mit „Rückgängig“).
import { useState } from 'react';
import { animate, motion, useMotionValue, useReducedMotion, type PanInfo } from 'motion/react';
import { Trash } from '../../components/icons';
import { deleteEntry, restoreEntries, updateEntry } from '../../db/diary';
import { useFood, updateFoodServings } from '../../db/foods';
import type { DiaryEntry, Food } from '../../db/types';
import { useUi } from '../../app/UiContext';
import { fmtDec2, fmtInt } from '../../lib/format';
import { multiplyNutrients, scaleNutrients } from '../../lib/calc/nutrients';
import { QuantitySheet } from '../add/QuantitySheet';
import { QuickAddSheet } from '../add/QuickAddSheet';
import { useDayContext } from '../../db/plan';
import { EntryActionsSheet } from './EntryActionsSheet';
import { RecipePortionSheet } from '../recipes/RecipePortionSheet';
import type { RecipeWithNutrition } from '../../db/recipes';
import { useLongPress } from '../../hooks/useLongPress';
import { isLikelyLiquid } from '../../lib/liquids';

const REVEAL = 88;

export function entryAmountText(e: DiaryEntry, liquid?: boolean): string {
  // ohne Lebensmittel-Datensatz am Namen erkennen (wie beim BLS-Import)
  const u = (liquid ?? isLikelyLiquid(e.label)) ? 'ml' : 'g';
  if (e.type === 'quick') return 'Schnelleintrag';
  if (e.type === 'recipe') return `${fmtDec2(e.servings ?? 1)} ${e.servings === 1 ? 'Portion' : 'Portionen'}`;
  if (e.servingLabel && e.servings) return `${fmtDec2(e.servings)} ${e.servingLabel} (${fmtInt(e.grams ?? 0)} ${u})`;
  return `${fmtInt(e.grams ?? 0)} ${u}`;
}

export function EntryRow({
  entry,
  onCopy,
  onSaveTemplate,
}: {
  entry: DiaryEntry;
  onCopy?: (e: DiaryEntry) => void;
  onSaveTemplate?: (e: DiaryEntry) => void;
}) {
  const { toast } = useUi();
  const reduce = useReducedMotion();
  const x = useMotionValue(0);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editingQuick, setEditingQuick] = useState(false);
  const [editingRecipe, setEditingRecipe] = useState(false);
  const [actions, setActions] = useState(false);
  const food = useFood(entry.type === 'food' ? entry.refId : undefined);
  const ctx = useDayContext(entry.date);

  const remove = async () => {
    const removed = await deleteEntry(entry.id);
    setEditing(false);
    setEditingQuick(false);
    setEditingRecipe(false);
    if (removed) toast(`„${removed.label}“ gelöscht`, { label: 'Rückgängig', onClick: () => restoreEntries([removed]) });
  };

  const snap = (to: number) => {
    setOpen(to !== 0);
    animate(x, to, reduce ? { duration: 0 } : { type: 'spring', stiffness: 500, damping: 40 });
  };

  const onDragEnd = (_: unknown, info: PanInfo) => {
    if (info.offset.x < -REVEAL * 2.2) {
      remove();
      return;
    }
    snap(info.offset.x < -REVEAL / 2 ? -REVEAL : 0);
  };

  const longPress = useLongPress(() => setActions(true));

  // Für die Bearbeitung: Lebensmittel aus der Datenbank, sonst aus dem Eintrag rekonstruiert
  const editFood: Food | null =
    entry.type === 'food' && entry.grams
      ? {
          id: entry.refId ?? entry.id,
          source: food?.source ?? 'custom',
          name: entry.label,
          brand: entry.brand,
          liquid: food?.liquid,
          per100g: food?.per100g ?? multiplyNutrients(entry.nutrients, 100 / entry.grams),
          servings: food?.servings ?? (entry.servingLabel && entry.servings ? [{ label: entry.servingLabel, grams: entry.grams / entry.servings }] : []),
          hasMicros: food?.hasMicros,
          updatedAt: 0,
        }
      : null;

  // Rezept-Einträge sind Momentaufnahmen: neue Portionen skalieren die eingetragenen Werte,
  // spätere Änderungen am Rezept wirken sich nicht rückwirkend aus.
  const oldServings = entry.servings && entry.servings > 0 ? entry.servings : 1;
  const editRecipe: RecipeWithNutrition | null =
    entry.type === 'recipe'
      ? {
          recipe: { id: entry.refId ?? entry.id, name: entry.label, servings: 1, ingredients: [], tags: [], source: 'manual', updatedAt: 0 },
          nutrition: {
            total: entry.nutrients,
            perServing: multiplyNutrients(entry.nutrients, 1 / oldServings),
            missing: [],
            microsKnown: !!entry.microsKnown,
            totalGrams: 0,
          },
        }
      : null;
  const edit = entry.type === 'food' ? () => setEditing(true) : entry.type === 'quick' ? () => setEditingQuick(true) : () => setEditingRecipe(true);

  return (
    <li className="entry" data-noswipe>
      <button type="button" className="entry__delete" onClick={remove} tabIndex={open ? 0 : -1} aria-hidden={!open}>
        <Trash size={22} weight="fill" />
        <span>Löschen</span>
      </button>
      <motion.div
        className="entry__row"
        style={{ x }}
        drag={reduce ? false : 'x'}
        dragDirectionLock
        dragConstraints={{ left: -REVEAL * 3, right: 0 }}
        dragElastic={{ left: 0.2, right: 0 }}
        onDragEnd={onDragEnd}
      >
        <button
          type="button"
          className="entry__main"
          {...longPress.handlers}
          onClick={() => {
            if (longPress.consumed()) return;
            if (open) snap(0);
            else edit();
          }}
        >
          <span className="entry__text">
            <span className="entry__label">{entry.label}</span>
            <span className="entry__amount num">
              {entry.brand ? `${entry.brand} · ` : ''}
              {entryAmountText(entry, food?.liquid)}
            </span>
          </span>
          <span className="entry__kcal num">
            {fmtInt(entry.nutrients.kcal)}
            <span className="visually-hidden"> kcal. Tippen zum Bearbeiten, lange drücken für weitere Aktionen.</span>
          </span>
        </button>
      </motion.div>

      <QuantitySheet
        open={editing}
        mode="edit"
        food={editFood}
        meal={entry.meal}
        initialGrams={entry.grams}
        initialServing={entry.servingLabel && entry.servings ? { label: entry.servingLabel, count: entry.servings } : undefined}
        macroGoals={ctx?.plan.macros}
        onClose={() => setEditing(false)}
        onDelete={remove}
        onAddServing={
          food
            ? (s) => updateFoodServings(food.id, [...food.servings, s]).then(() => toast(`Portion „${s.label}“ gespeichert`))
            : undefined
        }
        onSubmit={async (r) => {
          if (!editFood) return;
          await updateEntry(entry.id, {
            grams: r.grams,
            meal: r.meal,
            servings: r.serving?.count,
            servingLabel: r.serving?.label,
            nutrients: scaleNutrients(editFood.per100g, r.grams),
          });
          setEditing(false);
          toast('Eintrag gespeichert');
        }}
      />
      <QuickAddSheet
        open={editingQuick}
        mode="edit"
        meal={entry.meal}
        initial={entry.type === 'quick' ? entry : undefined}
        onClose={() => setEditingQuick(false)}
        onDelete={remove}
        onSubmit={async (v) => {
          await updateEntry(entry.id, { label: v.label, meal: v.meal, nutrients: v.nutrients });
          setEditingQuick(false);
          toast('Eintrag gespeichert');
        }}
      />
      <RecipePortionSheet
        open={editingRecipe}
        mode="edit"
        item={editRecipe}
        meal={entry.meal}
        initialServings={oldServings}
        macroGoals={ctx?.plan.macros}
        onClose={() => setEditingRecipe(false)}
        onDelete={remove}
        onSubmit={async ({ servings, meal }) => {
          await updateEntry(entry.id, { servings, meal, nutrients: multiplyNutrients(entry.nutrients, servings / oldServings) });
          setEditingRecipe(false);
          toast('Eintrag gespeichert');
        }}
      />
      <EntryActionsSheet
        open={actions}
        entry={entry}
        onClose={() => setActions(false)}
        onEdit={edit}
        onCopy={onCopy ? () => onCopy(entry) : undefined}
        onSaveTemplate={onSaveTemplate ? () => onSaveTemplate(entry) : undefined}
        onDelete={remove}
      />
    </li>
  );
}
