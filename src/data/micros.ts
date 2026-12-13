// Mikronährstoffe: Anzeigenamen und Einheiten (Einheiten = Zieleinheiten des BLS-Imports).
import type { MicroKey } from '../db/types';

export const MICRO_META: Record<MicroKey, { label: string; unit: 'mg' | 'µg'; group: 'vitamin' | 'mineral' }> = {
  vitA: { label: 'Vitamin A', unit: 'µg', group: 'vitamin' },
  vitD: { label: 'Vitamin D', unit: 'µg', group: 'vitamin' },
  vitE: { label: 'Vitamin E', unit: 'mg', group: 'vitamin' },
  vitK: { label: 'Vitamin K', unit: 'µg', group: 'vitamin' },
  vitB1: { label: 'Vitamin B1', unit: 'mg', group: 'vitamin' },
  vitB2: { label: 'Vitamin B2', unit: 'mg', group: 'vitamin' },
  niacin: { label: 'Niacin', unit: 'mg', group: 'vitamin' },
  vitB6: { label: 'Vitamin B6', unit: 'mg', group: 'vitamin' },
  folate: { label: 'Folat', unit: 'µg', group: 'vitamin' },
  vitB12: { label: 'Vitamin B12', unit: 'µg', group: 'vitamin' },
  vitC: { label: 'Vitamin C', unit: 'mg', group: 'vitamin' },
  pantothenic: { label: 'Pantothensäure', unit: 'mg', group: 'vitamin' },
  biotin: { label: 'Biotin', unit: 'µg', group: 'vitamin' },
  sodium: { label: 'Natrium', unit: 'mg', group: 'mineral' },
  potassium: { label: 'Kalium', unit: 'mg', group: 'mineral' },
  calcium: { label: 'Calcium', unit: 'mg', group: 'mineral' },
  magnesium: { label: 'Magnesium', unit: 'mg', group: 'mineral' },
  phosphorus: { label: 'Phosphor', unit: 'mg', group: 'mineral' },
  iron: { label: 'Eisen', unit: 'mg', group: 'mineral' },
  zinc: { label: 'Zink', unit: 'mg', group: 'mineral' },
  iodine: { label: 'Jod', unit: 'µg', group: 'mineral' },
};

export const MICRO_KEYS = Object.keys(MICRO_META) as MicroKey[];
