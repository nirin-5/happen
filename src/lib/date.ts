// Datumshilfen. Tage werden als lokale ISO-Daten „JJJJ-MM-TT“ gespeichert.

export type ISODate = string;

export function toISODate(d: Date): ISODate {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function todayISO(now: Date = new Date()): ISODate {
  return toISODate(now);
}

export function fromISODate(iso: ISODate): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d, 12, 0, 0, 0); // Mittag: robust gegen Zeitumstellung
}

export function addDays(iso: ISODate, days: number): ISODate {
  const d = fromISODate(iso);
  d.setDate(d.getDate() + days);
  return toISODate(d);
}

/** Anzahl Tage von a nach b (b − a) */
export function diffDays(a: ISODate, b: ISODate): number {
  const ms = fromISODate(b).getTime() - fromISODate(a).getTime();
  return Math.round(ms / 86_400_000);
}

/** TT.MM.JJJJ */
export function fmtDate(iso: ISODate): string {
  const [y, m, d] = iso.split('-');
  return `${d}.${m}.${y}`;
}

/** TT.MM. (kurz, für Diagramme) */
export function fmtDateShort(iso: ISODate): string {
  const [, m, d] = iso.split('-');
  return `${d}.${m}.`;
}

const weekdayLong = new Intl.DateTimeFormat('de-DE', { weekday: 'long' });
const weekdayShort = new Intl.DateTimeFormat('de-DE', { weekday: 'short' });

export function weekdayName(iso: ISODate, short = false): string {
  return (short ? weekdayShort : weekdayLong).format(fromISODate(iso));
}

/** „Heute“, „Gestern“, „Morgen“ oder Wochentag + Datum */
export function relativeDayLabel(iso: ISODate, today: ISODate = todayISO()): string {
  const diff = diffDays(today, iso);
  if (diff === 0) return 'Heute';
  if (diff === -1) return 'Gestern';
  if (diff === 1) return 'Morgen';
  const wd = weekdayName(iso);
  return wd.charAt(0).toUpperCase() + wd.slice(1);
}

/** Montag der Woche (ISO-Woche beginnt montags) */
export function startOfWeek(iso: ISODate): ISODate {
  const d = fromISODate(iso);
  const dow = (d.getDay() + 6) % 7; // Mo=0 … So=6
  return addDays(iso, -dow);
}

/** Alter in ganzen Jahren am Stichtag */
export function ageOn(birthDate: ISODate, on: ISODate): number {
  const [by, bm, bd] = birthDate.split('-').map(Number);
  const [y, m, d] = on.split('-').map(Number);
  let age = y - by;
  if (m < bm || (m === bm && d < bd)) age -= 1;
  return age;
}

/** Liste aufeinanderfolgender Tage, inklusive Start und Ende */
export function dateRange(start: ISODate, end: ISODate): ISODate[] {
  const out: ISODate[] = [];
  for (let d = start; d <= end; d = addDays(d, 1)) out.push(d);
  return out;
}

export function minutesOfDay(now: Date = new Date()): number {
  return now.getHours() * 60 + now.getMinutes();
}
