'use client';

import type { ReactNode } from 'react';
import { useTheme } from '@menu-it/theme-engine';

export interface AppHeaderProps {
  title?: string;
  onOpenMobileMenu?: () => void;
  mobileMenuOpen?: boolean;
  mobileMenuButtonRef?: React.RefObject<HTMLButtonElement>;
  onToggleSidebar?: () => void;
  sidebarCollapsed?: boolean;
  onOpenCommandPalette?: () => void;
  contextSelector?: ReactNode;
  notificationsSlot?: ReactNode;
  userMenuSlot?: ReactNode;
}

export function AppHeader({
  title,
  onOpenMobileMenu,
  mobileMenuOpen = false,
  mobileMenuButtonRef,
  onToggleSidebar,
  sidebarCollapsed = false,
  onOpenCommandPalette,
  contextSelector,
  notificationsSlot,
  userMenuSlot,
}: AppHeaderProps) {
  const { mode, resolvedMode, setMode } = useTheme();

  const cycleTheme = () => {
    const next = mode === 'system' ? 'light' : mode === 'light' ? 'dark' : 'system';
    setMode(next);
  };

  return (
    <header className="app-shell__header">
      <div className="app-shell__header-left">
        {onOpenMobileMenu && (
          <button
            ref={mobileMenuButtonRef}
            type="button"
            className="app-header__icon-button app-header__mobile-trigger"
            onClick={onOpenMobileMenu}
            aria-label="Open navigation menu"
            aria-expanded={mobileMenuOpen}
            aria-controls="mobile-navigation-drawer"
          >
            ☰
          </button>
        )}

        {onToggleSidebar && (
          <button
            type="button"
            className="app-header__icon-button app-header__desktop-trigger"
            onClick={onToggleSidebar}
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-expanded={!sidebarCollapsed}
          >
            {sidebarCollapsed ? '→' : '←'}
          </button>
        )}

        {title && <span className="app-header__title">{title}</span>}
        {contextSelector && <div className="app-header__context">{contextSelector}</div>}
      </div>

      <div className="app-shell__header-right">
        {onOpenCommandPalette && (
          <button
            type="button"
            className="app-header__theme-button"
            onClick={onOpenCommandPalette}
            aria-label="Jump — quick navigation (Ctrl+K)"
            title="Quick navigation (Ctrl+K)"
          >
            <span aria-hidden="true">⌕</span> <span>Jump</span>
          </button>
        )}
        {notificationsSlot}
        <button
          type="button"
          className="app-header__theme-button"
          onClick={cycleTheme}
          aria-label={`${mode} — Switch theme (active: ${resolvedMode})`}
          title={`Theme: ${mode} (${resolvedMode})`}
        >
          <span aria-hidden="true">{resolvedMode === 'dark' ? '☾' : '☀'}</span> <span>{mode}</span>
        </button>
        {userMenuSlot}
      </div>
    </header>
  );
}
