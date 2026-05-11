export const CONSOLE_THEME_OVERRIDES: Record<
  string,
  {
    accent: string;
    accentSecondary?: string;
    consoleCard?: string;
    consoleText?: string;
  }
> = {
  console_neon_cyan: {
    accent: '#00E5FF',
    accentSecondary: '#7CFFFA',
    consoleCard: 'rgba(0,229,255,0.12)',
    consoleText: '#E6FDFF',
  },
  console_amber_terminal: {
    accent: '#FBBF24',
    accentSecondary: '#F97316',
    consoleCard: 'rgba(251,191,36,0.16)',
    consoleText: '#FFF7ED',
  },
  console_midnight_grid: {
    accent: '#2563EB',
    accentSecondary: '#0EA5E9',
    consoleCard: 'rgba(37,99,235,0.16)',
    consoleText: '#E2E8F0',
  },
  console_solar_flare: {
    accent: '#F97316',
    accentSecondary: '#F43F5E',
    consoleCard: 'rgba(249,115,22,0.14)',
    consoleText: '#FFE7E0',
  },
  console_emerald_wave: {
    accent: '#10B981',
    accentSecondary: '#34D399',
    consoleCard: 'rgba(16,185,129,0.14)',
    consoleText: '#E8FFF5',
  },
  console_crimson_mesh: {
    accent: '#F43F5E',
    accentSecondary: '#FB7185',
    consoleCard: 'rgba(244,63,94,0.12)',
    consoleText: '#FFE7ED',
  },
};
