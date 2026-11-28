import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ThemeProvider } from '@menu-it/theme-engine';
import { AppShell, AppSidebar } from '@/components/shell';
import { filterNavigationItems, navigationItems, type NavigationItem } from '@/config/navigation.config';

let currentPath = '/dashboard/organizations';

vi.mock('next/navigation', () => ({
  usePathname: () => currentPath,
}));

function mockMatchMedia() {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
}

describe('P01-02 Navigation System', () => {
  beforeEach(() => {
    currentPath = '/dashboard/organizations';
    mockMatchMedia();
  });

  afterEach(() => {
    cleanup();
  });

  it('highlights exact and nested active routes', () => {
    currentPath = '/dashboard/organizations/org-123/members';
    render(<AppSidebar />);

    const activeLink = screen.getByRole('link', { name: 'Organizations' });
    expect(activeLink.getAttribute('aria-current')).toBe('page');

    const inactiveLink = screen.getByRole('link', { name: 'Menus' });
    expect(inactiveLink.getAttribute('aria-current')).toBeNull();
  });

  it('filters navigation items by granted permissions', () => {
    const items: NavigationItem[] = [
      ...navigationItems,
      {
        id: 'admin-roles-test',
        label: 'Admin Roles',
        href: '/settings/admin-roles',
        group: 'System',
        requiredPermissions: ['staff:invite'],
      },
    ];

    expect(filterNavigationItems(items, []).some((i) => i.id === 'admin-roles-test')).toBe(false);
    expect(
      filterNavigationItems(items, ['staff:invite']).some((i) => i.id === 'admin-roles-test'),
    ).toBe(true);
  });

  it('opens mobile drawer and closes on Escape key', async () => {
    const user = userEvent.setup();
    render(
      <ThemeProvider defaultMode="light">
        <AppShell>
          <div>Page</div>
        </AppShell>
      </ThemeProvider>,
    );

    const openBtn = screen.getByRole('button', { name: 'Open navigation menu' });
    await user.click(openBtn);

    expect(screen.getByRole('dialog', { name: 'Mobile navigation' })).toBeTruthy();

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: 'Mobile navigation' })).toBeNull();
  });
});
