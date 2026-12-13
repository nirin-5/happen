// Eigener Verlauf der App: „Zurück“ geht im Browser-Verlauf zurück, wenn das Ziel die vorige Seite ist.
// So entstehen keine Schleifen (A → B, Zurück öffnet A neu, dessen Zurück wieder B …).
// Jeder Verlaufseintrag bekommt seine Position im state; popstate stellt sie wieder her.

const KEY = '__happenIdx';
const path = () => '/' + location.hash.replace(/^#?\/?/, '');
let stack: (string | undefined)[] = [];
let idx = 0;
let started = false;

const idxOf = (state: unknown): number | undefined => {
  const v = state && typeof state === 'object' ? (state as Record<string, unknown>)[KEY] : undefined;
  return typeof v === 'number' ? v : undefined;
};
const withIdx = (state: unknown, i: number) => ({ ...(state && typeof state === 'object' ? state : {}), [KEY]: i });

export function trackNavigation(): void {
  if (started || typeof window === 'undefined') return;
  started = true;
  // Scrollposition setzt die App selbst (neue Seite oben), der Browser soll nicht nachträglich springen
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  const push = history.pushState.bind(history);
  const replace = history.replaceState.bind(history);
  idx = idxOf(history.state) ?? 0;
  stack[idx] = path();
  replace(withIdx(history.state, idx), '');

  history.pushState = (state, unused, url) => {
    push(withIdx(state, idx + 1), unused, url);
    stack = stack.slice(0, idx + 1);
    idx += 1;
    stack[idx] = path();
  };
  history.replaceState = (state, unused, url) => {
    replace(withIdx(state, idx), unused, url);
    stack[idx] = path();
  };
  addEventListener('popstate', (e) => {
    const i = idxOf(e.state);
    if (i == null) {
      // Eintrag von vor dem Start: Verlauf der App beginnt hier neu
      stack = [];
      idx = 0;
      replace(withIdx(e.state, idx), '');
    } else idx = i;
    stack[idx] = path();
  });
  // Sprung über die Adresse (#/…) ohne pushState: wie ein neuer Eintrag behandeln
  addEventListener('hashchange', () => {
    if (idxOf(history.state) != null) return;
    stack = stack.slice(0, idx + 1);
    idx += 1;
    stack[idx] = path();
    replace(withIdx(history.state, idx), '');
  });
}

/** Pfad der vorigen Seite in der App, falls bekannt */
export function previousPath(): string | undefined {
  return idx > 0 ? stack[idx - 1] : undefined;
}

/**
 * Zurück zu `target`: ist das die vorige Seite, über den Verlauf (wie die Wischgeste);
 * sonst `target` öffnen und den aktuellen Eintrag ersetzen, damit sich nichts aufstaut.
 * Ohne `target`: Verlauf, falls es eine vorige Seite gibt, sonst Heute.
 */
export function goBack(navigate: (to: string, opts?: { replace?: boolean }) => void, target?: string): void {
  const prev = previousPath();
  if (target == null ? prev != null : prev === target) history.back();
  else navigate(target ?? '/', { replace: true });
}
