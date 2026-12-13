// Sport-Karte auf „Heute“ (9.6): Trainings des Tages und Gutschrift, „+“ zum Eintragen.
import { Link, useLocation } from 'wouter';
import { Card, IconCircle } from '../../components/ui';
import { Plus, SoccerBall } from '../../components/icons';
import { useActivities } from '../../db/sport';
import { CUSTOM_ACTIVITY, INTENSITY_LABEL, activityName } from '../../data/activities';
import { ACTIVITY_ICONS } from '../sport/activityIcons';
import type { ISODate } from '../../lib/date';
import { fmtInt } from '../../lib/format';

export function SportCard({ date, credit, adaptive }: { date: ISODate; credit: number; adaptive: boolean }) {
  const [, navigate] = useLocation();
  const logs = useActivities(date);
  const has = !!logs && logs.length > 0;
  const sub = has
    ? credit > 0
      ? `+${fmtInt(credit)} kcal aufs Tagesziel`
      : adaptive
        ? 'unter deinem Durchschnitt, keine Gutschrift'
        : 'keine Gutschrift'
    : 'Noch kein Training eingetragen';
  return (
    <Card className="mini-card sport-card">
      <IconCircle icon={SoccerBall} circleVar="--sport-circle" iconVar="--sport" />
      <div className="mini-card__main">
        <span className="mini-card__title">Sport</span>
        <span className={`mini-card__sub num ${credit > 0 ? 'sport-credit' : ''}`}>{sub}</span>
      </div>
      <button type="button" className="icon-btn icon-btn--accent" aria-label="Sport eintragen" onClick={() => navigate(`/sport/${date}`)}>
        <Plus size={26} weight="bold" />
      </button>
      {has && (
        <ul className="sport-list">
          {logs.map((l) => {
            const I = ACTIVITY_ICONS[l.activityId] ?? SoccerBall;
            return (
              <li key={l.id}>
                <Link href={`/sport/${date}/${l.id}`} className="sport-row">
                  <I size={20} className="sport-row__icon" aria-hidden />
                  <span className="sport-row__text">
                    <span className="sport-row__name">{activityName(l)}</span>
                    <span className="sport-row__sub num">
                      {fmtInt(l.minutes)} min · {l.activityId === CUSTOM_ACTIVITY ? 'eigene Angabe' : INTENSITY_LABEL[l.level]}
                    </span>
                  </span>
                  <span className="sport-row__kcal num">
                    {fmtInt(l.kcalGross)}
                    <span className="visually-hidden"> Kilokalorien</span>
                    <span className="sport-row__unit" aria-hidden>
                      kcal
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
