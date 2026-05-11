import { FontAwesome } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import ByteAvatar from '../../src/components/ByteAvatar';
import CoinPill from '../../src/components/CoinPill';
import DailyChallengeModal from '../../src/components/DailyChallengeModal';
import Starfield from '../../src/components/Starfield';
import { GlassMetricCard, MissionControlCard, QuickActionCard } from '../../src/components/home';
import { useUserProfile } from '../../src/hooks/useUserProfile';
import { useI18n } from '../../src/i18n/useI18n';
import { useAuth } from '../../src/services/AuthContext';
import { DailyChallenge, getDailyChallengeClaim, getOrCreateDailyChallenge } from '../../src/services/dailyChallengeService';
import {
  createOrUpdateUserProfile,
  getActiveLessonProgress,
  getLessonById,
  getLessonsForWorld,
  getUserProfile,
  getUserProgress,
  getWorlds,
} from '../../src/services/firestoreService';
import { ThemeName, ThemeTokens } from '../../src/theme/tokens';
import { useTheme } from '../../src/theme/useTheme';
import { withAlpha } from '../../src/theme/utils';
import { Lesson, UserProgress, World } from '../../src/types/models';
import { getLocalDateKey } from '../../src/utils/dateKeys';

type WorldProgressSummary = {
  percent: number;
  completedLessons: number;
  totalLessons: number;
  solvedExercises: number;
  totalExercises: number;
};

