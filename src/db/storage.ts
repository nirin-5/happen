// Speicherschutz: navigator.storage.persist() und Speicherstatus.
// Ohne dauerhaften Speicher darf der Browser die Daten bei Platzmangel oder längerer Nichtnutzung löschen.
import { getSettings, setSetting } from './settings';

export interface StorageStatus {
  supported: boolean;
  persisted: boolean | null;
  usage: number | null;
  quota: number | null;
  /** als App vom Home-Bildschirm gestartet */
  standalone: boolean;
}

function isStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = navigator as Navigator & { standalone?: boolean };
  return nav.standalone === true || window.matchMedia?.('(display-mode: standalone)').matches === true;
}

export async function getStorageStatus(): Promise<StorageStatus> {
  const s = typeof navigator !== 'undefined' ? navigator.storage : undefined;
  const standalone = isStandalone();
  if (!s?.persisted) return { supported: false, persisted: null, usage: null, quota: null, standalone };
  const [persisted, est] = await Promise.all([s.persisted().catch(() => null), s.estimate?.().catch(() => undefined)]);
  return { supported: true, persisted, usage: est?.usage ?? null, quota: est?.quota ?? null, standalone };
}

/** Fragt dauerhaften Speicher an. Liefert den neuen Status (true = geschützt). */
export async function requestPersist(): Promise<boolean | null> {
  const s = typeof navigator !== 'undefined' ? navigator.storage : undefined;
  if (!s?.persist) return null;
  try {
    if (await s.persisted()) return true;
    return await s.persist();
  } catch {
    return null;
  }
}

/** Beim ersten Start einmal anfragen (2.7 D2). */
export async function requestPersistOnce(): Promise<void> {
  const settings = await getSettings();
  if (settings.persistRequested) return;
  await requestPersist();
  await setSetting('persistRequested', true);
}
