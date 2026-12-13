// Design-Wahl speichern. Zusätzlich zu den Einstellungen liegt sie im localStorage,
// damit die App schon beim Start im richtigen Design erscheint (kein Aufblitzen).
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from './db';
import { setSettings } from './settings';
import { DEFAULT_THEME, isThemeId, type ThemeId } from '../lib/themes';

const KEY = 'happen.theme';

/** Zuletzt gewähltes Design, synchron lesbar für den Start */
export function cachedTheme(): ThemeId {
  try {
    const v = localStorage.getItem(KEY);
    return isThemeId(v) ? v : DEFAULT_THEME;
  } catch {
    return DEFAULT_THEME;
  }
}

export function cacheTheme(id: ThemeId): void {
  try {
    localStorage.setItem(KEY, id);
  } catch {
    // privater Modus o. Ä. – dann eben nur in den Einstellungen
  }
}

export async function saveTheme(id: ThemeId): Promise<void> {
  cacheTheme(id);
  await setSettings({ theme: id, designHintSeen: true });
}

/** Gespeichertes Design; undefined, solange die Datenbank noch nicht gelesen ist */
export function useStoredTheme(): ThemeId | undefined {
  return useLiveQuery(async () => {
    const row = await db.settings.get('theme');
    return isThemeId(row?.value) ? row.value : DEFAULT_THEME;
  }, []);
}

/** Hinweis auf die Design-Auswahl zeigen? undefined, solange noch nicht gelesen */
export function useDesignHintDue(): boolean | undefined {
  return useLiveQuery(async () => (await db.settings.get('designHintSeen'))?.value !== true, []);
}

export async function dismissDesignHint(): Promise<void> {
  await setSettings({ designHintSeen: true });
}
