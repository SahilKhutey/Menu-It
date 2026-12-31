'use client';

import { useState, type ReactNode } from 'react';
import Link from 'next/link';
import { appConfig } from '@/config/app.config';
import { AppFooter } from '@/components/shell/AppFooter';
import { BrandMark } from '@/components/shell/NavIcon';

export interface PublicLayoutProps {
  children: ReactNode;
  headerSlot?: ReactNode;
  showFooter?: boolean;
}

export function PublicLayout({ children, headerSlot, showFooter = true }: PublicLayoutProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="public-layout">
      <a href="#main-content" className="skip-to-content">
        Skip to main content
      </a>

      <header className="app-header">
        <Link
          href={appConfig.defaultHomeHref}
          className="brand"
          style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}
        >
          <BrandMark size={28} />
          <span>{appConfig.name}</span>
        </Link>

        {headerSlot ?? (
          <>
            <nav className="desktop-navigation" aria-label="Public navigation">
              <Link href="/">Home</Link>
              <Link href="/restaurants">Restaurants</Link>
              <Link href="/about">About</Link>
              <Link href="/dashboard">Dashboard</Link>
            </nav>
            <div className="public-header-actions">
              <Link href="/login" className="public-header-signin">
                Sign in
              </Link>
              <Link href="/register" className="header-action">
                Get started
              </Link>
              <button
                type="button"
                className="app-header__icon-button public-mobile-menu-trigger"
                aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
                aria-expanded={mobileOpen}
                onClick={() => setMobileOpen((prev) => !prev)}
              >
                {mobileOpen ? '✕' : '☰'}
              </button>
            </div>
          </>
        )}
      </header>

      {!headerSlot && mobileOpen && (
        <nav className="public-mobile-nav" aria-label="Mobile public navigation">
          <Link href="/" onClick={() => setMobileOpen(false)}>
            Home
          </Link>
          <Link href="/restaurants" onClick={() => setMobileOpen(false)}>
            Restaurants
          </Link>
          <Link href="/about" onClick={() => setMobileOpen(false)}>
            About
          </Link>
          <Link href="/dashboard" onClick={() => setMobileOpen(false)}>
            Dashboard
          </Link>
          <Link href="/login" onClick={() => setMobileOpen(false)}>
            Sign in
          </Link>
        </nav>
      )}

      <main id="main-content" tabIndex={-1} className="public-layout__content">
        {children}
      </main>

      {showFooter && <AppFooter />}
    </div>
  );
}
