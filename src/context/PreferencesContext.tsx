import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useAuth } from '../services/AuthContext';
import { useUserProfile } from '../hooks/useUserProfile';
import { LanguagePreference, ThemePreference } from '../types/models';
import { createOrUpdateUserProfile } from '../services/firestoreService';

type ThemePalette = {
  background: string;
  surface: string;
  card: string;
  border: string;
  textPrimary: string;
  textSecondary: string;
  accent: string;
  gradient: string[];
};

const PALETTES: Record<ThemePreference, ThemePalette> = {
  dark: {
    background: '#050816',
    surface: 'rgba(11,16,33,0.78)',
    card: 'rgba(11,16,33,0.65)',
    border: 'rgba(148, 163, 184, 0.16)',
    textPrimary: '#E5E7EB',
    textSecondary: '#9CA3AF',
    accent: '#8B5CF6',
    gradient: ['#050816', '#070A1F', '#050816'],
  },
  light: {
    background: '#F4F6FB',
    surface: '#FFFFFF',
    card: '#EEF2FF',
    border: 'rgba(148, 163, 184, 0.35)',
    textPrimary: '#0F172A',
    textSecondary: '#475569',
    accent: '#6366F1',
    gradient: ['#E6EDFF', '#EFF5FF', '#E6EDFF'],
  },
};

const STRINGS = {
  en: {
    captainProfile: 'Profile',
    profileSubtitle: 'Track your XP, coins and streak — keep the engines warm.',
    missionStats: 'Mission Stats',
    live: 'Live',
    xp: 'XP',
    coins: 'Coins',
    streak: 'Streak',
    settings: 'Settings',
    theme: 'Theme',
    language: 'Language',
    editProfile: 'Edit profile',
    logout: 'Logout',
    ready: 'Ready for your next quest?',
    loading: 'Loading CodeQuest…',
    themeDark: 'Dark',
    themeLight: 'Light',
    langEn: 'English',
    langRo: 'Română',
  },
  ro: {
    captainProfile: 'Profil',
    profileSubtitle: 'Monitorizează XP, monedele și seria — ține motoarele calde.',
    missionStats: 'Statistici misiune',
    live: 'Live',
    xp: 'XP',
    coins: 'Monede',
    streak: 'Serie',
    settings: 'Setări',
    theme: 'Temă',
    language: 'Limbă',
    editProfile: 'Editează profilul',
    logout: 'Deconectare',
    ready: 'Pregătit pentru următoarea misiune?',
    loading: 'Se încarcă CodeQuest…',
    themeDark: 'Întunecat',
    themeLight: 'Luminos',
    langEn: 'Engleză',
    langRo: 'Română',
  },
};

type PreferencesContextValue = {
  theme: ThemePreference;
  language: LanguagePreference;
  palette: ThemePalette;
  setTheme: (theme: ThemePreference) => Promise<void>;
  setLanguage: (language: LanguagePreference) => Promise<void>;
  t: (key: keyof typeof STRINGS.en) => string;
};

const PreferencesContext = createContext<PreferencesContextValue | undefined>(undefined);

export const PreferencesProvider = ({ children }: { children: React.ReactNode }) => {
  const { user } = useAuth();
  const { profile } = useUserProfile(user?.uid ?? null);
  const [theme, setThemeState] = useState<ThemePreference>('dark');
  const [language, setLanguageState] = useState<LanguagePreference>('en');

  useEffect(() => {
    if (profile?.preferredTheme) {
      setThemeState(profile.preferredTheme);
    } else {
      setThemeState('dark');
    }
  }, [profile?.preferredTheme]);

  useEffect(() => {
    if (profile?.preferredLanguage) {
      setLanguageState(profile.preferredLanguage);
    } else {
      setLanguageState('en');
    }
  }, [profile?.preferredLanguage]);

  const setTheme = useCallback(
    async (next: ThemePreference) => {
      setThemeState(next);
      if (user?.uid) {
        try {
          await createOrUpdateUserProfile(user.uid, { preferredTheme: next });
        } catch (error) {
          console.error('Failed to persist theme', error);
        }
      }
    },
    [user?.uid],
  );

  const setLanguage = useCallback(
    async (next: LanguagePreference) => {
      setLanguageState(next);
      if (user?.uid) {
        try {
          await createOrUpdateUserProfile(user.uid, { preferredLanguage: next });
        } catch (error) {
          console.error('Failed to persist language', error);
        }
      }
    },
    [user?.uid],
  );

  const palette = useMemo(() => PALETTES[theme], [theme]);

  const t = useCallback(
    (key: keyof typeof STRINGS.en) => {
      const langStrings = STRINGS[language] ?? STRINGS.en;
      return (langStrings as typeof STRINGS.en)[key] ?? STRINGS.en[key];
    },
    [language],
  );

  const value = useMemo(
    () => ({ theme, language, palette, setTheme, setLanguage, t }),
    [theme, language, palette, setTheme, setLanguage, t],
  );

  return <PreferencesContext.Provider value={value}>{children}</PreferencesContext.Provider>;
};

export const usePreferences = (): PreferencesContextValue => {
  const context = useContext(PreferencesContext);
  if (!context) {
    throw new Error('usePreferences must be used within PreferencesProvider');
  }
  return context;
};
