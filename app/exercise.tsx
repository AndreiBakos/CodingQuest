import { FontAwesome } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    Platform,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import FillInBlankExercise from '../src/components/exercises/FillInBlankExercise';
import FreeCodeExercise from '../src/components/exercises/FreeCodeExercise';
import ReorderBlocksExercise from '../src/components/exercises/ReorderBlocksExercise';
import Starfield from '../src/components/Starfield';
import { useAuth } from '../src/services/AuthContext';
import { markDailyActivity } from '../src/services/dailyActivity';
import { attemptDailyChallengeClaim } from '../src/services/dailyChallengeService';
import {
    createOrUpdateUserProfile,
    getLessonById,
    getUserProfile,
    getUserProgress,
    updateUserProgress,
} from '../src/services/firestoreService';
import { ThemeName, ThemeTokens } from '../src/theme/tokens';
import { useTheme } from '../src/theme/useTheme';
import { withAlpha } from '../src/theme/utils';

import { Exercise, Lesson } from '../src/types/models';

const REWARD_XP = 50;
const REWARD_COINS = 10;

type ExerciseParams = {
  lessonId?: string | string[];
  exerciseId?: string | string[];
  lessonTitle?: string | string[];
  worldId?: string | string[];
  worldTitle?: string | string[];
  fromDaily?: string | string[];
  returnTo?: string | string[];
};

type PanelId = 'challenge' | 'brief' | 'boost';

