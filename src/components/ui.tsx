// Kleine, wiederverwendbare UI-Bausteine: Karte, Icon-Kreis, Buttons, Chips, Banner, leerer Zustand.
import { forwardRef, type ButtonHTMLAttributes, type CSSProperties, type ReactNode } from 'react';
import { ArrowSquareOut, type Icon } from './icons';

export function Card({
  children,
  className = '',
  as: Tag = 'section',
  ...rest
}: {
  children: ReactNode;
  className?: string;
  as?: 'section' | 'div' | 'article';
} & React.HTMLAttributes<HTMLElement>) {
  return (
    <Tag className={`card ${className}`} {...rest}>
      {children}
    </Tag>
  );
}

/** Gefülltes Icon in einem Farbkreis (9.5). Farben als Token-Namen. */
export function IconCircle({
  icon: I,
  circleVar,
  iconVar,
  size = 40,
  label,
  children,
}: {
  icon: Icon;
  circleVar: string;
  iconVar: string;
  size?: number;
  label?: string;
  children?: ReactNode;
}) {
  const style = {
    '--circle-bg': `var(${circleVar})`,
    '--circle-fg': `var(${iconVar})`,
    width: size,
    height: size,
  } as CSSProperties;
  return (
    <span className="icon-circle" style={style} aria-hidden={label ? undefined : true} aria-label={label} role={label ? 'img' : undefined}>
      <I size={Math.round(size / 2)} weight="fill" />
      {children}
    </span>
  );
}

type ButtonVariant = 'primary' | 'secondary' | 'plain' | 'danger';

export const Button = forwardRef<
  HTMLButtonElement,
  ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant; block?: boolean; icon?: Icon }
>(function Button({ variant = 'primary', block, icon: I, className = '', children, type = 'button', ...rest }, ref) {
  return (
    <button ref={ref} type={type} className={`btn btn--${variant} ${block ? 'btn--block' : ''} ${className}`} {...rest}>
      {I && <I size={20} weight="fill" aria-hidden />}
      {children}
    </button>
  );
});

export function Chip({
  children,
  selected,
  onClick,
  icon: I,
  className = '',
  ...rest
}: {
  children: ReactNode;
  selected?: boolean;
  onClick?: () => void;
  icon?: Icon;
  className?: string;
} & Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onClick'>) {
  return (
    <button
      type="button"
      className={`chip ${selected ? 'chip--selected' : ''} ${className}`}
      aria-pressed={selected === undefined ? undefined : selected}
      onClick={onClick}
      {...rest}
    >
      {I && <I size={16} weight="fill" aria-hidden />}
      {children}
    </button>
  );
}

export function Banner({
  tone,
  icon: I,
  children,
  action,
  onDismiss,
}: {
  tone: 'warning' | 'accent' | 'danger' | 'info';
  icon?: Icon;
  children: ReactNode;
  action?: ReactNode;
  onDismiss?: () => void;
}) {
  return (
    <div className={`banner banner--${tone}`} role={tone === 'danger' ? 'alert' : 'status'}>
      {I && <I size={22} weight="fill" className="banner__icon" aria-hidden />}
      <div className="banner__body">{children}</div>
      {action}
      {onDismiss && (
        <button type="button" className="banner__close" onClick={onDismiss} aria-label="Hinweis schließen">
          ×
        </button>
      )}
    </div>
  );
}

export function EmptyState({
  icon,
  circleVar = '--accent-soft',
  iconVar = '--accent-ink',
  title,
  text,
  action,
}: {
  icon: Icon;
  circleVar?: string;
  iconVar?: string;
  title?: string;
  text: string;
  action?: ReactNode;
}) {
  return (
    <div className="empty">
      <IconCircle icon={icon} circleVar={circleVar} iconVar={iconVar} size={56} />
      {title && <p className="empty__title">{title}</p>}
      <p className="empty__text">{text}</p>
      {action}
    </div>
  );
}

/** Gruppierte Liste im iOS-Stil */
export function ListGroup({ title, footer, children }: { title?: string; footer?: ReactNode; children: ReactNode }) {
  return (
    <section className="list-group">
      {title && <h2 className="list-group__title">{title}</h2>}
      <div className="list-group__items">{children}</div>
      {footer && <p className="list-group__footer">{footer}</p>}
    </section>
  );
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div className="segmented" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          className={`segmented__item ${o.value === value ? 'segmented__item--active' : ''}`}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Externer Link (neuer Tab), mit Hinweis für Screenreader */
export function ExtLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} className="link link--ext" target="_blank" rel="noopener noreferrer">
      {children}
      <ArrowSquareOut size={14} aria-hidden />
      <span className="visually-hidden"> (öffnet eine externe Seite)</span>
    </a>
  );
}
