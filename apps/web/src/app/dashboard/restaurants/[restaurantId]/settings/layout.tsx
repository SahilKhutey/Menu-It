'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { useParams, usePathname } from 'next/navigation';

const RESTAURANT_SETTINGS_LINKS = [
  { segment: '', label: 'All Settings' },
  { segment: '/profile', label: 'Profile & Identity' },
  { segment: '/branding', label: 'Branding & Theme' },
  { segment: '/menu-appearance', label: 'Menu Appearance' },
  { segment: '/localization', label: 'Localization' },
  { segment: '/hours', label: 'Business Hours' },
  { segment: '/services', label: 'Service Modes' },
  { segment: '/operations', label: 'Operations' },
  { segment: '/branches', label: 'Branch Overrides' },
  { segment: '/public-profile', label: 'Public Profile' },
] as const;

export default function RestaurantSettingsLayout({ children }: { children: ReactNode }) {
  const params = useParams<{ restaurantId: string }>();
  const pathname = usePathname() ?? '';
  const baseHref = `/dashboard/restaurants/${params.restaurantId}/settings`;

  return (
    <div className="settings-layout settings-layout--with-nav">
      <aside className="settings-layout__nav" aria-label="Restaurant settings sections">
        <nav className="settings-subnav" aria-label="Restaurant settings navigation">
          {RESTAURANT_SETTINGS_LINKS.map((item) => {
            const href = `${baseHref}${item.segment}`;
            const active = item.segment === '' ? pathname === baseHref : pathname.startsWith(href);
            return (
              <Link
                key={item.segment || 'overview'}
                href={href}
                aria-current={active ? 'page' : undefined}
                className={active ? 'nav-item nav-item--active' : 'nav-item'}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
      </aside>
      <div className="settings-layout__panel">{children}</div>
    </div>
  );
}
