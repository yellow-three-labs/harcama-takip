/**
 * Tema belirteçleri (design tokens).
 * Iki palet: light (daisyUI "corporate" esinli) ve dark (daisyUI "dark" esinli).
 * Renkler daisyUI'den aynen alınıyor.
 */

export const lightTokens = {
  colors: {
    background: '#f4f6f9',
    surface: '#ffffff',
    surfaceAlt: '#eef1f5',
    border: '#e3e7ed',
    text: '#1f2937',
    textMuted: '#6b7280',
    textOnPrimary: '#ffffff',
    primary: '#2563eb',
    primarySoft: '#e8efff',
    income: '#15803d',
    incomeSoft: '#e7f6ec',
    expense: '#dc2626',
    expenseSoft: '#fdecec',
    warning: '#92400e',
    warningSoft: '#fef3c7',
    danger: '#dc2626',
    tabInactive: '#8a94a3',
    overlay: 'rgba(15,20,26,0.45)',
    // Grafik renkleri (açık tema için daha koyu tonlar)
    chartColors: [
      '#2563eb', // primary blue
      '#15803d', // income green
      '#dc2626', // expense red
      '#92400e', // warning amber
      '#7c3aed', // violet
      '#0891b2', // cyan
      '#ea580c', // orange
      '#be185d', // pink
    ],
  },
  spacing: {
    xs: 4,
    sm: 8,
    md: 12,
    lg: 16,
    xl: 24,
  },
  radius: {
    sm: 8,
    md: 12,
    lg: 16,
    pill: 999,
  },
  font: {
    caption: 12,
    body: 15,
    title: 17,
    heading: 20,
    display: 30,
  },
} as const;

export const darkTokens = {
  colors: {
    background: '#0f141a',
    surface: '#1a2028',
    surfaceAlt: '#232b35',
    border: '#2e3742',
    text: '#e6e9ee',
    textMuted: '#9aa4b2',
    textOnPrimary: '#ffffff',
    primary: '#5b8def',
    primarySoft: '#1e2a44',
    income: '#4ade80',
    incomeSoft: '#14291c',
    expense: '#f87171',
    expenseSoft: '#341a1a',
    warning: '#fcd34d',
    warningSoft: '#3a2e10',
    danger: '#f87171',
    tabInactive: '#6b7685',
    overlay: 'rgba(0,0,0,0.6)',
    // Grafik renkleri (koyu tema için daha açık tonlar)
    chartColors: [
      '#5b8def', // primary blue (lighter)
      '#4ade80', // income green (lighter)
      '#f87171', // expense red (lighter)
      '#fcd34d', // warning amber (lighter)
      '#a78bfa', // violet (lighter)
      '#22d3ee', // cyan (lighter)
      '#fb923c', // orange (lighter)
      '#f472b6', // pink (lighter)
    ],
  },
  spacing: {
    xs: 4,
    sm: 8,
    md: 12,
    lg: 16,
    xl: 24,
  },
  radius: {
    sm: 8,
    md: 12,
    lg: 16,
    pill: 999,
  },
  font: {
    caption: 12,
    body: 15,
    title: 17,
    heading: 20,
    display: 30,
  },
} as const;

export type ThemeColors = typeof lightTokens.colors;
export type ThemeSpacing = typeof lightTokens.spacing;
export type ThemeRadius = typeof lightTokens.radius;
export type ThemeFont = typeof lightTokens.font;

export type Theme = {
  colors: ThemeColors;
  spacing: ThemeSpacing;
  radius: ThemeRadius;
  font: ThemeFont;
  scheme: 'light' | 'dark';
};

export type ThemePreference = 'system' | 'light' | 'dark';

export const themePreferenceKey = 'harcama-takip.gorunum';

/**
 * Tercih ve sistem temasına göre çözülen şemayı döndürür.
 * Saf fonksiyon — test edilebilir.
 */
export function resolveScheme(
  preference: ThemePreference,
  systemScheme: 'light' | 'dark' | null
): 'light' | 'dark' {
  if (preference === 'system') {
    return systemScheme ?? 'light';
  }
  return preference;
}