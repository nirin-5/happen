// Backup & Import (2.7 D3): JSON-Sicherung über das Teilen-Menü, Wiederherstellen aus einer Datei.
import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'wouter';
import { Page } from '../../components/Page';
import { BottomSheet } from '../../components/BottomSheet';
import { Banner, Button, Card, IconCircle } from '../../components/ui';
import { CloudArrowUp, ShareNetwork, UploadSimple, Warning } from '../../components/icons';
import {
  BackupError,
  backupFileName,
  createBackup,
  daysSince,
  markBackupDone,
  parseBackup,
  restoreBackup,
  summarizeBackup,
  useBackupReminder,
  useDataCounts,
  type BackupFile,
  type BackupSummary,
} from '../../db/backup';
import { shareOrDownload } from '../../lib/share';
import { fmtDate, toISODate } from '../../lib/date';
import { fmtCount, fmtInt } from '../../lib/format';
import { useUi } from '../../app/UiContext';

export function lastBackupText(ts: number | null, now = Date.now()): string {
  if (ts == null) return 'Noch keine Sicherung';
  const d = daysSince(ts, now);
  const when = d <= 0 ? 'heute' : d === 1 ? 'gestern' : `vor ${fmtInt(d)} Tagen`;
  return `Letzte Sicherung ${when} (${fmtDate(toISODate(new Date(ts)))})`;
}

export function countsText(c: { entries: number; days: number; foods: number; weights: number }): string {
  const parts = [`${fmtCount(c.entries, 'Eintrag', 'Einträge')} an ${fmtCount(c.days, 'Tag', 'Tagen')}`];
  if (c.foods) parts.push(`${fmtInt(c.foods)} eigene Lebensmittel`);
  if (c.weights) parts.push(`${fmtInt(c.weights)} Gewichtswerte`);
  return parts.join(' · ');
}

const makeFile = async () =>
  new File([JSON.stringify(await createBackup(__APP_VERSION__))], backupFileName(), { type: 'application/json' });

export function BackupScreen() {
  const reminder = useBackupReminder();
  const counts = useDataCounts();
  const { toast } = useUi();
  const [, navigate] = useLocation();
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<{ backup: BackupFile; summary: BackupSummary; name: string } | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Datei vorab erstellen: iOS erlaubt das Teilen nur unmittelbar nach dem Tippen
  useEffect(() => {
    if (!counts) return;
    let alive = true;
    makeFile().then((f) => alive && setFile(f));
    return () => {
      alive = false;
    };
  }, [counts]);

  const share = async () => {
    setError(null);
    const result = await shareOrDownload(file ?? (await makeFile()), 'Happen-Sicherung');
    if (result === 'cancelled') return;
    await markBackupDone();
    toast(result === 'shared' ? 'Sicherung erstellt' : 'Sicherung heruntergeladen');
  };

  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    setError(null);
    try {
      const backup = parseBackup(await f.text());
      setPending({ backup, summary: summarizeBackup(backup), name: f.name });
    } catch (err) {
      setError(err instanceof BackupError ? err.message : 'Die Datei konnte nicht gelesen werden.');
    }
  };

  const restore = async () => {
    if (!pending) return;
    setBusy(true);
    try {
      await restoreBackup(pending.backup);
      setPending(null);
      toast('Sicherung wiederhergestellt');
      navigate('/');
    } catch {
      setError('Die Wiederherstellung ist fehlgeschlagen. Deine bisherigen Daten sind unverändert.');
      setPending(null);
    } finally {
      setBusy(false);
    }
  };

  const s = pending?.summary;

  return (
    <Page title="Backup & Import" back="/mehr">
      <div className="stack">
        {error && (
          <Banner tone="danger" icon={Warning} onDismiss={() => setError(null)}>
            {error}
          </Banner>
        )}

        <Card className="stack">
          <div className="status-head">
            <IconCircle icon={CloudArrowUp} circleVar="--weight-circle" iconVar="--weight-icon" />
            <div className="status-head__text">
              <span className="status-head__title">{reminder ? lastBackupText(reminder.lastBackupAt) : ' '}</span>
              {counts && <span className="muted secondary num">{countsText(counts)}</span>}
            </div>
          </div>
          <Button block icon={ShareNetwork} onClick={share}>
            Sicherung teilen
          </Button>
          <p className="muted small">
            Wähle im Teilen-Menü „In Dateien sichern“, zum Beispiel in iCloud Drive. Die Datei enthält alle Einträge, eigenen
            Lebensmittel, dein Profil und deine Einstellungen. Ein Gemini-Schlüssel ist nicht enthalten.
          </p>
        </Card>

        <h2 className="section-title">Wiederherstellen</h2>
        <Card className="stack">
          <p className="secondary">
            Lädt eine Happen-Sicherung und ersetzt damit alle Daten auf diesem Gerät, zum Beispiel nach einem Gerätewechsel.
          </p>
          <Button variant="secondary" block icon={UploadSimple} onClick={() => inputRef.current?.click()}>
            Sicherung importieren
          </Button>
          <input
            ref={inputRef}
            type="file"
            accept="application/json,.json"
            className="visually-hidden"
            tabIndex={-1}
            aria-hidden
            onChange={onFile}
          />
        </Card>
      </div>

      <BottomSheet
        open={!!pending}
        onClose={() => !busy && setPending(null)}
        title="Sicherung wiederherstellen?"
        footer={
          <div className="btn-row">
            <Button variant="secondary" onClick={() => setPending(null)} disabled={busy}>
              Abbrechen
            </Button>
            <Button onClick={restore} disabled={busy}>
              {busy ? 'Wird geladen …' : 'Wiederherstellen'}
            </Button>
          </div>
        }
      >
        {s && (
          <div className="stack">
            <dl className="kv">
              <div>
                <dt>Datei</dt>
                <dd className="kv__break">{pending?.name}</dd>
              </div>
              {s.exportedAt && (
                <div>
                  <dt>Erstellt am</dt>
                  <dd className="num">{fmtDate(toISODate(s.exportedAt))}</dd>
                </div>
              )}
              <div>
                <dt>Einträge</dt>
                <dd className="num">
                  {fmtInt(s.entries)} an {fmtCount(s.days, 'Tag', 'Tagen')}
                </dd>
              </div>
              <div>
                <dt>Eigene Lebensmittel</dt>
                <dd className="num">{fmtInt(s.foods)}</dd>
              </div>
              <div>
                <dt>Gewichtswerte</dt>
                <dd className="num">{fmtInt(s.weights)}</dd>
              </div>
            </dl>
            <Banner tone="warning" icon={Warning}>
              Alle Daten auf diesem Gerät werden durch die Sicherung ersetzt. Teile vorher eine aktuelle Sicherung, wenn du sie
              behalten willst.
            </Banner>
          </div>
        )}
      </BottomSheet>
    </Page>
  );
}
