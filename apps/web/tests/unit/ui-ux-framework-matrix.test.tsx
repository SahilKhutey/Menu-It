import { readFileSync } from 'node:fs';
import path from 'node:path';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ThemeProvider, getContrastRatio } from '@menu-it/theme-engine';
import { AuthGuard } from '@/components/framework';
import { AppShell } from '@/components/shell/AppShell';
import {
  AppCapabilitiesProvider,
  useAppCapabilities,
} from '@/providers/AppCapabilitiesProvider';

const pushMock = vi.fn();
let authMockState: { status: 'loading' | 'authenticated' | 'unauthenticated'; accessToken: string | null } = {
  status: 'unauthenticated',
  accessToken: null,
};

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: pushMock }),
  usePathname: () => '/orders',
}));

vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => authMockState,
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

function parseThemeBlock(css: string, selectorRegex: RegExp): Record<string, string> {
  const match = css.match(selectorRegex);
  if (!match?.[1]) {
    throw new Error(`Could not locate CSS block matching ${selectorRegex}`);
  }
  const tokens: Record<string, string> = {};
  for (const line of match[1].matchAll(/(--[a-z-]+)\s*:\s*(#[0-9a-fA-F]{6})\s*;/g)) {
    if (line[1] && line[2]) {
      tokens[line[1]] = line[2];
    }
  }
  return tokens;
}

function CapabilitiesProbe() {
  const { capabilities, loaded, isModuleEnabled } = useAppCapabilities();
  return (
    <div>
      <span data-testid="loaded">{String(loaded)}</span>
      <span data-testid="gateway">{capabilities?.payments.gateway_mode ?? 'fallback'}</span>
      <span data-testid="kitchen">{String(isModuleEnabled('kitchen'))}</span>
      <span data-testid="unknown">{String(isModuleEnabled('nonexistent'))}</span>
    </div>
  );
}

describe('UI/UX Framework Matrix', () => {
  afterEach(() => {
    cleanup();
    pushMock.mockReset();
    authMockState = { status: 'unauthenticated', accessToken: null };
    vi.restoreAllMocks();
  });

  it('enforces WCAG 2.2 AA (>= 4.5:1) contrast on all light and dark semantic token pairs', () => {
    const cssPath = path.resolve(
      __dirname,
      '../../../../packages/design-tokens/src/semantic/theme.css',
    );
    const css = readFileSync(cssPath, 'utf-8');
    const light = parseThemeBlock(css, /:root,\s*\[data-theme="light"\]\s*\{([\s\S]*?)\}/);
    const dark = parseThemeBlock(css, /\[data-theme="dark"\]\s*\{([\s\S]*?)\}/);

    const pairs: Array<[string, string]> = [
      ['--foreground', '--background'],
      ['--card-foreground', '--card'],
      ['--primary-foreground', '--primary'],
      ['--primary-foreground', '--primary-hover'],
      ['--secondary-foreground', '--secondary'],
      ['--muted-foreground', '--muted'],
      ['--accent-foreground', '--accent'],
      ['--success-foreground', '--success'],
      ['--warning-foreground', '--warning'],
      ['--destructive-foreground', '--destructive'],
      ['--info-foreground', '--info'],
    ];

    for (const [modeName, tokens] of [
      ['light', light],
      ['dark', dark],
    ] as const) {
      for (const [fg, bg] of pairs) {
        const fgHex = tokens[fg];
        const bgHex = tokens[bg];
        expect(fgHex, `${modeName} missing ${fg}`).toBeTruthy();
        expect(bgHex, `${modeName} missing ${bg}`).toBeTruthy();
        const ratio = getContrastRatio(fgHex!, bgHex!);
        expect(ratio, `${modeName} ${fg} (${fgHex}) on ${bg} (${bgHex}) = ${ratio.toFixed(2)}`).toBeGreaterThanOrEqual(
          4.5,
        );
      }
    }
  });

  it('AppShell toggles sidebar collapse, CommandPalette via Ctrl+K, and MobileNavDrawer lifecycle', async () => {
    mockMatchMedia();
    const user = userEvent.setup();
    render(
      <ThemeProvider defaultMode="light">
        <AppShell headerTitle="Operations">
          <div>Workspace content</div>
        </AppShell>
      </ThemeProvider>,
    );

    // Sidebar collapse / expand toggles aria-expanded and icon-only rendering
    const collapseBtn = screen.getByRole('button', { name: 'Collapse sidebar' });
    expect(collapseBtn.getAttribute('aria-expanded')).toBe('true');
    await user.click(collapseBtn);
    const expandBtn = screen.getByRole('button', { name: 'Expand sidebar' });
    expect(expandBtn.getAttribute('aria-expanded')).toBe('false');
    await user.click(expandBtn);
    expect(screen.getByRole('button', { name: 'Collapse sidebar' }).getAttribute('aria-expanded')).toBe(
      'true',
    );

    // Global Ctrl+K opens and toggles CommandPalette
    expect(screen.queryByRole('dialog', { name: 'Quick navigation' })).toBeNull();
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true }));
    });
    expect(screen.getByRole('searchbox', { name: 'Jump to page or module' })).toBeTruthy();
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true }));
    });
    expect(screen.queryByRole('searchbox', { name: 'Jump to page or module' })).toBeNull();

    // Mobile drawer opens, closes on Escape, and also closes on backdrop click
    const mobileTrigger = screen.getByRole('button', { name: 'Open navigation menu' });
    await user.click(mobileTrigger);
    expect(screen.getByRole('dialog', { name: 'Mobile navigation' })).toBeTruthy();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: 'Mobile navigation' })).toBeNull();

    await user.click(mobileTrigger);
    const backdrop = screen.getByRole('presentation');
    await user.click(backdrop);
    expect(screen.queryByRole('dialog', { name: 'Mobile navigation' })).toBeNull();
  });

  it('AuthGuard handles loading, unauthenticated redirect link, and authenticated access', () => {
    authMockState = { status: 'loading', accessToken: null };
    const { rerender } = render(
      <AuthGuard>
        <span>Protected workspace</span>
      </AuthGuard>,
    );
    expect(screen.getByRole('status', { name: 'Checking session' })).toBeTruthy();

    authMockState = { status: 'unauthenticated', accessToken: null };
    rerender(
      <AuthGuard>
        <span>Protected workspace</span>
      </AuthGuard>,
    );
    expect(screen.queryByText('Protected workspace')).toBeNull();
    expect(screen.getByRole('link', { name: 'Sign In' }).getAttribute('href')).toBe(
      '/login?next=%2Forders',
    );

    authMockState = { status: 'authenticated', accessToken: 'tok-ok' };
    rerender(
      <AuthGuard>
        <span>Protected workspace</span>
      </AuthGuard>,
    );
    expect(screen.getByText('Protected workspace')).toBeTruthy();
  });

  it('AppCapabilitiesProvider hydrates runtime capabilities and degrades gracefully on error', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          application: 'Menu-It',
          version: '0.1.0',
          environment: 'test',
          api_prefix: '/api/v1',
          defaults: { locale: 'en', timezone: 'Asia/Kolkata', currency: 'INR' },
          payments: {
            enabled: true,
            gateway_mode: 'disabled',
            online_payments_enabled: false,
            provider: 'cash',
          },
          notifications: { email_enabled: false, email_provider: 'console' },
          storage: { backend: 'local', max_upload_bytes: 10485760 },
          rate_limit_enabled: true,
          modules: ['menus', 'kitchen'],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const { unmount } = render(
      <AppCapabilitiesProvider>
        <CapabilitiesProbe />
      </AppCapabilitiesProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('loaded').textContent).toBe('true');
    });
    expect(screen.getByTestId('gateway').textContent).toBe('disabled');
    expect(screen.getByTestId('kitchen').textContent).toBe('true');
    expect(screen.getByTestId('unknown').textContent).toBe('false');
    unmount();

    fetchSpy.mockRejectedValueOnce(new TypeError('Offline'));
    render(
      <AppCapabilitiesProvider>
        <CapabilitiesProbe />
      </AppCapabilitiesProvider>,
    );
    await waitFor(() => {
      expect(screen.getByTestId('loaded').textContent).toBe('true');
    });
    expect(screen.getByTestId('gateway').textContent).toBe('fallback');
    expect(screen.getByTestId('kitchen').textContent).toBe('true');
  });
});
