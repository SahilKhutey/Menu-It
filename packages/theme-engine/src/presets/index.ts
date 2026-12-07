import type { ThemeDefinition } from '../types/theme';

export const platformLight: ThemeDefinition = {
  id: 'platform-light',
  name: 'Platform Light',
  version: 1,
  isRestaurantTheme: false,
  colors: {
    background: '#ffffff',
    foreground: '#171717',
    surface: '#ffffff',
    surfaceMuted: '#f5f5f5',
    primary: '#2563eb',
    primaryForeground: '#ffffff',
    secondary: '#f5f5f5',
    secondaryForeground: '#262626',
    muted: '#f5f5f5',
    mutedForeground: '#525252',
    border: '#e5e5e5',
    input: '#d4d4d4',
    ring: '#2563eb',
    accent: '#eff6ff',
    accentForeground: '#1d4ed8',
    destructive: '#dc2626',
    destructiveForeground: '#ffffff',
    success: '#15803d',
    successForeground: '#ffffff',
    warning: '#b45309',
    warningForeground: '#ffffff',
    info: '#0369a1',
    infoForeground: '#ffffff',
  },
  typography: {
    fontFamily: 'Arial, Helvetica, -apple-system, sans-serif',
    baseFontSize: '16px',
  },
  radii: {
    card: '0.75rem',
    button: '0.5rem',
    input: '0.5rem',
  },
};

export const platformDark: ThemeDefinition = {
  id: 'platform-dark',
  name: 'Platform Dark',
  version: 1,
  isRestaurantTheme: false,
  colors: {
    background: '#171717',
    foreground: '#fafafa',
    surface: '#262626',
    surfaceMuted: '#303030',
    primary: '#60a5fa',
    primaryForeground: '#0f172a',
    secondary: '#303030',
    secondaryForeground: '#fafafa',
    muted: '#303030',
    mutedForeground: '#a3a3a3',
    border: '#404040',
    input: '#525252',
    ring: '#60a5fa',
    accent: '#1e3a5f',
    accentForeground: '#bfdbfe',
    destructive: '#f87171',
    destructiveForeground: '#450a0a',
    success: '#4ade80',
    successForeground: '#052e16',
    warning: '#fbbf24',
    warningForeground: '#451a03',
    info: '#38bdf8',
    infoForeground: '#082f49',
  },
  typography: {
    fontFamily: 'Arial, Helvetica, -apple-system, sans-serif',
    baseFontSize: '16px',
  },
  radii: {
    card: '0.75rem',
    button: '0.5rem',
    input: '0.5rem',
  },
};

export const bistroClassic: ThemeDefinition = {
  id: 'bistro-classic',
  name: 'Bistro Classic',
  version: 1,
  isRestaurantTheme: true,
  colors: {
    background: '#fdfbf7',
    foreground: '#291b15',
    surface: '#ffffff',
    surfaceMuted: '#f5efe6',
    primary: '#881337',
    primaryForeground: '#ffffff',
    secondary: '#f3e8df',
    secondaryForeground: '#3c180d',
    muted: '#f5efe6',
    mutedForeground: '#6e584f',
    border: '#e4d6c8',
    input: '#d4c2b2',
    ring: '#881337',
    accent: '#ffe4e6',
    accentForeground: '#9f1239',
    destructive: '#dc2626',
    destructiveForeground: '#ffffff',
    success: '#15803d',
    successForeground: '#ffffff',
    warning: '#b45309',
    warningForeground: '#ffffff',
    info: '#0369a1',
    infoForeground: '#ffffff',
  },
  typography: {
    fontFamily: 'Georgia, Cambria, "Times New Roman", serif',
    baseFontSize: '16px',
  },
  radii: {
    card: '0.5rem',
    button: '0.25rem',
    input: '0.25rem',
  },
};

export const modernMinimal: ThemeDefinition = {
  id: 'modern-minimal',
  name: 'Modern Minimal',
  version: 1,
  isRestaurantTheme: true,
  colors: {
    background: '#ffffff',
    foreground: '#09090b',
    surface: '#ffffff',
    surfaceMuted: '#f4f4f5',
    primary: '#18181b',
    primaryForeground: '#fafafa',
    secondary: '#f4f4f5',
    secondaryForeground: '#18181b',
    muted: '#f4f4f5',
    mutedForeground: '#71717a',
    border: '#e4e4e7',
    input: '#d4d4d8',
    ring: '#18181b',
    accent: '#f4f4f5',
    accentForeground: '#18181b',
    destructive: '#dc2626',
    destructiveForeground: '#ffffff',
    success: '#16a34a',
    successForeground: '#ffffff',
    warning: '#d97706',
    warningForeground: '#ffffff',
    info: '#0284c7',
    infoForeground: '#ffffff',
  },
  typography: {
    fontFamily: '"Helvetica Neue", Arial, sans-serif',
    baseFontSize: '15px',
  },
  radii: {
    card: '0.25rem',
    button: '0.25rem',
    input: '0.25rem',
  },
};

export interface RestaurantThemePresetSummary {
  id: string;
  name: string;
  description: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  backgroundColor: string;
  textColor: string;
  fontFamily: (typeof SUPPORTED_RESTAURANT_FONTS)[number];
  borderRadius: (typeof BORDER_RADIUS_OPTIONS)[number]['value'];
}

export const SUPPORTED_RESTAURANT_FONTS = [
  'Inter',
  'Lora',
  'Poppins',
  'Roboto',
  'Playfair Display',
] as const;

