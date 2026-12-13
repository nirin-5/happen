// Hinweise oben auf „Heute“ (nur bei Bedarf): BLS-Einrichtung, Backup-Erinnerung, Wochen-Check-in.
import { Link } from 'wouter';
import { useBlsStatus } from '../../app/BlsLoader';
import { Banner } from '../../components/ui';
import { CloudArrowUp, Database, Warning } from '../../components/icons';
import { snoozeBackupReminder, useBackupReminder, daysSince } from '../../db/backup';
import type { ISODate } from '../../lib/date';
import { fmtInt } from '../../lib/format';

export function TodayBanners({ date: _date }: { date: ISODate }) {
  const bls = useBlsStatus();
  const backup = useBackupReminder();
  return (
    <>
      {bls.state === 'loading' && (
        <Banner tone="info" icon={Database}>
          Lebensmitteldatenbank wird eingerichtet … {Math.round(bls.progress * 100)} %
        </Banner>
      )}
      {bls.state === 'error' && (
        <Banner tone="danger" icon={Warning}>
          Die Lebensmitteldatenbank konnte nicht eingerichtet werden. Starte die App neu, um es noch einmal zu versuchen.
        </Banner>
      )}
      {backup?.due && (
        <Banner tone="warning" icon={CloudArrowUp} onDismiss={() => snoozeBackupReminder()}>
          <strong className="banner__title">Zeit für eine Sicherung</strong>
          <span className="banner__text">
            {backup.lastBackupAt == null
              ? 'Du hast deine Daten noch nie gesichert.'
              : `Die letzte Sicherung ist ${fmtInt(daysSince(backup.lastBackupAt))} Tage alt.`}
          </span>
          <Link href="/mehr/backup" className="banner__link">
            Jetzt sichern
          </Link>
        </Banner>
      )}
    </>
  );
}
