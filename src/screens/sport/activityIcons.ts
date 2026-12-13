import { Barbell, Bicycle, PersonSimpleRun, PersonSimpleSwim, PersonSimpleWalk, SoccerBall, Timer, type Icon } from '../../components/icons';

export const ACTIVITY_ICONS: Record<string, Icon> = {
  fussball: SoccerBall,
  radfahren: Bicycle,
  laufen: PersonSimpleRun,
  gehen: PersonSimpleWalk,
  krafttraining: Barbell,
  zirkeltraining: Timer,
  schwimmen: PersonSimpleSwim,
};
