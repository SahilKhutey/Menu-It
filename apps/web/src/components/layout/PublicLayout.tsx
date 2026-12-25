import type { ReactNode } from 'react';
import Link from 'next/link';
import { appConfig } from '@/config/app.config';
import { AppFooter } from '@/components/shell/AppFooter';

export interface PublicLayoutProps {
  children: ReactNode;
  headerSlot?: ReactNode;
  showFooter?: boolean;
}

export function PublicLayout({ children, headerSlot, showFooter = true }: PublicLayoutProps) {
  return (
    <div className="public-layout">
      <a href="#main-content" className="skip-to-content">
        Skip to main content
      </a>

      <header className="app-header">
        <Link href={appConfig.defaultHomeHref} className="brand">
          {appConfig.name}
        </Link>
        {headerSlot ?? (
          <>
            <nav className="desktop-navigation" aria-label="Public navigation">
              <Link href="/">Home</Link>
              <Link href="/dashboard/organizations">Dashboard</Link>
            </nav>
            <Link href="/onboarding/organization" className="header-action">
              Get started
            </Link>
          </>
        )}
      </header>

      <main id="main-content" tabIndex={-1} className="public-layout__content">
        {children}
      </main>

      {showFooter && <AppFooter />}
    </div>
  );
}
