// Einheitentabelle für Rezepte (4.9): Haushaltsmaße → Gramm, zutatenspezifisch.
// Werte aus USDA National Nutrient Database for Standard Reference, Release 28 (gemeinfrei),
// Datei ABBREV (Haushaltsmaße GmWt_1/GmWt_2); die NDB-Nummer steht je Eintrag in `source`.
// Umrechnung: 1 EL = 1 tbsp ≈ 15 ml, 1 TL = 1 tsp ≈ 5 ml, 1 tbsp = 3 tsp, 1 cup = 16 tbsp (US-Maße).
// Werte „aus cup“ sind über 1 cup = 16 tbsp abgeleitet. Bearbeitbar: neue Zeilen einfach ergänzen.

export type Unit = 'g' | 'kg' | 'ml' | 'l' | 'EL' | 'TL' | 'Prise' | 'Stück' | 'Scheibe' | 'Zehe' | 'Würfel' | 'Dose' | 'Packung' | 'Becher';

export const UNITS: { id: Unit; label: string }[] = [
  { id: 'g', label: 'g' },
  { id: 'kg', label: 'kg' },
  { id: 'ml', label: 'ml' },
  { id: 'l', label: 'l' },
  { id: 'EL', label: 'EL' },
  { id: 'TL', label: 'TL' },
  { id: 'Prise', label: 'Prise' },
  { id: 'Stück', label: 'Stück' },
  { id: 'Scheibe', label: 'Scheibe' },
  { id: 'Zehe', label: 'Zehe' },
  { id: 'Würfel', label: 'Würfel' },
  { id: 'Dose', label: 'Dose' },
  { id: 'Packung', label: 'Packung' },
  { id: 'Becher', label: 'Becher' },
];

/** ml pro Löffel (metrische Messlöffel) */
export const ML_PER_EL = 15;
export const ML_PER_TL = 5;
/** US-Esslöffel in ml (Grundlage der USDA-Werte; für die Dichte aus EL-Werten) */
export const US_TBSP_ML = 14.787;
/** Prise = 1/16 TL (übliche Küchendefinition, kein Messwert) */
export const PRISE_TL = 1 / 16;

export interface UnitRule {
  /** Anzeigename der Zeile */
  name: string;
  /** passt auf den (kleingeschriebenen) Lebensmittelnamen; spezifische Zeilen stehen vorn */
  match: RegExp;
  /** Gramm pro EL */
  el?: number;
  /** Gramm pro TL (fehlt → EL / 3) */
  tl?: number;
  /** g pro ml (fehlt → aus EL abgeleitet) */
  density?: number;
  /** Stückgewichte */
  pieces?: Partial<Record<Unit, number>>;
  source: string;
}

