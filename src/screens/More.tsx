// „Mehr“ (9.6): gruppierte Liste im iOS-Stil.
import type { CSSProperties } from 'react';
import { Link } from 'wouter';
import { Page } from '../components/Page';
import { ListGroup } from '../components/ui';
import { CaretRight, type Icon } from '../components/icons';
import { MORE_ITEMS } from './moreItems';
import { useStoredTheme } from '../db/theme';
import { themeName } from '../lib/themes';

export function MoreRow({
  href,
  icon: I,
  label,
  value,
  iconBg,
  iconFg,
}: {
  href: string;
  icon: Icon;
  label: string;
  value?: string;
  iconBg?: string;
  iconFg?: string;
}) {
  const style = { '--row-icon-bg': iconBg ? `var(${iconBg})` : undefined, '--row-icon-fg': iconFg ? `var(${iconFg})` : undefined } as CSSProperties;
  return (
    <Link href={href} className="list-row list-row--icon">
      <span className="list-row__icon" style={style}>
        <I size={18} weight="fill" />
      </span>
      <span className="list-row__main">
        <span className="list-row__title">{label}</span>
      </span>
      {value && <span className="list-row__value">{value}</span>}
      <CaretRight size={16} className="list-row__chevron" aria-hidden />
    </Link>
  );
}

export function More() {
  const theme = useStoredTheme();
  return (
    <Page title="Mehr">
      {MORE_ITEMS.map((g) => (
        <ListGroup key={g.title} title={g.title}>
          {g.items.map((it) => (
            <MoreRow key={it.href} {...it} value={it.href === '/mehr/design' && theme ? themeName(theme) : undefined} />
          ))}
        </ListGroup>
      ))}
      <p className="muted small center">Happen · Version {__APP_VERSION__}</p>
    </Page>
  );
}
