import { type ReactNode, useId, useState } from 'react';
import { Link, useLocation } from 'wouter';
import styles from './AppLayout.module.css';

const NAV_ITEMS = [
  { href: '/', label: 'Calendario' },
  { href: '/importar', label: 'Importar' },
  { href: '/perfil', label: 'Perfil' },
] as const;

export interface AppLayoutProps {
  children: ReactNode;
  agentPanel?: ReactNode;
  agentLabel?: string;
}

export function AppLayout({
  children,
  agentPanel,
  agentLabel = 'Sugerencias del agente',
}: AppLayoutProps) {
  const [location] = useLocation();
  const [sheetOpen, setSheetOpen] = useState(false);
  const sheetId = useId();

  return (
    <div className={styles.shell}>
      <header className={styles.header}>
        <div className={styles.headerInner}>
          <Link href="/" className={styles.brand}>
            CampusMove
          </Link>
          <nav aria-label="Navegación principal" className={styles.nav}>
            {NAV_ITEMS.map((item) => {
              const isCurrent = location === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={styles.navLink}
                  aria-current={isCurrent ? 'page' : undefined}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>
      </header>

      <div className={styles.body}>
        <main className={styles.main}>{children}</main>
        <aside className={styles.agentDesktop} aria-label="Panel del agente">
          {agentPanel}
        </aside>
      </div>

      <section className={styles.agentMobileBar} aria-label="Panel del agente">
        <button
          type="button"
          className={styles.agentToggle}
          aria-expanded={sheetOpen}
          aria-controls={sheetId}
          onClick={() => setSheetOpen((open) => !open)}
        >
          <span>{agentLabel}</span>
          <span aria-hidden="true">{sheetOpen ? '⌄' : '⌃'}</span>
        </button>
        {sheetOpen ? (
          <div id={sheetId} className={styles.agentSheet}>
            {agentPanel}
          </div>
        ) : null}
      </section>
    </div>
  );
}
