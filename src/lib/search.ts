// Lebensmittelsuche mit deutscher Normalisierung (Umlaute, ß, Groß/Klein).
// Zuerst Teilwortsuche (findet auch „milch“ in „Vollmilch“), bei wenigen Treffern
// zusätzlich unscharfe Suche über MiniSearch (Tippfehler).
import MiniSearch from 'minisearch';

export interface SearchDoc {
  id: string;
  name: string;
  brand?: string;
  source: 'bls' | 'off' | 'custom' | 'recipe';
  kcal: number;
  /** normalisierter Suchtext (Name + Marke) */
  norm: string;
  /** normalisierter Name allein */
  normName: string;
  /** Wörter des Namens; Bindestrich-Komposita bleiben ein Wort („Käse-Spätzle“ → „kasespatzle“) */
  words: string[];
  /** Name ohne Leerzeichen („Hafer Flocken“ → „haferflocken“) */
  compact: string;
  /** Abzug für zusammengesetzte Gerichte (BLS-Gruppen X/Y, „mit“, „aus“ …) */
  dish: number;
  liquid?: boolean;
}

/** „Käse-Brötchen“ → „kase brotchen“; ä/ae → a, ö/oe → o, ü/ue → u, ß → ss */
export function normalize(s: string): string {
  return s
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ae/g, 'a')
    .replace(/oe/g, 'o')
    .replace(/ue/g, 'u')
    .replace(/[^a-z0-9%]+/g, ' ')
    .trim();
}

export function tokenize(s: string): string[] {
  return normalize(s).split(' ').filter(Boolean);
}

/** Zusammengesetzt: „… mit …“, „(aus Magerquark)“ – nicht aber Zubereitungsangaben wie „(Pfanne)“ */
const COMPOSITE = /(^|[\s(])(mit|und|aus|in|im|auf|für)\s/;

export function makeDoc(d: Omit<SearchDoc, 'norm' | 'normName' | 'words' | 'compact' | 'dish'>): SearchDoc {
  const normName = normalize(d.name);
  const group = d.source === 'bls' ? d.id.replace(/^bls:/, '')[0] : '';
  const dish = (group === 'X' || group === 'Y' ? 1 : 0) + (COMPOSITE.test(d.name.toLowerCase()) ? 2 : 0);
  return {
    ...d,
    normName,
    norm: normalize(`${d.name} ${d.brand ?? ''}`),
    words: normalize(d.name.replace(/-/g, '')).split(' ').filter(Boolean),
    compact: normName.replace(/ /g, ''),
    dish,
  };
}

/**
 * Alltagswörter → Bezeichnungen im BLS („Nudeln“ heißen dort „Teigwaren“, „Ei“ „Hühnerei“).
 * Schlüssel und Werte normalisiert.
 */
const SYNONYMS: Record<string, string[]> = {
  ei: ['huhnerei'],
  eier: ['huhnerei'],
  nudeln: ['teigwaren'],
  nudel: ['teigwaren'],
  pasta: ['teigwaren'],
  spaghetti: ['teigwaren'],
  penne: ['teigwaren'],
  makkaroni: ['teigwaren'],
  fusilli: ['teigwaren'],
  farfalle: ['teigwaren'],
  tagliatelle: ['eierteigwaren'],
  vollkornnudeln: ['vollkornteigwaren'],
  vollkornpasta: ['vollkornteigwaren'],
  quark: ['speisequark'],
  salz: ['speisesalz'],
  zwiebel: ['speisezwiebel'],
  zwiebeln: ['speisezwiebel'],
  knoblauchzehe: ['knoblauch'],
  knoblauchzehen: ['knoblauch'],
  brokkoli: ['broccoli'],
  paprika: ['gemusepaprika'],
  susskartoffel: ['batate'],
  susskartoffeln: ['batate', 'susskartoffel'],
  karotte: ['mohre'],
  karotten: ['mohre'],
  hack: ['hackfleisch'],
  rinderhack: ['hackfleisch'],
};

/** Wörter, die zufällig auf ein anderes Lebensmittel enden („Schwein“ ist kein Wein) */
const NOT_COMPOUND = new Set(['schwein', 'wildschwein', 'rucola', 'leberkase', 'fleischkase']);

/** Suchwort und seine Varianten: Synonyme, Zuschnitt, Einzahl („Tomaten“ → „tomate“, „Champignons“ → „champignon“) */
export function tokenVariants(t: string): string[] {
  const out = [t, ...(SYNONYMS[t] ?? [])];
  // Zuschnitt-Angaben am Wortende: „Hähnchenbrustfilet“ → „hahnchenbrust“, „Zwiebelwürfel“ → „zwiebel“
  const cut = t.match(/^(.{4,}?)(filet|filets|fleisch|stucke|streifen|wurfel|scheiben|zehen?|ringe)$/);
  if (cut) out.push(cut[1]);
  if (t.length >= 5 && t.endsWith('n')) out.push(t.slice(0, -1));
  if (t.length >= 6 && t.endsWith('en')) out.push(t.slice(0, -2));
  if (t.length >= 5 && t.endsWith('s')) out.push(t.slice(0, -1));
  return [...new Set(out)];
}

/** Wie gut passt ein (Varianten-)Suchwort zu einem Namen? null = gar nicht */
function variantScore(doc: SearchDoc, v: string): number | null {
  const { words } = doc;
  let best: number | null = null;
  const take = (n: number) => {
    if (best == null || n > best) best = n;
  };
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    if (w === v) return 6;
    if (v.length >= 4 && w.endsWith(v) && !NOT_COMPOUND.has(w)) take(5); // Kompositum mit gleichem Kern: Vollmilch, Speisezwiebel
    else if (w.startsWith(v)) take(3);
    // über Wortgrenzen: „Hafer Flocken“ = haferflocken
    if (v.startsWith(w) && v.length > w.length) {
      let joined = w;
      for (let j = i + 1; j < words.length && joined.length < v.length; j++) joined += words[j];
      if (joined === v) return 6;
      if (joined.startsWith(v)) take(4.5); // „Hähnchenbrust“ in „Hähnchen Brustfilet“
    }
  }
  if (best != null) return best;
  if (doc.brand && normalize(doc.brand).split(' ').some((w) => w.startsWith(v))) return 4; // Marke
  if (doc.norm.includes(v) || doc.compact.includes(v)) return 1; // Teilwort
  return null;
}

