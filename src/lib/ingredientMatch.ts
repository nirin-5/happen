// Zutat aus einem KI-Rezept einem Lebensmittel zuordnen (6.4): Vorschlag aus der Suche, Nutzer bestätigt.
import { normalize, type SearchDoc } from './search';

/** Schlüssel fürs Zuordnungsgedächtnis: normalisiert, ohne Füllwörter */
export function ingredientPhrase(name: string): string {
  return normalize(name)
    .replace(/\b(frisch|frische|frischer|frisches|tk|tiefgekuhlt|bio|optional|etwas|nach geschmack)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Anzeige-Suchtext fürs Zutaten-Sheet: „Zwiebel (rot), fein gewürfelt“ → „Zwiebel“ */
export function ingredientSearchText(name: string): string {
  return name.replace(/\(.*?\)/g, ' ').split(',')[0].replace(/\s+/g, ' ').trim() || name;
}

/** Suchbegriff: Klammerzusätze und Angaben nach Komma weglassen („Zwiebel, fein gewürfelt“ → „Zwiebel“) */
export function ingredientQuery(name: string): string {
  const base = name.replace(/\(.*?\)/g, ' ').split(',')[0];
  return ingredientPhrase(base);
}

const COOKED = /\b(gekocht|gegart|gebraten|gebacken|gedunstet|gegrillt|geroestet|gerostet)\b/;

/**
 * Besten Treffer wählen: Reihenfolge der Suche, bevorzugt Namen, die mit dem Suchwort beginnen,
 * BLS vor Markenprodukten und – wenn die Zutat nicht „gekocht“ o. Ä. heißt – rohe Lebensmittel
 * (Rezeptmengen sind meist Rohgewichte).
 */
export function pickIngredientDoc(name: string, hits: SearchDoc[]): SearchDoc | null {
  const q = ingredientQuery(name);
  if (!q || hits.length === 0) return null;
  const first = q.split(' ')[0];
  const wantsCooked = COOKED.test(normalize(name));
  let best: SearchDoc | null = null;
  let bestScore = -Infinity;
  hits.slice(0, 10).forEach((d, i) => {
    let s = -i;
    if (d.source === 'recipe') return;
    if (d.normName.startsWith(first)) s += 3;
    if (d.source === 'bls') s += 1;
    if (d.source === 'off') s -= 2;
    const cooked = COOKED.test(d.normName);
    const raw = /\broh\b/.test(d.normName);
    if (!wantsCooked && raw) s += 2;
    if (!wantsCooked && cooked) s -= 1;
    if (wantsCooked && cooked) s += 2;
    if (s > bestScore) {
      bestScore = s;
      best = d;
    }
  });
  return best;
}
