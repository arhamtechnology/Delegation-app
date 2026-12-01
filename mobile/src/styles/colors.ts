// Brand palette from the Delegation web app
export const colors = {
  // Brand colors
  brand: '#0000fe',
  brandDark: '#0000c4',
  brandSoft: '#eef0ff',
  brandTint: '#e1e5ff',
  brandLine: '#c8cfff',

  // Base colors
  canvas: '#f5f6f7',
  background: '#ffffff',
  foreground: '#0f1222',
  card: '#ffffff',
  cardForeground: '#0f1222',
  popover: '#ffffff',
  popoverForeground: '#0f1222',

  // Semantic colors
  primary: '#0000fe',
  primaryForeground: '#ffffff',
  secondary: '#eef0ff',
  secondaryForeground: '#0000c4',
  muted: '#f2f3f5',
  mutedForeground: '#5f6678',
  accent: '#eef0ff',
  accentForeground: '#0000c4',
  destructive: '#dc2f45',
  destructiveForeground: '#ffffff',
  border: '#e5e7eb',
  input: '#d9dce3',
  ring: '#0000fe',

  // Status colors
  success: '#12a37f',
  successSoft: '#e4f8f2',
  warning: '#ef8a2c',
  warningSoft: '#fff0e4',
  error: '#dc2f45',
  errorSoft: '#fff0f2',
  info: '#2e90fa',
  infoSoft: '#eaf3ff',

  // Chart colors
  chart1: '#0000fe',
  chart2: '#5b6cff',
  chart3: '#9aa6ff',
  chart4: '#12a37f',
  chart5: '#f08a24',

  // Sidebar colors
  sidebar: '#ffffff',
  sidebarForeground: '#3d4456',
  sidebarPrimary: '#0000fe',
  sidebarPrimaryForeground: '#ffffff',
  sidebarAccent: '#eef0ff',
  sidebarAccentForeground: '#0000c4',
  sidebarBorder: '#eceef2',
  sidebarRing: '#0000fe',

  // Surface variants
  surface: '#ffffff',
  surfaceSoft: '#fafbfc',
  ink: '#1f2433',
  inkStrong: '#0f1222',
  textMuted: '#667085',
  textMutedStrong: '#475067',
  line: '#eceef2',
  lineStrong: '#dfe2e8',

  // Shadows
  shadow: 'rgba(15, 18, 34, 0.07)',
  shadowSoft: 'rgba(15, 18, 34, 0.04)',
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
};

export const borderRadius = {
  sm: 6,
  md: 10,
  lg: 14,
  xl: 18,
  full: 9999,
};

export const fontSize = {
  xs: 12,
  sm: 13,
  base: 14,
  lg: 15,
  xl: 17,
  '2xl': 22,
  '3xl': 28,
  '4xl': 32,
};

export const fontWeight = {
  normal: '400' as const,
  medium: '500' as const,
  semibold: '600' as const,
  bold: '700' as const,
};

export const lineHeight = {
  tight: 1.1,
  normal: 1.5,
  relaxed: 1.7,
};

export const shadows = {
  sm: {
    shadowColor: colors.shadowSoft,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 1,
    shadowRadius: 2,
    elevation: 1,
  },
  md: {
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 1,
    shadowRadius: 12,
    elevation: 3,
  },
  lg: {
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 1,
    shadowRadius: 30,
    elevation: 5,
  },
};