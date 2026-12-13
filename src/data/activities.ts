// Aktivitätskatalog nach dem 2024 Adult Compendium of Physical Activities (Herrmann et al. 2024, pacompendium.com).
// Je Intensität ein echter Compendium-Code mit unverändertem MET-Wert (Nutzungsbedingungen: nicht ändern, nicht mitteln).
import type { Intensity } from '../db/types';

export interface ActivityLevel {
  code: string;
  met: number;
  /** kurze deutsche Beschreibung */
  label: string;
  /** Originalbezeichnung im Compendium */
  compendium: string;
}

export interface ActivityDef {
  id: string;
  /** mit weichen Trennstellen (\u00ad) für schmale Kacheln */
  name: string;
  levels: Record<Intensity, ActivityLevel>;
}

export const INTENSITIES: { value: Intensity; label: string }[] = [
  { value: 'light', label: 'Leicht' },
  { value: 'medium', label: 'Mittel' },
  { value: 'high', label: 'Hoch' },
];

export const INTENSITY_LABEL: Record<Intensity, string> = { light: 'leicht', medium: 'mittel', high: 'hoch' };

export const ACTIVITIES: ActivityDef[] = [
  {
    id: 'fussball',
    name: 'Fußball',
    levels: {
      light: { code: '15615', met: 3.5, label: 'Walking Football', compendium: 'Walking football/soccer' },
      medium: { code: '15610', met: 7.0, label: 'locker, Freizeit', compendium: 'Soccer, casual, general' },
      high: { code: '15605', met: 9.5, label: 'Wettkampf', compendium: 'Soccer, competitive' },
    },
  },
  {
    id: 'radfahren',
    name: 'Radfahren',
    levels: {
      light: { code: '01015', met: 4.3, label: 'gemütliches Tempo', compendium: 'Bicycling, self-selected easy pace' },
      medium: { code: '01016', met: 7.0, label: 'zügiges Tempo', compendium: 'Bicycling, self-selected moderate pace' },
      high: { code: '01017', met: 9.0, label: 'schnelles, anstrengendes Tempo', compendium: 'Bicycling, self-selected vigorous pace' },
    },
  },
  {
    id: 'laufen',
    name: 'Laufen',
    levels: {
      light: { code: '12028', met: 6.5, label: 'ca. 6,5 km/h', compendium: 'Running, 4 to 4.2 mph (13 min/mile)' },
      medium: { code: '12050', met: 9.3, label: 'ca. 10 km/h', compendium: 'Running, 6-6.3 mph (10 min/mile)' },
      high: { code: '12090', met: 12.0, label: 'ca. 13 km/h', compendium: 'Running, 8 mph (7.5 min/mile)' },
    },
  },
  {
    id: 'gehen',
    name: 'Gehen',
    levels: {
      light: { code: '17152', met: 2.8, label: 'langsam, ca. 3,5 km/h', compendium: 'Walking, 2.0 to 2.4 mph, level, slow pace, firm surface' },
      medium: { code: '17190', met: 3.8, label: 'normal, ca. 5 km/h', compendium: 'Walking, 2.8 to 3.4 mph, level, moderate pace, firm surface' },
      high: {
        code: '17200',
        met: 4.8,
        label: 'zügig, ca. 6 km/h',
        compendium: 'Walking, 3.5 to 3.9 mph, level, brisk, firm surface, walking for exercise',
      },
    },
  },
  {
    id: 'krafttraining',
    name: 'Kraft\u00adtraining',
    levels: {
      light: {
        code: '02054',
        met: 3.5,
        label: 'mehrere Übungen, 8–15 Wdh.',
        compendium: 'Resistance (weight) training, multiple exercises, 8-15 reps at varied resistance',
      },
      medium: {
        code: '02052',
        met: 5.0,
        label: 'Kniebeugen, Kreuzheben',
        compendium: 'Resistance (weight) training, squats, deadlift, slow or explosive effort',
      },
      high: {
        code: '02050',
        met: 6.0,
        label: 'Kraftdreikampf, Bodybuilding, intensiv',
        compendium: 'Resistance (weight lifting - free weight, nautilus or universal-type), power lifting or body building, vigorous effort',
      },
    },
  },
  {
    id: 'zirkeltraining',
    name: 'Zirkel\u00adtraining',
    levels: {
      light: { code: '02034', met: 3.5, label: 'leichte Anstrengung', compendium: 'Circuit training, light effort' },
      medium: { code: '02035', met: 5.0, label: 'mittlere Anstrengung', compendium: 'Circuit training, moderate effort' },
      high: {
        code: '02040',
        met: 7.5,
        label: 'intensiv, kaum Pausen',
        compendium: 'Circuit training, including kettlebells, some aerobic movement with minimal rest, general, vigorous intensity',
      },
    },
  },
  {
    id: 'schwimmen',
    name: 'Kraul\u00adschwimmen',
    levels: {
      light: { code: '18292', met: 5.8, label: 'langsam', compendium: 'Swimming, crawl, slow speed, 30-45 yards/minute, moderate effort' },
      medium: { code: '18290', met: 8.0, label: 'mittleres Tempo', compendium: 'Swimming, crawl, medium speed, ~50 yards/minute, vigorous effort' },
      high: { code: '18280', met: 10.5, label: 'schnell', compendium: 'Swimming, crawl, fast speed, ~75 yards/minute, vigorous effort' },
    },
  },
];

export const ACTIVITY_BY_ID: Record<string, ActivityDef> = Object.fromEntries(ACTIVITIES.map((a) => [a.id, a]));
