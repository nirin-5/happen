// Hinweise oben auf „Heute“ (nur bei Bedarf): BLS-Einrichtung, Backup-Erinnerung, Wochen-Check-in.
import { useState } from 'react';
import { Link } from 'wouter';
import { useBlsStatus } from '../../app/BlsLoader';
import { Banner } from '../../components/ui';
import { CloudArrowUp, Database, Fire, Palette, Warning } from '../../components/icons';
import { dismissDesignHint, useDesignHintDue } from '../../db/theme';
import { snoozeBackupReminder, useBackupReminder, daysSince } from '../../db/backup';
import { useCheckIn } from '../../db/adaptive';
import { todayISO, type ISODate } from '../../lib/date';
import { fmtInt } from '../../lib/format';
import { CheckInSheet } from '../checkin/CheckInSheet';

export function TodayBanners({ date }: { date: ISODate }) {
  const bls = useBlsStatus();
  const backup = useBackupReminder();
  const today = todayISO();
  const checkIn = useCheckIn(today);
  const [checkInOpen, setCheckInOpen] = useState(false);
  const designHint = useDesignHintDue();
  return (
    <>
      {designHint && date === today && (
        <Banner tone="accent" icon={Palette} onDismiss={() => dismissDesignHint()}>
          <strong className="banner__title">Happen hat neue Designs</strong>
          <span className="banner__text">Unter Mehr → Design wählst du zwischen Kürbis, Emaille, Aubergine und dem bisherigen Design.</span>
          <Link href="/mehr/design" className="banner__link" onClick={() => dismissDesignHint()}>
            Designs ansehen
          </Link>
        </Banner>
      )}
      {checkIn && (checkIn.due || checkInOpen) && (
        <>
          {date === today && checkIn.due && (
            <Banner tone="accent" icon={Fire}>
              <strong className="banner__title">Dein Wochen-Check-in ist da</strong>
              <span className="banner__text">Sieh dir an, was deine Einträge über deinen Verbrauch verraten.</span>
              <button type="button" className="banner__link" onClick={() => setCheckInOpen(true)}>
                Ansehen
              </button>
            </Banner>
          )}
          <CheckInSheet checkIn={checkIn} open={checkInOpen} onClose={() => setCheckInOpen(false)} />
        </>
      )}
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
