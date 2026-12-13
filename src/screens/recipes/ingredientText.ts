import type { RecipeIngredient } from '../../db/types';
import { fmtDec2, fmtInt } from '../../lib/format';

/** „2 EL · 27 g“ bzw. „250 g“ */
export function ingredientAmountText(ing: RecipeIngredient): string {
  const amount = `${fmtDec2(ing.amount)} ${ing.unit}`;
  if (ing.unit === 'g') return amount;
  if (ing.grams > 0) return `${amount} · ${fmtInt(ing.grams)} g`;
  // ohne Lebensmittel fehlen ohnehin die Nährwerte; „Gramm fehlen“ nur, wenn das der einzige Grund ist
  return ing.foodId ? `${amount} · Gramm fehlen` : amount;
}
