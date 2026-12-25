'use client';

import { useRef, useState, type ReactNode } from 'react';
import { AppFooter } from './AppFooter';
import { AppHeader } from './AppHeader';
import { AppSidebar } from './AppSidebar';
import { MainContent } from './MainContent';
import { MobileNavDrawer } from './MobileNavDrawer';
import type { NavigationItem } from '@/config/navigation.config';

export interface AppShellProps {
  children: ReactNode;
  headerTitle?: string;
  navigationItems?: NavigationItem[];
  grantedPermissions?: ReadonlySet<string> | string[];
  contextSelector?: ReactNode;
  notificationsSlot?: ReactNode;
  userMenuSlot?: ReactNode;
  overlaySlot?: ReactNode;
  showFooter?: boolean;
}

export function AppShell({
  children,
  headerTitle,
  navigationItems,
  grantedPermissions,
  contextSelector,
  notificationsSlot,
  userMenuSlot,
  overlaySlot,
  showFooter = true,
}: AppShellProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const mobileMenuButtonRef = useRef<HTMLButtonElement>(null);

  return (
    <div className="app-shell-frame">
      <a href="#main-content" className="skip-to-content">
        Skip to main content
      </a>

      <AppSidebar
        items={navigationItems}
        grantedPermissions={grantedPermissions}
        collapsed={sidebarCollapsed}
      />

      <MobileNavDrawer
        open={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
        items={navigationItems}
        grantedPermissions={grantedPermissions}
        returnFocusRef={mobileMenuButtonRef}
      />

      <div className="app-shell__main">
        <AppHeader
          title={headerTitle}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          mobileMenuOpen={mobileMenuOpen}
          mobileMenuButtonRef={mobileMenuButtonRef}
          onToggleSidebar={() => setSidebarCollapsed((prev) => !prev)}
          sidebarCollapsed={sidebarCollapsed}
          contextSelector={contextSelector}
          notificationsSlot={notificationsSlot}
          userMenuSlot={userMenuSlot}
        />

        <MainContent>{children}</MainContent>

        {showFooter && <AppFooter />}
      </div>

      {overlaySlot}
    </div>
  );
}
