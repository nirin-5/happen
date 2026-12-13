// Sport-Karte (kompakt). Vollständige Sporterfassung folgt in Phase 3.
import { Card, IconCircle } from '../../components/ui';
import { SoccerBall } from '../../components/icons';
import type { ISODate } from '../../lib/date';
import { fmtInt } from '../../lib/format';

export function SportCard({ credit }: { date: ISODate; credit: number; adaptive: boolean }) {
  return (
    <Card className="mini-card">
      <IconCircle icon={SoccerBall} circleVar="--sport-circle" iconVar="--sport" />
      <div className="mini-card__main">
        <span className="mini-card__title">Sport</span>
        <span className="mini-card__sub">{credit > 0 ? `+${fmtInt(credit)} kcal Gutschrift` : 'Noch kein Training eingetragen'}</span>
      </div>
    </Card>
  );
}
