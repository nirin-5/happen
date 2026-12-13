// Zubereitung Schritt für Schritt: jedes Feld ein Schritt. Enter legt den nächsten an,
// eingefügter Text mit mehreren Zeilen wird auf mehrere Schritte verteilt.
import { useEffect, useRef, type ClipboardEvent, type KeyboardEvent } from 'react';
import { Plus, X } from '../../components/icons';
import { parseSteps } from '../../lib/steps';

const MAX_STEPS = 30;

export function StepsEditor({ steps, onChange }: { steps: string[]; onChange: (s: string[]) => void }) {
  const refs = useRef<(HTMLTextAreaElement | null)[]>([]);
  const focusNext = useRef<number | null>(null);

  // Felder wachsen mit dem Text; nach dem Einfügen springt der Fokus ins neue Feld
  useEffect(() => {
    refs.current.forEach((el) => {
      if (!el) return;
      el.style.height = 'auto';
      el.style.height = `${el.scrollHeight}px`;
    });
    if (focusNext.current != null) {
      const el = refs.current[focusNext.current];
      focusNext.current = null;
      if (el) {
        el.focus();
        el.setSelectionRange(el.value.length, el.value.length);
      }
    }
  }, [steps]);

  const update = (i: number, v: string) => onChange(steps.map((s, j) => (j === i ? v.replace(/\r?\n/g, ' ') : s)));
  const insertAfter = (i: number, values: string[] = ['']) => {
    if (steps.length >= MAX_STEPS) return;
    const next = [...steps.slice(0, i + 1), ...values, ...steps.slice(i + 1)].slice(0, MAX_STEPS);
    focusNext.current = Math.min(i + values.length, next.length - 1);
    onChange(next);
  };
  const remove = (i: number) => {
    focusNext.current = i > 0 ? i - 1 : steps.length > 1 ? 0 : null;
    onChange(steps.filter((_, j) => j !== i));
  };

  const onKeyDown = (i: number) => (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
      e.preventDefault();
      insertAfter(i);
    } else if (e.key === 'Backspace' && steps[i] === '' && steps.length > 1) {
      e.preventDefault();
      remove(i);
    }
  };
  const onPaste = (i: number) => (e: ClipboardEvent<HTMLTextAreaElement>) => {
    const text = e.clipboardData.getData('text');
    if (!/\n/.test(text)) return;
    e.preventDefault();
    const parts = parseSteps(text);
    if (!parts.length) return;
    const [first, ...rest] = parts;
    const merged = steps[i].trim() ? `${steps[i].trim()} ${first}` : first;
    const next = steps.map((s, j) => (j === i ? merged : s));
    const all = [...next.slice(0, i + 1), ...rest, ...next.slice(i + 1)].slice(0, MAX_STEPS);
    focusNext.current = Math.min(i + rest.length, all.length - 1);
    onChange(all);
  };

  return (
    <div className="steps-editor">
      {steps.length > 0 && (
        <ol className="steps-editor__list">
          {steps.map((s, i) => (
            <li key={i} className="steps-editor__item">
              <span className="step-num" aria-hidden>
                {i + 1}
              </span>
              <textarea
                ref={(el) => {
                  refs.current[i] = el;
                }}
                className="input steps-editor__input"
                rows={1}
                maxLength={400}
                value={s}
                aria-label={`Schritt ${i + 1}`}
                placeholder={i === 0 ? 'z. B. Zwiebeln fein würfeln' : 'Nächster Schritt'}
                enterKeyHint="next"
                onChange={(e) => update(i, e.target.value)}
                onKeyDown={onKeyDown(i)}
                onPaste={onPaste(i)}
              />
              <button type="button" className="icon-btn steps-editor__remove" aria-label={`Schritt ${i + 1} entfernen`} onClick={() => remove(i)}>
                <X size={18} weight="bold" />
              </button>
            </li>
          ))}
        </ol>
      )}
      {steps.length < MAX_STEPS && (
        <button type="button" className="btn btn--plain steps-editor__add" onClick={() => insertAfter(steps.length - 1)}>
          <Plus size={20} weight="bold" aria-hidden />
          {steps.length ? 'Weiteren Schritt hinzufügen' : 'Schritt hinzufügen'}
        </button>
      )}
    </div>
  );
}

/** Nummerierte Schrittliste für die Rezeptansicht */
export function StepsList({ steps }: { steps: string[] }) {
  return (
    <ol className="steps">
      {steps.map((s, i) => (
        <li key={i} className="steps__item">
          <span className="step-num" aria-hidden>
            {i + 1}
          </span>
          <span className="steps__text">{s}</span>
        </li>
      ))}
    </ol>
  );
}
