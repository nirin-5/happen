// Einträge der „Mehr“-Seite. Neue Bereiche kommen mit den jeweiligen Phasen dazu.
import { Carrot, User, type Icon } from '../components/icons';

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
    items: [{ href: '/mehr/profil', icon: User, label: 'Profil & Ziele' }],
  },
  {
    title: 'Daten',
    items: [
      { href: '/mehr/lebensmittel', icon: Carrot, label: 'Eigene Lebensmittel', iconBg: '--meal-lunch', iconFg: '--meal-lunch-icon' },
    ],
  },
];
