import { FontAwesome } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Dimensions, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import DailyChallengeModal from '../src/components/DailyChallengeModal';
import Starfield from '../src/components/Starfield';
import { useI18n } from '../src/i18n/useI18n';
import { useAuth } from '../src/services/AuthContext';
import {
  DailyChallenge,
  DailyChallengeStatus,
  fetchRecentDailyStatuses,
  getDailyChallengeClaim,
  getOrCreateDailyChallenge,
} from '../src/services/dailyChallengeService';
import { ThemeName, ThemeTokens } from '../src/theme/tokens';
import { useTheme } from '../src/theme/useTheme';
import { withAlpha } from '../src/theme/utils';
import { getLocalDateKey } from '../src/utils/dateKeys';

const DAYS_TO_SHOW = 21;
const BONUS_XP = 50;
const BONUS_COINS = 20;

// Animated streak flame
function StreakFlame({ active, colors }: { active: boolean; colors: ThemeTokens }) {
  const pulseAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!active) return;
    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 1, duration: 1200, useNativeDriver: true }),
        Animated.timing(pulseAnim, { toValue: 0, duration: 1200, useNativeDriver: true }),
      ])
    );
    animation.start();
    return () => animation.stop();
  }, [active, pulseAnim]);

  const scale = pulseAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 1.15],
  });

  const opacity = pulseAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.8, 1],
  });

  if (!active) {
    return (
      <View style={styles.flameContainer}>
        <FontAwesome name="fire" size={28} color={withAlpha(colors.textSecondary, 0.3)} />
      </View>
    );
  }

  return (
    <Animated.View style={[styles.flameContainer, { transform: [{ scale }], opacity }]}>
      <FontAwesome name="fire" size={28} color={colors.warning} />
    </Animated.View>
  );
}

