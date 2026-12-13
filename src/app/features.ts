// Funktionen, die erst in späteren Phasen fertig werden. Jede Phase schaltet ihre Einträge frei,
// damit die App nie auf halbfertige Bildschirme verlinkt.
export const FEATURES = {
  /** Phase 3 */
  sport: false,
  /** Phase 5 */
  scan: false,
  quickAdd: false,
  frequent: false,
  templates: false,
  /** Phase 6 */
  recipes: false,
  /** Phase 8 */
  suggestions: false,
} as const;
