// Kalorienring (9.6): grün bis zum Ziel, darüber komplett Beere. Füllt sich federnd,
// die Zahl in der Mitte zählt mit. Daneben Gegessen und Sport; das Ziel steckt im Ring (Bildschirmleser-Text).
import { useEffect } from 'react';
import { animate, motion, useMotionValue, useReducedMotion, useTransform } from 'motion/react';
import { AnimatedNumber } from './AnimatedNumber';
import { fmtInt } from '../lib/format';

export interface CalorieRingProps {
  /** Tagesziel inkl. Sportgutschrift */
  goal: number;
  eaten: number;
  /** Sportgutschrift (bereits im Ziel enthalten), nur zur Anzeige */
  sportCredit?: number;
  size?: number;
  stroke?: number;
}

export function CalorieRing({ goal, eaten, sportCredit = 0, size = 144, stroke = 14 }: CalorieRingProps) {
  const reduce = useReducedMotion();
  const over = goal > 0 && eaten > goal;
  const remaining = Math.round(goal - eaten);
  const progressTarget = goal > 0 ? Math.min(eaten / goal, 1) : 0;

  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const progress = useMotionValue(0);
  const dashOffset = useTransform(progress, (p) => c * (1 - Math.max(0, Math.min(1, p))));

  useEffect(() => {
    if (reduce) {
      progress.set(over ? 1 : progressTarget);
      return;
    }
    const controls = animate(progress, over ? 1 : progressTarget, {
      type: 'spring',
      duration: 0.6,
      bounce: 0.25,
    });
    return () => controls.stop();
  }, [progressTarget, over, reduce, progress]);

  const label = over
    ? `Kalorien: ${fmtInt(-remaining)} über dem Ziel von ${fmtInt(goal)}`
    : `Kalorien: ${fmtInt(remaining)} übrig von ${fmtInt(goal)}`;

  return (
    <div className={`ring ${over ? 'ring--over' : ''}`}>
      <div className="ring__graphic" role="img" aria-label={label} style={{ width: size, height: size }}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden>
          <circle className="ring__track" cx={size / 2} cy={size / 2} r={r} strokeWidth={stroke} fill="none" />
          <motion.circle
            className="ring__bar"
            cx={size / 2}
            cy={size / 2}
            r={r}
            strokeWidth={stroke}
            fill="none"
            strokeLinecap="round"
            strokeDasharray={`${c} ${c}`}
            style={{ strokeDashoffset: dashOffset }}
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        </svg>
        <div className="ring__center" aria-hidden>
          <span className="ring__value">
            {over && '+'}
            <AnimatedNumber value={Math.abs(remaining)} />
          </span>
          <span className="ring__unit">{over ? 'über Ziel' : 'kcal übrig'}</span>
        </div>
      </div>
      <dl className="ring__stats">
        <div className="ring__stat">
          <dt>Gegessen</dt>
          <dd className="num">
            <AnimatedNumber value={eaten} />
            <span className="ring__stat-unit"> kcal</span>
          </dd>
        </div>
        <div className="ring__stat">
          <dt>Sport</dt>
          <dd className="num ring__sport">
            {sportCredit > 0 ? `+${fmtInt(sportCredit)}` : '0'}
            <span className="ring__stat-unit"> kcal</span>
          </dd>
        </div>
      </dl>
      {over && <p className="ring__hint">Kein Problem, morgen geht’s normal weiter.</p>}
    </div>
  );
}
