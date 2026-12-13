// Zahlen- und Datumsformat für die Anzeige (de-DE, Komma als Dezimaltrenner).

const intFmt = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 0 });
const dec1Fmt = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 1 });
const dec2Fmt = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 2 });

/** Ganze Zahl mit Tausenderpunkt: 1240 → „1.240“ */
export function fmtInt(n: number): string {
  return intFmt.format(Math.round(n) === 0 ? 0 : Math.round(n));
}

/** bis zu einer Nachkommastelle: 0.5 → „0,5“, 72 → „72“ */
export function fmtDec1(n: number): string {
  return dec1Fmt.format(Math.round(n * 10) / 10 === 0 ? 0 : n);
}

/** bis zu zwei Nachkommastellen */
export function fmtDec2(n: number): string {
  return dec2Fmt.format(n);
}

export function fmtKcal(n: number): string {
  return `${fmtInt(n)} kcal`;
}

/** Gramm: unter 10 g mit einer Nachkommastelle, sonst ganzzahlig */
export function fmtGrams(n: number): string {
  return `${Math.abs(n) < 10 ? fmtDec1(n) : fmtInt(n)} g`;
}

/** Vorzeichen immer anzeigen: +120 / −80 (mit echtem Minuszeichen) */
export function fmtSigned(n: number): string {
  const r = Math.round(n);
  if (r > 0) return `+${fmtInt(r)}`;
  if (r < 0) return `−${fmtInt(-r)}`;
  return '0';
}

/** Eingabe mit Komma oder Punkt parsen: „1,5“ → 1.5; leer/ungültig → null */
export function parseDecimal(input: string): number | null {
  const s = input.trim().replace(/\s/g, '').replace(',', '.');
  if (s === '' || !/^-?\d*\.?\d*$/.test(s) || s === '.' || s === '-') return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

/** Zahl für ein Eingabefeld (Komma statt Punkt) */
export function toInputValue(n: number | null | undefined, digits = 1): string {
  if (n == null || !Number.isFinite(n)) return '';
  const f = 10 ** digits;
  return String(Math.round(n * f) / f).replace('.', ',');
}

/** „1 Tag“ / „3 Tagen“ */
export function fmtCount(n: number, one: string, many: string): string {
  return `${fmtInt(n)} ${n === 1 ? one : many}`;
}

/** MET-Wert wie im Compendium mit einer Nachkommastelle: „7,0“ */
export function fmtMet(met: number): string {
  return met.toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}

/** „+0,4“ / „−1,2“ / „±0“ mit echtem Minuszeichen */
export function fmtSignedDec1(n: number): string {
  const r = Math.round(n * 10) / 10;
  if (r > 0) return `+${fmtDec1(r)}`;
  if (r < 0) return `−${fmtDec1(-r)}`;
  return '±0';
}
