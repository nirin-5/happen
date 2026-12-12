// Bottom-Sheet (9.4/9.6): Radius 20 oben, Federanimation, nach unten wischen schließt,
// Escape schließt, Fokus bleibt im Sheet, Safe-Area und Bildschirmtastatur werden beachtet.
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useDragControls, useReducedMotion, type PanInfo } from 'motion/react';
import { X } from './icons';

export interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  /** Titel nur für Screenreader */
  hideTitle?: boolean;
  /** half: startet bei ca. halber Höhe; auto: so hoch wie der Inhalt; full: fast Vollbild */
  size?: 'auto' | 'half' | 'full';
  children: ReactNode;
  footer?: ReactNode;
  /** Element, das beim Öffnen den Fokus bekommt */
  initialFocus?: React.RefObject<HTMLElement | null>;
}

let openSheets = 0;

export function BottomSheet({
  open,
  onClose,
  title,
  hideTitle,
  size = 'auto',
  children,
  footer,
  initialFocus,
}: BottomSheetProps) {
  const reduce = useReducedMotion();
  const dragControls = useDragControls();
  const titleId = useId();
  const sheetRef = useRef<HTMLDivElement>(null);
  const restoreFocus = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    restoreFocus.current = document.activeElement as HTMLElement | null;
    openSheets += 1;
    document.documentElement.classList.add('sheet-open');
    const t = window.setTimeout(() => {
      const target = initialFocus?.current ?? sheetRef.current;
      target?.focus({ preventScroll: true });
    }, 30);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onCloseRef.current();
      }
      if (e.key === 'Tab' && sheetRef.current) trapFocus(e, sheetRef.current);
    };
    document.addEventListener('keydown', onKey);
    return () => {
      window.clearTimeout(t);
      document.removeEventListener('keydown', onKey);
      openSheets -= 1;
      if (openSheets <= 0) {
        openSheets = 0;
        document.documentElement.classList.remove('sheet-open');
      }
      restoreFocus.current?.focus?.({ preventScroll: true });
    };
  }, [open, initialFocus]);

  const onDragEnd = (_: unknown, info: PanInfo) => {
    if (info.offset.y > 120 || info.velocity.y > 600) onClose();
  };

  const transition = reduce ? { duration: 0.15 } : { type: 'spring' as const, damping: 32, stiffness: 380 };

  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="sheet-layer">
          <motion.div
            className="sheet-scrim"
            onClick={onClose}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reduce ? 0.1 : 0.2 }}
          />
          <motion.div
            ref={sheetRef}
            className={`sheet sheet--${size}`}
            role="dialog"
            aria-modal="true"
            aria-labelledby={title ? titleId : undefined}
            tabIndex={-1}
            initial={reduce ? { opacity: 0 } : { y: '100%' }}
            animate={reduce ? { opacity: 1 } : { y: 0 }}
            exit={reduce ? { opacity: 0 } : { y: '100%' }}
            transition={transition}
            drag={reduce ? false : 'y'}
            dragListener={false}
            dragControls={dragControls}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.7 }}
            onDragEnd={onDragEnd}
          >
            <div className="sheet__grab" onPointerDown={(e) => dragControls.start(e)}>
              <span className="sheet__handle" aria-hidden />
              {title && (
                <div className="sheet__header">
                  <h2 id={titleId} className={hideTitle ? 'visually-hidden' : 'sheet__title'}>
                    {title}
                  </h2>
                  <button type="button" className="icon-btn sheet__close" onClick={onClose} aria-label="Schließen">
                    <X size={18} weight="bold" />
                  </button>
                </div>
              )}
            </div>
            <div className="sheet__body">{children}</div>
            {footer && <div className="sheet__footer">{footer}</div>}
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

function trapFocus(e: KeyboardEvent, root: HTMLElement) {
  const nodes = root.querySelectorAll<HTMLElement>(
    'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
  );
  if (nodes.length === 0) return;
  const first = nodes[0];
  const last = nodes[nodes.length - 1];
  if (e.shiftKey && document.activeElement === first) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && document.activeElement === last) {
    e.preventDefault();
    first.focus();
  }
}
