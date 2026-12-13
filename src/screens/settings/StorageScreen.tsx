// Speicherstatus (2.7 D2): ist der Speicher dauerhaft geschützt, wie viel ist belegt.
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'wouter';
import { Page } from '../../components/Page';
import { Button, Card, IconCircle } from '../../components/ui';
import { HardDrives, ShieldCheck, Warning } from '../../components/icons';
import { getStorageStatus, requestPersist, type StorageStatus } from '../../db/storage';
import { useBackupReminder, useDataCounts } from '../../db/backup';
import { fmtBytes } from '../../lib/share';
import { fmtCount, fmtInt } from '../../lib/format';
import { lastBackupText } from './BackupScreen';
import { useUi } from '../../app/UiContext';

export function StorageScreen() {
  const [status, setStatus] = useState<StorageStatus | null>(null);
  const counts = useDataCounts();
  const reminder = useBackupReminder();
  const { toast } = useUi();
  const refresh = useCallback(() => getStorageStatus().then(setStatus), []);
  useEffect(() => {
    refresh();
  }, [refresh]);

  const ask = async () => {
    const ok = await requestPersist();
    await refresh();
    toast(ok ? 'Speicher ist jetzt geschützt' : 'Der Browser hat den Schutz nicht gewährt');
  };

  const persisted = status?.persisted === true;

  return (
    <Page title="Speicherstatus" back="/mehr">
      <div className="stack">
        {status && (
          <Card className="stack">
            <div className="status-head">
              {persisted ? (
                <IconCircle icon={ShieldCheck} circleVar="--fill" iconVar="--success" />
              ) : (
                <IconCircle icon={Warning} circleVar="--warning-soft" iconVar="--warning" />
              )}
              <div className="status-head__text">
                <span className="status-head__title">
                  {!status.supported ? 'Status unbekannt' : persisted ? 'Dauerhaft gespeichert' : 'Nicht dauerhaft geschützt'}
                </span>
                <span className="muted secondary">
                  {persisted
                    ? 'Der Browser löscht deine Daten nicht von sich aus.'
                    : 'Bei Speichermangel oder längerer Nichtnutzung darf der Browser die Daten löschen.'}
                </span>
              </div>
            </div>
            {status.supported && !persisted && (
              <Button variant="secondary" block onClick={ask}>
                Schutz anfordern
              </Button>
            )}
            {!status.standalone && (
              <p className="muted small">
                Tipp: Installiere Happen über Teilen → „Zum Home-Bildschirm“. Als installierte App ist das Risiko, dass iOS die
                Daten löscht, deutlich geringer.
              </p>
            )}
          </Card>
        )}

        <Card className="stack">
          <div className="status-head">
            <IconCircle icon={HardDrives} circleVar="--fill" iconVar="--text-2" />
            <div className="status-head__text">
              <span className="status-head__title">Auf diesem Gerät</span>
              {status?.usage != null && <span className="muted secondary num">{fmtBytes(status.usage)} belegt</span>}
            </div>
          </div>
          {counts && (
            <dl className="kv">
              <div>
                <dt>Einträge</dt>
                <dd className="num">
                  {fmtInt(counts.entries)} an {fmtCount(counts.days, 'Tag', 'Tagen')}
                </dd>
              </div>
              <div>
                <dt>Eigene Lebensmittel</dt>
                <dd className="num">{fmtInt(counts.foods)}</dd>
              </div>
              <div>
                <dt>Gewichtswerte</dt>
                <dd className="num">{fmtInt(counts.weights)}</dd>
              </div>
            </dl>
          )}
        </Card>

        <p className="muted secondary">
          Der beste Schutz bleibt eine regelmäßige Sicherung. {reminder ? `${lastBackupText(reminder.lastBackupAt)}.` : ''}{' '}
          <Link href="/mehr/backup" className="link">
            Zu Backup & Import
          </Link>
        </p>
      </div>
    </Page>
  );
}