export default function HomeScreen() {
  const { user } = useAuth();
  const { profile } = useUserProfile(user?.uid ?? null);
  const { colors, theme } = useTheme();
  const { t, translateContent } = useI18n();
  const styles = useMemo(() => createStyles(colors, theme), [colors, theme]);
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [xp, setXp] = useState(0);
  const [coins, setCoins] = useState(0);
  const [streak, setStreak] = useState(0);
  const [dailyChallenge, setDailyChallenge] = useState<DailyChallenge | null>(null);
  const [showDailyModal, setShowDailyModal] = useState(false);
  const [dailyClaimed, setDailyClaimed] = useState(false);
  const [activeLessonProgress, setActiveLessonProgress] = useState<UserProgress | null>(null);
  const [activeLesson, setActiveLesson] = useState<Lesson | null>(null);
  const [missionLoading, setMissionLoading] = useState(false);
  const [worlds, setWorlds] = useState<World[]>([]);
  const [currentWorldProgress, setCurrentWorldProgress] = useState<WorldProgressSummary | null>(null);
  const [progressLoading, setProgressLoading] = useState(false);

  useFocusEffect(
    useCallback(() => {
      let isActive = true;

      const loadProfileAndDaily = async () => {
        const todayKey = getLocalDateKey();

        if (!user) {
          if (isActive) {
            setXp(0);
            setCoins(0);
            setStreak(0);
            setDailyChallenge(null);
            setDailyClaimed(false);
          }

          try {
            const lastGuestModal = await AsyncStorage.getItem('cq_lastDailyModalDate');
            if (lastGuestModal === todayKey) {
              if (isActive) setShowDailyModal(false);
              return;
            }

            const challenge = await getOrCreateDailyChallenge(null);
            if (!isActive) return;
            setDailyChallenge(challenge);
            setDailyClaimed(false);
            setShowDailyModal(Boolean(challenge));
            if (challenge) {
              await AsyncStorage.setItem('cq_lastDailyModalDate', todayKey);
            }
          } catch (error) {
            console.error('Failed to load guest daily challenge', error);
          }
          return;
        }

        try {
          const profile = await getUserProfile(user.uid);
          if (!isActive) return;

          setXp(profile?.totalXp ?? 0);
          setCoins(profile?.coins ?? 0);
          setStreak(profile?.streakCount ?? profile?.currentStreak ?? 0);

          const alreadySawModal = profile?.lastDailyModalDateKey === todayKey;
          const [challenge, claim] = await Promise.all([
            getOrCreateDailyChallenge(user.uid),
            getDailyChallengeClaim(user.uid, todayKey),
          ]);

          if (!isActive) return;

          setDailyChallenge(challenge);
          setDailyClaimed(claim.rewardGranted);

          if (!alreadySawModal && challenge && !claim.rewardGranted) {
            setShowDailyModal(true);
            await createOrUpdateUserProfile(user.uid, { lastDailyModalDateKey: todayKey });
          } else {
            setShowDailyModal(false);
          }
        } catch (error) {
          console.error('Failed to load profile', error);
        }
      };

      loadProfileAndDaily();
      return () => {
        isActive = false;
      };
    }, [user]),
  );

  useEffect(() => {
    let isActive = true;
    if (!user?.uid) {
      setActiveLesson(null);
      setActiveLessonProgress(null);
      setMissionLoading(false);
      return;
    }

    setMissionLoading(true);
    const loadMission = async () => {
      try {
        const progress = await getActiveLessonProgress(user.uid);
        if (!isActive) return;
        setActiveLessonProgress(progress);
        if (progress?.lessonId) {
          const lesson = await getLessonById(progress.lessonId);
          if (!isActive) return;
          setActiveLesson(lesson);
        } else {
          setActiveLesson(null);
        }
      } catch (error) {
        console.error('Failed to load mission progress', error);
        if (isActive) {
          setActiveLesson(null);
          setActiveLessonProgress(null);
        }
      } finally {
        if (isActive) {
          setMissionLoading(false);
        }
      }
    };

    void loadMission();
    return () => {
      isActive = false;
    };
  }, [user?.uid]);

  useEffect(() => {
    let isActive = true;

    const loadWorldList = async () => {
      try {
        const data = await getWorlds();
        if (isActive) {
          setWorlds(data);
        }
      } catch (error) {
        console.error('Failed to load world data', error);
      }
    };

    void loadWorldList();
    return () => {
      isActive = false;
    };
  }, []);

  const orderedWorlds = useMemo(() => {
    return [...worlds].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  }, [worlds]);

  const currentWorldId = activeLesson?.worldId ?? orderedWorlds[0]?.id ?? null;
  const currentWorld = useMemo(() => {
    if (!currentWorldId) return null;
    return orderedWorlds.find((world) => world.id === currentWorldId) ?? null;
  }, [currentWorldId, orderedWorlds]);

  const nextWorld = useMemo(() => {
    if (!currentWorld) return null;
    const index = orderedWorlds.findIndex((world) => world.id === currentWorld.id);
    if (index < 0) return null;
    return orderedWorlds[index + 1] ?? null;
  }, [currentWorld, orderedWorlds]);

  useEffect(() => {
    if (!currentWorld) {
      setCurrentWorldProgress(null);
      setProgressLoading(false);
      return;
    }

    let isActive = true;
    setProgressLoading(true);

    const loadProgress = async () => {
      try {
        const lessons = await getLessonsForWorld(currentWorld.id);
        if (!isActive) return;

        const stats = await Promise.all(
          lessons.map(async (lesson) => {
            const progress = user?.uid ? await getUserProgress(user.uid, lesson.id) : null;
            const solved = Math.min(
              progress?.solvedExerciseIds?.length ?? 0,
              lesson.exercises?.length ?? 0,
            );
            const totalExercises = lesson.exercises?.length ?? 0;
            const completed =
              progress?.completed ??
              (totalExercises === 0 ? true : false);
            return { solved, totalExercises, completed };
          }),
        );
        if (!isActive) return;

        const solvedExercises = stats.reduce((sum, stat) => sum + stat.solved, 0);
        const totalExercises = stats.reduce((sum, stat) => sum + stat.totalExercises, 0);
        const completedLessons = stats.filter((stat) => stat.completed).length;
        const percent =
          totalExercises > 0
            ? Math.round((solvedExercises / totalExercises) * 100)
            : Math.round((completedLessons / Math.max(lessons.length, 1)) * 100);

        setCurrentWorldProgress({
          percent,
          completedLessons,
          totalLessons: lessons.length,
          solvedExercises,
          totalExercises,
        });
      } catch (error) {
        console.error('Failed to load world progress', error);
        if (isActive) {
          setCurrentWorldProgress(null);
        }
      } finally {
        if (isActive) {
          setProgressLoading(false);
        }
      }
    };

    void loadProgress();
    return () => {
      isActive = false;
    };
  }, [currentWorld, user?.uid]);

  const handleStartDailyMission = (challenge: DailyChallenge) => {
    setShowDailyModal(false);
    router.push({ pathname: '/daily-challenges', params: { autoStart: '1' } });
  };

  const topSpacing = (insets.top ?? 0) + 10;
  const bottomSpacing = (insets.bottom ?? 0) + 24;
  const backgroundGradient =
    theme === 'light'
      ? colors.gradient
      : ['#030610', '#040914', '#050B18'];

  // Level calculation
  const level = useMemo(() => Math.floor(xp / 250) + 1, [xp]);
  const levelXpBase = useMemo(() => (level - 1) * 250, [level]);
  const levelProgress = useMemo(() => {
    const inLevel = Math.max(0, xp - levelXpBase);
    return Math.max(0, Math.min(1, inLevel / 250));
  }, [xp, levelXpBase]);

  const missionInProgress = Boolean(activeLesson && activeLessonProgress && !activeLessonProgress.completed);
  const dailyReady = Boolean(dailyChallenge && !dailyClaimed);
  const friendlyName =
    profile?.displayName ??
    profile?.username ??
    user?.displayName ??
    'Captain';
  const greetingText = user
    ? t('heroGreetingUser', { name: friendlyName })
    : t('heroGreetingGuest');
  const heroTransmission = missionInProgress
    ? translateContent(activeLesson?.missionIntro ?? activeLesson?.missionTitle) || t('missionControlHint')
    : translateContent(dailyChallenge?.missionIntro ?? dailyChallenge?.missionBrief) || t('homeSubtitle');
  const heroRank = useMemo(() => {
    if (level < 4) return 'Explorer';
    if (level < 8) return 'Voyager';
    if (level < 12) return 'Navigator';
    return 'Captain';
  }, [level]);
  const primaryCtaLabel = missionInProgress
    ? t('ctaContinueMission')
    : dailyReady
      ? t('ctaStartDaily')
      : t('ctaStartLesson');
  const byteMood: 'idle' | 'thinking' | 'alert' = dailyReady
    ? 'alert'
    : missionInProgress
      ? 'thinking'
      : 'idle';
  const xpToNext = Math.max(0, 250 - Math.max(0, xp - levelXpBase));
  const currentWorldLabel =
    translateContent(currentWorld?.chapterTitle ?? currentWorld?.title) || t('homeCurrentSector');
  const nextWorldTitle =
    translateContent(nextWorld?.chapterTitle ?? nextWorld?.title) || t('homeLockedSector');
  const nextWorldLine = nextWorld
    ? translateContent(nextWorld.missionBrief) || t('homeNextWorldLine')
    : t('homeAllWorldsComplete');
  const worldSubtitle =
    translateContent(currentWorld?.missionBrief) || t('missionControlHint');
  const progressPercent = currentWorldProgress?.percent ?? 0;
  const lessonsComplete = currentWorldProgress?.completedLessons ?? 0;
  const lessonsTotal = currentWorldProgress?.totalLessons ?? 0;
  const solvedExercises = currentWorldProgress?.solvedExercises ?? 0;
  const totalExercises = currentWorldProgress?.totalExercises ?? 0;
  const isPrimaryDisabled = missionLoading && missionInProgress;

  const handleBytePress = () => {
    if (!dailyReady) return;
    if (dailyChallenge) {
      handleStartDailyMission(dailyChallenge);
      return;
    }
    router.push('/daily-challenges');
  };

  const handlePrimaryCtaPress = () => {
    if (missionInProgress && activeLesson) {
      router.push({
        pathname: '/learn',
        params: {
          lessonId: activeLesson.id,
          worldId: activeLesson.worldId ?? undefined,
          worldTitle: translateContent(activeLesson.title ?? activeLesson.missionTitle ?? '') || undefined,
        },
      });
      return;
    }
    if (dailyReady && dailyChallenge) {
      handleStartDailyMission(dailyChallenge);
      return;
    }
    router.push('/(tabs)/worlds');
  };

  const heroGradient =
    theme === 'light'
      ? ['rgba(255,255,255,0.97)', 'rgba(245,247,255,0.95)', 'rgba(250,245,255,0.9)']
      : ['rgba(12,18,40,0.95)', 'rgba(20,14,45,0.92)', 'rgba(8,15,35,0.95)'];

  return (
    <LinearGradient
      colors={backgroundGradient}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={styles.background}
    >
      {/* Starfield background */}
      <View style={styles.starfieldWrap} pointerEvents="none">
        <Starfield width={900} height={1400} />
      </View>

      {/* Nebula glow effects */}
      <View style={styles.nebulaGlowA} pointerEvents="none" />
      <View style={styles.nebulaGlowB} pointerEvents="none" />
      <View style={styles.nebulaGlowC} pointerEvents="none" />

      <DailyChallengeModal
        visible={showDailyModal}
        challenge={dailyChallenge}
        onClose={() => setShowDailyModal(false)}
        onStart={handleStartDailyMission}
        alreadyClaimed={dailyClaimed}
        isGuest={!user}
      />

      <SafeAreaView style={styles.safeArea}>
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[
            styles.container,
            { paddingTop: topSpacing, paddingBottom: bottomSpacing },
          ]}
        >
          {/* Header Section */}
          <View style={styles.header}>
            <View style={styles.headerLeft}>
              <View style={styles.deckBadge}>
                <View style={[styles.deckDot, { backgroundColor: colors.accentSecondary }]} />
                <Text style={styles.deckLabel}>{t('homeDeckLabel')}</Text>
              </View>
              <Text style={styles.title}>{t('homeTitle')}</Text>
              <Text style={styles.subtitle}>{t('homeSubtitle')}</Text>
            </View>
            <CoinPill coins={coins} />
          </View>

          {/* Hero Section */}
          <LinearGradient
            colors={heroGradient}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.heroCard}
          >
            {/* Decorative elements */}
            <View style={styles.heroCyberLineH} />
            <View style={styles.heroCyberLineV} />
            <View style={styles.heroCornerTL} />
            <View style={styles.heroCornerBR} />

            <View style={styles.heroContent}>
              <View style={styles.heroLeft}>
                <Text style={styles.heroGreeting}>{greetingText}</Text>
                <Text style={styles.heroTransmission} numberOfLines={3}>
                  {heroTransmission}
                </Text>
                <View style={styles.heroChips}>
                  <View style={[styles.chip, styles.chipRank]}>
                    <FontAwesome name="shield" size={10} color={colors.info} />
                    <Text style={[styles.chipText, { color: colors.info }]}>{heroRank}</Text>
                  </View>
                  <View style={[styles.chip, styles.chipLevel]}>
                    <FontAwesome name="star" size={10} color={colors.accent} />
                    <Text style={[styles.chipText, { color: colors.accent }]}>Lv {level}</Text>
                  </View>
                  <View style={[styles.chip, styles.chipStreak]}>
                    <FontAwesome name="fire" size={10} color={colors.warning} />
                    <Text style={[styles.chipText, { color: colors.warning }]}>{streak}d</Text>
                  </View>
                </View>
              </View>

              <View style={styles.avatarSection}>
                <View style={styles.avatarGlowRing}>
                  <View style={styles.avatarOrbitRing} />
                  <Pressable
                    onPress={handleBytePress}
                    disabled={!dailyReady}
                    style={({ pressed }) => [
                      styles.avatarContainer,
                      dailyReady && styles.avatarActive,
                      pressed && dailyReady && styles.avatarPressed,
                    ]}
                  >
                    <ByteAvatar mood={byteMood} size="lg" floating showBadge={dailyReady} showBorder={false} />
                  </Pressable>
                </View>
                <View style={styles.byteBadge}>
                  <Text style={styles.byteLabel}>{t('byteOnDeck')}</Text>
                </View>
              </View>
            </View>

            {/* XP Progress */}
            <View style={styles.xpSection}>
              <View style={styles.xpTrack}>
                <LinearGradient
                  colors={[colors.accentSecondary, colors.accent]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={[styles.xpFill, { width: `${Math.round(levelProgress * 100)}%` }]}
                />
              </View>
              <View style={styles.xpLabels}>
                <Text style={styles.xpLabel}>{Math.round(levelProgress * 100)}% to next level</Text>
                <Text style={[styles.xpLabel, styles.xpLabelAccent]}>{xpToNext} XP needed</Text>
              </View>
            </View>

            {/* Primary CTA */}
            <Pressable
              onPress={handlePrimaryCtaPress}
              disabled={isPrimaryDisabled}
              style={({ pressed }) => [
                styles.ctaButton,
                isPrimaryDisabled && styles.ctaDisabled,
                pressed && !isPrimaryDisabled && styles.ctaPressed,
              ]}
            >
              <LinearGradient
                colors={['#7C3AED', '#5B21B6']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.ctaBg}
              >
                <Text style={styles.ctaText}>{primaryCtaLabel}</Text>
                <FontAwesome name="chevron-right" size={14} color="#FFFFFF" />
              </LinearGradient>
            </Pressable>

            {missionInProgress && activeLesson && (
              <Text style={styles.heroSubCta} numberOfLines={1}>
                {t('homeNextObjective')}: {translateContent(activeLesson.title)}
              </Text>
            )}
          </LinearGradient>

          {/* Metrics Grid */}
          <View style={styles.metricsGrid}>
            <GlassMetricCard
              label={t('homeCurrentSector')}
              value={currentWorldLabel}
              hint={worldSubtitle}
              icon="globe"
              accentColor={colors.accentSecondary}
              size="large"
            />

            <View style={styles.metricsRow}>
              <GlassMetricCard
                label={t('xp')}
                value={xp}
                icon="star"
                accentColor={colors.accent}
                showProgressBar
                progress={levelProgress * 100}
              />
              <GlassMetricCard
                label={t('homeStreak')}
                value={`${streak} days`}
                icon="fire"
                accentColor={colors.warning}
                onPress={() => router.push('/daily-challenges')}
              />
            </View>
          </View>

          {/* Mission Control Section */}
          <View style={styles.sectionHeaderStacked}>
            <View style={styles.sectionTitleRow}>
              <View style={styles.sectionIcon}>
                <FontAwesome name="rocket" size={14} color={colors.accent} />
              </View>
              <Text style={styles.sectionTitle}>{t('missionControl')}</Text>
            </View>
            <Text style={styles.sectionHint}>{t('missionControlHint')}</Text>
          </View>

          <MissionControlCard
            currentWorldLabel={currentWorldLabel}
            worldSubtitle={worldSubtitle}
            lessonsComplete={lessonsComplete}
            lessonsTotal={lessonsTotal}
            solvedExercises={solvedExercises}
            totalExercises={totalExercises}
            progressPercent={progressPercent}
            progressLoading={progressLoading}
            nextWorldTitle={nextWorldTitle}
            nextWorldLine={nextWorldLine}
            onNavigate={() => router.push('/(tabs)/worlds')}
            t={t}
          />

          {/* Quick Actions Section */}
          <View style={styles.sectionHeader}>
            <View style={styles.sectionTitleRow}>
              <View style={styles.sectionIcon}>
                <FontAwesome name="bolt" size={14} color={colors.accentSecondary} />
              </View>
              <Text style={styles.sectionTitle}>{t('homeDeckTools')}</Text>
            </View>
            <Text style={styles.sectionHint}>{t('homeDeckToolsHint')}</Text>
          </View>

          <QuickActionCard
            title={t('homeSeedData')}
            subtitle={t('homeSeedDataSubtitle')}
            icon="database"
            iconColor={colors.info}
            accentColor={colors.info}
            onPress={() => router.push('/seed-data')}
            variant="highlight"
          />

          {/* Tip Card */}
          <View style={styles.tipCard}>
            <View style={styles.tipIconContainer}>
              <FontAwesome name="lightbulb-o" size={16} color={colors.accent} />
            </View>
            <View style={styles.tipContent}>
              <Text style={styles.tipTitle}>{t('homeCaptainNote')}</Text>
              <Text style={styles.tipText}>{t('homeNoteText')}</Text>
            </View>
          </View>
        </ScrollView>
      </SafeAreaView>
    </LinearGradient>
  );
}

