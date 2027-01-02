'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { appConfig } from '@/config/app.config';
import {
  filterNavigationItems,
  isRouteActive,
  navigationItems,
  type NavigationItem,
} from '@/config/navigation.config';
import { BrandMark, NavIcon } from './NavIcon';

export interface AppSidebarProps {
  items?: NavigationItem[];
  grantedPermissions?: ReadonlySet<string> | string[];
  collapsed?: boolean;
  onNavigate?: () => void;
}

export function AppSidebar({
  items = navigationItems,
  grantedPermissions,
  collapsed = false,
  onNavigate,
}: AppSidebarProps) {
  const pathname = usePathname() ?? '/';
  const visibleItems = filterNavigationItems(items, grantedPermissions);
  const groups = Array.from(new Set(visibleItems.map((item) => item.group)));

  return (
    <aside
      className={collapsed ? 'app-sidebar app-sidebar--collapsed' : 'app-sidebar'}
      aria-label="Primary sidebar"
    >
      <div className="app-sidebar__brand">
        <Link
          href={appConfig.dashboardHomeHref}
          aria-label={`${appConfig.name} home`}
          className="app-sidebar__brand-link"
        >
          <BrandMark size={28} />
          {!collapsed && <span>{appConfig.shortName}</span>}
        </Link>
      </div>

      <nav className="app-sidebar__nav" aria-label="Main navigation">
        {groups.map((group) => (
          <section key={group} className="nav-group">
            {!collapsed && <h2 className="nav-group__title">{group}</h2>}
            <div className="nav-group__items">
              {visibleItems
                .filter((item) => item.group === group)
                .map((item) => {
                  const active = isRouteActive(pathname, item.href);
                  return (
                    <Link
                      key={item.id}
                      href={item.href}
                      onClick={onNavigate}
                      aria-current={active ? 'page' : undefined}
                      aria-label={collapsed ? item.label : undefined}
                      title={collapsed ? item.label : undefined}
                      className={active ? 'nav-item nav-item--active' : 'nav-item'}
                    >
                      <NavIcon name={item.icon} />
                      {!collapsed && <span className="nav-item__label">{item.label}</span>}
                    </Link>
                  );
                })}
            </div>
          </section>
        ))}
      </nav>
    </aside>
  );
}
