// Zutat aus einem KI-Rezept einem Lebensmittel zuordnen (6.4): Vorschlag aus der Suche, Nutzer bestätigt.
import { normalize, startsWithToken, tokenize, tokenScore, type SearchDoc } from './search';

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

/**
 * Vorschlag für die Ausschlussliste: das letzte großgeschriebene Wort vor Zusätzen wie „mit“ oder „ohne“
 * (im Deutschen das Hauptwort), leicht in die Einzahl gebracht – „Rote Linsen“ → „Linse“,
 * „Tomaten, passiert“ → „Tomate“. Die Liste prüft auf enthaltene Wörter, die Einzahl trifft auch die Mehrzahl.
 */
export function exclusionTerm(name: string): string {
  const base = ingredientSearchText(name).split(/\s(?:mit|ohne|in|aus|von|vom|für|und|oder|nach|zum|zur)\s/)[0];
  const words = base.split(/[\s/]+/).filter(Boolean);
  const nouns = words.filter((w) => /^\p{Lu}/u.test(w));
  const noun = nouns[nouns.length - 1] ?? words[words.length - 1] ?? base;
  const w = noun.replace(/[^\p{L}]/gu, '');
  if (/(el|er)n$/.test(w)) return w.slice(0, -1);
  if (/[tsnrl]en$/.test(w) && !/chen$/.test(w) && w.length > 5) return w.slice(0, -1);
  return w || base;
}

/** Suchbegriff: Klammerzusätze und Angaben nach Komma weglassen („Zwiebel, fein gewürfelt“ → „Zwiebel“) */
export function ingredientQuery(name: string): string {
  const base = name.replace(/\(.*?\)/g, ' ').split(',')[0];
  return ingredientPhrase(base);
}

/**
 * Suchbegriffe in absteigender Genauigkeit: erst mit Zusatz nach dem Komma („Tomaten passiert“,
 * „Linsen rot“), dann der Kern („Zwiebel, fein gewürfelt“ → „Zwiebel“), zuletzt einzelne Wörter –
 * das letzte zuerst, weil es im Deutschen meist das Hauptwort ist („rote Zwiebel“, „Olivenöl extra“).
 */
export function ingredientQueries(name: string): string[] {
  const full = ingredientPhrase(name.replace(/\(.*?\)/g, ' '));
  const base = ingredientQuery(name);
  const words = base.split(' ').filter((w) => w.length >= 3);
  const single = words.length > 1 ? [words[words.length - 1], words[0]] : [];
  return [...new Set([full, base, ...single].filter(Boolean))];
}

const COOKED = /\b(gekocht|gegart|gebraten|gebacken|gedunstet|gegrillt|geroestet|gerostet|geschmort)\b/;
/** Dosenware ist gegart („Kichererbsen (Dose)“ → „Kichererbse reif, gekocht“, nicht getrocknet) */
const CANNED = /\b(dose|konserve|abgetropft|vorgegart|vorgekocht)\b/;
/** Mindestgüte des Kernworts: ganzes Wort oder Kompositum mit gleichem Kern, nicht „Dill“ in „Dillcreme“ */
const MIN_MATCH = 4.5;

/**
 * Besten Treffer wählen: Reihenfolge der Suche, bevorzugt Namen, die mit dem Suchwort beginnen,
 * BLS vor Markenprodukten und – wenn die Zutat nicht „gekocht“ o. Ä. heißt – rohe Lebensmittel
 * (Rezeptmengen sind meist Rohgewichte). Kein Treffer, wenn das Kernwort nur als Wortteil vorkommt.
 */
export function pickIngredientDoc(name: string, hits: SearchDoc[], query = ingredientQuery(name)): SearchDoc | null {
  const tokens = tokenize(query);
  const first = tokens[0];
  if (!first || hits.length === 0) return null;
  const n = normalize(name);
  const wantsCooked = COOKED.test(n) || CANNED.test(n);
  let best: SearchDoc | null = null;
  let bestScore = -Infinity;
  hits.slice(0, 10).forEach((d, i) => {
    if (d.source === 'recipe') return;
    // jedes Wort muss als Wort passen: „natur“ in „Naturjoghurt“ reicht nicht
    if (tokens.some((t) => (tokenScore(d, t) ?? 0) < MIN_MATCH)) return;
    let s = -i;
    if (startsWithToken(d, first) === 'exact') s += 3;
    if (d.source === 'bls') s += 1;
    if (d.source === 'off') s -= 2;
    s -= d.dish * 2; // Gerichte sind selten gemeint
    const cooked = COOKED.test(d.normName) || CANNED.test(d.normName);
    const raw = /\broh\b/.test(d.normName);
    if (!wantsCooked && raw) s += 2;
    if (wantsCooked && raw) s -= 1;
    if (!wantsCooked && cooked) s -= 1;
    if (wantsCooked && cooked) s += 2;
    if (s > bestScore) {
      bestScore = s;
      best = d;
    }
  });
  return best;
}

/**
 * Was Rezepte mit einem allgemeinen Wort meist meinen (BLS-Namen normalisiert, Namensanfang).
 * „Sahne“ ist Schlagsahne, nicht saure Sahne; „Mehl“ Weizenmehl Type 405; „Hackfleisch“ gemischt.
 */
const RECIPE_DEFAULTS_RAW: Record<string, string> = {
  sahne: 'schlagsahne mind 30',
  schlagsahne: 'schlagsahne mind 30',
  zucker: 'zucker weiss',
  mehl: 'weizen mehl type 405',
  weizenmehl: 'weizen mehl type 405',
  milch: 'vollmilch frisch',
  butter: 'butter mild gesauert',
  petersilie: 'petersilienblatt roh',
  hackfleisch: 'rind schwein hackfleisch gemischt roh',
  hack: 'rind schwein hackfleisch gemischt roh',
  'gemischtes hackfleisch': 'rind schwein hackfleisch gemischt roh',
  rinderhackfleisch: 'rind hackfleisch roh',
  rinderhack: 'rind hackfleisch roh',
  heidelbeeren: 'heidelbeere roh',
  blaubeeren: 'heidelbeere roh',
  frischkase: 'frischkasezubereitung natur mind 60',
  'gehackte tomaten': 'tomate konserve',
  'stuckige tomaten': 'tomate konserve',
  dosentomaten: 'tomate konserve',
};
// gleich normalisieren wie die Namen („gesäuert“ → „gesaurt“)
const RECIPE_DEFAULTS = new Map(Object.entries(RECIPE_DEFAULTS_RAW).map(([k, v]) => [normalize(k), normalize(v)]));

/** Zutat zuordnen: übliche Bedeutung, dann genaueste Suche, sonst nur mit dem Kernwort */
export function matchIngredient(name: string, search: (q: string) => SearchDoc[]): SearchDoc | null {
  const preferred = RECIPE_DEFAULTS.get(ingredientQuery(name));
  if (preferred) {
    const hit = search(preferred).find((d) => d.normName.startsWith(preferred));
    if (hit) return hit;
  }
  for (const q of ingredientQueries(name)) {
    const doc = pickIngredientDoc(name, search(q), q);
    if (doc) return doc;
  }
  return null;
}
