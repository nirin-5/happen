// Dexie-Datenbank. Nur Dateien in src/db/ greifen direkt darauf zu.
import Dexie, { type EntityTable } from 'dexie';
import type {
  ActivityLog,
  BodyMeasure,
  DiaryEntry,
  Exclusion,
  Food,
  IngredientMapping,
  MealTemplate,
  Profile,
  Recipe,
  SettingRow,
  TdeeRecord,
  WeightEntry,
  WorkoutTemplate,
} from './types';

export class HappenDB extends Dexie {
  profile!: EntityTable<Profile, 'id'>;
  settings!: EntityTable<SettingRow, 'key'>;
  foods!: EntityTable<Food, 'id'>;
  diaryEntries!: EntityTable<DiaryEntry, 'id'>;
  recipes!: EntityTable<Recipe, 'id'>;
  mealTemplates!: EntityTable<MealTemplate, 'id'>;
  activityLogs!: EntityTable<ActivityLog, 'id'>;
  workoutTemplates!: EntityTable<WorkoutTemplate, 'id'>;
  weights!: EntityTable<WeightEntry, 'date'>;
  bodyMeasures!: EntityTable<BodyMeasure, 'date'>;
  exclusions!: EntityTable<Exclusion, 'id'>;
  tdeeHistory!: EntityTable<TdeeRecord, 'id'>;
  ingredientMap!: EntityTable<IngredientMapping, 'id'>;

  constructor(name = 'happen') {
    super(name);
    this.version(1).stores({
      profile: 'id',
      settings: 'key',
      foods: 'id, source, ean, updatedAt',
      diaryEntries: 'id, date, [date+meal], refId, createdAt',
      recipes: 'id, name, updatedAt',
      mealTemplates: 'id, name, meal',
      activityLogs: 'id, date, activityId',
      workoutTemplates: 'id',
      weights: 'date',
      bodyMeasures: 'date',
      exclusions: 'id, term',
      tdeeHistory: 'id, weekStart',
      ingredientMap: 'id, &phrase',
    });
  }
}

export const db = new HappenDB();

export function newId(prefix = ''): string {
  const id =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  return prefix ? `${prefix}:${id}` : id;
}
