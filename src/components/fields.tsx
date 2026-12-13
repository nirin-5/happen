// Formularfelder mit deutscher Zahleneingabe (Komma) und Zahlenblock auf dem iPhone.
import { useEffect, useId, useState, type ReactNode } from 'react';
import { parseDecimal, toInputValue } from '../lib/format';

export function NumberField({
  label,
  value,
  onChange,
  unit,
  digits = 1,
  min,
  max,
  hint,
  placeholder,
  integer,
  className = '',
  inputRef,
  autoFocus,
  ariaLabel,
}: {
  label?: string;
  value: number | null | undefined;
  onChange: (v: number | null) => void;
  unit?: string;
  digits?: number;
  min?: number;
  max?: number;
  hint?: ReactNode;
  placeholder?: string;
  integer?: boolean;
  className?: string;
  inputRef?: React.Ref<HTMLInputElement>;
  autoFocus?: boolean;
  ariaLabel?: string;
}) {
  const id = useId();
  const [text, setText] = useState(toInputValue(value, digits));
  const [focused, setFocused] = useState(false);

  // externen Wert übernehmen, solange nicht getippt wird
  useEffect(() => {
    if (!focused) setText(toInputValue(value, digits));
  }, [value, digits, focused]);

  const parsed = parseDecimal(text);
  const outOfRange = parsed != null && ((min != null && parsed < min) || (max != null && parsed > max));
  const error = text.trim() !== '' && parsed == null ? 'Bitte eine Zahl eingeben.' : outOfRange ? `Erlaubt: ${min ?? ''}–${max ?? ''}` : null;

  return (
    <div className={`field ${className}`}>
      {label && (
        <label className="field__label" htmlFor={id}>
          {label}
        </label>
      )}
      <div className="input-unit">
        <input
          id={id}
          ref={inputRef}
          className="input num"
          inputMode={integer ? 'numeric' : 'decimal'}
          enterKeyHint="done"
          autoComplete="off"
          placeholder={placeholder}
          value={text}
          autoFocus={autoFocus}
          aria-label={label ? undefined : ariaLabel}
          aria-invalid={!!error}
          onFocus={(e) => {
            setFocused(true);
            e.currentTarget.select();
          }}
          onBlur={() => {
            setFocused(false);
            if (parsed != null) setText(toInputValue(parsed, digits));
          }}
          onChange={(e) => {
            const t = e.target.value.replace(/[^0-9.,-]/g, '');
            setText(t);
            const p = parseDecimal(t);
            onChange(p);
          }}
        />
        {unit && <span className="input-unit__suffix">{unit}</span>}
      </div>
      {error ? <span className="field__error">{error}</span> : hint && <span className="field__hint">{hint}</span>}
    </div>
  );
}

export function TextField({
  label,
  value,
  onChange,
  placeholder,
  hint,
  className = '',
  autoFocus,
  maxLength = 120,
  inputRef,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  hint?: ReactNode;
  className?: string;
  autoFocus?: boolean;
  maxLength?: number;
  inputRef?: React.Ref<HTMLInputElement>;
}) {
  const id = useId();
  return (
    <div className={`field ${className}`}>
      <label className="field__label" htmlFor={id}>
        {label}
      </label>
      <input
        id={id}
        ref={inputRef}
        className="input"
        value={value}
        placeholder={placeholder}
        autoFocus={autoFocus}
        maxLength={maxLength}
        onChange={(e) => onChange(e.target.value)}
      />
      {hint && <span className="field__hint">{hint}</span>}
    </div>
  );
}

export function DateField({
  label,
  value,
  onChange,
  max,
  min,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  max?: string;
  min?: string;
}) {
  const id = useId();
  return (
    <div className="field">
      <label className="field__label" htmlFor={id}>
        {label}
      </label>
      <input id={id} className="input" type="date" value={value} max={max} min={min} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}
