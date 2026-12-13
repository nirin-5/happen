// Kleine Konfetti-Animation (9.7): sparsam, nur ohne „Bewegung reduzieren“; Farben aus den Tokens.
import { useMemo } from 'react';
import { motion, useReducedMotion } from 'motion/react';

const COLORS = ['--accent', '--ring-ok', '--macro-fat', '--macro-protein', '--macro-carbs', '--meal-snack'];

export function Confetti({ pieces = 28 }: { pieces?: number }) {
  const reduce = useReducedMotion();
  const list = useMemo(
    () =>
      Array.from({ length: pieces }, (_, i) => ({
        id: i,
        left: 10 + Math.random() * 80,
        dx: (Math.random() - 0.5) * 120,
        fall: 160 + Math.random() * 140,
        rotate: (Math.random() - 0.5) * 720,
        delay: Math.random() * 0.25,
        duration: 1.3 + Math.random() * 0.8,
        color: COLORS[i % COLORS.length],
        wide: i % 3 === 0,
      })),
    [pieces],
  );
  if (reduce) return null;
  return (
    <div className="confetti" aria-hidden>
      {list.map((p) => (
        <motion.span
          key={p.id}
          className={`confetti__piece${p.wide ? ' confetti__piece--wide' : ''}`}
          style={{ left: `${p.left}%`, background: `var(${p.color})` }}
          initial={{ y: -12, x: 0, rotate: 0, opacity: 1 }}
          animate={{ y: p.fall, x: p.dx, rotate: p.rotate, opacity: [1, 1, 0] }}
          transition={{
            duration: p.duration,
            delay: p.delay,
            ease: [0.2, 0.6, 0.4, 1],
            opacity: { duration: p.duration, delay: p.delay, times: [0, 0.75, 1] },
          }}
        />
      ))}
    </div>
  );
}
