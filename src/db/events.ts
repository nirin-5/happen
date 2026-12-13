// Einfache Änderungs-Signale für Caches außerhalb von Dexie (Suchindex, Nutzungsstatistik).
type Listener = () => void;
const listeners = new Map<string, Set<Listener>>();

export function emit(topic: 'foods' | 'diary'): void {
  listeners.get(topic)?.forEach((l) => l());
}

export function subscribe(topic: 'foods' | 'diary', l: Listener): () => void {
  if (!listeners.has(topic)) listeners.set(topic, new Set());
  listeners.get(topic)!.add(l);
  return () => listeners.get(topic)!.delete(l);
}