export const BORDER_RADIUS_OPTIONS = [
  { value: 'none', label: 'Square (0px)', css: '0px', cardRem: '0.25rem', btnRem: '0.25rem' },
  { value: 'small', label: 'Subtle (4px)', css: '4px', cardRem: '0.25rem', btnRem: '0.25rem' },
  { value: 'medium', label: 'Rounded (8px)', css: '8px', cardRem: '0.5rem', btnRem: '0.5rem' },
  { value: 'large', label: 'Soft (14px)', css: '14px', cardRem: '0.75rem', btnRem: '0.75rem' },
  { value: 'full', label: 'Pill (20px)', css: '20px', cardRem: '1rem', btnRem: '9999px' },
] as const;

export function resolveBorderRadiusCss(token?: string | null): string {
  const match = BORDER_RADIUS_OPTIONS.find((item) => item.value === token);
  return match?.css ?? '8px';
}

function createRestaurantPreset(summary: RestaurantThemePresetSummary): ThemeDefinition {
  const radiusCfg =
    BORDER_RADIUS_OPTIONS.find((r) => r.value === summary.borderRadius) ?? BORDER_RADIUS_OPTIONS[2];
  return {
    id: summary.id,
    name: summary.name,
    version: 1,
    isRestaurantTheme: true,
    colors: {
      background: summary.backgroundColor,
      foreground: summary.textColor,
      surface: '#ffffff',
      surfaceMuted: summary.accentColor,
      primary: summary.primaryColor,
      primaryForeground: '#ffffff',
      secondary: summary.secondaryColor,
      secondaryForeground: '#ffffff',
      muted: summary.accentColor,
      mutedForeground: '#52525b',
      border: '#e5e7eb',
      input: '#d4d4d8',
      ring: summary.primaryColor,
      accent: summary.accentColor,
      accentForeground: summary.primaryColor,
      destructive: '#dc2626',
      destructiveForeground: '#ffffff',
      success: '#16a34a',
      successForeground: '#ffffff',
      warning: '#d97706',
      warningForeground: '#ffffff',
      info: '#2563eb',
      infoForeground: '#ffffff',
    },
    typography: {
      fontFamily: summary.fontFamily,
      headingFontFamily: summary.fontFamily,
      baseFontSize: '16px',
    },
    radii: {
      card: radiusCfg.cardRem,
      button: radiusCfg.btnRem,
      input: '0.5rem',
    },
  };
}

export const RESTAURANT_THEME_PRESETS: readonly RestaurantThemePresetSummary[] = [
  {
    id: 'luxury',
    name: 'Luxury',
    description: 'Warm ivory paper, deep burgundy accents, and editorial serif headings.',
    primaryColor: '#7C1D3A',
    secondaryColor: '#92400E',
    accentColor: '#FEF3C7',
    backgroundColor: '#FDFBF7',
    textColor: '#291B15',
    fontFamily: 'Playfair Display',
    borderRadius: 'medium',
  },
  {
    id: 'minimal',
    name: 'Minimal',
    description: 'Clean monochrome typography and understated hairline surfaces.',
    primaryColor: '#18181B',
    secondaryColor: '#52525B',
    accentColor: '#F4F4F5',
    backgroundColor: '#FFFFFF',
    textColor: '#09090B',
    fontFamily: 'Inter',
    borderRadius: 'small',
  },
  {
    id: 'rustic',
    name: 'Rustic',
    description: 'Earthy terracotta and olive tones suited for trattorias and grill houses.',
    primaryColor: '#9A3412',
    secondaryColor: '#3F6212',
    accentColor: '#FFEDD5',
    backgroundColor: '#FFFBF5',
    textColor: '#291D16',
    fontFamily: 'Lora',
    borderRadius: 'medium',
  },
  {
    id: 'vibrant',
    name: 'Vibrant',
    description: 'High-contrast tropical teal and spice tones for casual and street dining.',
    primaryColor: '#0F766E',
    secondaryColor: '#C2410C',
    accentColor: '#CCFBF1',
    backgroundColor: '#FFFFFF',
    textColor: '#0F172A',
    fontFamily: 'Poppins',
    borderRadius: 'large',
  },
  {
    id: 'contemporary',
    name: 'Contemporary',
    description: 'Fresh botanical green and sunlit amber crafted for modern cafes.',
    primaryColor: '#174A3A',
    secondaryColor: '#EA580C',
    accentColor: '#ECFDF5',
    backgroundColor: '#FFFFFF',
    textColor: '#171717',
    fontFamily: 'Inter',
    borderRadius: 'medium',
  },
  {
    id: 'editorial',
    name: 'Editorial',
    description: 'Crisp newsprint palette with sharp corners for tasting menus and wine lists.',
    primaryColor: '#1E293B',
    secondaryColor: '#B45309',
    accentColor: '#F1F5F9',
    backgroundColor: '#FAF9F6',
    textColor: '#0F172A',
    fontFamily: 'Playfair Display',
    borderRadius: 'none',
  },
];

export const luxuryTheme = createRestaurantPreset(RESTAURANT_THEME_PRESETS[0]);
export const minimalTheme = createRestaurantPreset(RESTAURANT_THEME_PRESETS[1]);
export const rusticTheme = createRestaurantPreset(RESTAURANT_THEME_PRESETS[2]);
export const vibrantTheme = createRestaurantPreset(RESTAURANT_THEME_PRESETS[3]);
export const contemporaryTheme = createRestaurantPreset(RESTAURANT_THEME_PRESETS[4]);
export const editorialTheme = createRestaurantPreset(RESTAURANT_THEME_PRESETS[5]);

export const themePresets = {
  platformLight,
  platformDark,
  bistroClassic,
  modernMinimal,
  luxury: luxuryTheme,
  minimal: minimalTheme,
  rustic: rusticTheme,
  vibrant: vibrantTheme,
  contemporary: contemporaryTheme,
  editorial: editorialTheme,
} as const;
