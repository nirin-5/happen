// DGE-Referenzwerte für die Nährstoffzufuhr, Erwachsene (abgerufen am 12.12.2026 von
// https://www.dge.de/wissenschaft/referenzwerte/). Altersgruppen: 19–24, 25–50, 51–64, ab 65.
// Werte je [Männer, Frauen] und Altersgruppe. Typ: Empfehlung oder Schätzwert.
import type { MicroKey, Sex } from '../db/types';

type ByAge = [number, number, number, number];
interface DgeValue {
  type: 'Empfehlung' | 'Schätzwert';
  male: ByAge;
  female: ByAge;
  note?: string;
}

const all = (v: number): ByAge => [v, v, v, v];

export const DGE: Record<Exclude<MicroKey, 'zinc'>, DgeValue> = {
  vitA: { type: 'Empfehlung', male: [850, 850, 850, 800], female: all(700), note: 'Retinol-Aktivitätsäquivalent' },
  vitD: { type: 'Schätzwert', male: all(20), female: all(20), note: 'bei fehlender körpereigener Bildung (Sonne)' },
  vitE: { type: 'Schätzwert', male: all(8), female: all(8) },
  vitK: { type: 'Schätzwert', male: [70, 70, 80, 80], female: [60, 60, 65, 65] },
  vitB1: { type: 'Empfehlung', male: [1.3, 1.2, 1.2, 1.1], female: all(1.0) },
  vitB2: { type: 'Empfehlung', male: [1.4, 1.4, 1.3, 1.3], female: [1.1, 1.1, 1.0, 1.0] },
  niacin: { type: 'Empfehlung', male: [16, 15, 15, 14], female: [13, 12, 11, 11], note: 'Niacin-Äquivalent' },
  vitB6: { type: 'Empfehlung', male: all(1.6), female: all(1.4) },
  folate: { type: 'Empfehlung', male: all(300), female: all(300), note: 'Folat-Äquivalent' },
  vitB12: { type: 'Schätzwert', male: all(4.0), female: all(4.0) },
  vitC: { type: 'Empfehlung', male: all(110), female: all(95) },
  pantothenic: { type: 'Schätzwert', male: all(5), female: all(5) },
  biotin: { type: 'Schätzwert', male: all(40), female: all(40) },
  sodium: { type: 'Schätzwert', male: all(1500), female: all(1500), note: 'Orientierungswert, mehr ist nicht besser' },
  potassium: { type: 'Schätzwert', male: all(4000), female: all(4000) },
  calcium: { type: 'Empfehlung', male: all(1000), female: all(1000) },
  magnesium: { type: 'Schätzwert', male: all(350), female: all(300) },
  phosphorus: { type: 'Schätzwert', male: all(550), female: all(550) },
  // Frauen: 16 mg vor, 14 mg nach der Menopause; ab 51 Jahren wird hier 14 mg angenommen
  iron: { type: 'Empfehlung', male: all(11), female: [16, 16, 14, 14], note: 'Frauen ab 51: Wert nach der Menopause' },
  iodine: { type: 'Empfehlung', male: all(150), female: all(150) },
};

/** Zink hängt von der Phytatzufuhr ab (niedrig / mittel / hoch) */
export const DGE_ZINC = {
  type: 'Empfehlung' as const,
  male: { low: 11, medium: 14, high: 16 },
  female: { low: 7, medium: 8, high: 10 },
};

export function ageGroupIndex(age: number): 0 | 1 | 2 | 3 {
  if (age < 25) return 0;
  if (age < 51) return 1;
  if (age < 65) return 2;
  return 3;
}

export function dgeReference(
  key: MicroKey,
  sex: Sex,
  age: number,
  phytate: 'low' | 'medium' | 'high' = 'medium',
): number {
  if (key === 'zinc') return DGE_ZINC[sex][phytate];
  const v = DGE[key];
  return v[sex][ageGroupIndex(age)];
}

export function dgeType(key: MicroKey): 'Empfehlung' | 'Schätzwert' {
  return key === 'zinc' ? DGE_ZINC.type : DGE[key].type;
}

export function dgeNote(key: MicroKey): string | undefined {
  return key === 'zinc' ? 'abhängig von der Phytatzufuhr (Vollkorn, Hülsenfrüchte)' : DGE[key].note;
}
