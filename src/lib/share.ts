// Datei über das Teilen-Menü weitergeben (iOS: „In Dateien sichern“), sonst herunterladen.

export type ShareResult = 'shared' | 'downloaded' | 'cancelled';

export function canShareFiles(file: File): boolean {
  const nav = typeof navigator !== 'undefined' ? navigator : undefined;
  return !!nav?.share && !!nav.canShare && nav.canShare({ files: [file] });
}

export async function shareOrDownload(file: File, title: string): Promise<ShareResult> {
  if (canShareFiles(file)) {
    try {
      await navigator.share({ files: [file], title });
      return 'shared';
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return 'cancelled';
      // z. B. fehlende Nutzergeste: auf Download ausweichen
    }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return 'downloaded';
}

export function fmtBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024)).toLocaleString('de-DE')} KB`;
  if (bytes < 1024 ** 3) return `${(bytes / 1024 / 1024).toLocaleString('de-DE', { maximumFractionDigits: 1 })} MB`;
  return `${(bytes / 1024 ** 3).toLocaleString('de-DE', { maximumFractionDigits: 1 })} GB`;
}
