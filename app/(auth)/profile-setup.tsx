import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import {
    ActivityIndicator,
    KeyboardAvoidingView,
    Platform,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import AvatarPickerGrid from '../../src/components/AvatarPickerGrid';
import { useUserProfile } from '../../src/hooks/useUserProfile';
import { useI18n } from '../../src/i18n/useI18n';
import { useAuth } from '../../src/services/AuthContext';
import { createOrUpdateUserProfile } from '../../src/services/firestoreService';
import { useTheme } from '../../src/theme/useTheme';
import { AvatarKey } from '../../src/types/models';
import { normalizeUsername } from '../../src/utils/profile';

export default function ProfileSetupScreen() {
  const router = useRouter();
  const params = useLocalSearchParams();
  const insets = useSafeAreaInsets();
  const { user, loading: authLoading } = useAuth();
  const { profile, loading: profileLoading, isComplete } = useUserProfile(user?.uid ?? null);
  const { colors, theme } = useTheme();
  const { t } = useI18n();
  const isEditing = useMemo(() => {
    const raw = params.edit;
    const flag = Array.isArray(raw) ? raw[0] : raw;
    return flag === '1' || flag === 'true';
  }, [params.edit]);

  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [username, setUsername] = useState('');
  const [avatarKey, setAvatarKey] = useState<AvatarKey | null>(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [prefilled, setPrefilled] = useState(false);
  const heroTitle = isEditing ? t('profileSetupEditTitle') : t('profileSetupTitle');
  const heroSubtitle = isEditing ? t('profileSetupEditSubtitle') : t('profileSetupSubtitle');

  useEffect(() => {
    if (!user && !authLoading) {
      router.replace('/(auth)/login');
    }
  }, [user, authLoading, router]);

  useEffect(() => {
    if (profile && !prefilled) {
      setFirstName(profile.firstName ?? '');
      setLastName(profile.lastName ?? '');
      setUsername(profile.username ?? '');
      setAvatarKey(profile.avatarKey ?? null);
      setPrefilled(true);
    }
  }, [profile, prefilled]);

  useEffect(() => {
    if (isComplete && !isEditing) {
      router.replace('/(tabs)');
    }
  }, [isComplete, isEditing, router]);

  const topPadding = useMemo(() => (insets.top ?? 0) + 18, [insets.top]);
  const bottomPadding = useMemo(() => (insets.bottom ?? 0) + 20, [insets.bottom]);
  const cardBorder = colors.border;
  const textPrimary = colors.textPrimary;
  const textSecondary = colors.textSecondary;
  const heroBackground = theme === 'light' ? colors.cardMuted : 'rgba(11,16,33,0.6)';
  const formBackground = theme === 'light' ? colors.surface : 'rgba(7,10,24,0.9)';

  const handleSave = async () => {
    if (!user) {
      router.replace('/(auth)/login');
      return;
    }

    const trimmedFirst = firstName.trim();
    const trimmedLast = lastName.trim();
    const normalizedUser = normalizeUsername(username);

    if (!trimmedFirst || !trimmedLast) {
      setError(t('firstLastRequired'));
      return;
    }

    if (!avatarKey) {
      setError(t('avatarRequired'));
      return;
    }

    try {
      setSaving(true);
      setError('');
      await createOrUpdateUserProfile(user.uid, {
        firstName: trimmedFirst,
        lastName: trimmedLast,
        username: normalizedUser,
        avatarKey,
        preferredTheme: profile?.preferredTheme ?? 'dark',
        preferredLanguage: profile?.preferredLanguage ?? 'en',
      });
      router.replace(isEditing ? '/(tabs)/profile' : '/(tabs)');
    } catch (err) {
      console.error('Failed to save profile', err);
      const message =
        err instanceof Error ? err.message : t('profileSaveError');
      setError(message);
    } finally {
      setSaving(false);
    }
  };

  const isBusy = authLoading || profileLoading || saving;

  return (
    <LinearGradient
      colors={colors.gradient}
      start={{ x: 0.1, y: 0 }}
      end={{ x: 0.95, y: 1 }}
      style={styles.background}
    >
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={{ flex: 1 }}
        >
          <ScrollView
            contentContainerStyle={[
              styles.scrollContent,
              { paddingTop: topPadding, paddingBottom: bottomPadding },
            ]}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {isEditing ? (
              <Pressable
                onPress={() => router.replace('/(tabs)/profile')}
                style={({ pressed }) => [
                  styles.backButton,
                  { borderColor: cardBorder },
                  pressed && styles.backButtonPressed,
                ]}
              >
                <Ionicons name="chevron-back" size={18} color={textSecondary} />
                <Text style={[styles.backButtonText, { color: textSecondary }]}>{t('back')}</Text>
              </Pressable>
            ) : null}

            <View style={[styles.heroCard, { backgroundColor: heroBackground, borderColor: cardBorder }]}>
              <View style={styles.glowA} />
              <View style={styles.glowB} />
              <Text style={[styles.title, { color: textPrimary }]}>{heroTitle}</Text>
              <Text style={[styles.subtitle, { color: textSecondary }]}>{heroSubtitle}</Text>
            </View>

            <View style={[styles.formCard, { backgroundColor: formBackground, borderColor: cardBorder }]}>
              <Text style={[styles.sectionLabel, { color: textPrimary }]}>{t('profileBasics')}</Text>
              <View style={styles.inputRow}>
                <View style={[styles.formGroup, { flex: 1 }]}>
                  <Text style={[styles.label, { color: textSecondary }]}>{t('firstName')}</Text>
                  <TextInput
                    style={[styles.input, theme === 'light' && styles.inputLight]}
                    placeholder="Ada"
                    placeholderTextColor="#6B7280"
                    value={firstName}
                    onChangeText={setFirstName}
                    autoCapitalize="words"
                    returnKeyType="next"
                  />
                </View>
                <View style={[styles.formGroup, { flex: 1 }]}>
                  <Text style={[styles.label, { color: textSecondary }]}>{t('lastName')}</Text>
                  <TextInput
                    style={[styles.input, theme === 'light' && styles.inputLight]}
                    placeholder="Lovelace"
                    placeholderTextColor="#6B7280"
                    value={lastName}
                    onChangeText={setLastName}
                    autoCapitalize="words"
                    returnKeyType="next"
                  />
                </View>
              </View>

              <View style={styles.formGroup}>
                <Text style={[styles.label, { color: textSecondary }]}>{t('usernameOptional')}</Text>
                <TextInput
                  style={[styles.input, theme === 'light' && styles.inputLight]}
                  placeholder="@captainbyte"
                  placeholderTextColor="#6B7280"
                  value={username}
                  onChangeText={setUsername}
                  autoCapitalize="none"
                  autoCorrect={false}
                />
              </View>

              <View style={styles.avatarHeader}>
                <Text style={[styles.sectionLabel, { color: textPrimary }]}>{t('pickAvatar')}</Text>
                <Text style={[styles.hint, { color: textSecondary }]}>{t('avatarHint')}</Text>
              </View>
              <AvatarPickerGrid selectedKey={avatarKey} onSelect={setAvatarKey} />

              {error ? <Text style={styles.errorText}>{error}</Text> : null}

              <Pressable
                onPress={handleSave}
                disabled={isBusy}
                style={({ pressed }) => [
                  styles.primaryButton,
                  isBusy && styles.primaryButtonDisabled,
                  pressed && !isBusy && styles.primaryButtonPressed,
                ]}
              >
                <LinearGradient
                  colors={['#29D3F8', '#8B5CF6', '#F472B6']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.primaryButtonBg}
                >
                  {isBusy ? (
                    <ActivityIndicator color="#F9FAFB" />
                  ) : (
                    <Text style={styles.primaryButtonText}>
                      {isEditing ? t('saveChanges') : t('continue')}
                    </Text>
                  )}
                </LinearGradient>
              </Pressable>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  background: { flex: 1 },
  safeArea: { flex: 1 },
  scrollContent: {
    paddingHorizontal: 18,
    gap: 16,
  },
  heroCard: {
    backgroundColor: 'rgba(11,16,33,0.6)',
    borderRadius: 18,
    padding: 18,
    borderWidth: 1,
    borderColor: 'rgba(148,163,184,0.18)',
    overflow: 'hidden',
  },
  glowA: {
    position: 'absolute',
    width: 200,
    height: 200,
    borderRadius: 100,
    backgroundColor: 'rgba(41,211,248,0.18)',
    top: -90,
    left: -50,
  },
  glowB: {
    position: 'absolute',
    width: 220,
    height: 220,
    borderRadius: 110,
    backgroundColor: 'rgba(139,92,246,0.14)',
    bottom: -110,
    right: -60,
  },
  title: {
    color: '#E5E7EB',
    fontSize: 24,
    fontWeight: '900',
  },
  subtitle: {
    color: '#9CA3AF',
    fontSize: 14,
    marginTop: 6,
  },
  formCard: {
    backgroundColor: 'rgba(7,10,24,0.9)',
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: 'rgba(148,163,184,0.18)',
    gap: 14,
  },
  sectionLabel: {
    color: '#E5E7EB',
    fontSize: 16,
    fontWeight: '800',
  },
  inputRow: {
    flexDirection: 'row',
    gap: 10,
  },
  formGroup: {
    gap: 6,
  },
  label: {
    color: '#9CA3AF',
    fontSize: 13,
    fontWeight: '700',
  },
  input: {
    backgroundColor: '#0B1021',
    borderRadius: 12,
    padding: 12,
    color: '#E5E7EB',
    borderWidth: 1,
    borderColor: 'rgba(148,163,184,0.2)',
  },
  inputLight: {
    backgroundColor: '#F8FAFF',
    color: '#0F172A',
    borderColor: 'rgba(148,163,184,0.35)',
  },
  avatarHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  hint: {
    color: '#94A3B8',
    fontSize: 12,
  },
  primaryButton: {
    borderRadius: 14,
    overflow: 'hidden',
    marginTop: 6,
  },
  primaryButtonBg: {
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryButtonText: {
    color: '#F8FAFC',
    fontSize: 16,
    fontWeight: '800',
  },
  primaryButtonPressed: {
    opacity: 0.96,
    transform: [{ scale: 0.99 }],
  },
  primaryButtonDisabled: {
    opacity: 0.6,
  },
  errorText: {
    color: '#FCA5A5',
    marginTop: 6,
    fontSize: 13,
  },
  backButton: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(148,163,184,0.18)',
    backgroundColor: 'rgba(11,16,33,0.2)',
  },
  backButtonPressed: { opacity: 0.9 },
  backButtonText: { fontSize: 13, fontWeight: '700' },
});
