// Zurücksetzen (Mehr → Profil & Ziele): nur die eingetragenen Werte oder alles.
import { db } from './db';
import { emit } from './events';
import { setSettings, type Settings } from './settings';

/** Protokollierte Werte: Tagebuch, Sport, Gewicht, Körpermaße und der daraus gelernte Verbrauch */
const ENTRY_TABLES = ['diaryEntries', 'activityLogs', 'weights', 'bodyMeasures', 'tdeeHistory'] as const;

/** Alle eigenen Daten; BLS-Lebensmittel gehören zur App und bleiben */
const ALL_TABLES = [
  'profile',
  'foods',
  'diaryEntries',
  'recipes',
  'mealTemplates',
  'activityLogs',
  'workoutTemplates',
  'weights',
  'bodyMeasures',
  'exclusions',
  'tdeeHistory',
  'ingredientMap',
] as const;

/** Bleibt auch bei „Alles zurücksetzen“: Gerät und Darstellung, nicht deine Angaben */
export const KEPT_ON_FULL_RESET: (keyof Settings)[] = [
  'blsVersion',
  'persistRequested',
  'theme',
  'designHintSeen',
  'geminiKey',
  'geminiModel',
  'geminiModels',
  'geminiCheckedAt',
  'geminiImageModel',
  'geminiImages',
];

/** Löscht alles Eingetragene; Profil, Ziele, Lebensmittel, Rezepte, Vorlagen und Einstellungen bleiben */
export async function resetEntries(): Promise<void> {
  await db.transaction('rw', [...ENTRY_TABLES.map((t) => db[t]), db.settings], async () => {
    for (const t of ENTRY_TABLES) await db[t].clear();
    // der gelernte Verbrauch beruht auf den gelöschten Einträgen
    await setSettings({ acceptedTdee: null, lastConfettiWeek: null });
  });
  emit('diary');
}

/** Wie neu installiert: danach beginnt Happen wieder mit dem Einrichten */
export async function resetAll(): Promise<void> {
  await db.transaction('rw', [...ALL_TABLES.map((t) => db[t]), db.settings], async () => {
    for (const t of ALL_TABLES) {
      if (t === 'foods') {
        await db.foods.where('source').notEqual('bls').delete();
        // eigene Portionen zu BLS-Lebensmitteln
        await db.foods
          .where('source')
          .equals('bls')
          .filter((f) => f.servings.length > 0)
          .modify({ servings: [] });
      } else await db[t].clear();
    }
    const keep = await db.settings.where('key').anyOf(KEPT_ON_FULL_RESET as string[]).toArray();
    await db.settings.clear();
    await db.settings.bulkPut(keep);
  });
  emit('foods');
  emit('diary');
}