export default function DailyChallengesScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const { colors, theme } = useTheme();
  const { t, translateContent } = useI18n();
  const screenStyles = useMemo(() => createStyles(colors, theme), [colors, theme]);
  const params = useLocalSearchParams<{ autoStart?: string; celebrate?: string }>();

  const [statuses, setStatuses] = useState<DailyChallengeStatus[]>([]);
  const [loading, setLoading] = useState(false);
  const [currentChallenge, setCurrentChallenge] = useState<DailyChallenge | null>(null);
  const [claimedToday, setClaimedToday] = useState(false);
  const [celebrate, setCelebrate] = useState<boolean>(params.celebrate === '1');
  const resolvedChallenge = useMemo(
    () =>
      currentChallenge
        ? {
            ...currentChallenge,
            title: translateContent(currentChallenge.title),
            description: translateContent(currentChallenge.description),
            missionIntro: translateContent(currentChallenge.missionIntro),
            chapterTitle: translateContent(currentChallenge.chapterTitle),
            missionTitle: translateContent(currentChallenge.missionTitle),
          }
        : null,
    [currentChallenge, translateContent],
  );

  const todayKey = useMemo(() => getLocalDateKey(), []);
  const dayCellWidth = useMemo(() => {
    const screenW = Dimensions.get('window').width;
    const available = screenW - 40 - 8 * 6;
    return Math.max(36, Math.floor(available / 7));
  }, []);

  // Calculate streak stats
  const streakStats = useMemo(() => {
    let currentStreak = 0;
    let bestStreak = 0;
    let tempStreak = 0;
    
    // Sort statuses by date descending
    const sortedStatuses = [...statuses].sort((a, b) => b.dateKey.localeCompare(a.dateKey));
    
    for (let i = 0; i < sortedStatuses.length; i++) {
      const status = sortedStatuses[i];
      if (status.claimed) {
        tempStreak++;
        if (i === 0 || (i > 0 && tempStreak > 0)) {
          currentStreak = tempStreak;
        }
      } else {
        if (tempStreak > bestStreak) {
          bestStreak = tempStreak;
        }
        tempStreak = 0;
        if (i === 0) currentStreak = 0;
      }
    }
    
    if (tempStreak > bestStreak) {
      bestStreak = tempStreak;
    }
    
    const completedDays = statuses.filter(s => s.claimed).length;
    
    return { currentStreak, bestStreak, completedDays };
  }, [statuses]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const challenge = await getOrCreateDailyChallenge(user?.uid);
      setCurrentChallenge(challenge);
      if (user) {
        const claim = await getDailyChallengeClaim(user.uid, todayKey);
        setClaimedToday(claim.rewardGranted);
      } else {
        setClaimedToday(false);
      }
      const recent = await fetchRecentDailyStatuses(user?.uid, DAYS_TO_SHOW);
      setStatuses(recent);
    } catch (error) {
      console.error('Failed to load daily challenge data', error);
    } finally {
      setLoading(false);
    }
  }, [todayKey, user]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useFocusEffect(
    useCallback(() => {
      void loadData();
    }, [loadData]),
  );

  useEffect(() => {
    if (params.celebrate === '1') {
      setCelebrate(true);
    }
  }, [params.celebrate]);

  useEffect(() => {
    if (params.autoStart === '1' && currentChallenge) {
      handleStartMission(currentChallenge, true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.autoStart, currentChallenge?.refId]);

  const handleStartMission = (challenge: DailyChallenge, replace?: boolean) => {
    const returnTo = '/daily-challenges?celebrate=1';

    if (challenge.type === 'quest') {
      const nav = {
        pathname: '/quest/[questId]',
        params: {
          questId: challenge.refId,
          fromDaily: '1',
          returnTo,
        },
      } as const;
      if (replace) router.replace(nav);
      else router.push(nav);
      return;
    }

    if (challenge.type === 'exercise') {
      if (!challenge.lessonId) {
        router.push('/(tabs)/worlds');
        return;
      }
      const nav = {
        pathname: '/exercise',
        params: {
          lessonId: challenge.lessonId,
          exerciseId: challenge.refId,
          lessonTitle: challenge.title ?? undefined,
          fromDaily: '1',
          returnTo,
        },
      } as const;
      if (replace) router.replace(nav);
      else router.push(nav);
      return;
    }

    if (challenge.type === 'lesson') {
      const nav = { pathname: '/lesson-detail', params: { lessonId: challenge.refId } } as const;
      if (replace) router.replace(nav);
      else router.push(nav);
    }
  };

  const renderDay = (status: DailyChallengeStatus, index: number) => {
    const success = status.claimed;
    const [, , day] = status.dateKey.split('-').map((v) => parseInt(v, 10));
    const statusDate = new Date(status.dateKey);
    const todayDate = new Date(todayKey);
    const isPast = statusDate < todayDate;
    const isToday = statusDate.toDateString() === todayDate.toDateString();
    const hasChallenge = status.hasChallenge;

    const showAsMissed = isPast && hasChallenge && !success;

    let stateStyle = screenStyles.dayFuture;
    let iconName: keyof typeof FontAwesome.glyphMap = 'circle-thin';
    let iconColor = colors.textSecondary;

    if (success) {
      stateStyle = screenStyles.daySuccess;
      iconName = 'check';
      iconColor = colors.success;
    } else if (showAsMissed) {
      stateStyle = screenStyles.dayFail;
      iconName = 'close';
      iconColor = colors.danger;
    } else if (isToday) {
      stateStyle = screenStyles.dayToday;
      iconName = 'star';
      iconColor = colors.accent;
    }

    return (
      <View key={status.dateKey} style={[screenStyles.dayCell, { width: dayCellWidth }]}>
        <View style={[screenStyles.dayCircle, stateStyle]}>
          <FontAwesome name={iconName} size={12} color={iconColor} />
        </View>
        <Text style={screenStyles.dayLabel}>{day}</Text>
      </View>
    );
  };

  const topSpacing = (insets.top ?? 0) + 12;
  const bottomSpacing = (insets.bottom ?? 0) + 24;

  return (
    <LinearGradient 
      colors={theme === 'dark' ? ['#030610', '#050B18', '#040914'] : colors.gradient} 
      style={screenStyles.gradient}
    >
      {/* Starfield background */}
      <View style={screenStyles.starfieldWrap} pointerEvents="none">
        <Starfield width={700} height={1200} />
      </View>

      {/* Nebula glow effects */}
      <View style={screenStyles.nebulaGlowA} pointerEvents="none" />
      <View style={screenStyles.nebulaGlowB} pointerEvents="none" />
      <View style={screenStyles.nebulaGlowC} pointerEvents="none" />

      <DailyChallengeModal
        visible={celebrate && !claimedToday}
        challenge={resolvedChallenge ?? currentChallenge}
        onClose={() => setCelebrate(false)}
        onStart={(c) => handleStartMission(c, true)}
        alreadyClaimed={claimedToday}
        isGuest={!user}
        mode={celebrate ? 'celebrate' : 'prompt'}
      />

      <SafeAreaView style={screenStyles.safeArea} edges={['top']}>
        <ScrollView
          contentContainerStyle={[
            screenStyles.container,
            { paddingTop: topSpacing, paddingBottom: bottomSpacing },
          ]}
          showsVerticalScrollIndicator={false}
        >
          {/* Header */}
          <View style={screenStyles.header}>
            <Pressable
              onPress={() => router.back()}
              style={({ pressed }) => [screenStyles.backButton, pressed && screenStyles.buttonPressed]}
            >
              <FontAwesome name="chevron-left" size={16} color={colors.textPrimary} />
            </Pressable>
            <View style={screenStyles.headerContent}>
              <View style={screenStyles.headerBadge}>
                <View style={screenStyles.headerDot} />
                <Text style={screenStyles.headerLabel}>DAILY MISSION</Text>
              </View>
              <Text style={screenStyles.headerTitle}>{t('dailyMissionsTitle')}</Text>
              <Text style={screenStyles.headerSubtitle}>{t('dailyMissionsSubtitle')}</Text>
            </View>
          </View>

          {/* Streak Stats Card */}
          <View style={screenStyles.streakCard}>
            <View style={screenStyles.streakGlow} />
            
            {/* Corner decorations */}
            <View style={screenStyles.cornerTL} />
            <View style={screenStyles.cornerBR} />

            <View style={screenStyles.streakHeader}>
              <StreakFlame active={streakStats.currentStreak > 0} colors={colors} />
              <View style={screenStyles.streakInfo}>
                <Text style={screenStyles.streakValue}>{streakStats.currentStreak}</Text>
                <Text style={screenStyles.streakLabel}>{t('streak')} Days</Text>
              </View>
            </View>

            <View style={screenStyles.streakDivider} />

            <View style={screenStyles.streakStatsRow}>
              <View style={screenStyles.streakStatItem}>
                <Text style={screenStyles.streakStatValue}>{streakStats.bestStreak}</Text>
                <Text style={screenStyles.streakStatLabel}>{t('bestStreak')}</Text>
              </View>
              <View style={screenStyles.streakStatDivider} />
              <View style={screenStyles.streakStatItem}>
                <Text style={screenStyles.streakStatValue}>{streakStats.completedDays}</Text>
                <Text style={screenStyles.streakStatLabel}>Completed</Text>
              </View>
              <View style={screenStyles.streakStatDivider} />
              <View style={screenStyles.streakStatItem}>
                <Text style={[screenStyles.streakStatValue, { color: colors.accent }]}>{DAYS_TO_SHOW}</Text>
                <Text style={screenStyles.streakStatLabel}>Days Shown</Text>
              </View>
            </View>
          </View>

          {/* Today's Mission Card */}
          <View style={screenStyles.missionCard}>
            <View style={screenStyles.missionGlow} />
            <View style={screenStyles.missionLine} />

            <View style={screenStyles.missionHeader}>
              <View style={screenStyles.missionIconContainer}>
                <FontAwesome name="rocket" size={16} color={colors.accent} />
              </View>
              <Text style={screenStyles.missionHeaderTitle}>{t('dailyChallengeToday')}</Text>
              {claimedToday && (
                <View style={screenStyles.claimedBadge}>
                  <FontAwesome name="check" size={10} color={colors.success} />
                  <Text style={screenStyles.claimedText}>Claimed</Text>
                </View>
              )}
            </View>

            {loading && !currentChallenge ? (
              <View style={screenStyles.loadingRow}>
                <ActivityIndicator color={colors.accent} />
                <Text style={screenStyles.loadingText}>{t('dailyFetchingMission')}</Text>
              </View>
            ) : currentChallenge ? (
              <View style={screenStyles.missionContent}>
                {resolvedChallenge?.chapterTitle && (
                  <View style={screenStyles.sectorBadge}>
                    <FontAwesome name="map-marker" size={10} color={colors.accentSecondary} />
                    <Text style={screenStyles.sectorText}>{resolvedChallenge.chapterTitle}</Text>
                  </View>
                )}

                <Text style={screenStyles.missionTitle}>{resolvedChallenge?.title ?? ''}</Text>

                {resolvedChallenge?.missionIntro && (
                  <Text style={screenStyles.missionStory} numberOfLines={2}>
                    {resolvedChallenge.missionIntro}
                  </Text>
                )}

                <Text style={screenStyles.missionDescription} numberOfLines={3}>
                  {resolvedChallenge?.description}
                </Text>

                {/* Rewards */}
                <View style={screenStyles.rewardsRow}>
                  <View style={screenStyles.rewardPill}>
                    <View style={[screenStyles.rewardIconContainer, { backgroundColor: withAlpha(colors.warning, 0.15) }]}>
                      <FontAwesome name="star" size={12} color={colors.warning} />
                    </View>
                    <Text style={screenStyles.rewardText}>+{BONUS_XP} XP</Text>
                  </View>
                  <View style={screenStyles.rewardPill}>
                    <View style={[screenStyles.rewardIconContainer, { backgroundColor: withAlpha(colors.accentSecondary, 0.15) }]}>
                      <FontAwesome name="circle" size={10} color={colors.accentSecondary} />
                    </View>
                    <Text style={screenStyles.rewardText}>+{BONUS_COINS} Coins</Text>
                  </View>
                </View>

                {/* CTA Button */}
                <Pressable
                  onPress={() => handleStartMission(currentChallenge)}
                  style={({ pressed }) => [
                    screenStyles.ctaButton,
                    pressed && screenStyles.ctaButtonPressed,
                  ]}
                >
                  <LinearGradient
                    colors={['#7C3AED', '#5B21B6']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={screenStyles.ctaBg}
                  >
                    <Text style={screenStyles.ctaText}>
                      {claimedToday ? t('dailyReplayMission') : t('dailyStartMission')}
                    </Text>
                    <FontAwesome name="chevron-right" size={12} color="#FFFFFF" />
                  </LinearGradient>
                </Pressable>
              </View>
            ) : (
              <Text style={screenStyles.helperText}>{t('dailyNoMission')}</Text>
            )}
          </View>

          {/* Streak Calendar Card */}
          <View style={screenStyles.calendarCard}>
            <View style={screenStyles.calendarHeader}>
              <View style={screenStyles.calendarIconContainer}>
                <FontAwesome name="calendar" size={14} color={colors.accent} />
              </View>
              <Text style={screenStyles.calendarTitle}>{t('dailyStreakCalendar')}</Text>
            </View>

            <View style={screenStyles.calendarLegend}>
              <View style={screenStyles.legendItem}>
                <View style={[screenStyles.legendDot, { backgroundColor: colors.success }]} />
                <Text style={screenStyles.legendText}>Completed</Text>
              </View>
              <View style={screenStyles.legendItem}>
                <View style={[screenStyles.legendDot, { backgroundColor: colors.danger }]} />
                <Text style={screenStyles.legendText}>Missed</Text>
              </View>
              <View style={screenStyles.legendItem}>
                <View style={[screenStyles.legendDot, { backgroundColor: colors.accent }]} />
                <Text style={screenStyles.legendText}>Today</Text>
              </View>
            </View>

            {loading && statuses.length === 0 ? (
              <View style={screenStyles.loadingRow}>
                <ActivityIndicator color={colors.accent} />
                <Text style={screenStyles.loadingText}>{t('dailyLoadingCalendar')}</Text>
              </View>
            ) : (
              <View style={screenStyles.calendarGrid}>
                {statuses.map((status, index) => renderDay(status, index))}
              </View>
            )}

            {!claimedToday && (
              <View style={screenStyles.reminderCard}>
                <FontAwesome name="info-circle" size={14} color={colors.info} />
                <Text style={screenStyles.reminderText}>{t('dailyKeepStreak')}</Text>
              </View>
            )}
          </View>
        </ScrollView>
      </SafeAreaView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  flameContainer: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

const createStyles = (colors: ThemeTokens, theme: ThemeName) => {
  const cardBg = theme === 'dark' ? withAlpha(colors.card, 0.72) : withAlpha(colors.card, 0.96);
  const glowA = withAlpha(colors.accent, theme === 'dark' ? 0.2 : 0.12);
  const glowB = withAlpha(colors.warning, theme === 'dark' ? 0.18 : 0.1);
  const glowC = withAlpha(colors.accentSecondary, theme === 'dark' ? 0.14 : 0.08);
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
      width: 280,
      height: 280,
      borderRadius: 140,
      backgroundColor: glowA,
      top: -80,
      right: -100,
    },
    nebulaGlowB: {
      position: 'absolute',
      width: 240,
      height: 240,
      borderRadius: 120,
      backgroundColor: glowB,
      top: 200,
      left: -120,
    },
    nebulaGlowC: {
      position: 'absolute',
      width: 200,
      height: 200,
      borderRadius: 100,
      backgroundColor: glowC,
      bottom: 150,
      right: -60,
    },

    // Header
    header: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 14,
    },
    backButton: {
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
    headerContent: {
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
      backgroundColor: colors.warning,
    },
    headerLabel: {
      color: colors.textSecondary,
      fontSize: 10,
      fontWeight: '800',
      letterSpacing: 1,
    },
    headerTitle: {
      color: colors.textPrimary,
      fontSize: 26,
      fontWeight: '900',
      letterSpacing: -0.5,
    },
    headerSubtitle: {
      color: colors.textSecondary,
      fontSize: 13,
    },

    // Streak Card
    streakCard: {
      backgroundColor: cardBg,
      borderRadius: 24,
      padding: 20,
      borderWidth: 1,
      borderColor: withAlpha(colors.warning, 0.3),
      overflow: 'hidden',
      position: 'relative',
      gap: 16,
    },
    streakGlow: {
      position: 'absolute',
      width: 200,
      height: 200,
      borderRadius: 100,
      backgroundColor: withAlpha(colors.warning, 0.12),
      top: -80,
      left: -60,
    },
    cornerTL: {
      position: 'absolute',
      width: 20,
      height: 20,
      borderTopWidth: 2,
      borderLeftWidth: 2,
      borderColor: withAlpha(colors.warning, 0.4),
      borderTopLeftRadius: 8,
      top: 10,
      left: 10,
    },
    cornerBR: {
      position: 'absolute',
      width: 20,
      height: 20,
      borderBottomWidth: 2,
      borderRightWidth: 2,
      borderColor: withAlpha(colors.warning, 0.4),
      borderBottomRightRadius: 8,
      bottom: 10,
      right: 10,
    },
    streakHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 16,
    },
    streakInfo: {
      flex: 1,
    },
    streakValue: {
      color: colors.warning,
      fontSize: 42,
      fontWeight: '900',
      letterSpacing: -1,
    },
    streakLabel: {
      color: colors.textSecondary,
      fontSize: 14,
      fontWeight: '700',
    },
    streakDivider: {
      height: 1,
      backgroundColor: withAlpha(colors.border, 0.5),
    },
    streakStatsRow: {
      flexDirection: 'row',
      justifyContent: 'space-around',
    },
    streakStatItem: {
      alignItems: 'center',
      gap: 4,
    },
    streakStatValue: {
      color: colors.textPrimary,
      fontSize: 20,
      fontWeight: '900',
    },
    streakStatLabel: {
      color: colors.textSecondary,
      fontSize: 11,
      fontWeight: '600',
      textTransform: 'uppercase',
      letterSpacing: 0.3,
    },
    streakStatDivider: {
      width: 1,
      height: '60%',
      alignSelf: 'center',
      backgroundColor: withAlpha(colors.border, 0.4),
    },

    // Mission Card
    missionCard: {
      backgroundColor: cardBg,
      borderRadius: 24,
      padding: 20,
      borderWidth: 1,
      borderColor: colors.border,
      overflow: 'hidden',
      position: 'relative',
      gap: 16,
    },
    missionGlow: {
      position: 'absolute',
      width: 180,
      height: 180,
      borderRadius: 90,
      backgroundColor: withAlpha(colors.accent, 0.1),
      top: -60,
      right: -40,
    },
    missionLine: {
      position: 'absolute',
      width: 1,
      height: '50%',
      left: 20,
      top: '25%',
      backgroundColor: withAlpha(colors.accent, 0.15),
    },
    missionHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
    missionIconContainer: {
      width: 40,
      height: 40,
      borderRadius: 12,
      backgroundColor: withAlpha(colors.accent, 0.15),
      borderWidth: 1,
      borderColor: withAlpha(colors.accent, 0.3),
      alignItems: 'center',
      justifyContent: 'center',
    },
    missionHeaderTitle: {
      flex: 1,
      color: colors.textPrimary,
      fontSize: 17,
      fontWeight: '900',
    },
    claimedBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 999,
      backgroundColor: withAlpha(colors.success, 0.12),
      borderWidth: 1,
      borderColor: withAlpha(colors.success, 0.3),
    },
    claimedText: {
      color: colors.success,
      fontSize: 11,
      fontWeight: '800',
    },
    missionContent: {
      gap: 12,
    },
    sectorBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      alignSelf: 'flex-start',
      gap: 6,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 999,
      backgroundColor: withAlpha(colors.accentSecondary, 0.12),
      borderWidth: 1,
      borderColor: withAlpha(colors.accentSecondary, 0.25),
    },
    sectorText: {
      color: colors.accentSecondary,
      fontSize: 11,
      fontWeight: '700',
    },
    missionTitle: {
      color: colors.textPrimary,
      fontSize: 18,
      fontWeight: '900',
      letterSpacing: -0.3,
    },
    missionStory: {
      color: colors.textSecondary,
      fontSize: 13,
      lineHeight: 18,
      fontStyle: 'italic',
    },
    missionDescription: {
      color: colors.textSecondary,
      fontSize: 14,
      lineHeight: 20,
    },
    rewardsRow: {
      flexDirection: 'row',
      gap: 10,
      marginTop: 4,
    },
    rewardPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 12,
      backgroundColor: withAlpha(colors.surface, 0.6),
      borderWidth: 1,
      borderColor: colors.border,
    },
    rewardIconContainer: {
      width: 24,
      height: 24,
      borderRadius: 8,
      alignItems: 'center',
      justifyContent: 'center',
    },
    rewardText: {
      color: colors.textPrimary,
      fontSize: 13,
      fontWeight: '800',
    },
    ctaButton: {
      borderRadius: 16,
      overflow: 'hidden',
      marginTop: 4,
    },
    ctaButtonPressed: {
      transform: [{ scale: 0.99 }],
      opacity: 0.95,
    },
    ctaBg: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: 14,
      gap: 10,
    },
    ctaText: {
      color: '#FFFFFF',
      fontSize: 15,
      fontWeight: '900',
      letterSpacing: 0.3,
    },
    helperText: {
      color: colors.textSecondary,
      fontSize: 13,
    },
    loadingRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      paddingVertical: 8,
    },
    loadingText: {
      color: colors.textSecondary,
      fontSize: 13,
    },

    // Calendar Card
    calendarCard: {
      backgroundColor: cardBg,
      borderRadius: 24,
      padding: 20,
      borderWidth: 1,
      borderColor: colors.border,
      gap: 16,
    },
    calendarHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
    calendarIconContainer: {
      width: 40,
      height: 40,
      borderRadius: 12,
      backgroundColor: withAlpha(colors.accent, 0.15),
      borderWidth: 1,
      borderColor: withAlpha(colors.accent, 0.3),
      alignItems: 'center',
      justifyContent: 'center',
    },
    calendarTitle: {
      color: colors.textPrimary,
      fontSize: 17,
      fontWeight: '900',
    },
    calendarLegend: {
      flexDirection: 'row',
      justifyContent: 'center',
      gap: 20,
      paddingVertical: 8,
      borderRadius: 12,
      backgroundColor: withAlpha(colors.surface, 0.5),
    },
    legendItem: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    legendDot: {
      width: 10,
      height: 10,
      borderRadius: 5,
    },
    legendText: {
      color: colors.textSecondary,
      fontSize: 11,
      fontWeight: '600',
    },
    calendarGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'flex-start',
      gap: 8,
    },
    dayCell: {
      alignItems: 'center',
      gap: 6,
    },
    dayCircle: {
      width: 36,
      height: 36,
      borderRadius: 18,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1,
    },
    daySuccess: {
      backgroundColor: withAlpha(colors.success, 0.2),
      borderColor: withAlpha(colors.success, 0.5),
    },
    dayFail: {
      backgroundColor: withAlpha(colors.danger, 0.15),
      borderColor: withAlpha(colors.danger, 0.4),
    },
    dayFuture: {
      backgroundColor: withAlpha(colors.surface, 0.5),
      borderColor: colors.border,
    },
    dayToday: {
      backgroundColor: withAlpha(colors.accent, 0.2),
      borderColor: colors.accent,
      borderWidth: 2,
    },
    dayLabel: {
      color: colors.textSecondary,
      fontSize: 10,
      fontWeight: '700',
    },
    reminderCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingVertical: 12,
      paddingHorizontal: 14,
      borderRadius: 12,
      backgroundColor: withAlpha(colors.info, 0.1),
      borderWidth: 1,
      borderColor: withAlpha(colors.info, 0.25),
    },
    reminderText: {
      flex: 1,
      color: colors.info,
      fontSize: 12,
      fontWeight: '600',
    },
  });
};
