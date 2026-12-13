// Richtet beim ersten Start die BLS-Daten in IndexedDB ein und meldet den Fortschritt.
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { ensureBlsLoaded, type BlsStatus } from '../db/foods';

interface State {
  state: 'loading' | BlsStatus;
  progress: number;
}

const Ctx = createContext<State>({ state: 'loading', progress: 0 });

export function BlsLoader({ children }: { children: ReactNode }) {
  const [s, setS] = useState<State>({ state: 'loading', progress: 0 });
  useEffect(() => {
    let alive = true;
    ensureBlsLoaded((p) => alive && setS({ state: 'loading', progress: p })).then(
      (state) => alive && setS({ state, progress: 1 }),
    );
    return () => {
      alive = false;
    };
  }, []);
  return <Ctx.Provider value={s}>{children}</Ctx.Provider>;
}

export function useBlsStatus(): State {
  return useContext(Ctx);
}
