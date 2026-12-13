// Design auf die Seite anwenden: data-theme am <html> und passende Farbe der Statusleiste.
import { useEffect } from 'react';
import { cacheTheme, useStoredTheme } from '../db/theme';
import type { ThemeId } from '../lib/themes';

function syncThemeColor() {
  const bg = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
  if (!bg) return;
  const metas = document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]');
  metas.forEach((m, i) => {
    if (i === 0) {
      m.removeAttribute('media');
      m.content = bg;
    } else m.remove();
  });
}

export function applyTheme(id: ThemeId): void {
  if (document.documentElement.dataset.theme !== id) document.documentElement.dataset.theme = id;
  syncThemeColor();
}

/** Hält <html data-theme> mit den Einstellungen in Einklang (z. B. nach einem Backup-Import). */
export function useThemeSync(): void {
  const theme = useStoredTheme();
  useEffect(() => {
    if (!theme) return;
    applyTheme(theme);
    cacheTheme(theme);
  }, [theme]);
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener('change', syncThemeColor);
    return () => mq.removeEventListener('change', syncThemeColor);
  }, []);
}
