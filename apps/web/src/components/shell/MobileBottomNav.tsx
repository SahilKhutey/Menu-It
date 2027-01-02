'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { isRouteActive, mobileQuickNavItems } from '@/config/navigation.config';
import { NavIcon } from './NavIcon';

export interface MobileBottomNavProps {
  onOpenMore: () => void;
}

export function MobileBottomNav({ onOpenMore }: MobileBottomNavProps) {
  const pathname = usePathname() ?? '/';

  return (
    <nav className="mobile-bottom-nav no-print" aria-label="Quick mobile navigation">
      {mobileQuickNavItems.map((item) => {
        const active = isRouteActive(pathname, item.href);
        return (
          <Link
            key={item.id}
            href={item.href}
            aria-current={active ? 'page' : undefined}
            className={
              active
                ? 'mobile-bottom-nav__item mobile-bottom-nav__item--active'
                : 'mobile-bottom-nav__item'
            }
          >
            <NavIcon name={item.icon} size={20} />
            <span>{item.label}</span>
          </Link>
        );
      })}
      <button
        type="button"
        onClick={onOpenMore}
        className="mobile-bottom-nav__item"
        aria-label="Open more navigation items"
      >
        <NavIcon name="grid" size={20} />
        <span>More</span>
      </button>
    </nav>
  );
}
