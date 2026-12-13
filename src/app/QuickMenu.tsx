// Schnellmenü hinter dem „+“ in der Tab-Leiste (9.6): Lebensmittel · Scannen · Quick-Add · Sport · Gewicht · Wochenplan.
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { useLocation } from 'wouter';
import { BottomSheet } from '../components/BottomSheet';
import { Segmented } from '../components/ui';
import { Barcode, CalendarDots, Lightning, MagnifyingGlass, Scales, SoccerBall, type Icon } from '../components/icons';
import { useUi } from './UiContext';
import { FEATURES } from './features';
import { useSettings } from '../db/settings';
import { minutesOfDay, todayISO } from '../lib/date';
import { MEAL_OPTIONS, mealForTime, type MealId } from '../lib/meals';



export function QuickMenu() {
  const { quickMenuOpen, setQuickMenuOpen } = useUi();
  const settings = useSettings();
  const [location, navigate] = useLocation();
  const [meal, setMeal] = useState<MealId>('breakfast');

  const dateMatch = location.match(/^\/tag\/(\d{4}-\d{2}-\d{2})/);
  const date = dateMatch ? dateMatch[1] : todayISO();

  // bei jedem Seitenwechsel (auch „Zurück“) schließen
  const lastLocation = useRef(location);
  useEffect(() => {
    if (lastLocation.current === location) return;
    lastLocation.current = location;
    setQuickMenuOpen(false);
  }, [location, setQuickMenuOpen]);

  useEffect(() => {
    if (quickMenuOpen) setMeal(mealForTime(minutesOfDay(), settings.mealTimes));
  }, [quickMenuOpen, settings.mealTimes]);

  const go = (path: string) => {
    setQuickMenuOpen(false);
    navigate(path);
  };

  const items: { key: string; label: string; icon: Icon; bg: string; fg: string; onClick: () => void; show: boolean }[] = [
    { key: 'food', label: 'Lebensmittel', icon: MagnifyingGlass, bg: '--accent-soft', fg: '--accent-ink', onClick: () => go(`/hinzufuegen/${date}/${meal}`), show: true },
    { key: 'scan', label: 'Scannen', icon: Barcode, bg: '--meal-dinner', fg: '--meal-dinner-icon', onClick: () => go(`/scannen/${date}/${meal}`), show: FEATURES.scan },
    { key: 'quick', label: 'Quick-Add', icon: Lightning, bg: '--meal-breakfast', fg: '--meal-breakfast-icon', onClick: () => go(`/schnell/${date}/${meal}`), show: FEATURES.quickAdd },
    { key: 'sport', label: 'Sport', icon: SoccerBall, bg: '--sport-circle', fg: '--sport', onClick: () => go(`/sport/${date}`), show: FEATURES.sport },
    { key: 'weight', label: 'Gewicht', icon: Scales, bg: '--weight-circle', fg: '--weight-icon', onClick: () => go(`/gewicht/${date}`), show: true },
    { key: 'plan', label: 'Wochenplan', icon: CalendarDots, bg: '--meal-lunch', fg: '--meal-lunch-icon', onClick: () => go('/wochenplan'), show: FEATURES.gemini },
  ];

  return (
    <BottomSheet open={quickMenuOpen} onClose={() => setQuickMenuOpen(false)} title="Eintragen">
      <div className="stack">
        <Segmented label="Mahlzeit" value={meal} onChange={setMeal} options={MEAL_OPTIONS} />
        <div className="quick-grid">
          {items
            .filter((i) => i.show)
            .map((i) => {
              const I = i.icon;
              return (
                <button
                  key={i.key}
                  type="button"
                  className="quick-item"
                  onClick={i.onClick}
                  style={{ '--qi-bg': `var(${i.bg})`, '--qi-fg': `var(${i.fg})` } as CSSProperties}
                >
                  <span className="quick-item__icon">
                    <I size={26} weight="fill" />
                  </span>
                  <span className="quick-item__label">{i.label}</span>
                </button>
              );
            })}
        </div>
      </div>
    </BottomSheet>
  );
}
