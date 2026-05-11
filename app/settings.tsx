import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
    ActivityIndicator,
    Modal,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import ByteAvatar from '../src/components/ByteAvatar';
import Starfield from '../src/components/Starfield';
import { useUserProfile } from '../src/hooks/useUserProfile';
import { useI18n } from '../src/i18n/useI18n';
import { useAuth } from '../src/services/AuthContext';
import { sendPasswordReset } from '../src/services/authService';
import { createOrUpdateUserProfile } from '../src/services/firestoreService';
import { useTheme } from '../src/theme/useTheme';

const USERNAME_REGEX = /^[a-zA-Z0-9_]{3,20}$/;

export default function SettingsScreen() {
  const { user, signOut } = useAuth();
  const { profile } = useUserProfile(user?.uid ?? null);
  const { colors, theme, setTheme } = useTheme();
  const { language, setLanguage, t } = useI18n();
  const router = useRouter();
  const { from } = useLocalSearchParams<{ from?: string | string[] }>();
  const insets = useSafeAreaInsets();

  const [usernameInput, setUsernameInput] = useState('');
  const [usernameStatus, setUsernameStatus] = useState<string | null>(null);
  const [usernameError, setUsernameError] = useState<string | null>(null);
  const [savingUsername, setSavingUsername] = useState(false);

  const [resetVisible, setResetVisible] = useState(false);
  const [resetStatus, setResetStatus] = useState<string | null>(null);
  const [resetLoading, setResetLoading] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const resolvedFrom = useMemo(() => (Array.isArray(from) ? from[0] : from) ?? null, [from]);

  useEffect(() => {
    if (profile?.username) {
      setUsernameInput(profile.username);
    } else if (profile?.displayName) {
      setUsernameInput(profile.displayName);
    } else {
      setUsernameInput('');
    }
  }, [profile?.username, profile?.displayName]);

  useEffect(() => {
    setUsernameError(null);
    setUsernameStatus(null);
  }, [usernameInput]);

  const topSpacing = (insets.top ?? 0) + 14;
  const bottomSpacing = (insets.bottom ?? 0) + 72;

  const handleBack = useCallback(() => {
    if (resolvedFrom) {
      router.replace(resolvedFrom);
      return;
    }
    if (router.canGoBack?.()) {
      router.back();
      return;
    }
    router.replace('/(tabs)/profile');
  }, [resolvedFrom, router]);

  const themeOptions = useMemo(
    () => [
      { key: 'dark' as const, label: t('themeDark') },
      { key: 'light' as const, label: t('themeLight') },
    ],
    [t],
  );
  const languageOptions = useMemo(
    () => [
      { key: 'en' as const, label: t('langEn') },
      { key: 'ro' as const, label: t('langRo') },
    ],
    [t],
  );
  const cardGradient =
    theme === 'light'
      ? ['rgba(255,255,255,0.96)', 'rgba(235,240,255,0.9)']
      : ['rgba(12,16,32,0.95)', 'rgba(7,10,22,0.9)'];
  const logoutGradient =
    theme === 'light' ? ['#FFE4E6', '#FECDD3'] : ['rgba(56,12,24,0.9)', 'rgba(88,22,44,0.9)'];

  const handleChangeTheme = async (next: 'dark' | 'light') => {
    await setTheme(next);
  };

  const handleChangeLanguage = async (next: 'en' | 'ro') => {
    await setLanguage(next);
  };

  const handleSaveUsername = async () => {
    if (!user?.uid) return;
    const normalized = usernameInput.trim();
    setUsernameError(null);
    setUsernameStatus(null);

    if (!USERNAME_REGEX.test(normalized)) {
      setUsernameError(t('usernameInvalid'));
      return;
    }

    try {
      setSavingUsername(true);
      await createOrUpdateUserProfile(user.uid, {
        username: normalized,
        displayName: normalized,
      });
      setUsernameStatus(t('usernameUpdated'));
    } catch (error) {
      console.error('Failed to update username', error);
      setUsernameError(t('profileSaveError'));
    } finally {
      setSavingUsername(false);
    }
  };

  const handleSendReset = async () => {
    if (!user?.email) {
      setResetStatus(t('resetEmailFailed'));
      return;
    }

    try {
      setResetLoading(true);
      setResetStatus(null);
      await sendPasswordReset(user.email);
      setResetStatus(t('resetEmailSent'));
    } catch (error) {
      console.error('Failed to send reset email', error);
      setResetStatus(t('resetEmailFailed'));
    } finally {
      setResetLoading(false);
    }
  };

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await signOut();
      router.replace('(auth)/login');
    } catch (error) {
      console.error('Failed to logout', error);
    } finally {
      setLoggingOut(false);
    }
  };

  const emailLabel = user?.email ?? '-';

  return (
    <LinearGradient
      colors={theme === 'light' ? colors.softGradient : colors.gradient}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={styles.background}
    >
      <View style={styles.backdrop} pointerEvents="none">
        <View style={styles.glowOne} />
        <View style={styles.glowTwo} />
        <Starfield width={900} height={1400} />
      </View>

      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <ScrollView
          contentContainerStyle={[
            styles.container,
            { paddingTop: topSpacing, paddingBottom: bottomSpacing },
          ]}
          showsVerticalScrollIndicator={false}
        >
          <View style={[styles.card, styles.heroCard, { borderColor: colors.border }]}>
            <LinearGradient
              colors={cardGradient}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.cardInner}
            >
              <View style={styles.headerRow}>
                <Pressable
                  onPress={handleBack}
                  style={({ pressed }) => [
                    styles.backButton,
                    { borderColor: colors.border, backgroundColor: colors.card },
                    pressed && styles.backButtonPressed,
                  ]}
                >
                  <Text style={[styles.backText, { color: colors.textSecondary }]}>{t('back')}</Text>
                </Pressable>
                <View style={{ flex: 1, marginLeft: 8 }}>
                  <Text style={[styles.title, { color: colors.textPrimary }]}>{t('settingsNavigation')}</Text>
                  <Text style={[styles.subtitle, { color: colors.textSecondary }]}>{t('settingsAccountActions')}</Text>
                </View>
                <View style={[styles.headerAvatar, { borderColor: colors.border, backgroundColor: colors.card }]}>
                  <ByteAvatar mood="idle" size="sm" floating />
                </View>
              </View>
            </LinearGradient>
          </View>

          <View style={[styles.card, { borderColor: colors.border }]}>
            <LinearGradient
              colors={cardGradient}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.cardInner}
            >
              <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>{t('appearance')}</Text>
              <Text style={[styles.cardHint, { color: colors.textSecondary }]}>{t('settingsAppearanceLabel')}</Text>
              <View style={styles.optionRow}>
                {themeOptions.map((option) => {
                  const active = option.key === theme;
                  return (
                    <Pressable
                      key={option.key}
                      onPress={() => handleChangeTheme(option.key)}
                      style={({ pressed }) => [
                        styles.option,
                        {
                          backgroundColor: colors.card,
                          borderColor: active ? colors.accent : colors.border,
                        },
                        pressed && styles.optionPressed,
                      ]}
                    >
                      <Text
                        style={[
                          styles.optionLabel,
                          { color: active ? colors.accent : colors.textPrimary },
                        ]}
                      >
                        {option.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </LinearGradient>
          </View>

          <View style={[styles.card, { borderColor: colors.border }]}>
            <LinearGradient
              colors={cardGradient}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.cardInner}
            >
              <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>{t('language')}</Text>
              <Text style={[styles.cardHint, { color: colors.textSecondary }]}>{t('settingsLanguageLabel')}</Text>
              <View style={styles.optionRow}>
                {languageOptions.map((option) => {
                  const active = option.key === language;
                  return (
                    <Pressable
                      key={option.key}
                      onPress={() => handleChangeLanguage(option.key)}
                      style={({ pressed }) => [
                        styles.option,
                        {
                          backgroundColor: colors.card,
                          borderColor: active ? colors.accent : colors.border,
                        },
                        pressed && styles.optionPressed,
                      ]}
                    >
                      <Text
                        style={[
                          styles.optionLabel,
                          { color: active ? colors.accent : colors.textPrimary },
                        ]}
                      >
                        {option.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </LinearGradient>
          </View>

          <View style={[styles.card, { borderColor: colors.border }]}>
            <LinearGradient
              colors={cardGradient}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.cardInner}
            >
              <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>{t('account')}</Text>
              <Text style={[styles.cardHint, { color: colors.textSecondary }]}>{t('settingsAccountActions')}</Text>

              <View style={styles.fieldGroup}>
                <Text style={[styles.label, { color: colors.textSecondary }]}>{t('email')}</Text>
                <View style={[styles.readonlyField, { borderColor: colors.border, backgroundColor: colors.card }]}>
                  <Text style={[styles.valueText, { color: colors.textPrimary }]}>{emailLabel}</Text>
                </View>
              </View>

              <Pressable
                onPress={() => setResetVisible(true)}
                style={({ pressed }) => [
                  styles.secondaryButton,
                  { borderColor: colors.accent, backgroundColor: colors.card },
                  pressed && styles.secondaryButtonPressed,
                ]}
              >
                <Text style={[styles.secondaryText, { color: colors.accent }]}>{t('resetPassword')}</Text>
              </Pressable>

              <View style={styles.fieldGroup}>
                <Text style={[styles.label, { color: colors.textSecondary }]}>{t('changeUsername')}</Text>
                <TextInput
                  style={[
                    styles.input,
                    { borderColor: colors.border, backgroundColor: colors.card, color: colors.textPrimary },
                  ]}
                  value={usernameInput}
                  onChangeText={setUsernameInput}
                  placeholder="@captainbyte"
                  placeholderTextColor={colors.textSecondary}
                  autoCapitalize="none"
                />
                <Text style={[styles.hint, { color: colors.textSecondary }]}>{t('usernameHint')}</Text>
                {usernameError ? <Text style={[styles.errorText, { color: colors.danger }]}>{usernameError}</Text> : null}
                {usernameStatus ? <Text style={[styles.successText, { color: colors.success }]}>{usernameStatus}</Text> : null}
                <Pressable
                  onPress={handleSaveUsername}
                  disabled={savingUsername || !user?.uid}
                  style={({ pressed }) => [
                    styles.primaryButton,
                    { backgroundColor: colors.accent },
                    (pressed || savingUsername) && styles.primaryButtonPressed,
                    (!user?.uid || savingUsername) && styles.primaryButtonDisabled,
                  ]}
                >
                  {savingUsername ? (
                    <ActivityIndicator color="#F8FAFC" />
                  ) : (
                    <Text style={styles.primaryText}>{t('save')}</Text>
                  )}
                </Pressable>
              </View>
            </LinearGradient>
          </View>

          <Pressable
            onPress={handleLogout}
            disabled={loggingOut}
            style={({ pressed }) => [
              styles.logoutButton,
              { borderColor: `${colors.danger}55`, backgroundColor: colors.card },
              (pressed || loggingOut) && styles.logoutButtonPressed,
            ]}
          >
            <LinearGradient
              colors={logoutGradient}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.logoutInner}
            >
              {loggingOut ? (
                <ActivityIndicator color={theme === 'light' ? '#7F1D1D' : '#FEE2E2'} />
              ) : (
                <Text style={[styles.logoutText, { color: colors.danger }]}>{t('logout')}</Text>
              )}
            </LinearGradient>
          </Pressable>
        </ScrollView>
      </SafeAreaView>

      <Modal transparent visible={resetVisible} animationType="fade" onRequestClose={() => setResetVisible(false)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.modalTitle, { color: colors.textPrimary }]}>{t('resetPassword')}</Text>
            <Text style={[styles.modalHint, { color: colors.textSecondary }]}>{t('resetPasswordDesc')}</Text>
            <View style={[styles.readonlyField, { borderColor: colors.border, backgroundColor: colors.card }]}>
              <Text style={[styles.valueText, { color: colors.textPrimary }]}>{emailLabel}</Text>
            </View>
            <Text style={[styles.modalHint, { color: colors.textSecondary }]}>{t('passwordPrefillNote')}</Text>
            {resetStatus ? <Text style={[styles.successText, { color: colors.success }]}>{resetStatus}</Text> : null}
            <View style={styles.modalActions}>
              <Pressable
                onPress={() => setResetVisible(false)}
                style={({ pressed }) => [styles.modalButton, pressed && styles.modalButtonPressed]}
              >
                <Text style={[styles.secondaryText, { color: colors.textSecondary }]}>{t('cancel')}</Text>
              </Pressable>
              <Pressable
                onPress={handleSendReset}
                disabled={resetLoading}
                style={({ pressed }) => [
                  styles.modalButton,
                  { backgroundColor: colors.accent },
                  (pressed || resetLoading) && styles.primaryButtonPressed,
                ]}
              >
                {resetLoading ? (
                  <ActivityIndicator color="#F8FAFC" />
                ) : (
                  <Text style={styles.primaryText}>{t('sendEmail')}</Text>
                )}
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  background: { flex: 1 },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    overflow: 'hidden',
  },
  glowOne: {
    position: 'absolute',
    width: 320,
    height: 320,
    borderRadius: 160,
    backgroundColor: 'rgba(124,58,237,0.16)',
    top: -70,
    left: -90,
  },
  glowTwo: {
    position: 'absolute',
    width: 260,
    height: 260,
    borderRadius: 130,
    backgroundColor: 'rgba(34,211,238,0.12)',
    bottom: -60,
    right: -70,
  },
  safeArea: { flex: 1 },
  container: { paddingHorizontal: 18, gap: 16, flexGrow: 1 },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  backButton: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
  },
  backButtonPressed: { opacity: 0.9 },
  backText: { fontSize: 13, fontWeight: '700' },
  title: { fontSize: 24, fontWeight: '900' },
  subtitle: { fontSize: 13.5 },
  headerAvatar: {
    padding: 4,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: 'rgba(148,163,184,0.24)',
  },
  card: {
    borderRadius: 16,
    borderWidth: 1,
  },
  heroCard: {
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 6,
  },
  cardInner: {
    padding: 14,
    gap: 10,
    width: '100%',
    borderRadius: 16,
  },
  cardTitle: { fontSize: 16, fontWeight: '800' },
  cardHint: { fontSize: 13 },
  optionRow: { flexDirection: 'row', gap: 10 },
  option: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
  },
  optionPressed: { opacity: 0.92 },
  optionLabel: { fontSize: 14, fontWeight: '800' },
  fieldGroup: { gap: 6, marginTop: 4 },
  label: { fontSize: 13, fontWeight: '700' },
  hint: { fontSize: 12 },
  input: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    fontSize: 14,
  },
  readonlyField: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
  },
  valueText: { fontSize: 14, fontWeight: '700' },
  primaryButton: {
    marginTop: 6,
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
  },
  primaryButtonPressed: { opacity: 0.9 },
  primaryButtonDisabled: { opacity: 0.7 },
  primaryText: { color: '#F8FAFC', fontWeight: '800', fontSize: 14 },
  secondaryButton: {
    marginTop: 10,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
  },
  secondaryButtonPressed: { opacity: 0.9 },
  secondaryText: { fontWeight: '800', fontSize: 14 },
  successText: { color: '#22C55E', fontSize: 13, marginTop: 4 },
  errorText: { color: '#F87171', fontSize: 13, marginTop: 4 },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 18,
  },
  modalCard: {
    width: '100%',
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    gap: 10,
  },
  modalTitle: { fontSize: 18, fontWeight: '900' },
  modalHint: { fontSize: 13 },
  modalActions: { flexDirection: 'row', gap: 10 },
  modalButton: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'transparent',
  },
  modalButtonPressed: { opacity: 0.92 },
  logoutButton: {
    borderWidth: 1,
    borderRadius: 14,
    overflow: 'hidden',
  },
  logoutButtonPressed: { opacity: 0.92, transform: [{ scale: 0.99 }] },
  logoutInner: { width: '100%', paddingVertical: 14, alignItems: 'center', justifyContent: 'center' },
  logoutText: { fontWeight: '900', fontSize: 15 },
});
