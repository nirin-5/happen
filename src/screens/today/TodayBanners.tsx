// Hinweise oben auf „Heute“ (nur bei Bedarf): BLS-Einrichtung, Backup-Erinnerung, Wochen-Check-in.
import { useBlsStatus } from '../../app/BlsLoader';
import { Banner } from '../../components/ui';
import { Database, Warning } from '../../components/icons';
import type { ISODate } from '../../lib/date';

export function TodayBanners({ date: _date }: { date: ISODate }) {
  const bls = useBlsStatus();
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
    </>
  );
}
