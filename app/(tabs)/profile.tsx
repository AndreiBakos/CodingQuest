import { FontAwesome } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { usePathname, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';

import Starfield from '../../src/components/Starfield';
import { getAvatarSource } from '../../src/config/avatars';
import { getSkinAsset } from '../../src/config/skinAssets';
import { getCosmeticGradient } from '../../src/config/cosmeticGradients';
import { getBorderVisual } from '../../src/config/borderVisuals';
import { useCosmetics } from '../../src/contexts/CosmeticsContext';
import { useUserProfile } from '../../src/hooks/useUserProfile';
import { useI18n } from '../../src/i18n/useI18n';
import { useAuth } from '../../src/services/AuthContext';
import { fetchSecretOps, fetchSignalPuzzles } from '../../src/services/operationsService';
import { getUserPuzzleState, getUserSecretOpState } from '../../src/services/userOperationsService';
import { ThemeName, ThemeTokens } from '../../src/theme/tokens';
import { useTheme } from '../../src/theme/useTheme';
import { withAlpha } from '../../src/theme/utils';
import { Cosmetic, UserProfile, SecretOp, SignalPuzzle, UserPuzzleState } from '../../src/types/models';

const formatNumber = (value: number) => {
  try {
    return value.toLocaleString();
  } catch {
    return String(value);
  }
};

const resolveRankKey = (xp: number) => {
  if (xp < 200) return 'rankCadet';
  if (xp < 500) return 'rankRookie';
  if (xp < 900) return 'rankVoyager';
  if (xp < 1500) return 'rankNavigator';
  return 'rankCommander';
};

const getRankLabel = (profile: UserProfile | null, xp: number, t: (key: string) => string) => {
  const profileRank =
    (profile as unknown as { rank?: string; title?: string })?.rank ??
    (profile as unknown as { rankTitle?: string })?.rankTitle ??
    (profile as unknown as { title?: string })?.title;

  if (profileRank && typeof profileRank === 'string') {
    return profileRank;
  }

  return t(resolveRankKey(xp));
};

// Animated ring component for the avatar
function OrbitalRing({ delay, size, color }: { delay: number; size: number; color: string }) {
  const rotation = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const animation = Animated.loop(
      Animated.timing(rotation, {
        toValue: 1,
        duration: 20000 + delay * 2000,
        useNativeDriver: true,
      })
    );
    animation.start();
    return () => animation.stop();
  }, [rotation, delay]);

  const rotate = rotation.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  return (
    <Animated.View
      style={{
        position: 'absolute',
        width: size,
        height: size,
        borderRadius: size / 2,
        borderWidth: 1,
        borderColor: color,
        borderStyle: 'dashed',
        transform: [{ rotate }],
      }}
    />
  );
}

