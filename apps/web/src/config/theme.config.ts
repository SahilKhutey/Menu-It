export type ThemeMode = 'light' | 'dark' | 'system';

export interface ThemeConfig {
  defaultMode: ThemeMode;
  storageKey: string;
}

export const themeConfig: ThemeConfig = {
  defaultMode: 'system',
  storageKey: 'menu-it-theme-mode',
};

/**
 * Inline script executed before React hydration to prevent light/dark theme flash.
 */
export const THEME_INIT_SCRIPT = `
(function() {
  try {
    var mode = localStorage.getItem('${themeConfig.storageKey}') || '${themeConfig.defaultMode}';
    var resolved = mode === 'system'
      ? (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
      : mode;
    if (resolved === 'light' || resolved === 'dark') {
      document.documentElement.dataset.theme = resolved;
      document.documentElement.style.colorScheme = resolved;
    }
  } catch (e) {}
})();
`.trim();
