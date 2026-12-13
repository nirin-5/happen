import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from './db';
import { cachedTheme, saveTheme } from './theme';
import { getSettings } from './settings';
import { DEFAULT_THEME, THEMES, isThemeId } from '../lib/themes';

// Test-Umgebung ist Node: kleiner Ersatz für localStorage
function memoryStorage() {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, String(v)),
    removeItem: (k: string) => void m.delete(k),
    clear: () => m.clear(),
  };
}

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
  vi.stubGlobal('localStorage', memoryStorage());
});

describe('Design-Wahl', () => {
  it('kennt vier Designs, darunter das bisherige', () => {
    expect(THEMES.map((t) => t.id).sort()).toEqual(['aubergine', 'emaille', 'klassisch', 'kuerbis']);
    expect(isThemeId('klassisch')).toBe(true);
    expect(isThemeId('neon')).toBe(false);
  });

  it('fällt ohne gespeicherte Wahl auf das Standard-Design zurück', () => {
    localStorage.setItem('happen.theme', 'gibt-es-nicht');
    expect(cachedTheme()).toBe(DEFAULT_THEME);
  });

  it('speichert die Wahl in den Einstellungen und für den nächsten Start', async () => {
    await saveTheme('emaille');
    expect(cachedTheme()).toBe('emaille');
    const s = await getSettings();
    expect(s.theme).toBe('emaille');
    expect(s.designHintSeen).toBe(true);
  });
});
