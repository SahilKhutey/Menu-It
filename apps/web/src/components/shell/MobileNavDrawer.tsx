'use client';

import { useEffect, useRef } from 'react';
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

export interface MobileNavDrawerProps {
  open: boolean;
  onClose: () => void;
  items?: NavigationItem[];
  grantedPermissions?: ReadonlySet<string> | string[];
  returnFocusRef?: React.RefObject<HTMLButtonElement>;
}

export function MobileNavDrawer({
  open,
  onClose,
  items = navigationItems,
  grantedPermissions,
  returnFocusRef,
}: MobileNavDrawerProps) {
  const pathname = usePathname() ?? '/';
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (open) {
      wasOpenRef.current = true;
      closeButtonRef.current?.focus();
    } else if (wasOpenRef.current) {
      wasOpenRef.current = false;
      returnFocusRef?.current?.focus();
    }
  }, [open, returnFocusRef]);

  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) {
    return null;
  }

  const visibleItems = filterNavigationItems(items, grantedPermissions);
  const groups = Array.from(new Set(visibleItems.map((item) => item.group)));

  return (
    <div className="mobile-drawer-backdrop" onClick={onClose} role="presentation">
      <div
        id="mobile-navigation-drawer"
        role="dialog"
        aria-modal="true"
        aria-label="Mobile navigation"
        className="mobile-drawer"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mobile-drawer__header">
          <Link
            href={appConfig.dashboardHomeHref}
            className="mobile-drawer__brand"
            onClick={onClose}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}
          >
            <BrandMark size={26} />
            <span>{appConfig.shortName}</span>
          </Link>
          <button
            ref={closeButtonRef}
            type="button"
            className="mobile-drawer__close"
            onClick={onClose}
            aria-label="Close navigation menu"
          >
            ✕
          </button>
        </div>

        <nav className="mobile-drawer__nav" aria-label="Mobile main navigation">
          {groups.map((group) => (
            <section key={group} className="nav-group">
              <h2 className="nav-group__title">{group}</h2>
              <div className="nav-group__items">
                {visibleItems
                  .filter((item) => item.group === group)
                  .map((item) => {
                    const active = isRouteActive(pathname, item.href);
                    return (
                      <Link
                        key={item.id}
                        href={item.href}
                        onClick={onClose}
                        aria-current={active ? 'page' : undefined}
                        className={active ? 'nav-item nav-item--active' : 'nav-item'}
                      >
                        <NavIcon name={item.icon} />
                        <span className="nav-item__label">{item.label}</span>
                      </Link>
                    );
                  })}
              </div>
            </section>
          ))}
        </nav>

        <div className="mobile-drawer__footer">
          <Link href="/restaurants" className="nav-item" onClick={onClose}>
            <NavIcon name="globe" />
            <span className="nav-item__label">Public Directory</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
