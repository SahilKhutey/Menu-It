import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ThemeProvider } from '@menu-it/theme-engine';
import {
  AuthLayout,
  DashboardLayout,
  ErrorLayout,
  PublicLayout,
  SettingsLayout,
} from '@/components/layout';

vi.mock('next/navigation', () => ({
  usePathname: () => '/dashboard/organizations',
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

describe('P01-03 Layout Engine', () => {
  beforeEach(() => {
    mockMatchMedia();
  });

  afterEach(() => {
    cleanup();
  });

  it('DashboardLayout renders the application sidebar and header', () => {
    render(
      <ThemeProvider defaultMode="light">
        <DashboardLayout>
          <div>Dashboard body</div>
        </DashboardLayout>
      </ThemeProvider>,
    );

    expect(screen.getByRole('complementary', { name: 'Primary sidebar' })).toBeTruthy();
    expect(screen.getByText('Dashboard body')).toBeTruthy();
  });

  it('AuthLayout renders centered auth card without sidebar', () => {
    render(
      <AuthLayout title="Sign in" subtitle="Access your account">
        <form>Login form</form>
      </AuthLayout>,
    );

    expect(screen.queryByRole('complementary')).toBeNull();
    expect(screen.getByRole('heading', { level: 1, name: 'Sign in' })).toBeTruthy();
    expect(screen.getByText('Access your account')).toBeTruthy();
  });

  it('PublicLayout renders public header without internal sidebar', () => {
    render(
      <PublicLayout>
        <div>Public menu</div>
      </PublicLayout>,
    );

    expect(screen.queryByRole('complementary', { name: 'Primary sidebar' })).toBeNull();
    expect(screen.getByRole('navigation', { name: 'Public navigation' })).toBeTruthy();
    expect(screen.getByText('Public menu')).toBeTruthy();
  });

  it('SettingsLayout renders title and optional settings navigation', () => {
    render(
      <SettingsLayout
        title="Restaurant Settings"
        sidebar={<nav aria-label="Settings sections">Profile</nav>}
      >
        <div>Settings form</div>
      </SettingsLayout>,
    );

    expect(screen.getByRole('heading', { level: 1, name: 'Restaurant Settings' })).toBeTruthy();
    expect(screen.getByRole('navigation', { name: 'Settings sections' })).toBeTruthy();
    expect(screen.getByText('Settings form')).toBeTruthy();
  });

  it('ErrorLayout renders accessible alert container', () => {
    render(
      <ErrorLayout
        code="404"
        title="Page not found"
        description="The requested page could not be found."
      />,
    );

    expect(screen.getByRole('alert')).toBeTruthy();
    expect(screen.getByRole('heading', { level: 1, name: 'Page not found' })).toBeTruthy();
  });
});
