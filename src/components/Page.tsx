import type { ReactNode } from 'react';
import { useLocation } from 'wouter';
import { CaretLeft } from './icons';
import { goBack } from '../app/navStack';

export function Page({
  title,
  children,
  back,
  actions,
  titleExtra,
  above,
  noTabbar,
  className = '',
}: {
  title: string;
  children: ReactNode;
  /** Zurück-Ziel; true = vorige Seite im Verlauf (ohne Verlauf: Heute) */
  back?: string | true;
  actions?: ReactNode;
  titleExtra?: ReactNode;
  /** kleine Zeile über dem Titel, z. B. „‹ Heute“ */
  above?: ReactNode;
  noTabbar?: boolean;
  className?: string;
}) {
  const [, navigate] = useLocation();
  return (
    <main className={`page ${noTabbar ? 'page--no-tabbar' : ''} ${className}`}>
      {above && <div className="page__above">{above}</div>}
      <header className="page__header">
        {back && (
          <button
            type="button"
            className="icon-btn icon-btn--accent page__back"
            aria-label="Zurück"
            onClick={() => goBack(navigate, back === true ? undefined : back)}
          >
            <CaretLeft size={24} weight="bold" />
          </button>
        )}
        <h1 className="page__title">{title}</h1>
        {titleExtra}
        {actions}
      </header>
      {children}
    </main>
  );
}
