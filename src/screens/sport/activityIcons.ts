import { Barbell, Lightning, Bicycle, PersonSimpleHike, PersonSimpleRun, PersonSimpleSwim, PersonSimpleTaiChi, PersonSimpleWalk, Rows, SoccerBall, TennisBall, Timer, type Icon } from '../../components/icons';

export const ACTIVITY_ICONS: Record<string, Icon> = {
  fussball: SoccerBall,
  radfahren: Bicycle,
  laufen: PersonSimpleRun,
  gehen: PersonSimpleWalk,
  krafttraining: Barbell,
  zirkeltraining: Timer,
  schwimmen: PersonSimpleSwim,
  wandern: PersonSimpleHike,
  tennis: TennisBall,
  yoga: PersonSimpleTaiChi,
  rudern: Rows,
  eigenes: Lightning,
};
