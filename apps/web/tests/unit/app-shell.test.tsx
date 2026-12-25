import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ThemeProvider } from '@menu-it/theme-engine';
import { AppShell, PageContainer } from '@/components/shell';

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

describe('P01-01 Application Shell', () => {
  beforeEach(() => {
    mockMatchMedia();
  });

  afterEach(() => {
    cleanup();
  });

  it('renders sidebar, header, main content, and footer (T01-T04)', () => {
    render(
      <ThemeProvider defaultMode="light">
        <AppShell headerTitle="Workspace">
          <div>Nested page content</div>
        </AppShell>
      </ThemeProvider>,
    );

    expect(screen.getByRole('complementary', { name: 'Primary sidebar' })).toBeTruthy();
    expect(screen.getByRole('banner')).toBeTruthy();
    expect(screen.getByRole('main')).toBeTruthy();
    expect(screen.getByRole('contentinfo')).toBeTruthy();
    expect(screen.getByText('Nested page content')).toBeTruthy();
  });

  it('provides accessible skip link and focusable main content (T07)', () => {
    render(
      <ThemeProvider defaultMode="light">
        <AppShell>
          <div>Content</div>
        </AppShell>
      </ThemeProvider>,
    );

    const skipLink = screen.getByRole('link', { name: 'Skip to main content' });
    expect(skipLink.getAttribute('href')).toBe('#main-content');
    const main = screen.getByRole('main');
    expect(main.getAttribute('id')).toBe('main-content');
    expect(main.getAttribute('tabindex')).toBe('-1');
  });

  it('toggles sidebar collapsed state from header button', async () => {
    const user = userEvent.setup();
    render(
      <ThemeProvider defaultMode="light">
        <AppShell>
          <div>Content</div>
        </AppShell>
      </ThemeProvider>,
    );

    const toggle = screen.getByRole('button', { name: 'Collapse sidebar' });
    await user.click(toggle);
    expect(screen.getByRole('button', { name: 'Expand sidebar' })).toBeTruthy();
  });

  it('renders PageContainer with title, description, breadcrumbs, and actions', () => {
    render(
      <PageContainer
        title="Organizations"
        description="Manage hospitality organizations"
        breadcrumbs={[{ label: 'Dashboard', href: '/dashboard/organizations' }, { label: 'List' }]}
        actions={<button type="button">Create</button>}
      >
        <div>Body</div>
      </PageContainer>,
    );

    expect(screen.getByRole('heading', { level: 1, name: 'Organizations' })).toBeTruthy();
    expect(screen.getByText('Manage hospitality organizations')).toBeTruthy();
    expect(screen.getByRole('navigation', { name: 'Breadcrumb' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Create' })).toBeTruthy();
  });
});
