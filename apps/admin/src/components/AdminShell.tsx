'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useOptionalTheme } from '@menu-it/theme-engine';
import { Badge, Button, Container, SkipLink } from '@menu-it/ui';
import { useOptionalAdminAuth } from '@/components/AdminAuthProvider';

const ADMIN_NAV_ITEMS = [
  { href: '/', label: 'Overview' },
  { href: '/organizations', label: 'Organizations' },
  { href: '/restaurants', label: 'Restaurants' },
  { href: '/branches', label: 'Branches' },
  { href: '/users', label: 'Users' },
  { href: '/governance', label: 'Governance' },
] as const;

export interface AdminShellProps {
  children: ReactNode;
  containerSize?: 'sm' | 'md' | 'lg' | 'xl';
  padding?: string;
}

/**
 * Shared administrative console shell with skip link, branded header, active pills, theme toggle, and footer.
 */
export function AdminShell({
  children,
  containerSize = 'lg',
  padding = '40px 24px',
}: AdminShellProps) {
  const pathname = usePathname();
  const auth = useOptionalAdminAuth();
  const theme = useOptionalTheme();

  const cycleTheme = () => {
    if (!theme) return;
    const next = theme.mode === 'system' ? 'light' : theme.mode === 'light' ? 'dark' : 'system';
    theme.setMode(next);
  };

  return (
    <div className="admin-shell">
      <SkipLink />
      <header className="admin-header">
        <Link href="/" className="admin-brand">
          <svg width="26" height="26" viewBox="0 0 64 64" aria-hidden="true">
            <rect width="64" height="64" rx="14" fill="#0f172a" />
            <rect x="14" y="14" width="16" height="16" rx="4" fill="#ea580c" />
            <rect x="34" y="14" width="16" height="16" rx="4" fill="#f8fafc" />
            <rect x="14" y="34" width="16" height="16" rx="4" fill="#f8fafc" />
            <rect x="34" y="34" width="16" height="16" rx="4" fill="#38bdf8" />
          </svg>
          <strong>Menu-It</strong>
          <span className="admin-brand__sub">/ Platform Admin</span>
        </Link>
        <nav aria-label="Admin sections" className="admin-nav">
          {ADMIN_NAV_ITEMS.map((item) => {
            const isActive = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive ? 'page' : undefined}
                className={isActive ? 'admin-nav__link admin-nav__link--active' : 'admin-nav__link'}
              >
                {item.label}
              </Link>
            );
          })}
          <Badge variant="outline">
            {process.env.NEXT_PUBLIC_APP_ENV?.toUpperCase() || 'CONSOLE'}
          </Badge>
          {theme && (
            <button
              type="button"
              className="admin-theme-btn"
              onClick={cycleTheme}
              aria-label={`${theme.mode} — Switch theme (active: ${theme.resolvedMode})`}
            >
              <span aria-hidden="true">{theme.resolvedMode === 'dark' ? '☾' : '☀'}</span>{' '}
              <span>{theme.mode}</span>
            </button>
          )}
          {auth?.accessToken && (
            <Button variant="outline" size="sm" onClick={() => void auth.logout()}>
              Sign Out
            </Button>
          )}
        </nav>
      </header>

      <main id="main-content" tabIndex={-1} className="admin-main">
        <Container size={containerSize} style={{ padding }}>
          {children}
        </Container>
      </main>

      <footer className="admin-footer">
        <span>Menu-It Platform Administration</span>
        <span>v0.1.0</span>
      </footer>
    </div>
  );
}