/** Bester Treffer eines Suchworts über alle Varianten; Varianten zählen etwas weniger */
export function tokenScore(doc: SearchDoc, token: string): number | null {
  let best: number | null = null;
  tokenVariants(token).forEach((v, i) => {
    const s = variantScore(doc, v);
    if (s == null) return;
    const adj = i === 0 ? s : s - 0.25;
    if (best == null || adj > best) best = adj;
  });
  return best;
}

/**
 * Beginnt der Name mit dem Suchwort? „exact“: als ganzes erstes Wort (auch über Wortgrenzen,
 * „Hafer Flocken“); „prefix“: nur als Wortanfang („Käse“ in „Käsewiener“ – meist ein anderes Lebensmittel).
 */
export function startsWithToken(doc: SearchDoc, token: string): 'exact' | 'prefix' | null {
  let result: 'exact' | 'prefix' | null = null;
  for (const v of tokenVariants(token)) {
    const first = doc.words[0] ?? '';
    if (first === v) return 'exact';
    if (doc.compact.startsWith(v) && v.length > first.length) return 'exact';
    if (first.startsWith(v)) result = 'prefix';
  }
  return result;
}

const RAW = /\broh\b/;

export interface RankOptions {
  usage?: Map<string, number>;
  limit?: number;
}

/** Bewertet einen Treffer; null = passt nicht (alle Suchwörter müssen vorkommen) */
export function scoreDoc(doc: SearchDoc, tokens: string[], usage?: Map<string, number>): number | null {
  let score = 0;
  let firstScore = 0;
  for (const [i, t] of tokens.entries()) {
    const s = tokenScore(doc, t);
    if (s == null) return null;
    if (i === 0) firstScore = s;
    score += s;
  }
  const start = startsWithToken(doc, tokens[0]);
  if (start === 'exact') score += 4;
  else if (start === 'prefix') score += 1;
  // rohe Grundlebensmittel zuerst – aber nur, wenn das Suchwort wirklich das Lebensmittel ist
  if (firstScore >= 4.5 && RAW.test(doc.normName)) score += 1.5;
  score -= doc.dish;
  score -= doc.normName.length / 30;
  const used = usage?.get(doc.id) ?? 0;
  if (used > 0) score += Math.min(Math.log2(1 + used) * 3, 12);
  if (doc.source === 'custom') score += 2;
  if (doc.source === 'off') score += 1;
  if (doc.source === 'recipe') score += 2;
  return score;
}

export function rankDocs(docs: SearchDoc[], query: string, opts: RankOptions = {}): SearchDoc[] {
  const tokens = tokenize(query);
  if (tokens.length === 0) return [];
  const scored: { doc: SearchDoc; score: number }[] = [];
  for (const doc of docs) {
    const s = scoreDoc(doc, tokens, opts.usage);
    if (s != null) scored.push({ doc, score: s });
  }
  scored.sort((a, b) => b.score - a.score || a.doc.name.localeCompare(b.doc.name, 'de'));
  return scored.slice(0, opts.limit ?? 60).map((s) => s.doc);
}

/** Unscharfe Suche (Tippfehler) als Ergänzung */
export function buildFuzzyIndex(docs: SearchDoc[]): MiniSearch<SearchDoc> {
  const ms = new MiniSearch<SearchDoc>({
    fields: ['norm'],
    storeFields: [],
    idField: 'id',
    processTerm: (term) => normalize(term) || null,
    searchOptions: { fuzzy: 0.25, prefix: true, combineWith: 'AND' },
  });
  ms.addAll(docs);
  return ms;
}

export class FoodSearch {
  private fuzzy: MiniSearch<SearchDoc> | null = null;
  private byId: Map<string, SearchDoc>;

  constructor(private docs: SearchDoc[]) {
    this.byId = new Map(docs.map((d) => [d.id, d]));
  }

  get size() {
    return this.docs.length;
  }

  search(query: string, opts: RankOptions = {}): SearchDoc[] {
    const limit = opts.limit ?? 60;
    const exact = rankDocs(this.docs, query, { ...opts, limit });
    if (exact.length >= 8 || normalize(query).length < 3) return exact;
    this.fuzzy ??= buildFuzzyIndex(this.docs);
    const seen = new Set(exact.map((d) => d.id));
    const extra = this.fuzzy
      .search(normalize(query))
      .map((r) => this.byId.get(String(r.id)))
      .filter((d): d is SearchDoc => !!d && !seen.has(d.id))
      .slice(0, limit - exact.length);
    return [...exact, ...extra];
  }
}
