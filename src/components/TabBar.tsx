// Tab-Leiste unten (9.6): Heute · Rezepte · Fortschritt · Mehr · [+].
// Das „+“ ist gleich groß wie die anderen Tabs und hebt sich nur durch die Koralle-Fläche ab.
import { Link, useLocation } from 'wouter';
import { BookOpenText, ChartLine, DotsThree, House, Plus, type Icon } from './icons';

const TABS: { href: string; label: string; icon: Icon; match: (p: string) => boolean }[] = [
  { href: '/', label: 'Heute', icon: House, match: (p) => p === '/' || p.startsWith('/tag/') },
  { href: '/rezepte', label: 'Rezepte', icon: BookOpenText, match: (p) => p.startsWith('/rezepte') },
  { href: '/fortschritt', label: 'Fortschritt', icon: ChartLine, match: (p) => p.startsWith('/fortschritt') },
  { href: '/mehr', label: 'Mehr', icon: DotsThree, match: (p) => p.startsWith('/mehr') },
];

export function TabBar({ onPlus, plusOpen }: { onPlus: () => void; plusOpen: boolean }) {
  const [location] = useLocation();
  return (
    <nav className="tabbar" aria-label="Hauptnavigation">
      <ul className="tabbar__list">
        {TABS.map((t) => {
          const active = t.match(location);
          const I = t.icon;
          return (
            <li key={t.href}>
              <Link href={t.href} className={`tab ${active ? 'tab--active' : ''}`} aria-current={active ? 'page' : undefined}>
                <I size={26} weight={active ? 'fill' : 'regular'} aria-hidden />
                <span className="tab__label">{t.label}</span>
              </Link>
            </li>
          );
        })}
        <li>
          <button
            type="button"
            className="tab tab--plus"
            onClick={onPlus}
            aria-haspopup="dialog"
            aria-expanded={plusOpen}
            aria-label="Eintragen: Schnellmenü öffnen"
          >
            <span className="tab__plus-bg" aria-hidden>
              <Plus size={24} weight="bold" />
              <span className="tab__label">Eintragen</span>
            </span>
          </button>
        </li>
      </ul>
    </nav>
  );
}
