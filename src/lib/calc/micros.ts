// Mikronährstoffe (4.8): Ø pro protokolliertem Tag in % der DGE-Referenz.
// Abdeckung: Anteil der Kalorien aus Einträgen, für die ein Wert vorliegt. Fehlt er
// (Barcode-Produkte, Schnelleinträge, Lücken im BLS), ist der Ø eher zu niedrig.
import type { MicroKey, Nutrients, Sex } from '../../db/types';
import type { ISODate } from '../date';
import { dgeNote, dgeReference, dgeType } from '../../data/dge';
import { MICRO_META } from '../../data/micros';

export interface MicroItem {
  key: MicroKey;
  label: string;
  unit: 'mg' | 'µg';
  /** Ø pro protokolliertem Tag */
  avg: number;
  reference: number;
  /** avg / reference (1 = 100 %) */
  ratio: number;
  /** 0–1: Anteil der kcal mit bekanntem Wert */
  coverage: number;
  type: 'Empfehlung' | 'Schätzwert';
  note?: string;
  /** mehr ist nicht besser (Natrium) */
  upperOrientation: boolean;
}

export interface MicroSummary {
  days: number;
  items: MicroItem[];
  /** Anteil der kcal aus Einträgen ganz ohne Mikronährstoffdaten */
  kcalWithoutMicros: number;
}

/** Ab dieser Abdeckung gilt ein Wert als vollständig genug */
export const COVERAGE_OK = 0.9;

export function microSummary(
  entries: { date: ISODate; nutrients: Nutrients; microsKnown?: boolean }[],
  selection: MicroKey[],
  person: { sex: Sex; age: number; phytate?: 'low' | 'medium' | 'high' },
): MicroSummary | null {
  const days = new Set(entries.map((e) => e.date)).size;
  if (!days) return null;
  const totalKcal = entries.reduce((s, e) => s + Math.max(0, e.nutrients.kcal), 0);
  const withoutKcal = entries.filter((e) => !e.microsKnown).reduce((s, e) => s + Math.max(0, e.nutrients.kcal), 0);
  const items = selection.map((key): MicroItem => {
    let sum = 0;
    let coveredKcal = 0;
    for (const e of entries) {
      const v = e.nutrients.micros?.[key];
      if (v == null) continue;
      sum += v;
      coveredKcal += Math.max(0, e.nutrients.kcal);
    }
    const avg = sum / days;
    const reference = dgeReference(key, person.sex, person.age, person.phytate);
    return {
      key,
      label: MICRO_META[key].label,
      unit: MICRO_META[key].unit,
      avg,
      reference,
      ratio: reference > 0 ? avg / reference : 0,
      coverage: totalKcal > 0 ? coveredKcal / totalKcal : 0,
      type: dgeType(key),
      note: dgeNote(key),
      upperOrientation: key === 'sodium',
    };
  });
  return { days, items, kcalWithoutMicros: totalKcal > 0 ? withoutKcal / totalKcal : 0 };
}
