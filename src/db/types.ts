// Datenmodell (KONZEPT.md, Abschnitt 7). IDs sind Strings, damit Backups zwischen Geräten stabil bleiben.
import type { ISODate } from '../lib/date';
import type { MealId } from '../lib/meals';

export type MicroKey =
  | 'vitA'
  | 'vitD'
  | 'vitE'
  | 'vitK'
  | 'vitB1'
  | 'vitB2'
  | 'niacin'
  | 'vitB6'
  | 'folate'
  | 'vitB12'
  | 'vitC'
  | 'pantothenic'
  | 'biotin'
  | 'sodium'
  | 'potassium'
  | 'calcium'
  | 'magnesium'
  | 'phosphorus'
  | 'iron'
  | 'zinc'
  | 'iodine';

export type Micros = Partial<Record<MicroKey, number>>;

/** Nährwerte, entweder pro 100 g (Lebensmittel) oder absolut (Tagebuch-Eintrag). */
export interface Nutrients {
  kcal: number;
  protein: number;
  fat: number;
  carbs: number;
  /** fehlt bei manchen Produkten → undefined, nicht 0 */
  fiber?: number;
  sugar?: number;
  satFat?: number;
  salt?: number;
  micros?: Micros;
}

export interface Serving {
  label: string;
  grams: number;
}

export type FoodSource = 'bls' | 'off' | 'custom';

export interface Food {
  id: string; // "bls:C131000", "off:4000417025005", "custom:…"
  source: FoodSource;
  name: string;
  brand?: string;
  ean?: string;
  /** Flüssigkeit: Mengen in ml anzeigen (1 ml ≈ 1 g) */
  liquid?: boolean;
  per100g: Nutrients;
  servings: Serving[];
  /** Mikronährstoffe im Datensatz vorhanden (BLS ja, OFF meist nein) */
  hasMicros?: boolean;
  /** englischer Name (BLS), nur für die Suche */
  nameEn?: string;
  updatedAt: number;
}

export type EntryType = 'food' | 'recipe' | 'quick';

export interface DiaryEntry {
  id: string;
  date: ISODate;
  meal: MealId;
  type: EntryType;
  refId?: string;
  grams?: number;
  /** Rezept-Portionen oder Portionsanzahl */
  servings?: number;
  servingLabel?: string;
  label: string;
  brand?: string;
  /** Momentaufnahme der Nährwerte dieses Eintrags (absolut, nicht pro 100 g) */
  nutrients: Nutrients;
  /** Mikros für diesen Eintrag vollständig bekannt? */
  microsKnown?: boolean;
  createdAt: number;
}

export type Sex = 'male' | 'female';
export type BmrFormula = 'mifflin' | 'cunningham';

export interface Profile {
  id: 'me';
  sex: Sex;
  birthDate: ISODate;
  heightCm: number;
  /** Gewicht beim Anlegen; aktuell gilt der neueste Eintrag in „weights“ */
  weightKg: number;
  goalWeightKg: number;
  palLevel: 1 | 2 | 3 | 4 | 5;
  ratePerWeekKg: number;
  bmrFormula: BmrFormula;
  bodyFatPct?: number;
  /** Beginn der Diät (für den lernenden Verbrauch) */
  dietStart: ISODate;
  /** geplante Sporteinheiten: Ø Sport netto pro Tag als Startwert für den lernenden Verbrauch */
  plannedSportKcalPerDay?: number;
  updatedAt: number;
}

export interface RecipeIngredient {
  /** fehlt, wenn noch keinem Lebensmittel zugeordnet */
  foodId?: string;
  name: string;
  amount: number;
  unit: string;
  grams: number;
}

export interface Recipe {
  id: string;
  name: string;
  servings: number;
  ingredients: RecipeIngredient[];
  steps?: string;
  tags: string[];
  source: 'manual' | 'gemini';
  prepMinutes?: number;
  /** Bild (verkleinerte data:-URL), z. B. von Gemini erzeugt */
  image?: string;
  updatedAt: number;
}

export interface TemplateItem {
  type: EntryType;
  refId?: string;
  grams?: number;
  servings?: number;
  servingLabel?: string;
  label: string;
  brand?: string;
  /** Nährwerte für diese Menge (für Quick-Add-Einträge und als Fallback) */
  nutrients: Nutrients;
  microsKnown?: boolean;
}

export interface MealTemplate {
  id: string;
  name: string;
  meal?: MealId;
  items: TemplateItem[];
  updatedAt: number;
}

export type Intensity = 'light' | 'medium' | 'high';

export interface ActivityLog {
  id: string;
  date: ISODate;
  activityId: string;
  minutes: number;
  level: Intensity;
  met: number;
  code: string;
  kcalGross: number;
  kcalNet: number;
  createdAt: number;
  /** nur bei eigenem Training: selbst gewählter Name */
  name?: string;
}

export interface WorkoutTemplate {
  id: string;
  activityId: string;
  minutes: number;
  level: Intensity;
  /** nur bei eigenem Training: Name und aktive kcal */
  name?: string;
  kcal?: number;
}

export interface WeightEntry {
  date: ISODate;
  kg: number;
}

export interface BodyMeasure {
  date: ISODate;
  waistCm?: number;
  hipCm?: number;
  chestCm?: number;
  bodyFatPct?: number;
}

export interface Exclusion {
  id: string;
  term: string;
  foodId?: string;
}

export interface TdeeRecord {
  id: string;
  weekStart: ISODate;
  previous: number;
  tdee: number;
  rawEstimate: number;
  accepted: boolean;
  decidedAt: number;
  reason: string;
}

export interface IngredientMapping {
  id: string;
  phrase: string;
  foodId: string;
}

export interface SettingRow {
  key: string;
  value: unknown;
}
