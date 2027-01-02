'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { useOptionalTheme } from '@menu-it/theme-engine';
import { appConfig } from '@/config/app.config';
import { BrandMark } from '@/components/shell/NavIcon';

export interface AuthLayoutProps {
  children: ReactNode;
  title?: string;
  subtitle?: string;
}

export function AuthLayout({ children, title, subtitle }: AuthLayoutProps) {
  const theme = useOptionalTheme();

  const cycleTheme = () => {
    if (!theme) return;
    const next = theme.mode === 'system' ? 'light' : theme.mode === 'light' ? 'dark' : 'system';
    theme.setMode(next);
  };

  return (
    <div className="auth-layout">
      <a href="#main-content" className="skip-to-content">
        Skip to main content
      </a>
      <header className="auth-layout__header">
        <Link
          href={appConfig.defaultHomeHref}
          className="brand"
          style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}
        >
          <BrandMark size={28} />
          <span>{appConfig.name}</span>
        </Link>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <Link href="/restaurants" style={{ fontSize: 14, color: 'var(--muted-foreground)' }}>
            Browse menus
          </Link>
          {theme && (
            <button
              type="button"
              className="app-header__theme-button"
              onClick={cycleTheme}
              aria-label={`${theme.mode} — Switch theme (active: ${theme.resolvedMode})`}
            >
              <span aria-hidden="true">{theme.resolvedMode === 'dark' ? '☾' : '☀'}</span>
              <span>{theme.mode}</span>
            </button>
          )}
        </div>
      </header>
      <main id="main-content" tabIndex={-1} className="auth-layout__main">
        <section className="auth-layout__card">
          {(title || subtitle) && (
            <div className="auth-layout__heading">
              {title && <h1>{title}</h1>}
              {subtitle && <p>{subtitle}</p>}
            </div>
          )}
          <div className="auth-layout__body">{children}</div>
        </section>
      </main>
      <footer className="auth-layout__footer">
        <Link href="/privacy">Privacy</Link>
        <Link href="/terms">Terms</Link>
        <Link href="/about">About</Link>
      </footer>
    </div>
  );
}
