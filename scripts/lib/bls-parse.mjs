// Umwandlung der BLS-4.0-Hauptdatei (Zeilen als Arrays) in das kompakte App-Format.
// Spaltenkopf laut BLS-Dokumentation: „CODE Bezeichnung (Erläuterung) [Einheit/100g]“,
// je Nährstoff drei Spalten: Wert, „CODE Datenherkunft“, „CODE Referenz“.
// Leere Zelle bzw. „-“ = fehlender Wert (nicht 0).

/** Grundnährwerte: App-Schlüssel → BLS-Code, Zieleinheit */
export const CORE_FIELDS = [
  ['kcal', 'ENERCC', 'kcal'],
  ['protein', 'PROT625', 'g'],
  ['fat', 'FAT', 'g'],
  ['carbs', 'CHO', 'g'],
  ['fiber', 'FIBT', 'g'],
  ['sugar', 'SUGAR', 'g'],
  ['satFat', 'FASAT', 'g'],
  ['salt', 'NACL', 'g'],
];

/** Mikronährstoffe: App-Schlüssel → BLS-Code(s) in Prioritätsreihenfolge, Zieleinheit */
export const MICRO_FIELDS = [
  ['vitA', ['VITAA'], 'µg'],
  ['vitD', ['VITD'], 'µg'],
  ['vitE', ['VITE'], 'mg'],
  ['vitK', ['VITK'], 'µg'],
  ['vitB1', ['THIA'], 'mg'],
  ['vitB2', ['RIBF'], 'mg'],
  ['niacin', ['NIAEQ', 'NIA'], 'mg'],
  ['vitB6', ['VITB6'], 'mg'],
  ['folate', ['FOL'], 'µg'],
  ['vitB12', ['VITB12'], 'µg'],
  ['vitC', ['VITC'], 'mg'],
  ['pantothenic', ['PANTAC'], 'mg'],
  ['biotin', ['BIOT'], 'µg'],
  ['sodium', ['NA'], 'mg'],
  ['potassium', ['K'], 'mg'],
  ['calcium', ['CA'], 'mg'],
  ['magnesium', ['MG'], 'mg'],
  ['phosphorus', ['P'], 'mg'],
  ['iron', ['FE'], 'mg'],
  ['zinc', ['ZN'], 'mg'],
  ['iodine', ['ID'], 'µg'],
];

const UNIT_FACTORS = { g: 1, mg: 1e-3, µg: 1e-6, ug: 1e-6, mcg: 1e-6 };

/** „VITB6 Vitamin B6 [µg/100g]“ → { code: 'VITB6', unit: 'µg' } */
export function parseHeader(text) {
  if (text == null) return null;
  const s = String(text).trim();
  const m = s.match(/^([A-Z0-9:]+)\s+(.*?)\s*\[\s*([^\]/]+?)\s*\/\s*100\s*g\s*\]\s*$/i);
  if (!m) return null;
  return { code: m[1], label: m[2], unit: m[3].replace('mcg', 'µg') };
}

export function convertUnit(value, from, to) {
  if (from === to) return value;
  if (from === 'kcal' || to === 'kcal' || from === 'kJ' || to === 'kJ') throw new Error(`Einheit ${from} → ${to}`);
  const f = UNIT_FACTORS[from];
  const t = UNIT_FACTORS[to];
  if (f == null || t == null) throw new Error(`Unbekannte Einheit ${from} → ${to}`);
  return (value * f) / t;
}

/** Zellwert → Zahl oder null (fehlend) */
export function parseValue(v) {
  if (v == null) return null;
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v === 'object') {
    if ('result' in v) return parseValue(v.result);
    if ('richText' in v) return parseValue(v.richText.map((r) => r.text).join(''));
    return null;
  }
  const s = String(v).trim().replace(/\s/g, '');
  if (s === '' || s === '-' || s === '–') return null;
  const n = Number(s.replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

function round(v) {
  if (v === 0) return 0;
  const digits = Math.max(0, 3 - Math.floor(Math.log10(Math.abs(v))));
  const f = 10 ** Math.min(digits, 6);
  return Math.round(v * f) / f;
}

function cellText(v) {
  if (v == null) return '';
  if (typeof v === 'object' && 'richText' in v) return v.richText.map((r) => r.text).join('');
  if (typeof v === 'object' && 'result' in v) return String(v.result ?? '');
  return String(v).trim();
}

/**
 * @param {unknown[][]} rows – erste Zeile = Spaltenköpfe
 * @returns {{ fields: string[], units: Record<string,string>, foods: [string,string,string,(number|null)[]][], missingCodes: string[] }}
 */
export function buildBls(rows) {
  const header = rows[0].map(cellText);
  const columns = new Map(); // BLS-Code → { index, unit }
  header.forEach((h, i) => {
    const p = parseHeader(h);
    if (p && !columns.has(p.code)) columns.set(p.code, { index: i, unit: p.unit });
  });

  const fields = [];
  const units = {};
  const getters = [];
  const missingCodes = [];
  for (const [key, code, unit] of CORE_FIELDS) {
    const col = columns.get(code);
    fields.push(key);
    units[key] = unit;
    if (!col) missingCodes.push(code);
    getters.push(col ? (row) => convertOrNull(parseValue(row[col.index]), col.unit, unit) : () => null);
  }
  for (const [key, codes, unit] of MICRO_FIELDS) {
    const cols = codes.map((c) => columns.get(c)).filter(Boolean);
    fields.push(key);
    units[key] = unit;
    if (cols.length === 0) missingCodes.push(codes.join('/'));
    getters.push((row) => {
      for (const col of cols) {
        const v = convertOrNull(parseValue(row[col.index]), col.unit, unit);
        if (v != null) return v;
      }
      return null;
    });
  }

  const foods = [];
  for (let r = 1; r < rows.length; r++) {
    const row = rows[r];
    const code = cellText(row[0]);
    const name = cellText(row[1]);
    if (!code || !name) continue;
    const nameEn = cellText(row[2]);
    const values = getters.map((g) => {
      const v = g(row);
      return v == null ? null : round(v);
    });
    if (values[0] == null) continue; // ohne Energie unbrauchbar
    foods.push([code, name, nameEn, values]);
  }
  return { fields, units, foods, missingCodes };
}

function convertOrNull(v, from, to) {
  if (v == null) return null;
  if (from.toLowerCase() === 'kcal' && to === 'kcal') return v;
  return convertUnit(v, from, to);
}
