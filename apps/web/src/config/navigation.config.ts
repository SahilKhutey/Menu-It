export interface NavigationItem {
  id: string;
  label: string;
  href: string;
  group: string;
  description?: string;
  requiredPermissions?: string[];
  children?: NavigationItem[];
}

export const navigationItems: NavigationItem[] = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    href: '/dashboard',
    group: 'Overview',
    description: 'Restaurant status, launch readiness, and quick menu controls',
  },
  {
    id: 'organizations',
    label: 'Organizations',
    href: '/dashboard/organizations',
    group: 'Overview',
    description: 'Manage hospitality organizations and members',
  },
  {
    id: 'onboarding',
    label: 'New Organization',
    href: '/onboarding/organization',
    group: 'Overview',
    description: 'Provision a new hospitality organization',
  },
  {
    id: 'menus',
    label: 'Menus',
    href: '/menus',
    group: 'Menu Management',
  },
  {
    id: 'products',
    label: 'Products',
    href: '/products',
    group: 'Menu Management',
  },
  {
    id: 'publishing',
    label: 'Publishing',
    href: '/publishing',
    group: 'Menu Management',
  },
  {
    id: 'qr-codes',
    label: 'QR Codes',
    href: '/publishing/qr-codes',
    group: 'Menu Management',
  },
  {
    id: 'orders',
    label: 'Orders',
    href: '/orders',
    group: 'Operations',
  },
  {
    id: 'kitchen-display',
    label: 'Kitchen Display',
    href: '/kitchen',
    group: 'Operations',
  },
  {
    id: 'kitchen-stations',
    label: 'Kitchen Stations',
    href: '/kitchen/stations',
    group: 'Operations',
  },
  {
    id: 'finance',
    label: 'Payments & Finance',
    href: '/finance',
    group: 'Operations',
  },
  {
    id: 'billing',
    label: 'SaaS Billing',
    href: '/billing',
    group: 'Operations',
  },
  {
    id: 'tables',
    label: 'Tables',
    href: '/tables',
    group: 'Operations',
  },
  {
    id: 'live-floor',
    label: 'Live Floor',
    href: '/operations',
    group: 'Operations',
  },
  {
    id: 'floor-editor',
    label: 'Floor Editor',
    href: '/operations/floors',
    group: 'Operations',
  },
  {
    id: 'reservations',
    label: 'Reservations',
    href: '/operations/reservations',
    group: 'Operations',
  },
  {
    id: 'customers',
    label: 'Customers',
    href: '/customers',
    group: 'Engagement',
  },
  {
    id: 'staff',
    label: 'Staff & Invitations',
    href: '/staff',
    group: 'Engagement',
  },
  {
    id: 'analytics',
    label: 'Analytics',
    href: '/analytics',
    group: 'Insights',
  },
  {
    id: 'settings',
    label: 'Settings',
    href: '/settings',
    group: 'System',
  },
  {
    id: 'profile',
    label: 'Profile & Security',
    href: '/settings/profile',
    group: 'System',
  },
  {
    id: 'roles',
    label: 'Roles & Permissions',
    href: '/settings/roles',
    group: 'System',
  },
];

/**
 * Filter navigation items for UI display only.
 * Server-side authorization must always enforce actual route & API access.
 */
export function filterNavigationItems(
  items: NavigationItem[],
  grantedPermissions?: ReadonlySet<string> | string[],
): NavigationItem[] {
  if (!grantedPermissions) {
    return items.filter((item) => !item.requiredPermissions?.length);
  }
  const permissionSet =
    grantedPermissions instanceof Set ? grantedPermissions : new Set(grantedPermissions);

  return items.filter(
    (item) =>
      !item.requiredPermissions?.length ||
      item.requiredPermissions.every((perm) => permissionSet.has(perm)),
  );
}

const EXACT_MATCH_HREFS = new Set([
  '/',
  '/dashboard',
  '/publishing',
  '/kitchen',
  '/operations',
  '/settings',
  '/settings/profile',
]);

export function isRouteActive(pathname: string, href: string): boolean {
  if (EXACT_MATCH_HREFS.has(href)) {
    return pathname === href;
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}
