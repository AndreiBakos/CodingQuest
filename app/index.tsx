import React, { useMemo } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { Redirect, useLocalSearchParams } from 'expo-router';

import { useAuth } from '../src/services/AuthContext';
import { useUserProfile } from '../src/hooks/useUserProfile';
import { useI18n } from '../src/i18n/useI18n';
import { useTheme } from '../src/theme/useTheme';

export default function Index() {
  const { user, loading } = useAuth();
  const { colors } = useTheme();
  const { t } = useI18n();
  const { isComplete, loading: profileLoading } = useUserProfile(user?.uid ?? null);
  const params = useLocalSearchParams<{ onboarding?: string }>();

  const shouldOnboard = useMemo(
    () => params?.onboarding === '1' || params?.onboarding === 'true',
    [params?.onboarding],
  );

  if (loading || profileLoading) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color={colors.accent} />
        <Text style={[styles.loadingText, { color: colors.textPrimary }]}>{t('loading')}</Text>
      </View>
    );
  }

  if (!user) {
    return <Redirect href="(auth)/login" />;
  }

  if (shouldOnboard || !isComplete) {
    return <Redirect href="/(auth)/profile-setup" />;
  }

  return <Redirect href="(tabs)" />;
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingText: {
    marginTop: 12,
    color: '#E5E7EB',
    fontSize: 16,
    fontWeight: '600',
  },
});
