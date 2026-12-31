import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ThemeProvider } from '@menu-it/theme-engine';
import { AdminShell } from '@/components/AdminShell';

vi.mock('next/navigation', () => ({
  usePathname: () => '/organizations',
}));

describe('AdminShell', () => {
  afterEach(() => {
    cleanup();
  });

  it('renders skip link, landmark navigation with active section, footer, and main content', () => {
    render(
      <AdminShell>
        <h1>Organization Directory</h1>
      </AdminShell>,
    );

    expect(screen.getByRole('link', { name: /Skip to/i }).getAttribute('href')).toBe(
      '#main-content',
    );
    expect(screen.getByRole('main').getAttribute('id')).toBe('main-content');

    const nav = screen.getByRole('navigation', { name: 'Admin sections' });
    expect(nav).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Organizations' }).getAttribute('aria-current')).toBe(
      'page',
    );
    expect(screen.getByRole('link', { name: 'Overview' }).getAttribute('aria-current')).toBeNull();
    expect(screen.getByRole('contentinfo').textContent).toContain('Platform Administration');
  });

  it('switches color theme when wrapped in ThemeProvider', async () => {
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

    const user = userEvent.setup();
    render(
      <ThemeProvider defaultMode="light">
        <AdminShell>
          <h1>Overview</h1>
        </AdminShell>
      </ThemeProvider>,
    );

    const toggle = screen.getByRole('button', { name: /Switch theme/i });
    await user.click(toggle);
    expect(toggle.textContent).toMatch(/dark/i);
  });
});
