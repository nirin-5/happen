import { useEffect } from 'react';

/**
 * iOS schiebt bei offener Tastatur nur den sichtbaren Bereich (visualViewport),
 * fixierte Elemente bleiben dahinter. Wir setzen --kb-inset auf die Höhe, die die
 * Tastatur verdeckt, damit Bottom-Sheets darüber bleiben.
 */
export function useKeyboardInset() {
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const root = document.documentElement;
    const update = () => {
      const inset = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
      root.style.setProperty('--kb-inset', `${Math.round(inset)}px`);
      root.classList.toggle('keyboard-open', inset > 80);
    };
    update();
    vv.addEventListener('resize', update);
    vv.addEventListener('scroll', update);
    return () => {
      vv.removeEventListener('resize', update);
      vv.removeEventListener('scroll', update);
    };
  }, []);
}
