import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ThemeProvider } from '@menu-it/theme-engine';
import RestaurantSettingsLayout from '@/app/dashboard/restaurants/[restaurantId]/settings/layout';
import { AuthLayout, PublicLayout } from '@/components/layout';
import { AppSidebar } from '@/components/shell/AppSidebar';
import { MobileBottomNav } from '@/components/shell/MobileBottomNav';

vi.mock('next/navigation', () => ({
  usePathname: () => '/dashboard/restaurants/rest-99/settings/branding',
  useParams: () => ({ restaurantId: 'rest-99' }),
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

describe('Application Framework UI/UX Upgrades', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('renders icon-only accessible links when AppSidebar is collapsed', () => {
    render(<AppSidebar collapsed />);

    const menusLink = screen.getByRole('link', { name: 'Menus' });
    expect(menusLink.getAttribute('title')).toBe('Menus');
    expect(menusLink.querySelector('.nav-item__label')).toBeNull();
    expect(menusLink.querySelector('svg')).toBeTruthy();
  });

  it('MobileBottomNav renders quick routes and triggers More drawer callback', async () => {
    const user = userEvent.setup();
    const onOpenMore = vi.fn();
    render(<MobileBottomNav onOpenMore={onOpenMore} />);

    expect(screen.getByRole('link', { name: 'Home' }).getAttribute('href')).toBe('/dashboard');
    expect(screen.getByRole('link', { name: 'Kitchen' }).getAttribute('href')).toBe('/kitchen');

    await user.click(screen.getByRole('button', { name: 'Open more navigation items' }));
    expect(onOpenMore).toHaveBeenCalledTimes(1);
  });

  it('PublicLayout renders unified links and toggles mobile navigation menu', async () => {
    const user = userEvent.setup();
    render(
      <PublicLayout>
        <div>Public body</div>
      </PublicLayout>,
    );

    expect(screen.getByRole('link', { name: 'Dashboard' }).getAttribute('href')).toBe('/dashboard');
    expect(screen.getByRole('link', { name: 'Get started' }).getAttribute('href')).toBe(
      '/register',
    );

    await user.click(screen.getByRole('button', { name: 'Open navigation menu' }));
    expect(screen.getByRole('navigation', { name: 'Mobile public navigation' })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Close navigation menu' }));
    expect(screen.queryByRole('navigation', { name: 'Mobile public navigation' })).toBeNull();
  });

  it('AuthLayout exposes brand mark, browse link, theme toggle, and legal footer', async () => {
    mockMatchMedia();
    const user = userEvent.setup();
    render(
      <ThemeProvider defaultMode="light">
        <AuthLayout title="Sign in">
          <div>Form</div>
        </AuthLayout>
      </ThemeProvider>,
    );

    expect(screen.getByRole('link', { name: 'Browse menus' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Privacy' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Terms' })).toBeTruthy();

    const toggle = screen.getByRole('button', { name: /Switch theme/i });
    await user.click(toggle);
    expect(toggle.textContent).toMatch(/dark/i);
  });

  it('RestaurantSettingsLayout highlights active section in secondary rail', () => {
    render(
      <RestaurantSettingsLayout>
        <div>Branding form</div>
      </RestaurantSettingsLayout>,
    );

    const nav = screen.getByRole('navigation', { name: 'Restaurant settings navigation' });
    expect(nav).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Branding & Theme' }).getAttribute('aria-current')).toBe(
      'page',
    );
    expect(screen.getByRole('link', { name: 'Business Hours' }).getAttribute('href')).toBe(
      '/dashboard/restaurants/rest-99/settings/hours',
    );
  });
});
