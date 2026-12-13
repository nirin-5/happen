// Getränke erkennen, damit Mengen in ml statt g angezeigt werden (1 ml ≈ 1 g).
import { normalize } from './search';

const LIQUID = /(saft|nektar|schorle|getrank|drink|wasser|tee\b|tee |kaffee|espresso|cappuccino|latte|kakao(?!pulver)|bier|wein|sekt|limonade|cola|smoothie|kefir|buttermilch|bruhe|milch)/;
const NOT_LIQUID = /(pulver|getrocknet|trocken|konzentrat|schokolade|reis|brotchen|brot|kase|eis\b|speiseeis|pudding|creme|quark|joghurt|kuchen|kaffeebohnen|teigwaren|blatter)/;

export function isLikelyLiquid(name: string): boolean {
  const n = normalize(name);
  return LIQUID.test(n) && !NOT_LIQUID.test(n);
}
