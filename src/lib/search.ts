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
  liquid?: boolean;
}

/** „Käse-Brötchen“ → „kase brotchen“; ä/ae → a, ö/oe → o, ü/ue → u, ß → ss */
export function normalize(s: string): string {
  return s
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/ae/g, 'a')
    .replace(/oe/g, 'o')
    .replace(/ue/g, 'u')
    .replace(/[^a-z0-9%]+/g, ' ')
    .trim();
}

export function tokenize(s: string): string[] {
  return normalize(s).split(' ').filter(Boolean);
}

export function makeDoc(d: Omit<SearchDoc, 'norm' | 'normName'>): SearchDoc {
  return { ...d, normName: normalize(d.name), norm: normalize(`${d.name} ${d.brand ?? ''}`) };
}

export interface RankOptions {
  usage?: Map<string, number>;
  limit?: number;
}

/** Bewertet einen Treffer; null = passt nicht (alle Suchwörter müssen vorkommen) */
export function scoreDoc(doc: SearchDoc, tokens: string[], usage?: Map<string, number>): number | null {
  let score = 0;
  const words = doc.norm.split(' ');
  for (const t of tokens) {
    if (!doc.norm.includes(t)) return null;
    if (words.some((w) => w === t)) score += 6;
    else if (words.some((w) => w.startsWith(t))) score += 3;
    else score += 1; // Teilwort, z. B. in Komposita
  }
  if (doc.normName.startsWith(tokens[0])) score += 4;
  score -= doc.normName.length / 30;
  const used = usage?.get(doc.id) ?? 0;
  if (used > 0) score += Math.min(Math.log2(1 + used) * 3, 9);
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