const createStyles = (colors: ThemeTokens, theme: ThemeName) => {
  const cardBackground = theme === 'dark' ? withAlpha(colors.card, 0.75) : withAlpha(colors.card, 0.96);
  const glowA = withAlpha(colors.accent, theme === 'dark' ? 0.2 : 0.12);
  const glowB = withAlpha(colors.accentSecondary, theme === 'dark' ? 0.18 : 0.1);
  const glowC = withAlpha('#F472B6', theme === 'dark' ? 0.12 : 0.08);
  const cyberLineColor = withAlpha(colors.accentSecondary, 0.12);
  const cornerColor = withAlpha(colors.accent, 0.25);

  return StyleSheet.create({
    background: { flex: 1 },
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
      opacity: 0.9,
    },
    nebulaGlowA: {
      position: 'absolute',
      width: 320,
      height: 320,
      borderRadius: 160,
      backgroundColor: glowA,
      top: -120,
      left: -100,
    },
    nebulaGlowB: {
      position: 'absolute',
      width: 280,
      height: 280,
      borderRadius: 140,
      backgroundColor: glowB,
      bottom: 100,
      right: -100,
    },
    nebulaGlowC: {
      position: 'absolute',
      width: 200,
      height: 200,
      borderRadius: 100,
      backgroundColor: glowC,
      top: 300,
      right: 40,
    },

    // Header
    header: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      justifyContent: 'space-between',
      gap: 16,
    },
    headerLeft: {
      flex: 1,
      gap: 4,
    },
    deckBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    deckDot: {
      width: 6,
      height: 6,
      borderRadius: 3,
    },
    deckLabel: {
      color: colors.textSecondary,
      fontSize: 11,
      fontWeight: '800',
      letterSpacing: 0.6,
      textTransform: 'uppercase',
    },
    title: {
      color: colors.textPrimary,
      fontSize: 28,
      fontWeight: '900',
      letterSpacing: -0.5,
    },
    subtitle: {
      color: colors.accent,
      fontSize: 13.5,
      lineHeight: 18,
    },

    // Hero Card
    heroCard: {
      borderRadius: 26,
      padding: 22,
      borderWidth: 1,
      borderColor: withAlpha(colors.border, 0.5),
      overflow: 'hidden',
      gap: 16,
    },
    heroCyberLineH: {
      position: 'absolute',
      height: 1,
      width: '50%',
      bottom: 22,
      right: '25%',
      backgroundColor: cyberLineColor,
    },
    heroCyberLineV: {
      position: 'absolute',
      width: 1,
      height: '40%',
      left: 22,
      top: '30%',
      backgroundColor: cyberLineColor,
    },
    heroCornerTL: {
      position: 'absolute',
      width: 20,
      height: 20,
      borderTopWidth: 2,
      borderLeftWidth: 2,
      borderColor: cornerColor,
      borderTopLeftRadius: 6,
      top: 10,
      left: 10,
    },
    heroCornerBR: {
      position: 'absolute',
      width: 20,
      height: 20,
      borderBottomWidth: 2,
      borderRightWidth: 2,
      borderColor: withAlpha(colors.accentSecondary, 0.25),
      borderBottomRightRadius: 6,
      bottom: 10,
      right: 10,
    },
    heroContent: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 16,
    },
    heroLeft: {
      flex: 1,
      gap: 12,
    },
    heroGreeting: {
      color: colors.textPrimary,
      fontSize: 26,
      fontWeight: '900',
      letterSpacing: -0.3,
      lineHeight: 32,
    },
    heroTransmission: {
      color: colors.textSecondary,
      fontSize: 14,
      lineHeight: 21,
    },
    heroChips: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
      marginTop: 4,
    },
    chip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 999,
      borderWidth: 1,
    },
    chipRank: {
      backgroundColor: withAlpha(colors.info, 0.1),
      borderColor: withAlpha(colors.info, 0.3),
    },
    chipLevel: {
      backgroundColor: withAlpha(colors.accent, 0.1),
      borderColor: withAlpha(colors.accent, 0.3),
    },
    chipStreak: {
      backgroundColor: withAlpha(colors.warning, 0.1),
      borderColor: withAlpha(colors.warning, 0.3),
    },
    chipText: {
      fontSize: 12,
      fontWeight: '800',
      letterSpacing: 0.2,
    },

    // Avatar Section
    avatarSection: {
      alignItems: 'center',
      gap: 10,
    },
    avatarGlowRing: {
      position: 'relative',
      shadowColor: colors.accent,
      shadowOffset: { width: 0, height: 0 },
      shadowOpacity: 0.4,
      shadowRadius: 20,
    },
    avatarOrbitRing: {
      position: 'absolute',
      width: 140,
      height: 140,
      borderRadius: 70,
      borderWidth: 1,
      borderColor: withAlpha(colors.accent, 0.15),
      top: -7,
      left: -7,
    },
    avatarContainer: {
      width: 126,
      height: 126,
      borderRadius: 63,
      borderWidth: 2,
      borderColor: withAlpha(colors.border, 0.4),
      backgroundColor: withAlpha(colors.surface, 0.8),
      alignItems: 'center',
      justifyContent: 'center',
    },
    avatarActive: {
      borderColor: colors.accentSecondary,
    },
    avatarPressed: {
      transform: [{ scale: 0.97 }],
      opacity: 0.9,
    },
    byteBadge: {
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 999,
      backgroundColor: withAlpha(colors.surface, 0.9),
      borderWidth: 1,
      borderColor: colors.border,
    },
    byteLabel: {
      color: colors.textSecondary,
      fontSize: 11,
      fontWeight: '700',
      letterSpacing: 0.3,
    },

    // XP Section
    xpSection: {
      gap: 8,
    },
    xpTrack: {
      height: 12,
      borderRadius: 999,
      backgroundColor: withAlpha(colors.muted, 0.5),
      overflow: 'hidden',
    },
    xpFill: {
      height: '100%',
      borderRadius: 999,
    },
    xpLabels: {
      flexDirection: 'row',
      justifyContent: 'space-between',
    },
    xpLabel: {
      color: colors.textSecondary,
      fontSize: 12,
      fontWeight: '600',
    },
    xpLabelAccent: {
      color: colors.accent,
    },

    // CTA Button
    ctaButton: {
      borderRadius: 18,
      overflow: 'hidden',
      marginTop: 4,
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
      fontWeight: '900',
      fontSize: 15,
      letterSpacing: 0.3,
    },
    ctaDisabled: {
      opacity: 0.6,
    },
    ctaPressed: {
      transform: [{ scale: 0.99 }],
      opacity: 0.95,
    },
    heroSubCta: {
      color: colors.textSecondary,
      fontSize: 12,
      marginTop: 4,
      textAlign: 'center',
    },

    // Metrics Grid
    metricsGrid: {
      gap: 12,
    },
    metricsRow: {
      flexDirection: 'row',
      gap: 12,
    },

    // Section Header
    sectionHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginTop: 8,
    },
    sectionHeaderStacked: {
      marginTop: 8,
      gap: 4,
      alignItems: 'flex-start',
    },
    sectionTitleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    sectionIcon: {
      width: 32,
      height: 32,
      borderRadius: 10,
      backgroundColor: withAlpha(colors.accent, 0.12),
      borderWidth: 1,
      borderColor: withAlpha(colors.accent, 0.25),
      alignItems: 'center',
      justifyContent: 'center',
    },
    sectionTitle: {
      color: colors.textPrimary,
      fontSize: 18,
      fontWeight: '900',
      letterSpacing: -0.2,
    },
    sectionHint: {
      color: colors.textSecondary,
      fontSize: 12,
    },

    // Tip Card
    tipCard: {
      backgroundColor: cardBackground,
      borderRadius: 18,
      padding: 16,
      borderWidth: 1,
      borderColor: colors.border,
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 14,
      marginTop: 4,
    },
    tipIconContainer: {
      width: 38,
      height: 38,
      borderRadius: 12,
      backgroundColor: withAlpha(colors.accent, 0.12),
      borderWidth: 1,
      borderColor: withAlpha(colors.accent, 0.25),
      alignItems: 'center',
      justifyContent: 'center',
    },
    tipContent: {
      flex: 1,
      gap: 4,
    },
    tipTitle: {
      color: colors.textPrimary,
      fontWeight: '800',
      fontSize: 14,
    },
    tipText: {
      color: colors.textSecondary,
      fontSize: 13,
      lineHeight: 18,
    },
  });
};
