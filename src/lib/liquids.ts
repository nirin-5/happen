// Getränke erkennen, damit Mengen in ml statt g angezeigt werden (1 ml ≈ 1 g).
// Deutsche Komposita tragen die Bedeutung am Ende: „Apfelsaft“, „Mineralwasser“, „Rotwein“ –
// aber „Schwein“ ist kein Wein, „Rucola“ keine Cola und „Wassermelone“ kein Wasser.
import { nameHead } from './foodName';
import { normalize } from './search';

const LIQUID_END =
  /(saft|nektar|schorle|getrank|drink|wasser|limonade|cola|smoothie|kefir|milch|bruhe|bier|wein|sekt|likor|tee|kaffee|espresso|cappuccino|latte|bowle|punsch|shake|lassi|ayran|radler|brand|geist)$/;
const LIQUID_WORDS = new Set([
  'rum', 'gin', 'wodka', 'whisky', 'whiskey', 'cognac', 'calvados', 'arrak', 'sherry', 'aperitif', 'alkopops',
  'kolsch', 'stout', 'doppelbock', 'ale', 'most', 'brause', 'cocktail', 'federweisser', 'rotling', 'aquavit',
  'apfelkorn', 'spirituose', 'spirituosen', 'export',
]);
const NOT_LIQUID_END = /(pulver|konzentrat|granulat|schokolade|creme|pudding|eis|kuchen|brot|brotchen|reis|kase|quark|joghurt|bohnen|blatter|wurfel)$/;
const NOT_COMPOUND = new Set(['schwein', 'wildschwein', 'rucola']);

/** Wörter; Bindestrich-Komposita bleiben zusammen („Schafmilch-Camembert“ ist Käse) */
const words = (s: string) => normalize(s.replace(/-/g, '')).split(' ').filter(Boolean);

export function isLikelyLiquid(name: string): boolean {
  const head = words(nameHead(name));
  if (head.some((w) => NOT_LIQUID_END.test(w) || w === 'getrocknet' || /^trocken(milch|obst|frucht|hefe|backhefe|pflaume|ei)/.test(w))) return false;
  const all = words(name);
  if (all.includes('getrank')) return true; // BLS: „Kaffee (Getränk)“, auch „… aus Instantpulver“
  if (all.some((w) => w === 'pulver' || w.endsWith('wurfel'))) return false; // „Brühe (Brühwürfel, Pulver)“
  return head.some((w) => LIQUID_WORDS.has(w) || (!NOT_COMPOUND.has(w) && LIQUID_END.test(w)));
}
