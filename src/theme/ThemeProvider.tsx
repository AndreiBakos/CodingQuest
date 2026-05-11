import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useUserProfile } from '../hooks/useUserProfile';
import { useCosmetics } from '../contexts/CosmeticsContext';
import { CONSOLE_THEME_OVERRIDES } from '../config/consoleThemeOverrides';
import { createOrUpdateUserProfile } from '../services/firestoreService';
import { useAuth } from '../services/AuthContext';
import { ThemePreference } from '../types/models';
import { THEME_TOKENS, ThemeTokens } from './tokens';
import { withAlpha } from './utils';

type ThemeContextValue = {
  theme: ThemePreference;
  colors: ThemeTokens;
  isReady: boolean;
  setTheme: (theme: ThemePreference) => Promise<void>;
};

const STORAGE_KEY = 'preferredTheme';

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

export const ThemeProvider = ({ children }: { children: React.ReactNode }) => {
  const { user } = useAuth();
  const { equipped } = useCosmetics();
  const { profile } = useUserProfile(user?.uid ?? null);
  const [theme, setThemeState] = useState<ThemePreference>('dark');
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    let isMounted = true;
    const hydrate = async () => {
      try {
        const stored = await AsyncStorage.getItem(STORAGE_KEY);
        if (!isMounted) return;
        if (stored === 'dark' || stored === 'light') {
          setThemeState(stored);
        }
      } catch (error) {
        console.error('Failed to hydrate theme preference', error);
      } finally {
        if (isMounted) setHydrated(true);
      }
    };

    hydrate();
    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    if (profile?.preferredTheme) {
      setThemeState(profile.preferredTheme);
    }
  }, [profile?.preferredTheme]);

  useEffect(() => {
    if (user?.uid || !hydrated) return;
    AsyncStorage.setItem(STORAGE_KEY, theme).catch((error) =>
      console.error('Failed to persist guest theme', error),
    );
  }, [theme, user?.uid, hydrated]);

  const setTheme = useCallback(
    async (next: ThemePreference) => {
      setThemeState(next);
      if (user?.uid) {
        try {
          await createOrUpdateUserProfile(user.uid, { preferredTheme: next });
        } catch (error) {
          console.error('Failed to persist theme', error);
        }
        return;
      }

      try {
        await AsyncStorage.setItem(STORAGE_KEY, next);
      } catch (error) {
        console.error('Failed to persist guest theme', error);
      }
    },
    [user?.uid],
  );

  const colors = useMemo<ThemeTokens>(() => {
    const base = THEME_TOKENS[theme];
    const consoleThemeId = equipped?.consoleThemeId ?? null;
    const override = consoleThemeId ? CONSOLE_THEME_OVERRIDES[consoleThemeId] : undefined;

    const accent = override?.accent ?? base.accent;
    const accentSecondary = override?.accentSecondary ?? base.accentSecondary;
    const consoleCard =
      override?.consoleCard ?? (theme === 'dark' ? withAlpha(accent, 0.16) : withAlpha(accent, 0.1));
    const consoleText = override?.consoleText ?? (theme === 'dark' ? '#E6E8F5' : '#0F172A');

    return {
      ...base,
      gradient: [...base.gradient],
      softGradient: [...base.softGradient],
      accent,
      accentSecondary,
      consoleCard,
      consoleText,
    };
  }, [theme, equipped?.consoleThemeId]);

  const value = useMemo(
    () => ({
      theme,
      colors,
      isReady: hydrated,
      setTheme,
    }),
    [theme, colors, hydrated, setTheme],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
};

export const useTheme = (): ThemeContextValue => {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used within ThemeProvider');
  }
  return ctx;
};