export default function ExerciseScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<ExerciseParams>();
  const { user } = useAuth();
  const insets = useSafeAreaInsets();
  const scrollRef = useRef<ScrollView>(null);
  const { colors, theme } = useTheme();
  const styles = useMemo(() => createStyles(colors, theme), [colors, theme]);

  const lessonId = useMemo(() => {
    if (Array.isArray(params.lessonId)) return params.lessonId[0];
    return params.lessonId;
  }, [params.lessonId]);

  const exerciseId = useMemo(() => {
    if (Array.isArray(params.exerciseId)) return params.exerciseId[0];
    return params.exerciseId;
  }, [params.exerciseId]);

  const lessonTitle = useMemo(() => {
    if (Array.isArray(params.lessonTitle)) return params.lessonTitle[0];
    return params.lessonTitle;
  }, [params.lessonTitle]);
  const worldId = useMemo(() => {
    if (Array.isArray(params.worldId)) return params.worldId[0];
    return params.worldId;
  }, [params.worldId]);
  const worldTitle = useMemo(() => {
    if (Array.isArray(params.worldTitle)) return params.worldTitle[0];
    return params.worldTitle;
  }, [params.worldTitle]);
  const fromDaily = useMemo(() => (Array.isArray(params.fromDaily) ? params.fromDaily[0] : params.fromDaily), [params.fromDaily]);
  const returnTo = useMemo(() => (Array.isArray(params.returnTo) ? params.returnTo[0] : params.returnTo), [params.returnTo]);

  const [lesson, setLesson] = useState<Lesson | null>(null);
  const [exercise, setExercise] = useState<Exercise | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [completionMessage, setCompletionMessage] = useState<string | null>(null);
  const [disableScroll, setDisableScroll] = useState(false);
  const [activePanel, setActivePanel] = useState<PanelId>('challenge');
  
  const topSpacing = useMemo(() => (insets?.top ?? 0) + 14, [insets?.top]);
  const scrollContentStyle = useMemo(
    () => [
      styles.scrollContent,
      {
        paddingBottom: (insets?.bottom ?? 0) + 56,
        paddingTop: topSpacing,
      },
    ],
    [insets?.bottom, topSpacing, styles],
  );

  const scrollToBottom = () => {
    requestAnimationFrame(() => scrollRef.current?.scrollToEnd({ animated: true }));
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 0);
  };

  useEffect(() => {
    if (!lessonId) return;

    const fetchLesson = async () => {
      try {
        setLoading(true);
        setError(null);
        const data = await getLessonById(lessonId);
        if (!data) {
          setError('Lesson not found.');
          return;
        }
        setLesson(data);
      } catch (err) {
        console.error('Failed to load lesson', err);
        setError('Unable to load this exercise right now.');
      } finally {
        setLoading(false);
      }
    };

    fetchLesson();
  }, [lessonId]);

  useEffect(() => {
    if (!lesson || !exerciseId) return;
    const found = lesson.exercises.find((ex) => ex.id === exerciseId) || null;
    setExercise(found);
    setActivePanel('challenge');
  }, [lesson, exerciseId]);

  const navigateBackToLesson = () => {
    if (lessonId) {
      const targetWorldId = lesson?.worldId ?? worldId;
      router.replace({
        pathname: '/lesson-detail',
        params: {
          lessonId,
          lessonTitle: lessonTitle || lesson?.title,
          worldId: targetWorldId,
          worldTitle: worldTitle ?? undefined,
        },
      });
      return;
    }

    router.replace('/(tabs)/worlds');
  };

  const handleSuccess = async () => {
    if (!lessonId || !exerciseId) return;

    if (!user) {
      setCompletionMessage('Challenge solved locally. Sign in to save rewards.');
      Alert.alert('Signed-out mode', 'Progress was not saved because you are not signed in.');
      return;
    }

    try {
      setCompletionMessage('Saving progress…');
      const existingProgress = await getUserProgress(user.uid, lessonId);
      const attempts = (existingProgress?.attempts ?? 0) + 1;
      const solvedExercises = new Set(existingProgress?.solvedExerciseIds ?? []);
      const alreadySolved = solvedExercises.has(exerciseId);
      solvedExercises.add(exerciseId);

      const updatedProgress = {
        completed:
          lesson?.exercises?.length != null ? solvedExercises.size >= lesson.exercises.length : true,
        attempts,
        xpEarned: existingProgress?.xpEarned ?? 0,
        coinsEarned: existingProgress?.coinsEarned ?? 0,
        solvedExerciseIds: Array.from(solvedExercises),
        lastAttemptAt: new Date(),
      };

      if (!alreadySolved) {
        updatedProgress.xpEarned += REWARD_XP;
        updatedProgress.coinsEarned += REWARD_COINS;
      }

      await updateUserProgress(user.uid, lessonId, updatedProgress);

      if (!alreadySolved) {
        const profile = await getUserProfile(user.uid);
        await createOrUpdateUserProfile(user.uid, {
          totalXp: (profile?.totalXp ?? 0) + REWARD_XP,
          coins: (profile?.coins ?? 0) + REWARD_COINS,
          lastActiveAt: new Date(),
        });
      }

      let completionText = alreadySolved
        ? 'Already solved. Enjoy the practice—no extra XP this time.'
        : `Challenge solved! +${REWARD_XP} XP / +${REWARD_COINS} coins`;

      try {
        await markDailyActivity(user.uid);
        const claim = await attemptDailyChallengeClaim(user.uid, { type: 'exercise', refId: exerciseId });
        if (claim.rewardGranted) {
          completionText = `${completionText}\nDaily bonus: +${claim.xpAwarded ?? 50} XP / +${claim.coinsAwarded ?? 20} coins`;
        }
      } catch (err) {
        console.error('Failed to update daily streak/bonus', err);
      }

      if (fromDaily === '1' && returnTo) {
        router.replace(returnTo);
        return;
      }

      setCompletionMessage(completionText);
      setDisableScroll(false);
    } catch (err) {
      console.error('Error updating progress', err);
      Alert.alert('Oops', 'Could not save your rewards.');
    }
  };

  useEffect(() => {
    if (completionMessage) {
      scrollToBottom();
      const timer = setTimeout(scrollToBottom, 80);
      return () => clearTimeout(timer);
    }
  }, [completionMessage]);

  const renderExerciseBody = () => {
    if (!exercise) return null;

    switch (exercise.exerciseType) {
      case 'fill_in_blank':
        return <FillInBlankExercise exercise={exercise} onSuccess={handleSuccess} showHeader={false} />;
      case 'reorder_blocks':
        return (
          <ReorderBlocksExercise
            exercise={exercise}
            onSuccess={handleSuccess}
            onDragStateChange={setDisableScroll}
            showHeader={false}
          />
        );
      case 'free_code':
      default:
        return <FreeCodeExercise exercise={exercise} onSuccess={handleSuccess} showHeader={false} />;
    }
  };

  const renderPanelContent = () => {
    if (!exercise) return null;
    const hintCards = exercise.hints ?? [];

    if (activePanel === 'brief') {
      return (
        <View style={styles.stageCard}>
          <View style={styles.pillRow}>
            <View style={[styles.pill, styles.pillSoft]}>
              <Text style={styles.pillText}>Theory Burst</Text>
            </View>
            {lesson?.intelTag ? (
              <View style={[styles.pill, styles.pillOutline]}>
                <Text style={styles.pillText}>{lesson.intelTag}</Text>
              </View>
            ) : null}
          </View>
          <Text style={styles.stageTitle}>{exercise.title}</Text>
          <Text style={styles.stageBody}>{exercise.description}</Text>
          {lesson?.missionIntro ? (
            <View style={styles.cardBlock}>
              <Text style={styles.blockLabel}>Mission vibe</Text>
              <Text style={styles.blockText}>{lesson.missionIntro}</Text>
            </View>
          ) : null}
          {exercise.starterCode ? (
            <View style={[styles.cardBlock, styles.codeBlock]}>
              <Text style={styles.blockLabel}>Starter code</Text>
              <Text style={styles.codeText}>{exercise.starterCode}</Text>
            </View>
          ) : null}
        </View>
      );
    }

    if (activePanel === 'boost') {
      return (
        <View style={styles.stageCard}>
          <View style={styles.pillRow}>
            <View style={[styles.pill, styles.pillSoftPink]}>
              <Text style={styles.pillText}>Boosters</Text>
            </View>
            <View style={[styles.pill, styles.pillOutline]}>
              <Text style={styles.pillText}>{hintCards.length ? `${hintCards.length} hints` : 'Quick pep talk'}</Text>
            </View>
          </View>
          {hintCards.length ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.hintRail}
            >
              {hintCards.map((hint, idx) => (
                <View key={`${hint}-${idx}`} style={styles.hintCard}>
                  <Text style={styles.hintBadge}>Hint #{idx + 1}</Text>
                  <Text style={styles.hintText}>{hint}</Text>
                </View>
              ))}
            </ScrollView>
          ) : (
            <Text style={styles.stageBody}>
              Trust your gut—no prebuilt hints here. Try a bold guess, then adjust from the feedback.
            </Text>
          )}
          <View style={[styles.cardBlock, styles.tipBlock]}>
            <Text style={styles.blockLabel}>Momentum tip</Text>
            <Text style={styles.blockText}>
              Keep answers short and commit fast. Tweaking quickly beats staring at the screen.
            </Text>
          </View>
        </View>
      );
    }

    return (
      <View style={styles.stageCard}>
        <View style={styles.pillRow}>
          <View style={[styles.pill, styles.pillGlow]}>
            <Text style={styles.pillText}>Live Challenge</Text>
          </View>
          <View style={[styles.pill, styles.pillOutline]}>
            <Text style={styles.pillText}>{exercise.exerciseType}</Text>
          </View>
        </View>
        <Text style={styles.stageTitle}>{exercise.title}</Text>
        <Text style={styles.stageBody}>{exercise.description}</Text>
        <View style={styles.divider} />
        {renderExerciseBody()}
      </View>
    );
  };

  if (!lessonId || !exerciseId) {
    return (
      <LinearGradient colors={colors.gradient as [string, string, ...string[]]} style={{ flex: 1 }}>
        <SafeAreaView style={styles.safeArea} edges={['top']}>
          <View style={styles.centered}>
            <Text style={styles.errorText}>You must provide a lesson and exercise.</Text>
            <Pressable onPress={navigateBackToLesson} style={styles.backLink}>
              <Text style={styles.backLinkText}>Go back</Text>
            </Pressable>
          </View>
        </SafeAreaView>
      </LinearGradient>
    );
  }

  return (
    <LinearGradient colors={colors.gradient as [string, string, ...string[]]} style={{ flex: 1 }}>
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <ScrollView
          ref={scrollRef}
          style={styles.scroll}
          contentContainerStyle={scrollContentStyle}
          showsVerticalScrollIndicator={false}
          contentInsetAdjustmentBehavior="automatic"
          scrollEnabled={!disableScroll}
          onContentSizeChange={() => {
            if (completionMessage) scrollToBottom();
          }}
        >
          {/* HERO */}
          <View style={styles.heroWrap}>
            <View style={styles.heroGlowA} />
            <View style={styles.heroGlowB} />
            <View style={styles.heroGlowC} />
            <View style={styles.starfieldWrap} pointerEvents="none">
              <Starfield width={420} height={140} />
            </View>

            <View style={styles.headerRow}>
              <Pressable
                accessibilityRole="button"
                onPress={navigateBackToLesson}
                style={({ pressed }) => [
                  styles.backButton,
                  pressed && { opacity: 0.9, transform: [{ scale: 0.98 }] },
                ]}
              >
                <FontAwesome name="chevron-left" size={18} color="#E5E7EB" />
              </Pressable>

              <View style={styles.headerTextGroup}>
                <Text style={styles.heading} numberOfLines={1}>
                  {lessonTitle || lesson?.title || 'Exercise'}
                </Text>
                <Text style={styles.subheading} numberOfLines={2}>
                  Complete the challenge to earn XP and coins.
                </Text>
              </View>
            </View>
          </View>

          {loading ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="large" color="#7C3AED" />
              <Text style={styles.loadingText}>Loading exercise…</Text>
            </View>
          ) : error ? (
            <View style={styles.centered}>
              <Text style={styles.errorText}>{error}</Text>
              <Pressable onPress={navigateBackToLesson} style={styles.backLink}>
                <Text style={styles.backLinkText}>Go back</Text>
              </Pressable>
            </View>
          ) : exercise ? (
            <View style={styles.body}>
              <View style={styles.metaRow}>
                <View style={[styles.metaBadge, styles.metaBadgePrimary]}>
                  <Text style={styles.metaBadgeText}>+{REWARD_XP} XP</Text>
                </View>
                <View style={[styles.metaBadge, styles.metaBadgeSecondary]}>
                  <Text style={styles.metaBadgeText}>+{REWARD_COINS} Coins</Text>
                </View>
                {lesson?.missionTitle ? (
                  <View style={[styles.metaBadge, styles.metaBadgeGhost]}>
                    <Text style={styles.metaBadgeText}>{lesson.missionTitle}</Text>
                  </View>
                ) : null}
              </View>

              <View style={styles.tabRow}>
                {[
                  { id: 'challenge', label: 'Play' },
                  { id: 'brief', label: 'Theory' },
                  { id: 'boost', label: 'Boost' },
                ].map((tab) => {
                  const selected = activePanel === tab.id;
                  return (
                    <Pressable
                      key={tab.id}
                      onPress={() => setActivePanel(tab.id as PanelId)}
                      style={({ pressed }) => [
                        styles.tabChip,
                        selected && styles.tabChipActive,
                        pressed && { opacity: 0.9, transform: [{ translateY: 1 }] },
                      ]}
                    >
                      <Text style={[styles.tabText, selected && styles.tabTextActive]}>{tab.label}</Text>
                    </Pressable>
                  );
                })}
              </View>

              {renderPanelContent()}
            </View>
          ) : (
            <View style={styles.centered}>
              <Text style={styles.errorText}>Exercise not found.</Text>
            </View>
          )}

          {completionMessage && (
            <View style={styles.successBanner} onLayout={scrollToBottom}>
              <Text style={styles.successText}>{completionMessage}</Text>
              <Pressable
                onPress={navigateBackToLesson}
                style={({ pressed }) => [
                  styles.secondaryButton,
                  pressed && { opacity: 0.92, transform: [{ translateY: 1 }] },
                ]}
              >
                <Text style={styles.secondaryButtonText}>Back to lesson</Text>
              </Pressable>
            </View>
          )}
        </ScrollView>
      </SafeAreaView>
    </LinearGradient>
  );
}

