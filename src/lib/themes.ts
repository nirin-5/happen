// Die wählbaren Designs (Mehr → Design). Farben und Formen stehen in styles/themes.css.
export type ThemeId = 'klassisch' | 'emaille' | 'kuerbis' | 'aubergine';

export interface ThemeDef {
  id: ThemeId;
  name: string;
  description: string;
}

export const THEMES: ThemeDef[] = [
  { id: 'kuerbis', name: 'Kürbis', description: 'Kräftig und warm: Die Tagesübersicht steht auf Kürbisorange, die Zahlen groß und schmal wie auf Marktschildern.' },
  { id: 'emaille', name: 'Emaille', description: 'Wie gesprenkeltes Emaille-Geschirr: weiße Flächen mit dunklem Rand, Knöpfe mit fester Kante.' },
  { id: 'aubergine', name: 'Aubergine', description: 'Ruhige Pflaumentöne und weiche Rundungen, das Orange leuchtet darauf.' },
  { id: 'klassisch', name: 'Klassisch', description: 'Das bisherige Design: helle Karten, Orange als Akzent.' },
];

export const DEFAULT_THEME: ThemeId = 'kuerbis';

export function isThemeId(v: unknown): v is ThemeId {
  return THEMES.some((t) => t.id === v);
}

export function themeName(id: ThemeId): string {
  return THEMES.find((t) => t.id === id)?.name ?? id;
}
