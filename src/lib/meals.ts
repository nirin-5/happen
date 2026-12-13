import { BowlFood, Cookie, MoonStars, SunHorizon, type Icon } from '../components/icons';

export type MealId = 'breakfast' | 'lunch' | 'dinner' | 'snack';

export interface MealDef {
  id: MealId;
  label: string;
  /** Akkusativ/Verb-Form für Texte: „Noch nichts gefrühstückt?“ */
  emptyText: string;
  icon: Icon;
  circleVar: string;
  iconVar: string;
}

export const MEALS: MealDef[] = [
  {
    id: 'breakfast',
    label: 'Frühstück',
    emptyText: 'Noch nichts gefrühstückt? Trag dein erstes Essen ein.',
    icon: SunHorizon,
    circleVar: '--meal-breakfast',
    iconVar: '--meal-breakfast-icon',
  },
  {
    id: 'lunch',
    label: 'Mittagessen',
    emptyText: 'Noch kein Mittagessen eingetragen.',
    icon: BowlFood,
    circleVar: '--meal-lunch',
    iconVar: '--meal-lunch-icon',
  },
  {
    id: 'dinner',
    label: 'Abendessen',
    emptyText: 'Noch kein Abendessen eingetragen.',
    icon: MoonStars,
    circleVar: '--meal-dinner',
    iconVar: '--meal-dinner-icon',
  },
  {
    id: 'snack',
    label: 'Snacks',
    emptyText: 'Noch keine Snacks eingetragen.',
    icon: Cookie,
    circleVar: '--meal-snack',
    iconVar: '--meal-snack-icon',
  },
];

export const MEAL_BY_ID: Record<MealId, MealDef> = Object.fromEntries(MEALS.map((m) => [m.id, m])) as Record<
  MealId,
  MealDef
>;

/** Kurzformen für Umschalter (Segmented) */
export const MEAL_SHORT: Record<MealId, string> = { breakfast: 'Frühstück', lunch: 'Mittag', dinner: 'Abend', snack: 'Snacks' };
export const MEAL_OPTIONS: { value: MealId; label: string }[] = MEALS.map((m) => ({ value: m.id, label: MEAL_SHORT[m.id] }));

export function isMealId(v: string | undefined | null): v is MealId {
  return v === 'breakfast' || v === 'lunch' || v === 'dinner' || v === 'snack';
}

/** Zeitgrenzen in Minuten seit Mitternacht (Standard: 10:30, 15:00, 21:00) */
export interface MealTimeBounds {
  breakfastEnd: number;
  lunchEnd: number;
  dinnerEnd: number;
}

export const DEFAULT_MEAL_TIMES: MealTimeBounds = { breakfastEnd: 630, lunchEnd: 900, dinnerEnd: 1260 };

/** Mahlzeit nach Uhrzeit vorauswählen */
export function mealForTime(minutes: number, b: MealTimeBounds = DEFAULT_MEAL_TIMES): MealId {
  if (minutes < b.breakfastEnd) return 'breakfast';
  if (minutes < b.lunchEnd) return 'lunch';
  if (minutes < b.dinnerEnd) return 'dinner';
  return 'snack';
}
