export type ThemeName = 'dark' | 'light';

export type ThemeTokens = {
  background: string;
  surface: string;
  card: string;
  cardMuted: string;
  border: string;
  textPrimary: string;
  textSecondary: string;
  muted: string;
  accent: string;
  accentSecondary: string;
  consoleCard: string;
  consoleText: string;
  success: string;
  warning: string;
  danger: string;
  info: string;
  gradient: string[];
  softGradient: string[];
  inputBackground: string;
  inputBorder: string;
};

export const THEME_TOKENS: Record<ThemeName, ThemeTokens> = {
  dark: {
    background: '#050816',
    surface: 'rgba(11,16,33,0.85)',
    card: 'rgba(11,16,33,0.72)',
    cardMuted: 'rgba(7,10,24,0.85)',
    border: 'rgba(148, 163, 184, 0.18)',
    textPrimary: '#E5E7EB',
    textSecondary: '#9CA3AF',
    muted: '#1F2937',
    accent: '#8B5CF6',
    accentSecondary: '#22D3EE',
    consoleCard: 'rgba(139,92,246,0.14)',
    consoleText: '#E6E8F5',
    success: '#34D399',
    warning: '#FBBF24',
    danger: '#F87171',
    info: '#38BDF8',
    gradient: ['#050816', '#070A1F', '#050816'],
    softGradient: ['#0A0F24', '#0C1633', '#050816'],
    inputBackground: '#0B1021',
    inputBorder: 'rgba(148,163,184,0.2)',
  },
  light: {
    background: '#E9F2FF',
    surface: 'rgba(255,255,255,0.94)',
    card: '#F5F7FF',
    cardMuted: '#EEF1FF',
    border: 'rgba(116, 136, 174, 0.32)',
    textPrimary: '#0F172A',
    textSecondary: '#334155',
    muted: '#E3E8F4',
    accent: '#6C4FF5',
    accentSecondary: '#1FB8D5',
    consoleCard: 'rgba(108,79,245,0.12)',
    consoleText: '#0F172A',
    success: '#16A34A',
    warning: '#D97706',
    danger: '#E11D48',
    info: '#0284C7',
    gradient: ['#DDEAFF', '#ECF0FF', '#F7ECFF'],
    softGradient: ['#E7F4FF', '#F0EEFF', '#FFEAF5'],
    inputBackground: '#F6F8FF',
    inputBorder: 'rgba(126,144,182,0.38)',
  },
};
