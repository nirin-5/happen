// App-weiter UI-Zustand: Toasts und das Schnellmenü.
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import type { MealId } from '../lib/meals';

interface ToastData {
  id: number;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}

export interface PendingFly {
  date: string;
  meal: MealId;
  kcal: number;
}

interface UiContextValue {
  toast: (message: string, action?: { label: string; onClick: () => void }) => void;
  quickMenuOpen: boolean;
  setQuickMenuOpen: (open: boolean) => void;
  /** Animation „+420 fliegt zum Ring“ nach dem Eintragen */
  pendingFly: PendingFly | null;
  setPendingFly: (f: PendingFly | null) => void;
  /** Lebensmittel, das nach dem Anlegen direkt zur Mengenauswahl geöffnet wird */
  pendingFoodId: string | null;
  setPendingFoodId: (id: string | null) => void;
}

const UiContext = createContext<UiContextValue | null>(null);

export function UiProvider({ children }: { children: ReactNode }) {
  const [toastData, setToastData] = useState<ToastData | null>(null);
  const [quickMenuOpen, setQuickMenuOpen] = useState(false);
  const [pendingFly, setPendingFly] = useState<PendingFly | null>(null);
  const [pendingFoodId, setPendingFoodId] = useState<string | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const reduce = useReducedMotion();

  const toast = useCallback((message: string, action?: { label: string; onClick: () => void }) => {
    window.clearTimeout(timer.current);
    const id = Date.now();
    setToastData({ id, message, actionLabel: action?.label, onAction: action?.onClick });
    timer.current = window.setTimeout(() => setToastData((t) => (t?.id === id ? null : t)), action ? 5000 : 2800);
  }, []);

  const value = useMemo(
    () => ({ toast, quickMenuOpen, setQuickMenuOpen, pendingFly, setPendingFly, pendingFoodId, setPendingFoodId }),
    [toast, quickMenuOpen, pendingFly, pendingFoodId],
  );

  return (
    <UiContext.Provider value={value}>
      {children}
      <div className="toast-layer" aria-live="polite">
        <AnimatePresence>
          {toastData && (
            <motion.div
              key={toastData.id}
              className="toast"
              initial={reduce ? { opacity: 0 } : { opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
            >
              <span>{toastData.message}</span>
              {toastData.actionLabel && (
                <button
                  type="button"
                  className="toast__action"
                  onClick={() => {
                    toastData.onAction?.();
                    setToastData(null);
                  }}
                >
                  {toastData.actionLabel}
                </button>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </UiContext.Provider>
  );
}

export function useUi(): UiContextValue {
  const ctx = useContext(UiContext);
  if (!ctx) throw new Error('useUi außerhalb von UiProvider');
  return ctx;
}