export const UNIT_RULES: UnitRule[] = [
  { name: 'Olivenöl', match: /olivenöl/, el: 13.5, density: 216 / 236.59, source: 'USDA SR28 04053 (1 tbsp = 13,5 g; 1 cup = 216 g)' },
  { name: 'Rapsöl', match: /rapsöl/, el: 14.0, source: 'USDA SR28 04582 (1 tbsp = 14,0 g)' },
  { name: 'Sonnenblumenöl', match: /sonnenblumenöl/, el: 13.6, source: 'USDA SR28 04506 (1 tbsp = 13,6 g)' },
  { name: 'Speiseöl', match: /(^|[\s,(-])(speise|pflanzen|kokos|erdnuss|sesam|lein|walnuss|maiskeim|distel)?öl\b/, el: 13.6, source: 'USDA SR28 04513 (Pflanzenöl, 1 tbsp = 13,6 g)' },
  { name: 'Erdnussbutter', match: /erdnuss(butter|mus|creme)/, el: 16, source: 'USDA SR28 16398 (2 tbsp = 32 g)' },
  { name: 'Butter', match: /(^|[\s,(/-])(kräuter|knoblauch)?butter(\s|$|,|\/)|butterschmalz/, el: 14.2, tl: 4.7, source: 'USDA SR28 01001 (1 tbsp = 14,2 g)' },
  { name: 'Margarine', match: /margarine/, el: 14.1, tl: 4.7, source: 'USDA SR28 04585 (1 tbsp = 14,1 g), 04073 (1 tsp = 4,7 g)' },
  { name: 'Puderzucker', match: /puderzucker/, el: 120 / 16, source: 'USDA SR28 19336 (1 cup = 120 g)' },
  { name: 'Brauner Zucker', match: /brauner zucker|rohrzucker|zucker braun/, tl: 3.0, el: 9.0, source: 'USDA SR28 19334 (1 tsp = 3,0 g)' },
  { name: 'Vanillezucker', match: /vanillezucker/, tl: 4.2, el: 12.6, pieces: { Packung: 8 }, source: 'Löffel wie Zucker (USDA SR28 19335); Päckchen 8 g (Handelsgröße)' },
  { name: 'Zucker', match: /zucker(?!rübe|mais|schote|erbse|rohr|hut|melone|t)|saccharose/, tl: 4.2, el: 12.6, source: 'USDA SR28 19335 (1 tsp = 4,2 g)' },
  { name: 'Speisestärke', match: /stärke/, el: 128 / 16, source: 'USDA SR28 20027 (1 cup = 128 g)' },
  { name: 'Mehl', match: /mehl(?!speise|schwitze)/, el: 125 / 16, source: 'USDA SR28 20081 (1 cup = 125 g)' },
  { name: 'Salz', match: /(^|[\s,(-])(speise|meer|koch|jod)?salz\b/, tl: 6.0, el: 18, source: 'USDA SR28 02047 (1 tsp = 6,0 g; 1 tbsp = 18 g)' },
  { name: 'Honig', match: /honig(?!melone)/, el: 21, density: 339 / 236.59, source: 'USDA SR28 19296 (1 tbsp = 21 g; 1 cup = 339 g)' },
  { name: 'Kakaopulver', match: /kakao(pulver|\s|$)/, el: 5.4, source: 'USDA SR28 19165 (1 tbsp = 5,4 g)' },
  { name: 'Senf', match: /(^|[\s/(-])senf\b/, tl: 5.0, el: 15, source: 'USDA SR28 02046 (1 tsp = 5,0 g)' },
  { name: 'Ketchup', match: /ketchup/, el: 17, source: 'USDA SR28 11949 (1 tbsp = 17 g)' },
  { name: 'Saure Sahne / Schmand', match: /saure sahne|sauerrahm|schmand|crème fraîche|creme fraiche/, el: 12.0, source: 'USDA SR28 01056 (1 tbsp = 12,0 g)' },
  { name: 'Sahne', match: /sahne|(^|[\s/(-])(schlag|süß)?rahm(\s|$|\/)/, el: 238 / 16, density: 238 / 236.59, source: 'USDA SR28 01053 (1 cup = 238 g)' },
  { name: 'Frischkäse', match: /frischkäse/, el: 14.5, source: 'USDA SR28 01017 (1 tbsp = 14,5 g)' },
  { name: 'Parmesan', match: /parmesan|hartkäse.*gerieben|gerieben/, el: 5.0, source: 'USDA SR28 01032 (gerieben, 1 tbsp = 5,0 g)' },
  { name: 'Mayonnaise', match: /mayonnaise|majonäse/, el: 13.8, source: 'USDA SR28 04025 (1 tbsp = 13,8 g)' },
  { name: 'Tomatenmark', match: /tomatenmark/, el: 262 / 16, source: 'USDA SR28 11546 (1 cup = 262 g)' },
  { name: 'Konfitüre', match: /konfitüre|marmelade|gelee/, el: 20, source: 'USDA SR28 19297 (1 tbsp = 20 g)' },
  { name: 'Backpulver', match: /backpulver/, tl: 4.6, el: 13.8, source: 'USDA SR28 18369 (1 tsp = 4,6 g)' },
  { name: 'Trockenhefe', match: /trockenhefe|trockenbackhefe|hefe getrocknet/, tl: 4.0, el: 12.0, pieces: { Packung: 7 }, source: 'USDA SR28 18375 (1 tsp = 4,0 g); Päckchen 7 g (Handelsgröße)' },
  { name: 'Frischhefe', match: /(^|[\s/(-])(back|frisch)?hefe(\s|$)|frischbackhefe/, pieces: { Würfel: 42 }, source: 'Würfel 42 g (Handelsgröße)' },
  { name: 'Knoblauchpulver', match: /knoblauch.*pulver|knoblauchgranulat/, tl: 3.1, el: 9.7, source: 'USDA SR28 02020 (1 tsp = 3,1 g)' },
  { name: 'Oregano, getrocknet', match: /oregano/, tl: 1.0, source: 'USDA SR28 02027 (1 tsp = 1,0 g)' },
  { name: 'Haferflocken', match: /hafer ?flocken(\s|$)/, el: 81 / 16, source: 'USDA SR28 08120 (1 cup = 81 g)' },
  { name: 'Reis, roh', match: /(^|[\s/(-])(wild|basmati|jasmin|natur|vollkorn|milch)?reis(\s|$)/, el: 185 / 16, source: 'USDA SR28 20044 (1 cup = 185 g)' },
  { name: 'Linsen, roh', match: /(^|[\s/(-])(rote |gelbe |braune |beluga)?linsen?(\s|$)/, el: 12.0, source: 'USDA SR28 16069 (1 tbsp = 12,0 g)' },
  { name: 'Sojasauce', match: /soja(sauce|soße|sosse)|sojasoße/, el: 16, source: 'USDA SR28 16123 (1 tbsp = 16 g)' },
  { name: 'Essig', match: /essig/, el: 14.9, density: 239 / 236.59, source: 'USDA SR28 02048 (1 tbsp = 14,9 g)' },
  { name: 'Milch', match: /milch(?!schokolade|reis|brötchen|pulver)/, el: 15, density: 244 / 236.59, source: 'USDA SR28 01211 (1 tbsp = 15 g; 1 cup = 244 g)' },
  { name: 'Eigelb', match: /eigelb|eidotter/, pieces: { Stück: 17 }, source: 'USDA SR28 01125 (1 large = 17 g)' },
  { name: 'Eiweiß', match: /(^|[\s/(-])(hühnerei )?(eiweiß|eiklar)(\s|$)/, pieces: { Stück: 33 }, source: 'USDA SR28 01124 (1 large = 33 g)' },
  { name: 'Ei', match: /(^|[\s,(-])(hühner)?ei(er)?($|[\s,)])|hühnerei/, pieces: { Stück: 50 }, source: 'USDA SR28 01123 (1 large = 50 g, ohne Schale; entspricht etwa Größe M)' },
  { name: 'Zitrone', match: /(^|[\s/(-])zitrone(\s|$)/, pieces: { Stück: 58 }, source: 'USDA SR28 09150 (1 Frucht ohne Schale = 58 g)' },
  { name: 'Limette', match: /(^|[\s/(-])limette(\s|$)/, pieces: { Stück: 67 }, source: 'USDA SR28 09159 (1 Frucht = 67 g)' },
  { name: 'Kiwi', match: /(^|[\s/(-])kiwi(\s|$)/, pieces: { Stück: 69 }, source: 'USDA SR28 09148 (1 Frucht = 69 g)' },
  { name: 'Salatgurke', match: /(^|[\s/(-])(salat|schlangen)?gurke(\s|$)(?!.*(gesäuert|gewürz))/, pieces: { Stück: 301 }, source: 'USDA SR28 11205 (1 Gurke = 301 g)' },
  { name: 'Toast / Weißbrot', match: /toast|weißbrot|weissbrot/, pieces: { Scheibe: 29 }, source: 'USDA SR28 18069 (1 slice = 29 g)' },
];