const createStyles = (colors: ThemeTokens, theme: ThemeName) => StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: 'transparent' },
  scroll: { flex: 1 },
  scrollContent: { flexGrow: 1, paddingHorizontal: 16, gap: 16 },

  // HERO
  heroWrap: {
    borderRadius: 22,
    padding: 14,
    backgroundColor: theme === 'dark' ? withAlpha(colors.card, 0.9) : withAlpha(colors.surface, 0.96),
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
    marginBottom: 10,
  },
  starfieldWrap: {
    position: 'absolute',
    left: -20,
    top: -10,
    right: -20,
    height: 150,
    opacity: 0.95,
  },
  heroGlowA: {
    position: 'absolute',
    width: 220,
    height: 220,
    borderRadius: 110,
    backgroundColor: withAlpha(colors.accent, theme === 'dark' ? 0.18 : 0.14),
    top: -90,
    left: -70,
  },
  heroGlowB: {
    position: 'absolute',
    width: 200,
    height: 200,
    borderRadius: 100,
    backgroundColor: withAlpha(colors.accentSecondary, theme === 'dark' ? 0.12 : 0.1),
    top: 30,
    right: -90,
  },
  heroGlowC: {
    position: 'absolute',
    width: 160,
    height: 160,
    borderRadius: 80,
    backgroundColor: 'rgba(244,114,182,0.10)',
    bottom: -70,
    left: 60,
  },

  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(148, 163, 184, 0.18)',
    backgroundColor: 'rgba(11,16,33,0.75)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTextGroup: { flex: 1, gap: 6, minWidth: 0 },
  heading: { color: colors.textPrimary, fontSize: 22, fontWeight: '900' },
  subheading: { color: colors.textSecondary, fontSize: 13.5, lineHeight: 18 },

  loadingContainer: { marginTop: 32, alignItems: 'center', justifyContent: 'center', gap: 12 },
  loadingText: { color: colors.textPrimary, fontSize: 16 },
  centered: { marginTop: 32, alignItems: 'center', justifyContent: 'center', gap: 12, paddingHorizontal: 16 },
  errorText: { color: colors.danger, fontSize: 15, textAlign: 'center', lineHeight: 20 },
  backLink: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(148, 163, 184, 0.18)',
    backgroundColor: 'rgba(11,16,33,0.75)',
  },
  backLinkText: { color: colors.textPrimary, fontWeight: '900' },

  body: { gap: 16 },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    alignItems: 'center',
  },
  metaBadge: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
  },
  metaBadgePrimary: {
    backgroundColor: withAlpha(colors.accent, theme === 'dark' ? 0.18 : 0.14),
    borderColor: withAlpha(colors.accent, 0.36),
  },
  metaBadgeSecondary: {
    backgroundColor: 'rgba(34,211,238,0.14)',
    borderColor: 'rgba(59,130,246,0.28)',
  },
  metaBadgeGhost: {
    backgroundColor: 'rgba(15,23,42,0.6)',
    borderColor: 'rgba(148,163,184,0.18)',
  },
  metaBadgeText: { color: colors.textPrimary, fontWeight: '800', fontSize: 13 },

  tabRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 6,
  },
  tabChip: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 14,
    backgroundColor: 'rgba(15,23,42,0.65)',
    borderWidth: 1,
    borderColor: 'rgba(148,163,184,0.18)',
    flexGrow: 1,
    alignItems: 'center',
  },
  tabChipActive: {
    backgroundColor: withAlpha(colors.accent, theme === 'dark' ? 0.26 : 0.2),
    borderColor: withAlpha(colors.accent, 0.42),
    shadowColor: colors.accent,
    shadowOpacity: 0.25,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 6 },
  },
  tabText: { color: colors.textSecondary, fontWeight: '800' },
  tabTextActive: { color: colors.textPrimary },

  stageCard: {
    marginTop: 6,
    gap: 12,
    backgroundColor: 'rgba(12,18,36,0.9)',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(31,41,55,0.85)',
    padding: 16,
    shadowColor: '#000',
    shadowOpacity: 0.32,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 10 },
  },
  pillRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  pill: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  pillText: { color: colors.textPrimary, fontWeight: '800', fontSize: 12 },
  pillSoft: { backgroundColor: 'rgba(34,211,238,0.12)', borderColor: 'rgba(34,211,238,0.36)' },
  pillSoftPink: { backgroundColor: 'rgba(244,114,182,0.14)', borderColor: 'rgba(244,114,182,0.35)' },
  pillGlow: { backgroundColor: withAlpha(colors.accent, theme === 'dark' ? 0.18 : 0.14), borderColor: withAlpha(colors.accent, 0.42) },
  pillOutline: { backgroundColor: 'rgba(11,16,33,0.65)', borderColor: 'rgba(148,163,184,0.18)' },

  stageTitle: { color: colors.textPrimary, fontSize: 18, fontWeight: '900' },
  stageBody: { color: colors.textSecondary, fontSize: 14.5, lineHeight: 20 },
  divider: {
    height: 1,
    backgroundColor: 'rgba(148,163,184,0.16)',
    marginVertical: 4,
  },
  cardBlock: {
    backgroundColor: 'rgba(11,16,33,0.85)',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(31,41,55,0.8)',
    padding: 12,
    gap: 6,
  },
  blockLabel: { color: colors.accent, fontWeight: '800', fontSize: 12, letterSpacing: 0.4 },
  blockText: { color: colors.textPrimary, fontSize: 14, lineHeight: 19 },
  codeBlock: {
    borderColor: withAlpha(colors.accent, 0.48),
    backgroundColor: 'rgba(12,18,36,0.92)',
  },
  codeText: {
    color: colors.textPrimary,
    fontFamily: Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' }),
    fontSize: 13,
    lineHeight: 18,
  },
  hintRail: { flexDirection: 'row', gap: 12, paddingVertical: 2 },
  hintCard: {
    width: 240,
    backgroundColor: 'rgba(12,18,36,0.9)',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: withAlpha(colors.accent, 0.35),
    padding: 12,
    gap: 6,
  },
  hintBadge: { color: colors.accent, fontWeight: '800', fontSize: 12 },
  hintText: { color: colors.textPrimary, fontSize: 14, lineHeight: 19 },
  tipBlock: {
    borderColor: withAlpha(colors.accentSecondary, 0.32),
  },

  successBanner: {
    backgroundColor: 'rgba(15,23,42,0.78)',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: 'rgba(16,185,129,0.45)',
    gap: 10,
  },
  successText: { color: colors.success, fontWeight: '900' },
  secondaryButton: {
    height: 48,
    borderRadius: 12,
    backgroundColor: 'rgba(11,16,33,0.65)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(148, 163, 184, 0.18)',
  },
  secondaryButtonText: { color: colors.textPrimary, fontWeight: '900' },
});
