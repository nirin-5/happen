// Zubereitungsschritte: gespeichert als Text mit einem Schritt pro Zeile („1. …“),
// bearbeitet und angezeigt als Liste einzelner Schritte.

const PREFIX = /^\s*(?:\d+\s*[.):]|[-–•*])\s*/;

/** Text → einzelne Schritte (Nummern und Spiegelstriche am Zeilenanfang fallen weg) */
export function parseSteps(text: string | undefined | null): string[] {
  if (!text) return [];
  return text
    .split(/\r?\n/)
    .map((l) => l.replace(PREFIX, '').trim())
    .filter(Boolean);
}

/** Schritte → gespeicherter Text; leere Schritte fallen weg, Zeilenumbrüche im Schritt werden zu Leerzeichen */
export function stepsToText(steps: string[]): string {
  return steps
    .map((s) => s.replace(/\s*\r?\n\s*/g, ' ').replace(PREFIX, '').trim())
    .filter(Boolean)
    .map((s, i) => `${i + 1}. ${s}`)
    .join('\n');
}
