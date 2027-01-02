import type { NavIconName } from '@/components/shell/NavIcon';

export interface NavigationItem {
  id: string;
  label: string;
  href: string;
  group: string;
  icon?: NavIconName;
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
    icon: 'dashboard',
    description: 'Restaurant status, launch readiness, and quick menu controls',
  },
  {
    id: 'organizations',
    label: 'Organizations',
    href: '/dashboard/organizations',
    group: 'Overview',
    icon: 'building',
    description: 'Manage hospitality organizations and members',
  },
  {
    id: 'onboarding',
    label: 'New Organization',
    href: '/onboarding/organization',
    group: 'Overview',
    icon: 'plus',
    description: 'Provision a new hospitality organization',
  },
  {
    id: 'menus',
    label: 'Menus',
    href: '/menus',
    group: 'Menu Management',
    icon: 'menu',
    description: 'Create, organize, import, and publish digital menus',
  },
  {
    id: 'products',
    label: 'Products',
    href: '/products',
    group: 'Menu Management',
    icon: 'box',
    description: 'Browse dishes and toggle real-time availability',
  },
  {
    id: 'publishing',
    label: 'Publishing',
    href: '/publishing',
    group: 'Menu Management',
    icon: 'globe',
    description: 'Control storefront visibility and custom domains',
  },
  {
    id: 'qr-codes',
    label: 'QR Codes',
    href: '/publishing/qr-codes',
    group: 'Menu Management',
    icon: 'qr',
    description: 'Generate bulk table QR codes and printable sheets',
  },
  {
    id: 'orders',
    label: 'Orders',
    href: '/orders',
    group: 'Operations',
    icon: 'receipt',
    description: 'Manage dine-in, takeaway, and delivery queues',
  },
  {
    id: 'kitchen-display',
    label: 'Kitchen Display',
    href: '/kitchen',
    group: 'Operations',
    icon: 'flame',
    description: 'Track active KOT tickets across kitchen stations',
  },
  {
    id: 'kitchen-stations',
    label: 'Kitchen Stations',
    href: '/kitchen/stations',
    group: 'Operations',
    icon: 'layers',
    description: 'Configure prep stations and item routing',
  },
  {
    id: 'finance',
    label: 'Payments & Finance',
    href: '/finance',
    group: 'Operations',
    icon: 'wallet',
    description: 'Collections, refunds, invoices, and closeouts',
  },
  {
    id: 'billing',
    label: 'SaaS Billing',
    href: '/billing',
    group: 'Operations',
    icon: 'card',
    description: 'Subscription plans, entitlements, and invoices',
  },
  {
    id: 'tables',
    label: 'Tables',
    href: '/tables',
    group: 'Operations',
    icon: 'grid',
    description: 'Floor plans, dining sessions, and table QR hub',
  },
  {
    id: 'live-floor',
    label: 'Live Floor',
    href: '/operations',
    group: 'Operations',
    icon: 'activity',
    description: 'Live seating status and active dining sessions',
  },
  {
    id: 'floor-editor',
    label: 'Floor Editor',
    href: '/operations/floors',
    group: 'Operations',
    icon: 'map',
    description: 'Configure floors, seating capacities, and coordinates',
  },
  {
    id: 'reservations',
    label: 'Reservations',
    href: '/operations/reservations',
    group: 'Operations',
    icon: 'calendar',
    description: 'Confirm bookings, check in guests, and seat parties',
  },
  {
    id: 'customers',
    label: 'Customers',
    href: '/customers',
    group: 'Engagement',
    icon: 'users',
    description: 'Guest directory, reviews, promos, loyalty, and support',
  },
  {
    id: 'staff',
    label: 'Staff & Invitations',
    href: '/staff',
    group: 'Engagement',
    icon: 'userPlus',
    description: 'Invite team members and manage workspace roles',
  },
  {
    id: 'analytics',
    label: 'Analytics',
    href: '/analytics',
    group: 'Insights',
    icon: 'chart',
    description: 'Sales, QR engagement, exports, and webhooks',
  },
  {
    id: 'settings',
    label: 'Settings',
    href: '/settings',
    group: 'System',
    icon: 'settings',
    description: 'Account, security, roles, and organization settings',
  },
  {
    id: 'profile',
    label: 'Profile & Security',
    href: '/settings/profile',
    group: 'System',
    icon: 'user',
    description: 'Personal profile and session security controls',
  },
  {
    id: 'roles',
    label: 'Roles & Permissions',
    href: '/settings/roles',
    group: 'System',
    icon: 'shield',
    description: 'Configure custom organization and branch RBAC roles',
  },
];

export const mobileQuickNavItems: Array<{
  id: string;
  label: string;
  href: string;
  icon: NavIconName;
}> = [
  { id: 'mb-dashboard', label: 'Home', href: '/dashboard', icon: 'dashboard' },
  { id: 'mb-menus', label: 'Menus', href: '/menus', icon: 'menu' },
  { id: 'mb-orders', label: 'Orders', href: '/orders', icon: 'receipt' },
  { id: 'mb-kitchen', label: 'Kitchen', href: '/kitchen', icon: 'flame' },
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
