import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AdminShell } from '@/components/AdminShell';

vi.mock('next/navigation', () => ({
  usePathname: () => '/organizations',
}));

describe('AdminShell', () => {
  afterEach(() => {
    cleanup();
  });

  it('renders skip link, landmark navigation with active section, and main content', () => {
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
  });
});
