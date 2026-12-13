// Einträge der „Mehr“-Seite. Neue Bereiche kommen mit den jeweiligen Phasen dazu.
import { Bookmark, Books, Carrot, ChartLine, ChartPieSlice, CloudArrowUp, Fire, ForkKnife, HardDrives, Palette, Pill, Prohibit, Robot, SoccerBall, User, type Icon } from '../components/icons';

export interface MoreItem {
  href: string;
  icon: Icon;
  label: string;
  iconBg?: string;
  iconFg?: string;
}

export const MORE_ITEMS: { title: string; items: MoreItem[] }[] = [
  {
    title: 'Ziele',
    items: [
      { href: '/mehr/profil', icon: User, label: 'Profil & Ziele' },
      { href: '/mehr/makros', icon: ChartPieSlice, label: 'Makros', iconBg: '--meal-dinner', iconFg: '--meal-dinner-icon' },
      { href: '/mehr/mahlzeiten', icon: ForkKnife, label: 'Mahlzeiten-Verteilung', iconBg: '--meal-breakfast', iconFg: '--meal-breakfast-icon' },
      { href: '/mehr/verbrauch', icon: Fire, label: 'Lernender Verbrauch', iconBg: '--accent-soft', iconFg: '--accent-ink' },
      { href: '/mehr/sport', icon: SoccerBall, label: 'Sport-Gutschrift', iconBg: '--sport-circle', iconFg: '--sport' },
      { href: '/mehr/ausschluss', icon: Prohibit, label: 'Ausschlussliste', iconBg: '--meal-snack', iconFg: '--meal-snack-icon' },
      { href: '/mehr/mikros', icon: Pill, label: 'Mikronährstoffe', iconBg: '--meal-lunch', iconFg: '--meal-lunch-icon' },
      { href: '/mehr/trend', icon: ChartLine, label: 'Gewichtstrend', iconBg: '--weight-circle', iconFg: '--weight-icon' },
    ],
  },
  {
    title: 'Daten',
    items: [
      { href: '/mehr/lebensmittel', icon: Carrot, label: 'Eigene Lebensmittel', iconBg: '--meal-lunch', iconFg: '--meal-lunch-icon' },
      { href: '/mehr/vorlagen', icon: Bookmark, label: 'Vorlagen', iconBg: '--meal-breakfast', iconFg: '--meal-breakfast-icon' },
      { href: '/mehr/gemini', icon: Robot, label: 'Gemini (Rezeptideen)', iconBg: '--accent-soft', iconFg: '--accent-ink' },
      { href: '/mehr/backup', icon: CloudArrowUp, label: 'Backup & Import', iconBg: '--weight-circle', iconFg: '--weight-icon' },
      { href: '/mehr/speicher', icon: HardDrives, label: 'Speicherstatus', iconBg: '--fill', iconFg: '--text-2' },
    ],
  },
  {
    title: 'Darstellung',
    items: [{ href: '/mehr/design', icon: Palette, label: 'Design', iconBg: '--accent-soft', iconFg: '--accent-ink' }],
  },
  {
    title: 'Info',
    items: [{ href: '/mehr/quellen', icon: Books, label: 'Quellen', iconBg: '--meal-dinner', iconFg: '--meal-dinner-icon' }],
  },
];
