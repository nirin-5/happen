// Funktionen, die erst in späteren Phasen fertig werden. Jede Phase schaltet ihre Einträge frei,
// damit die App nie auf halbfertige Bildschirme verlinkt.
export const FEATURES = {
  /** Phase 3 */
  sport: true,
  /** Phase 5 */
  scan: true,
  quickAdd: true,
  frequent: true,
  templates: true,
  /** Phase 6 */
  recipes: true,
  /** Phase 8 */
  suggestions: true,
  /** Phase 10 */
  gemini: true,
} as const;
