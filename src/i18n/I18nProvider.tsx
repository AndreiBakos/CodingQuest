import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useUserProfile } from '../hooks/useUserProfile';
import { createOrUpdateUserProfile } from '../services/firestoreService';
import { useAuth } from '../services/AuthContext';
import { LanguagePreference, LocalizedString } from '../types/models';
import { en, TranslationKey } from './en';
import { ro } from './ro';

type I18nContextValue = {
  language: LanguagePreference;
  isReady: boolean;
  t: (key: TranslationKey, replacements?: TranslationReplacements) => string;
  translateContent: (value?: LocalizedString | null) => string;
  setLanguage: (language: LanguagePreference) => Promise<void>;
};

const STORAGE_KEY = 'preferredLanguage';

const dictionaries: Record<LanguagePreference, Record<TranslationKey, string>> = {
  en,
  ro: ro as Record<TranslationKey, string>,
};

type TranslationReplacements = Record<string, string | number | boolean | null | undefined>;

const applyReplacements = (value: string, replacements?: TranslationReplacements) => {
  if (!replacements) return value;
  return value.replace(/{{\s*([^}\s]+)\s*}}/g, (match, key) => {
    const replacement = replacements[key];
    if (replacement === undefined || replacement === null) {
      return match;
    }
    return String(replacement);
  });
};

const I18nContext = createContext<I18nContextValue | undefined>(undefined);

export const I18nProvider = ({ children }: { children: React.ReactNode }) => {
  const { user } = useAuth();
  const { profile } = useUserProfile(user?.uid ?? null);
  const [language, setLanguageState] = useState<LanguagePreference>('en');
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    let isMounted = true;
    const hydrate = async () => {
      try {
        const stored = await AsyncStorage.getItem(STORAGE_KEY);
        if (!isMounted) return;
        if (stored === 'en' || stored === 'ro') {
          setLanguageState(stored);
        }
      } catch (error) {
        console.error('Failed to hydrate language', error);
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
    if (profile?.preferredLanguage) {
      setLanguageState(profile.preferredLanguage);
    }
  }, [profile?.preferredLanguage]);

  useEffect(() => {
    if (user?.uid || !hydrated) return;
    AsyncStorage.setItem(STORAGE_KEY, language).catch((error) =>
      console.error('Failed to persist guest language', error),
    );
  }, [language, user?.uid, hydrated]);

  const setLanguage = useCallback(
    async (next: LanguagePreference) => {
      setLanguageState(next);
      if (user?.uid) {
        try {
          await createOrUpdateUserProfile(user.uid, { preferredLanguage: next });
        } catch (error) {
          console.error('Failed to persist language', error);
        }
        return;
      }

      try {
        await AsyncStorage.setItem(STORAGE_KEY, next);
      } catch (error) {
        console.error('Failed to persist guest language', error);
      }
    },
    [user?.uid],
  );

  const t = useCallback(
    (key: TranslationKey, replacements?: TranslationReplacements) => {
      const dict = dictionaries[language] ?? en;
      const raw = dict[key] ?? en[key] ?? key;
      return applyReplacements(raw, replacements);
    },
    [language],
  );

  const translateContent = useCallback(
    (value?: LocalizedString | null) => {
      if (value === null || value === undefined) return '';
      if (typeof value === 'string') return value;
      return value[language] ?? value.en ?? value.ro ?? '';
    },
    [language],
  );

  const value = useMemo(
    () => ({
      language,
      isReady: hydrated,
      t,
      translateContent,
      setLanguage,
    }),
    [language, hydrated, t, translateContent, setLanguage],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
};

export const useI18n = (): I18nContextValue => {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error('useI18n must be used within I18nProvider');
  }
  return ctx;
};