export default function ProfileScreen() {
  const { user, signOut } = useAuth();
  const { profile } = useUserProfile(user?.uid ?? null);
  const { colors, theme } = useTheme();
  const { t, language } = useI18n();
  const { resolvedEquippedCosmetics, refreshCosmetics } = useCosmetics();
  const router = useRouter();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const styles = useMemo(() => createStyles(colors, theme), [colors, theme]);
  const [opsLoading, setOpsLoading] = useState(false);
  const [unlockedOps, setUnlockedOps] = useState<{ op: SecretOp; unlockedAt?: Date | null; unlockedVia?: 'coins' | 'puzzle' }[]>([]);
  const [storedPuzzles, setStoredPuzzles] = useState<{ puzzle: SignalPuzzle; state: UserPuzzleState }[]>([]);

  const loadOpsLocker = useCallback(async () => {
    if (!user?.uid) {
      setUnlockedOps([]);
      setStoredPuzzles([]);
      return;
    }
    setOpsLoading(true);
    try {
      const [ops, puzzles] = await Promise.all([fetchSecretOps(), fetchSignalPuzzles()]);
      const unlocked = await Promise.all(
        ops.map(async (op) => {
          const state = await getUserSecretOpState(user.uid!, op.id);
          if (!state) return null;
          return { op, unlockedAt: state.unlockedAt, unlockedVia: state.unlockedVia };
        }),
      );
      const puzzleEntries = await Promise.all(
        puzzles.map(async (puzzle) => {
          const state = await getUserPuzzleState(user.uid!, puzzle.id);
          if (state && (state.solved || (state.attempts ?? 0) > 0)) {
            return { puzzle, state };
          }
          return null;
        }),
      );
      setUnlockedOps(
        unlocked.filter(Boolean) as { op: SecretOp; unlockedAt?: Date | null; unlockedVia?: 'coins' | 'puzzle' }[],
      );
      setStoredPuzzles(puzzleEntries.filter(Boolean) as { puzzle: SignalPuzzle; state: UserPuzzleState }[]);
    } catch (error) {
      console.error('Failed to load ops locker', error);
    } finally {
      setOpsLoading(false);
    }
  }, [user?.uid]);

  useFocusEffect(
    useCallback(() => {
      void refreshCosmetics();
      void loadOpsLocker();
    }, [loadOpsLocker, refreshCosmetics]),
  );

  const xp = profile?.totalXp ?? 0;
  const coins = profile?.coins ?? 0;
  const streak = profile?.streakCount ?? profile?.currentStreak ?? 0;
  const bestStreak = profile?.bestStreakCount ?? streak;
  const level = Math.floor(xp / 250) + 1;
  const levelProgress = ((xp % 250) / 250) * 100;

  const displayName =
    profile?.displayName ?? profile?.username ?? user?.displayName ?? (user ? 'Captain' : 'Guest');
  const emailLabel = user?.email ?? '';
  const avatarSource = getAvatarSource(profile?.avatarKey ?? null);
  const avatarLetter = displayName?.[0]?.toUpperCase?.() ?? 'C';
  const equippedBadge = resolvedEquippedCosmetics.badge;
  const equippedBorder = resolvedEquippedCosmetics.border;
  const equippedSkin = resolvedEquippedCosmetics.mascotSkin;
  const equippedConsoleTheme = resolvedEquippedCosmetics.consoleTheme;
  const borderVisual = useMemo(() => getBorderVisual(equippedBorder?.id ?? null, equippedBorder?.metadata), [equippedBorder?.id, equippedBorder?.metadata]);
  const borderPulse = useRef(new Animated.Value(0)).current;
  const borderAnim = useRef(new Animated.Value(0)).current;
  const loadoutItems = useMemo(
    () => [
      { key: 'badge', label: 'Badge', cosmetic: equippedBadge, fallback: 'None' },
      { key: 'border', label: 'Border', cosmetic: equippedBorder, fallback: 'None' },
      { key: 'mascotSkin', label: 'Mascot Skin', cosmetic: equippedSkin, fallback: 'Default' },
      { key: 'console', label: 'Console Theme', cosmetic: equippedConsoleTheme, fallback: 'Default' },
    ],
    [equippedBadge, equippedBorder, equippedConsoleTheme, equippedSkin],
  );
  useEffect(() => {
    if (!borderVisual?.pulse) {
      borderPulse.stopAnimation?.();
      borderPulse.setValue(0);
      return;
    }

    borderPulse.setValue(0);
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(borderPulse, {
          toValue: 1,
          duration: borderVisual.pulse.duration ?? 2400,
          useNativeDriver: true,
        }),
        Animated.timing(borderPulse, {
          toValue: 0,
          duration: 500,
          useNativeDriver: true,
        }),
      ]),
    );

    loop.start();
    return () => loop.stop();
  }, [borderPulse, borderVisual?.pulse]);
  useEffect(() => {
    if (!borderVisual?.animation) {
      borderAnim.stopAnimation?.();
      borderAnim.setValue(0);
      return;
    }

    borderAnim.setValue(0);
    const loop = Animated.loop(
      Animated.timing(borderAnim, {
        toValue: 1,
        duration: borderVisual.animation.duration ?? 3600,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [borderAnim, borderVisual?.animation]);
  const renderCosmeticPreview = (cosmetic?: Cosmetic) => {
    if (!cosmetic) {
      return <Text style={styles.loadoutDash}>—</Text>;
    }
    if (cosmetic.type === 'border') {
      const visual = getBorderVisual(cosmetic.id, cosmetic.metadata);
      if (visual) {
        const accentColor = visual.accentColor ?? visual.glowColor;
        return (
          <View style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}>
            <View
              style={{
                position: 'absolute',
                width: 48,
                height: 48,
                borderRadius: 16,
                backgroundColor: withAlpha(visual.glowColor, visual.glowOpacity ?? 0.2),
                opacity: 0.85,
              }}
            />
            <LinearGradient
              colors={visual.gradient}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={{
                width: 46,
                height: 46,
                borderRadius: 16,
                padding: 3,
                overflow: 'hidden',
                shadowColor: accentColor,
                shadowOpacity: 0.35,
                shadowRadius: 6,
              }}
            >
              <View
                style={{
                  flex: 1,
                  borderRadius: 12,
                  borderWidth: 1.4,
                  borderColor: withAlpha(accentColor, 0.7),
                  borderStyle: visual.ringStyle === 'dashed' ? 'dashed' : 'solid',
                  backgroundColor: withAlpha(colors.card, 0.6),
                }}
              />
            </LinearGradient>
          </View>
        );
      }
    }
    if (cosmetic.type === 'mascotSkin') {
      const asset = getSkinAsset(cosmetic.id);
      if (asset) {
        return <Image source={asset} style={styles.loadoutImage} />;
      }
    }
    if (cosmetic.preview.kind === 'emoji') {
      return <Text style={styles.loadoutEmoji}>{cosmetic.preview.value}</Text>;
    }
    if (cosmetic.preview.kind === 'icon') {
      return <FontAwesome name={cosmetic.preview.value as any} size={18} color={colors.textPrimary} />;
    }
    if (cosmetic.preview.kind === 'gradient') {
      const colorsGradient = getCosmeticGradient(cosmetic.preview.value);
      return (
        <LinearGradient
          colors={colorsGradient}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.loadoutGradient}
        />
      );
    }
    return <Text style={styles.loadoutEmoji}>{cosmetic.preview.value}</Text>;
  };

  const rankLabel = useMemo(() => getRankLabel(profile, xp, t), [profile, t, xp]);
  const avatarRingSize = 150;
  const pulseScale = borderVisual?.pulse
    ? borderPulse.interpolate({
        inputRange: [0, 1],
        outputRange: [borderVisual.pulse.scaleFrom ?? 1, borderVisual.pulse.scaleTo ?? 1.22],
      })
    : undefined;
  const pulseOpacity = borderVisual?.pulse
    ? borderPulse.interpolate({
        inputRange: [0, 1],
        outputRange: [borderVisual.pulse.opacityFrom ?? 0.18, borderVisual.pulse.opacityTo ?? 0.05],
      })
    : undefined;
  const borderAnimStyle = useMemo(() => {
    if (!borderVisual?.animation) return undefined;
    const amplitude = borderVisual.animation.amplitude ?? 0.1;
    if (borderVisual.animation.type === 'spin') {
      return {
        transform: [
          {
            rotate: borderAnim.interpolate({
              inputRange: [0, 1],
              outputRange: ['0deg', '360deg'],
            }),
          },
        ],
      };
    }
    if (borderVisual.animation.type === 'tilt') {
      const tilt = borderVisual.animation.amplitude ?? 4;
      return {
        transform: [
          {
            rotate: borderAnim.interpolate({
              inputRange: [0, 0.5, 1],
              outputRange: [`-${tilt}deg`, `${tilt}deg`, `-${tilt}deg`],
            }),
          },
        ],
      };
    }
    if (borderVisual.animation.type === 'ripple') {
      return {
        transform: [
          {
            scale: borderAnim.interpolate({
              inputRange: [0, 0.5, 1],
              outputRange: [1, 1 + amplitude, 1],
            }),
          },
        ],
        opacity: borderAnim.interpolate({
          inputRange: [0, 0.5, 1],
          outputRange: [0.92, 1, 0.92],
        }),
      };
    }
    return {
      transform: [
        {
          scale: borderAnim.interpolate({
            inputRange: [0, 0.5, 1],
            outputRange: [1, 1 + amplitude, 1],
          }),
        },
      ],
    };
  }, [borderAnim, borderVisual?.animation]);
  
  const completedQuests = (profile as unknown as { completedQuests?: number })?.completedQuests ?? 0;
  const completedExercises = (profile as unknown as { completedExercises?: number })?.completedExercises ?? 0;
  const progressItems = [
    { key: 'xp', value: formatNumber(xp), label: t('totalXp') },
    { key: 'bestStreak', value: formatNumber(bestStreak), label: t('bestStreak') },
    { key: 'completedQuests', value: formatNumber(completedQuests), label: t('completedQuests') },
    { key: 'completedExercises', value: formatNumber(completedExercises), label: t('completedExercises') },
  ];

  const topSpacing = (insets.top ?? 0) + 12;
  const bottomSpacing = (insets.bottom ?? 0) + 48;

  const themeLabel = theme === 'light' ? t('themeLight') : t('themeDark');
  const languageLabel = language === 'ro' ? t('langRo') : t('langEn');

  const handleOpenSettings = () =>
    router.push({ pathname: '/settings', params: { from: pathname } });
  const handleEditProfile = () => router.push('/(auth)/profile-setup?edit=1');
  const handleLogout = async () => {
    try {
      await signOut();
      router.replace('/(auth)/login');
    } catch (error) {
      console.error('Failed to logout', error);
    }
  };

  return (
    <LinearGradient 
      colors={theme === 'dark' ? ['#030610', '#050B18', '#040914'] : colors.gradient} 
      style={styles.gradient}
    >
      {/* Starfield background */}
      <View style={styles.starfieldWrap} pointerEvents="none">
        <Starfield width={900} height={1400} />
      </View>

      {/* Nebula glow effects */}
      <View style={styles.nebulaGlowA} pointerEvents="none" />
      <View style={styles.nebulaGlowB} pointerEvents="none" />
      <View style={styles.nebulaGlowC} pointerEvents="none" />

      <SafeAreaView style={styles.safeArea}>
        <ScrollView
          contentContainerStyle={[
            styles.container,
            { paddingTop: topSpacing, paddingBottom: bottomSpacing },
          ]}
          showsVerticalScrollIndicator={false}
        >
          {/* Header */}
          <View style={styles.header}>
            <View style={styles.headerLeft}>
              <View style={styles.headerBadge}>
                <View style={styles.headerDot} />
                <Text style={styles.headerLabel}>{t('captainsId')}</Text>
              </View>
              <Text style={styles.headerTitle}>{t('captainProfileTitle')}</Text>
            </View>
            <Pressable
              onPress={handleOpenSettings}
              style={({ pressed }) => [styles.settingsButton, pressed && styles.buttonPressed]}
            >
              <FontAwesome name="cog" size={16} color={colors.textPrimary} />
            </Pressable>
          </View>

          {/* ID Card */}
          <View style={styles.idCard}>
            {/* Holographic shimmer effect */}
            <View style={styles.holoShimmer} />
            <View style={styles.holoLine1} />
            <View style={styles.holoLine2} />

            {/* Corner decorations */}
            <View style={styles.cornerTL} />
            <View style={styles.cornerTR} />
            <View style={styles.cornerBL} />
            <View style={styles.cornerBR} />

            {/* Avatar Section with orbital rings */}
            <View style={styles.avatarSection}>
              <View style={styles.avatarOrbital}>
                <OrbitalRing delay={0} size={160} color={withAlpha(colors.accent, 0.2)} />
                <OrbitalRing delay={1} size={180} color={withAlpha(colors.accentSecondary, 0.15)} />
                <OrbitalRing delay={2} size={200} color={withAlpha('#F472B6', 0.1)} />

                <View style={styles.avatarFrame}>
                  <View style={styles.avatarGlow} />
                  {borderVisual ? (
                    <>
                      {pulseScale ? (
                        <Animated.View
                          style={[
                            styles.profileBorderPulse,
                            {
                              width: avatarRingSize + 22,
                              height: avatarRingSize + 22,
                              borderRadius: (avatarRingSize + 22) / 2,
                              backgroundColor: withAlpha(
                                borderVisual.pulse?.color ?? borderVisual.glowColor,
                                borderVisual.pulse?.opacityFrom ?? 0.18,
                              ),
                              opacity: pulseOpacity ?? (borderVisual.glowOpacity ?? 0.22),
                              transform: [{ scale: pulseScale }],
                            },
                          ]}
                        />
                      ) : null}
                      <Animated.View
                        style={[
                          styles.profileBorderRing,
                          {
                            width: avatarRingSize,
                            height: avatarRingSize,
                            borderRadius: avatarRingSize / 2,
                            shadowColor: borderVisual.accentColor ?? borderVisual.glowColor,
                          },
                          borderAnimStyle,
                        ]}
                      >
                        {borderVisual.accent !== 'meteor' ? (
                          <>
                            <LinearGradient
                              colors={borderVisual.gradient}
                              start={{ x: 0, y: 0 }}
                              end={{ x: 1, y: 1 }}
                              style={[StyleSheet.absoluteFillObject, { borderRadius: avatarRingSize / 2 }]}
                            />
                            <View
                              style={[
                                styles.profileBorderInner,
                                {
                                  borderColor: withAlpha(borderVisual.accentColor ?? borderVisual.glowColor, 0.7),
                                  borderStyle: borderVisual.ringStyle === 'dashed' ? 'dashed' : 'solid',
                                },
                              ]}
                            />
                          </>
                        ) : null}

                        {borderVisual.accent === 'grid' ? (
                          <>
                            <View
                              style={[
                                styles.accentLine,
                                {
                                  height: avatarRingSize - 16,
                                  left: avatarRingSize * 0.32,
                                  backgroundColor: withAlpha(borderVisual.accentColor ?? borderVisual.glowColor, 0.28),
                                },
                              ]}
                            />
                            <View
                              style={[
                                styles.accentLine,
                                {
                                  height: avatarRingSize - 16,
                                  right: avatarRingSize * 0.32,
                                  backgroundColor: withAlpha(borderVisual.accentColor ?? borderVisual.glowColor, 0.28),
                                },
                              ]}
                            />
                            <View
                              style={[
                                styles.accentLineHorizontal,
                                {
                                  width: avatarRingSize - 16,
                                  top: avatarRingSize * 0.32,
                                  backgroundColor: withAlpha(borderVisual.accentColor ?? borderVisual.glowColor, 0.28),
                                },
                              ]}
                            />
                            <View
                              style={[
                                styles.accentLineHorizontal,
                                {
                                  width: avatarRingSize - 16,
                                  bottom: avatarRingSize * 0.32,
                                  backgroundColor: withAlpha(borderVisual.accentColor ?? borderVisual.glowColor, 0.28),
                                },
                              ]}
                            />
                          </>
                        ) : null}

                        {borderVisual.accent === 'spark' || borderVisual.accent === 'circuit' ? (
                          <>
                            {[{ top: 14, left: 18 }, { top: 16, right: 16 }, { bottom: 16, left: 18 }, { bottom: 16, right: 16 }].map(
                              (pos, idx) => (
                                <View
                                  // eslint-disable-next-line react/no-array-index-key
                                  key={`profile-spark-${idx}`}
                                  style={[
                                    styles.accentDot,
                                    {
                                      backgroundColor: withAlpha(borderVisual.accentColor ?? borderVisual.glowColor, 0.7),
                                      ...pos,
                                    },
                                  ]}
                                />
                              ),
                            )}
                          </>
                        ) : null}

                        {borderVisual.accent === 'flare' ? (
                          <>
                            <LinearGradient
                              colors={[
                                withAlpha(borderVisual.accentColor ?? borderVisual.glowColor, 0),
                                withAlpha(borderVisual.accentColor ?? borderVisual.glowColor, 0.45),
                              ]}
                              start={{ x: 0, y: 0 }}
                              end={{ x: 1, y: 1 }}
                              style={[
                                styles.accentBeam,
                                {
                                  transform: [{ rotate: '-18deg' }],
                                },
                              ]}
                            />
                            <LinearGradient
                              colors={[
                                withAlpha(borderVisual.accentColor ?? borderVisual.glowColor, 0.35),
                                withAlpha(borderVisual.accentColor ?? borderVisual.glowColor, 0),
                              ]}
                              start={{ x: 0, y: 0 }}
                              end={{ x: 1, y: 1 }}
                              style={[
                                styles.accentBeam,
                                {
                                  height: 12,
                                  transform: [{ rotate: '28deg' }],
                                },
                              ]}
                            />
                          </>
                        ) : null}

                        {borderVisual.accent === 'orbit' ? (
                          <View
                            style={[
                              styles.accentOrbit,
                              {
                                width: avatarRingSize - 12,
                                height: avatarRingSize - 12,
                                borderRadius: (avatarRingSize - 12) / 2,
                                borderColor: withAlpha(borderVisual.accentColor ?? borderVisual.glowColor, 0.6),
                              },
                            ]}
                          />
                        ) : null}

                        {(borderVisual.accent === 'meteor' || borderVisual.accent === 'solar') &&
                          (() => {
                            const count = borderVisual.accent === 'solar' ? 18 : 28;
                            const baseRadius = (avatarRingSize - (borderVisual.accent === 'solar' ? 6 : 10)) / 2;
                            const palette =
                              borderVisual.accent === 'solar'
                                ? ['#FFB347', '#FFA94D', '#FBBF24', '#FFD166']
                                : ['#FF7A3D', '#FF9F45', '#FFB347', '#FF6B6B'];
                            const dots = Array.from({ length: count }).map((_, idx) => {
                              const angle = (idx / count) * Math.PI * 2;
                              const size =
                                borderVisual.accent === 'solar'
                                  ? idx % 3 === 0
                                    ? 7
                                    : 5.6
                                  : idx % 4 === 0
                                  ? 5.9
                                  : 5;
                              const radiusJitter =
                                borderVisual.accent === 'solar'
                                  ? ((idx % 4) - 1.5) * 1.2
                                  : ((idx % 4) - 1.5) * 1.6;
                              const radius = baseRadius + radiusJitter;
                              const centerX = radius * Math.cos(angle) + avatarRingSize / 2;
                              const centerY = radius * Math.sin(angle) + avatarRingSize / 2;
                              const tailLength = size * (borderVisual.accent === 'solar' ? 1.25 : 1.45);
                              const angleDeg = (angle * 180) / Math.PI;
                              const opacity =
                                borderVisual.accent === 'solar'
                                  ? 0.68 + (size - 5.6) * 0.09
                                  : 0.7 + (size - 5) * 0.1;
                              const color = palette[idx % palette.length];
                              return {
                                left: centerX - size / 2,
                                top: centerY - size / 2,
                                size,
                                opacity,
                                color,
                                tailLength,
                                angleDeg,
                              };
                            });
                            return dots.map((pos, idx) => (
                              <View
                                // eslint-disable-next-line react/no-array-index-key
                                key={`profile-meteor-${idx}`}
                                style={[
                                  styles.profileAccentMeteor,
                                  {
                                    width: pos.size,
                                    height: pos.size,
                                    ...pos,
                                  },
                                ]}
                              >
                                <LinearGradient
                                  colors={[withAlpha(pos.color, 0.85), withAlpha(pos.color, 0)]}
                                  start={{ x: 0, y: 0.5 }}
                                  end={{ x: 1, y: 0.5 }}
                                  style={[
                                    styles.profileMeteorTail,
                                    {
                                      width: pos.tailLength,
                                      height: pos.size * 0.36,
                                      transform: [
                                        { translateX: -pos.tailLength * 0.6 },
                                        { rotate: `${pos.angleDeg}deg` },
                                      ],
                                    },
                                  ]}
                                />
                                <View
                                  style={[
                                    styles.profileMeteorCore,
                                    {
                                      width: pos.size * 0.78,
                                      height: pos.size * 0.78,
                                      borderRadius: (pos.size * 0.78) / 2,
                                      backgroundColor: withAlpha(pos.color, 0.98),
                                      opacity: pos.opacity,
                                    },
                                  ]}
                                />
                              </View>
                            ));
                          })()}
                      </Animated.View>
                    </>
                  ) : null}
                  <View
                    style={[
                      styles.avatarContainer,
                      !borderVisual && equippedBorder ? styles.avatarBorderActive : null,
                    ]}
                  >
                    {avatarSource ? (
                      <Image source={avatarSource} style={styles.avatarImage} />
                    ) : (
                      <Text style={styles.avatarFallback}>{avatarLetter}</Text>
                    )}
                  </View>

                  {equippedBadge ? (
                    <View style={styles.badgeChip}>
                      {equippedBadge.preview.kind === 'emoji' ? (
                        <Text style={styles.badgeEmoji}>{equippedBadge.preview.value}</Text>
                      ) : (
                        <FontAwesome name="certificate" size={12} color={colors.accent} />
                      )}
                    </View>
                  ) : null}

                  {equippedBorder && equippedBorder.preview.kind !== 'gradient' ? (
                    <View style={styles.borderChip}>
                      {equippedBorder.preview.kind === 'emoji' ? (
                        <Text style={styles.borderEmoji}>{equippedBorder.preview.value}</Text>
                      ) : (
                        <FontAwesome name="star" size={12} color={colors.accent} />
                      )}
                    </View>
                  ) : null}
                </View>

                {equippedSkin ? (
                  <View style={styles.skinTag}>
                    <Text style={styles.skinTagText}>{equippedSkin.name}</Text>
                  </View>
                ) : null}
              </View>

              <View style={styles.nameSection}>
                <Text style={styles.displayName}>{displayName}</Text>
                <View style={styles.rankBadge}>
                  <FontAwesome name="certificate" size={12} color={colors.accent} />
                  <Text style={styles.rankLabel}>{rankLabel}</Text>
                </View>
              </View>
            </View>

            {/* Level Progress Bar */}
            <View style={styles.levelSection}>
              <View style={styles.levelHeader}>
                <Text style={styles.levelLabel}>Level {level}</Text>
                <Text style={styles.levelProgress}>{Math.round(levelProgress)}%</Text>
              </View>
              <View style={styles.levelTrack}>
                <LinearGradient
                  colors={[colors.accent, colors.accentSecondary]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={[styles.levelFill, { width: `${levelProgress}%` }]}
                />
              </View>
            </View>
          </View>

          {/* Stats Grid */}
          <View style={styles.statsGrid}>
            <View style={[styles.statCard, styles.statCardXp]}>
              <View style={styles.statIconContainer}>
                <FontAwesome name="star" size={16} color={colors.accent} />
              </View>
              <View style={styles.statContent}>
                <Text style={styles.statValue}>{formatNumber(xp)}</Text>
                <Text style={styles.statLabel}>{t('xp')}</Text>
              </View>
              <View style={styles.statDecor} />
            </View>

            <View style={[styles.statCard, styles.statCardCoins]}>
              <View style={[styles.statIconContainer, { backgroundColor: withAlpha(colors.accentSecondary, 0.15), borderColor: withAlpha(colors.accentSecondary, 0.3) }]}>
                <FontAwesome name="rocket" size={16} color={colors.accentSecondary} />
              </View>
              <View style={styles.statContent}>
                <Text style={styles.statValue}>{formatNumber(coins)}</Text>
                <Text style={styles.statLabel}>{t('coins')}</Text>
              </View>
              <View style={[styles.statDecor, { backgroundColor: withAlpha(colors.accentSecondary, 0.08) }]} />
            </View>

            <View style={[styles.statCard, styles.statCardStreak]}>
              <View style={[styles.statIconContainer, { backgroundColor: withAlpha(colors.warning, 0.15), borderColor: withAlpha(colors.warning, 0.3) }]}>
                <FontAwesome name="fire" size={16} color={colors.warning} />
              </View>
              <View style={styles.statContent}>
                <Text style={styles.statValue}>{formatNumber(streak)}</Text>
                <Text style={styles.statLabel}>{t('streak')}</Text>
              </View>
              <View style={[styles.statDecor, { backgroundColor: withAlpha(colors.warning, 0.08) }]} />
            </View>
          </View>

          {/* Cosmetics Loadout */}
          <View style={styles.sectionCard}>
            <View style={styles.sectionHeader}>
              <View style={styles.sectionIconContainer}>
                <FontAwesome name="diamond" size={14} color={colors.accent} />
              </View>
              <Text style={styles.sectionTitle}>Loadout</Text>
              <Pressable
                onPress={() =>
                  router.push({
                    pathname: '/inventory',
                    params: { from: '/(tabs)/profile' },
                  })
                }
                style={styles.customizeButton}
              >
                <Text style={styles.customizeText}>Customize</Text>
              </Pressable>
            </View>
            <View style={styles.loadoutList}>
              {loadoutItems.map((item) => (
                <View key={item.key} style={styles.loadoutRow}>
                  <View style={styles.loadoutPreview}>{renderCosmeticPreview(item.cosmetic)}</View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.loadoutLabel}>{item.label}</Text>
                    <Text style={styles.loadoutValue}>{item.cosmetic?.name ?? item.fallback}</Text>
                  </View>
                </View>
              ))}
            </View>
          </View>

          {/* Ops Locker */}
          <View style={styles.sectionCard}>
            <View style={styles.sectionHeader}>
              <View style={[styles.sectionIconContainer, { backgroundColor: withAlpha(colors.accent, 0.12) }]}>
                <FontAwesome name="briefcase" size={14} color={colors.accent} />
              </View>
              <Text style={styles.sectionTitle}>Ops Locker</Text>
              <Pressable
                onPress={() =>
                  router.push({
                    pathname: '/ops-locker',
                    params: { returnTo: pathname || '/(tabs)/profile' },
                  })
                }
                style={styles.customizeButton}
              >
                <Text style={styles.customizeText}>Open</Text>
              </Pressable>
            </View>

            <View style={styles.opsLockerSummaryRow}>
              <View style={styles.opsLockerPill}>
                <FontAwesome name="user-secret" size={12} color={colors.accent} />
                <Text style={styles.opsLockerPillText}>{unlockedOps.length} secret ops</Text>
              </View>
              <View style={[styles.opsLockerPill, styles.opsLockerPillAlt]}>
                <FontAwesome name="puzzle-piece" size={12} color={colors.info} />
                <Text style={[styles.opsLockerPillText, styles.opsLockerPillTextAlt]}>
                  {storedPuzzles.length} signal puzzles
                </Text>
              </View>
            </View>

            <Text style={styles.opsLockerNote}>
              {opsLoading ? 'Syncing your locker...' : 'View full stash in Ops Locker.'}
            </Text>
          </View>

          {/* Progress Section */}
          <View style={styles.sectionCard}>
            <View style={styles.sectionHeader}>
              <View style={styles.sectionIconContainer}>
                <FontAwesome name="line-chart" size={14} color={colors.accent} />
              </View>
              <Text style={styles.sectionTitle}>{t('progress')}</Text>
            </View>

            <View style={styles.progressGrid}>
              {progressItems.map((item, index) => {
                const isLeftColumn = index % 2 === 0;
                const isTopRow = index < 2;
                return (
                  <View
                    key={item.key}
                    style={[
                      styles.progressItem,
                      isLeftColumn && styles.progressItemLeft,
                      isTopRow && styles.progressItemTop,
                    ]}
                  >
                    <Text style={styles.progressValue}>{item.value}</Text>
                    <Text style={styles.progressLabel}>{item.label}</Text>
                  </View>
                );
              })}
            </View>
          </View>

          {/* Account Section */}
          <View style={styles.sectionCard}>
            <View style={styles.sectionHeader}>
              <View style={styles.sectionIconContainer}>
                <FontAwesome name="id-card-o" size={14} color={colors.accent} />
              </View>
              <Text style={styles.sectionTitle}>{t('account')}</Text>
            </View>

            <View style={styles.accountInfo}>
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>{t('email')}</Text>
                <Text style={styles.infoValue} numberOfLines={1}>{emailLabel || '—'}</Text>
              </View>
            </View>

            <View style={styles.actionButtons}>
              <Pressable
                onPress={handleEditProfile}
                style={({ pressed }) => [styles.actionButton, pressed && styles.buttonPressed]}
              >
                <View style={[styles.actionIconContainer, { backgroundColor: withAlpha(colors.accent, 0.12) }]}>
                  <FontAwesome name="pencil" size={12} color={colors.accent} />
                </View>
                <Text style={styles.actionText}>{t('editProfile')}</Text>
                <FontAwesome name="chevron-right" size={10} color={colors.textSecondary} />
              </Pressable>

              <Pressable
                onPress={handleLogout}
                style={({ pressed }) => [styles.actionButton, styles.actionButtonDanger, pressed && styles.buttonPressed]}
              >
                <View style={[styles.actionIconContainer, { backgroundColor: withAlpha(colors.danger, 0.12) }]}>
                  <FontAwesome name="power-off" size={12} color={colors.danger} />
                </View>
                <Text style={[styles.actionText, { color: colors.danger }]}>{t('logout')}</Text>
                <FontAwesome name="chevron-right" size={10} color={colors.danger} />
              </Pressable>
            </View>
          </View>

          {/* Preferences Section */}
          <View style={styles.sectionCard}>
            <View style={styles.sectionHeader}>
              <View style={styles.sectionIconContainer}>
                <FontAwesome name="sliders" size={14} color={colors.accent} />
              </View>
              <Text style={styles.sectionTitle}>{t('preferences')}</Text>
            </View>

            <View style={styles.prefGrid}>
              <Pressable
                onPress={handleOpenSettings}
                style={({ pressed }) => [styles.prefCard, pressed && styles.buttonPressed]}
              >
                <View style={[styles.prefIconContainer, { backgroundColor: withAlpha(colors.accent, 0.12) }]}>
                  <FontAwesome name="moon-o" size={14} color={colors.accent} />
                </View>
                <View style={styles.prefContent}>
                  <Text style={styles.prefLabel}>{t('theme')}</Text>
                  <Text style={styles.prefValue}>{themeLabel}</Text>
                </View>
                <FontAwesome name="chevron-right" size={10} color={colors.textSecondary} />
              </Pressable>

              <Pressable
                onPress={handleOpenSettings}
                style={({ pressed }) => [styles.prefCard, pressed && styles.buttonPressed]}
              >
                <View style={[styles.prefIconContainer, { backgroundColor: withAlpha(colors.info, 0.12) }]}>
                  <FontAwesome name="globe" size={14} color={colors.info} />
                </View>
                <View style={styles.prefContent}>
                  <Text style={styles.prefLabel}>{t('language')}</Text>
                  <Text style={styles.prefValue}>{languageLabel}</Text>
                </View>
                <FontAwesome name="chevron-right" size={10} color={colors.textSecondary} />
              </Pressable>
            </View>
          </View>
        </ScrollView>
      </SafeAreaView>
    </LinearGradient>
  );
}

const createStyles = (colors: ThemeTokens, theme: ThemeName) => {
  const cardBg = theme === 'dark' ? withAlpha(colors.card, 0.72) : withAlpha(colors.card, 0.96);
  const glowA = withAlpha(colors.accent, theme === 'dark' ? 0.22 : 0.12);
  const glowB = withAlpha(colors.accentSecondary, theme === 'dark' ? 0.18 : 0.1);
  const glowC = withAlpha('#F472B6', theme === 'dark' ? 0.14 : 0.08);
  const cornerColor = withAlpha(colors.accent, 0.3);
  const holoColor = withAlpha(colors.accentSecondary, 0.1);

  return StyleSheet.create({
    gradient: { flex: 1 },
    safeArea: { flex: 1 },
    container: {
      paddingHorizontal: 20,
      gap: 20,
    },
    starfieldWrap: {
      position: 'absolute',
      left: -20,
      top: 0,
      right: -20,
      bottom: 0,
      opacity: 0.85,
    },
    nebulaGlowA: {
      position: 'absolute',
      width: 300,
      height: 300,
      borderRadius: 150,
      backgroundColor: glowA,
      top: -100,
      right: -80,
    },
    nebulaGlowB: {
      position: 'absolute',
      width: 260,
      height: 260,
      borderRadius: 130,
      backgroundColor: glowB,
      bottom: 150,
      left: -100,
    },
    nebulaGlowC: {
      position: 'absolute',
      width: 180,
      height: 180,
      borderRadius: 90,
      backgroundColor: glowC,
      top: 400,
      right: 20,
    },

    // Header
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 16,
    },
    headerLeft: {
      flex: 1,
      gap: 4,
    },
    headerBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    headerDot: {
      width: 6,
      height: 6,
      borderRadius: 3,
      backgroundColor: colors.accentSecondary,
    },
    headerLabel: {
      color: colors.textSecondary,
      fontSize: 11,
      fontWeight: '800',
      letterSpacing: 0.8,
      textTransform: 'uppercase',
    },
    headerTitle: {
      color: colors.textPrimary,
      fontSize: 26,
      fontWeight: '900',
      letterSpacing: -0.5,
    },
    settingsButton: {
      width: 44,
      height: 44,
      borderRadius: 14,
      backgroundColor: cardBg,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    buttonPressed: {
      transform: [{ scale: 0.97 }],
      opacity: 0.9,
    },

    // ID Card
    idCard: {
      backgroundColor: cardBg,
      borderRadius: 28,
      padding: 24,
      borderWidth: 1,
      borderColor: withAlpha(colors.border, 0.6),
      overflow: 'hidden',
      position: 'relative',
      gap: 20,
    },
    holoShimmer: {
      position: 'absolute',
      width: 300,
      height: 300,
      borderRadius: 150,
      backgroundColor: holoColor,
      top: -120,
      right: -80,
    },
    holoLine1: {
      position: 'absolute',
      width: 1,
      height: '60%',
      left: 24,
      top: '20%',
      backgroundColor: withAlpha(colors.accent, 0.1),
    },
    holoLine2: {
      position: 'absolute',
      height: 1,
      width: '60%',
      bottom: 24,
      right: '20%',
      backgroundColor: withAlpha(colors.accentSecondary, 0.1),
    },
    cornerTL: {
      position: 'absolute',
      width: 20,
      height: 20,
      borderTopWidth: 2,
      borderLeftWidth: 2,
      borderColor: cornerColor,
      borderTopLeftRadius: 8,
      top: 12,
      left: 12,
    },
    cornerTR: {
      position: 'absolute',
      width: 20,
      height: 20,
      borderTopWidth: 2,
      borderRightWidth: 2,
      borderColor: withAlpha(colors.accentSecondary, 0.3),
      borderTopRightRadius: 8,
      top: 12,
      right: 12,
    },
    cornerBL: {
      position: 'absolute',
      width: 20,
      height: 20,
      borderBottomWidth: 2,
      borderLeftWidth: 2,
      borderColor: withAlpha(colors.accentSecondary, 0.3),
      borderBottomLeftRadius: 8,
      bottom: 12,
      left: 12,
    },
    cornerBR: {
      position: 'absolute',
      width: 20,
      height: 20,
      borderBottomWidth: 2,
      borderRightWidth: 2,
      borderColor: cornerColor,
      borderBottomRightRadius: 8,
      bottom: 12,
      right: 12,
    },

    // Avatar Section
    avatarSection: {
      alignItems: 'center',
      gap: 16,
    },
    avatarOrbital: {
      width: 200,
      height: 200,
      alignItems: 'center',
      justifyContent: 'center',
      position: 'relative',
    },
    avatarGlow: {
      position: 'absolute',
      width: 140,
      height: 140,
      borderRadius: 70,
      backgroundColor: withAlpha(colors.accent, 0.15),
    },
    avatarFrame: {
      width: 200,
      height: 200,
      alignItems: 'center',
      justifyContent: 'center',
      position: 'relative',
    },
    profileBorderPulse: {
      position: 'absolute',
      opacity: 0.85,
    },
    profileBorderRing: {
      position: 'absolute',
      alignItems: 'center',
      justifyContent: 'center',
      overflow: 'hidden',
      shadowOpacity: 0.4,
      shadowRadius: 14,
      shadowOffset: { width: 0, height: 0 },
    },
    profileBorderInner: {
      ...StyleSheet.absoluteFillObject,
      margin: 5,
      borderWidth: 1.6,
      borderRadius: 999,
      backgroundColor: withAlpha(colors.card, 0.35),
    },
    accentLine: {
      position: 'absolute',
      width: 1,
      borderRadius: 999,
    },
    accentLineHorizontal: {
      position: 'absolute',
      height: 1,
      borderRadius: 999,
    },
    accentDot: {
      position: 'absolute',
      width: 7,
      height: 7,
      borderRadius: 5,
      shadowColor: '#000',
      shadowOpacity: 0.18,
      shadowRadius: 4,
      shadowOffset: { width: 0, height: 1 },
    },
    accentBeam: {
      position: 'absolute',
      width: '120%',
      height: 10,
      borderRadius: 14,
      opacity: 0.6,
    },
    accentOrbit: {
      position: 'absolute',
      borderWidth: 1,
      borderStyle: 'dashed',
      opacity: 0.85,
    },
    profileAccentMeteor: {
      position: 'absolute',
      opacity: 0.9,
    },
    avatarContainer: {
      width: 120,
      height: 120,
      borderRadius: 60,
      backgroundColor: colors.card,
      borderWidth: 3,
      borderColor: withAlpha(colors.accent, 0.4),
      alignItems: 'center',
      justifyContent: 'center',
      overflow: 'hidden',
    },
    avatarBorderActive: {
      borderWidth: 2,
      borderColor: colors.accent,
    },
    avatarImage: {
      width: '100%',
      height: '100%',
      resizeMode: 'cover',
    },
    avatarFallback: {
      fontSize: 40,
      fontWeight: '900',
      color: colors.textPrimary,
    },
    badgeChip: {
      position: 'absolute',
      right: 44,
      top: 40,
      width: 32,
      height: 32,
      borderRadius: 16,
      backgroundColor: withAlpha(colors.accent, 0.18),
      borderWidth: 1,
      borderColor: withAlpha(colors.accent, 0.45),
      alignItems: 'center',
      justifyContent: 'center',
    },
    badgeEmoji: {
      fontSize: 18,
    },
    borderChip: {
      position: 'absolute',
      left: 44,
      bottom: 32,
      width: 30,
      height: 30,
      borderRadius: 15,
      backgroundColor: withAlpha(colors.accentSecondary, 0.16),
      borderWidth: 1,
      borderColor: withAlpha(colors.accentSecondary, 0.4),
      alignItems: 'center',
      justifyContent: 'center',
    },
    borderEmoji: {
      fontSize: 16,
    },
    skinTag: {
      position: 'absolute',
      bottom: -6,
      alignSelf: 'center',
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: 10,
      backgroundColor: withAlpha(colors.accentSecondary, 0.2),
      borderWidth: 1,
      borderColor: withAlpha(colors.accentSecondary, 0.4),
    },
    skinTagText: {
      color: colors.textPrimary,
      fontSize: 10,
      fontWeight: '700',
    },
    nameSection: {
      alignItems: 'center',
      gap: 10,
    },
    displayName: {
      color: colors.textPrimary,
      fontSize: 28,
      fontWeight: '900',
      letterSpacing: -0.5,
      textAlign: 'center',
    },
    rankBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingHorizontal: 16,
      paddingVertical: 8,
      borderRadius: 999,
      backgroundColor: withAlpha(colors.accent, 0.12),
      borderWidth: 1,
      borderColor: withAlpha(colors.accent, 0.3),
    },
    rankLabel: {
      color: colors.accent,
      fontSize: 13,
      fontWeight: '800',
    },

    // Level Section
    levelSection: {
      gap: 8,
    },
    levelHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    levelLabel: {
      color: colors.textPrimary,
      fontSize: 14,
      fontWeight: '800',
    },
    levelProgress: {
      color: colors.accent,
      fontSize: 14,
      fontWeight: '800',
    },
    levelTrack: {
      height: 10,
      borderRadius: 999,
      backgroundColor: withAlpha(colors.muted, 0.5),
      overflow: 'hidden',
    },
    levelFill: {
      height: '100%',
      borderRadius: 999,
    },

    // Stats Grid
    statsGrid: {
      flexDirection: 'row',
      gap: 12,
    },
    statCard: {
      flex: 1,
      backgroundColor: cardBg,
      borderRadius: 20,
      padding: 16,
      borderWidth: 1,
      borderColor: colors.border,
      overflow: 'hidden',
      position: 'relative',
      gap: 10,
    },
    statCardXp: {
      borderColor: withAlpha(colors.accent, 0.3),
    },
    statCardCoins: {
      borderColor: withAlpha(colors.accentSecondary, 0.3),
    },
    statCardStreak: {
      borderColor: withAlpha(colors.warning, 0.3),
    },
    statIconContainer: {
      width: 36,
      height: 36,
      borderRadius: 12,
      backgroundColor: withAlpha(colors.accent, 0.15),
      borderWidth: 1,
      borderColor: withAlpha(colors.accent, 0.3),
      alignItems: 'center',
      justifyContent: 'center',
    },
    statContent: {
      gap: 2,
    },
    statValue: {
      color: colors.textPrimary,
      fontSize: 20,
      fontWeight: '900',
    },
    statLabel: {
      color: colors.textSecondary,
      fontSize: 11,
      fontWeight: '700',
      textTransform: 'uppercase',
      letterSpacing: 0.3,
    },
    statDecor: {
      position: 'absolute',
      width: 100,
      height: 100,
      borderRadius: 50,
      backgroundColor: withAlpha(colors.accent, 0.08),
      bottom: -40,
      right: -30,
    },

    // Section Card
    sectionCard: {
      backgroundColor: cardBg,
      borderRadius: 22,
      padding: 18,
      borderWidth: 1,
      borderColor: colors.border,
      gap: 16,
    },
    sectionHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
    sectionIconContainer: {
      width: 36,
      height: 36,
      borderRadius: 12,
      backgroundColor: withAlpha(colors.accent, 0.12),
      borderWidth: 1,
      borderColor: withAlpha(colors.accent, 0.25),
      alignItems: 'center',
      justifyContent: 'center',
    },
    sectionTitle: {
      color: colors.textPrimary,
      fontSize: 17,
      fontWeight: '900',
    },
    customizeButton: {
      marginLeft: 'auto',
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 12,
      backgroundColor: withAlpha(colors.accent, 0.12),
    },
    customizeText: {
      color: colors.accent,
      fontWeight: '800',
    },
    loadoutList: {
      gap: 12,
    },
    loadoutRow: {
      flexDirection: 'row',
      gap: 12,
      alignItems: 'center',
    },
    loadoutPreview: {
      width: 46,
      height: 46,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: withAlpha(colors.border, 0.6),
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: withAlpha(colors.card, 0.6),
      overflow: 'hidden',
    },
    loadoutLabel: {
      color: colors.textSecondary,
      fontSize: 12,
      textTransform: 'uppercase',
      letterSpacing: 0.5,
    },
    loadoutValue: {
      color: colors.textPrimary,
      fontWeight: '800',
      fontSize: 15,
    },
    loadoutEmoji: {
      fontSize: 24,
    },
    loadoutGradient: {
      width: 38,
      height: 38,
      borderRadius: 12,
    },
    loadoutImage: {
      width: '100%',
      height: '100%',
      borderRadius: 14,
      resizeMode: 'cover',
    },
    loadoutDash: {
      color: colors.textSecondary,
      fontSize: 20,
      fontWeight: '800',
    },
    opsLockerSummaryRow: {
      flexDirection: 'row',
      gap: 10,
      flexWrap: 'wrap',
    },
    opsLockerPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 12,
      backgroundColor: withAlpha(colors.accent, 0.12),
      borderWidth: 1,
      borderColor: withAlpha(colors.accent, 0.3),
    },
    opsLockerPillAlt: {
      backgroundColor: withAlpha(colors.info, 0.12),
      borderColor: withAlpha(colors.info, 0.35),
    },
    opsLockerPillText: {
      color: colors.accent,
      fontWeight: '800',
      fontSize: 13,
    },
    opsLockerPillTextAlt: {
      color: colors.info,
    },
    opsLockerNote: {
      color: colors.textSecondary,
      fontSize: 12,
    },

    // Progress Grid
    progressGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
    },
    progressItem: {
      flexBasis: '50%',
      flexGrow: 1,
      paddingVertical: 16,
      paddingHorizontal: 8,
      alignItems: 'center',
      gap: 4,
    },
    progressItemLeft: {
      borderRightWidth: StyleSheet.hairlineWidth,
      borderRightColor: withAlpha(colors.border, 0.5),
    },
    progressItemTop: {
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: withAlpha(colors.border, 0.5),
    },
    progressValue: {
      color: colors.textPrimary,
      fontSize: 22,
      fontWeight: '900',
    },
    progressLabel: {
      color: colors.textSecondary,
      fontSize: 11,
      fontWeight: '700',
      textTransform: 'uppercase',
      letterSpacing: 0.3,
      textAlign: 'center',
    },

    // Account Info
    accountInfo: {
      gap: 8,
    },
    infoRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingVertical: 8,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.border,
    },
    infoLabel: {
      color: colors.textSecondary,
      fontSize: 13,
      fontWeight: '700',
    },
    infoValue: {
      color: colors.textPrimary,
      fontSize: 14,
      fontWeight: '600',
      flex: 1,
      textAlign: 'right',
      marginLeft: 16,
    },

    // Action Buttons
    actionButtons: {
      gap: 10,
    },
    actionButton: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      padding: 14,
      borderRadius: 14,
      backgroundColor: withAlpha(colors.surface, 0.6),
      borderWidth: 1,
      borderColor: colors.border,
    },
    actionButtonDanger: {
      borderColor: withAlpha(colors.danger, 0.3),
    },
    actionIconContainer: {
      width: 32,
      height: 32,
      borderRadius: 10,
      alignItems: 'center',
      justifyContent: 'center',
    },
    actionText: {
      flex: 1,
      color: colors.textPrimary,
      fontSize: 14,
      fontWeight: '700',
    },

    // Preferences
    prefGrid: {
      gap: 10,
    },
    prefCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      padding: 14,
      borderRadius: 14,
      backgroundColor: withAlpha(colors.surface, 0.6),
      borderWidth: 1,
      borderColor: colors.border,
    },
    prefIconContainer: {
      width: 36,
      height: 36,
      borderRadius: 11,
      alignItems: 'center',
      justifyContent: 'center',
    },
    prefContent: {
      flex: 1,
      gap: 2,
    },
    prefLabel: {
      color: colors.textSecondary,
      fontSize: 12,
      fontWeight: '600',
    },
    prefValue: {
      color: colors.textPrimary,
      fontSize: 14,
      fontWeight: '800',
    },
  });
};
