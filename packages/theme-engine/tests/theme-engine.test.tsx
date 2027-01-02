import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ThemeProvider,
  deepMerge,
  getContrastRatio,
  meetsContrastAA,
  resolveCustomization,
  useOptionalTheme,
  useTheme,
} from '../src';

function mockMatchMedia(prefersDark = false) {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: prefersDark && query.includes('dark'),
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
}

function ThemeConsumer() {
  const theme = useTheme();
  return (
    <div>
      <span data-testid="mode">{theme.mode}</span>
      <span data-testid="resolved">{theme.resolvedMode}</span>
      <button type="button" onClick={() => theme.setMode('dark')}>
        Dark
      </button>
      <button type="button" onClick={() => theme.setMode('light')}>
        Light
      </button>
    </div>
  );
}

function OptionalConsumer() {
  const theme = useOptionalTheme();
  return <span data-testid="opt">{theme ? theme.resolvedMode : 'none'}</span>;
}

describe('@menu-it/theme-engine', () => {
  afterEach(() => {
    cleanup();
    window.localStorage.clear();
    delete document.documentElement.dataset.theme;
    vi.restoreAllMocks();
  });

  it('computes WCAG 2.2 luminance contrast accurately', () => {
    expect(getContrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 1);
    expect(meetsContrastAA('#c2410c', '#ffffff')).toBe(true);
    expect(meetsContrastAA('#ea580c', '#ffffff')).toBe(false);
    expect(meetsContrastAA('#ea580c', '#ffffff', true)).toBe(true);
  });

  it('deepMerge merges nested keys immutably and resets explicit nulls', () => {
    const base = { color: { primary: '#c2410c', surface: '#ffffff' }, radius: '8px' };
    const merged = deepMerge(base, { color: { primary: '#9a3412' }, radius: null });

    expect(base.color.primary).toBe('#c2410c');
    expect(base.radius).toBe('8px');
    expect(merged).toEqual({ color: { primary: '#9a3412', surface: '#ffffff' } });
  });

  it('resolveCustomization sorts components deterministically by position', () => {
    const resolved = resolveCustomization({
      themePreset: { id: 'modern', version: '1.0', tokens: { primary: '#c2410c' } },
      themeOverrides: { accent: '#fff7ed' },
      layoutDefinition: {
        id: 'grid',
        version: '1.0',
        default_settings: { columns: 2 },
        responsive: { mobile: 1 },
      },
      componentDefinitions: new Map([
        ['hero', { id: 'hero', version: '1.0', default_props: { align: 'left' } }],
      ]),
      components: [
        {
          instance_id: 'c2',
          component_id: 'hero',
          component_version: '1.0',
          slot: 'main',
          position: 2,
          visible: false,
          props: {},
        },
        {
          instance_id: 'c1',
          component_id: 'hero',
          component_version: '1.0',
          slot: 'main',
          position: 1,
          visible: true,
          props: { title: 'Welcome' },
        },
      ],
    });

    expect(resolved.theme.tokens).toEqual({ primary: '#c2410c', accent: '#fff7ed' });
    expect(resolved.components.map((c) => c.instanceId)).toEqual(['c1', 'c2']);
    expect(resolved.components[0]?.props).toEqual({ align: 'left', title: 'Welcome' });
    expect(resolved.components[1]?.visible).toBe(false);
  });

  it('useOptionalTheme returns null outside provider and useTheme throws', () => {
    render(<OptionalConsumer />);
    expect(screen.getByTestId('opt').textContent).toBe('none');

    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(() => render(<ThemeConsumer />)).toThrow('useTheme must be used within a ThemeProvider');
  });

  it('persists mode selection to localStorage and ignores corrupt stored values', async () => {
    mockMatchMedia(false);
    window.localStorage.setItem('menu-it-theme-mode', 'invalid-value');

    const user = userEvent.setup();
    render(
      <ThemeProvider defaultMode="light">
        <ThemeConsumer />
      </ThemeProvider>,
    );

    expect(screen.getByTestId('mode').textContent).toBe('light');
    expect(document.documentElement.dataset.theme).toBe('light');

    await user.click(screen.getByRole('button', { name: 'Dark' }));
    expect(screen.getByTestId('resolved').textContent).toBe('dark');
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(window.localStorage.getItem('menu-it-theme-mode')).toBe('dark');
  });
});
