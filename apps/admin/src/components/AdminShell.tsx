'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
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
 * Shared administrative console shell with skip link, section navigation, and main landmark.
 */
export function AdminShell({
  children,
  containerSize = 'lg',
  padding = '40px 24px',
}: AdminShellProps) {
  const pathname = usePathname();
  const auth = useOptionalAdminAuth();

  return (
    <div className="admin-shell">
      <SkipLink />
      <header className="admin-header">
        <div>
          <strong>Menu-It</strong>
          <span> / Platform Administration</span>
        </div>
        <nav
          aria-label="Admin sections"
          style={{ display: 'flex', alignItems: 'center', gap: '16px', flexWrap: 'wrap' }}
        >
          {ADMIN_NAV_ITEMS.map((item) => {
            const isActive = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive ? 'page' : undefined}
                style={{ fontWeight: isActive ? 600 : 400 }}
              >
                {item.label}
              </Link>
            );
          })}
          <Badge variant="outline">
            {process.env.NEXT_PUBLIC_APP_ENV?.toUpperCase() || 'CONSOLE'}
          </Badge>
          {auth?.accessToken && (
            <Button variant="outline" size="sm" onClick={() => void auth.logout()}>
              Sign Out
            </Button>
          )}
        </nav>
      </header>

      <main id="main-content" tabIndex={-1}>
        <Container size={containerSize} style={{ padding }}>
          {children}
        </Container>
      </main>
    </div>
  );
}
