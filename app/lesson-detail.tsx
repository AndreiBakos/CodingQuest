import { FontAwesome } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Dimensions, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import CoinPill from '../src/components/CoinPill';
import Starfield from '../src/components/Starfield';
import { useWorldContext } from '../src/context/WorldContext';
import { useUserCoins } from '../src/hooks/useUserCoins';
import { useAuth } from '../src/services/AuthContext';
import { getLessonById, getUserProgress } from '../src/services/firestoreService';
import { ThemeName, ThemeTokens } from '../src/theme/tokens';
import { useTheme } from '../src/theme/useTheme';
import { withAlpha } from '../src/theme/utils';

import { Lesson, TheoryBlock, UserProgress } from '../src/types/models';

type LessonDetailParams = {
  lessonId?: string | string[];
  lessonTitle?: string | string[];
  worldId?: string | string[];
  worldTitle?: string | string[];
};

export default function LessonDetailScreen() {
  const router = useRouter();
  const { setSelectedWorldId } = useWorldContext();
  const params = useLocalSearchParams<LessonDetailParams>();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const { coins } = useUserCoins();
  const { colors, theme } = useTheme();
  const userId = user?.uid;
  const styles = useMemo(() => createStyles(colors, theme), [colors, theme]);

  const lessonId = useMemo(() => (Array.isArray(params.lessonId) ? params.lessonId[0] : params.lessonId), [params.lessonId]);
  const worldId = useMemo(() => (Array.isArray(params.worldId) ? params.worldId[0] : params.worldId), [params.worldId]);
  const lessonTitle = useMemo(() => (Array.isArray(params.lessonTitle) ? params.lessonTitle[0] : params.lessonTitle), [params.lessonTitle]);
  const worldTitle = useMemo(() => (Array.isArray(params.worldTitle) ? params.worldTitle[0] : params.worldTitle), [params.worldTitle]);

  const [lesson, setLesson] = useState<Lesson | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<UserProgress | null>(null);

  const w = Dimensions.get('window').width;

  useEffect(() => {
    if (!lessonId) {
      setError('Lesson not found.');
      return;
    }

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
        setError('Unable to load this lesson right now. Please try again.');
      } finally {
        setLoading(false);
      }
    };

    fetchLesson();
  }, [lessonId]);

  useFocusEffect(
    useCallback(() => {
      let isMounted = true;

      const loadProgress = async () => {
        if (!userId || !lessonId) {
          if (isMounted) setProgress(null);
          return;
        }

        try {
          const result = await getUserProgress(userId, lessonId);
          if (isMounted) setProgress(result);
        } catch (err) {
          console.error('Failed to load progress', err);
        }
      };

      loadProgress();
      return () => {
        isMounted = false;
      };
    }, [lessonId, userId]),
  );

  const handleGoBack = () => {
    const targetWorldId = worldId ?? lesson?.worldId;
    if (targetWorldId) {
      // Signal to worlds screen which world should be open via context
      setSelectedWorldId(targetWorldId);
    }
    // Navigate back to worlds screen using push to ensure proper tab navigation
    router.push('/(tabs)/worlds');
  };

const handleStartMission = (targetIndex?: number) => {
  if (!lessonId && !lesson?.id) return;
  const targetWorldId = worldId ?? lesson?.worldId;
  router.push({
    pathname: '/learn',
    params: {
      lessonId: lesson?.id ?? lessonId,
      worldId: targetWorldId ?? undefined,
      worldTitle: worldTitle ?? undefined,
      startIndex: typeof targetIndex === 'number' ? String(targetIndex) : undefined,
    },
  });
};

  const handleStartExercise = (exerciseId: string) => {
    if (!lesson) return;

    router.push({
      pathname: '/exercise',
      params: {
        lessonId: lesson.id,
        exerciseId,
        lessonTitle: lesson.title,
        worldId: lesson.worldId,
        worldTitle: worldTitle ?? undefined,
      },
    });
  };

  const solvedExercises = useMemo(() => new Set(progress?.solvedExerciseIds ?? []), [progress?.solvedExerciseIds]);
  const totalExercises = lesson?.exercises?.length ?? 0;
  const solvedCount = solvedExercises.size;
  const percent = totalExercises > 0 ? Math.round((solvedCount / totalExercises) * 100) : 0;
  const theoryCount = lesson?.theoryBlocks?.length ?? 0;
  const [expandedTheoryIds, setExpandedTheoryIds] = useState<Set<string>>(new Set());
  const nextExercise = useMemo(() => {
    if (!lesson?.exercises?.length) return null;
    return lesson.exercises.find((ex) => !solvedExercises.has(ex.id)) ?? lesson.exercises[lesson.exercises.length - 1];
  }, [lesson?.exercises, solvedExercises]);
  const missionStarted = useMemo(
    () =>
      (progress?.completedNodeIds?.length ?? 0) > 0 ||
      typeof progress?.lastNodeIndex === 'number' ||
      (progress?.solvedExerciseIds?.length ?? 0) > 0,
    [progress?.completedNodeIds?.length, progress?.lastNodeIndex, progress?.solvedExerciseIds?.length],
  );
  const missionLine = missionStarted
    ? 'Guided story with intel + repairs. Continue where you left off.'
    : 'Choose: full mission with intel, or jump straight to the next repair.';
  const toggleTheory = useCallback((id: string) => {
    setExpandedTheoryIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);
  const deckItems = useMemo(() => {
    if (!lesson) return [];
    const intel = (lesson.theoryBlocks ?? []).map((block: TheoryBlock, idx) => ({
      id: `intel-${block.id}`,
      sourceId: block.id,
      type: 'intel' as const,
      title: `Intel ${idx + 1}`,
      text: block.text,
      codeSample: block.codeSample,
    }));
    const repairs = (lesson.exercises ?? []).map((exercise, idx) => {
      const isCompleted = solvedExercises.has(exercise.id);
      return {
        id: `repair-${exercise.id}`,
        sourceId: exercise.id,
        type: 'repair' as const,
        title: exercise.title ?? `Repair ${idx + 1}`,
        text: exercise.description ?? '',
        codeSample: '',
        status: isCompleted ? 'done' : 'todo',
      };
    });
    const total = intel.length + repairs.length;
    return [...intel, ...repairs].map((item, idx) => ({
      ...item,
      step: idx + 1,
      total,
    }));
  }, [lesson, solvedExercises]);

  const topSpacing = useMemo(() => (insets?.top ?? 0) + 14, [insets?.top]);
  const scrollSpacing = useMemo(
    () => [
      styles.scrollContent,
      { paddingTop: topSpacing, paddingBottom: (insets?.bottom ?? 0) + 24 },
    ],
    [insets?.bottom, topSpacing, styles.scrollContent],
  );

  if (!lessonId) {
    return (
      <LinearGradient colors={colors.gradient as [string, string, ...string[]]} style={{ flex: 1 }}>
        <SafeAreaView style={styles.safeArea} edges={['top']}>
          <View style={styles.centered}>
            <Text style={styles.errorText}>Lesson not found.</Text>
            <Pressable onPress={handleGoBack} style={styles.backLink}>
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
        <ScrollView style={styles.scroll} contentContainerStyle={scrollSpacing} showsVerticalScrollIndicator={false}>
          {/* Hero header */}
          <View style={styles.heroWrap}>
            <View pointerEvents="none" style={[StyleSheet.absoluteFillObject, { overflow: 'hidden', borderRadius: 22 }]}>
              <Starfield width={w + 20} height={220} />
              <View style={styles.heroGlowA} />
              <View style={styles.heroGlowB} />
            </View>

            <LinearGradient
              colors={['rgba(139,92,246,0.52)', 'rgba(34,211,238,0.18)', 'rgba(11,16,33,0.92)']}
              start={{ x: 0.08, y: 0.1 }}
              end={{ x: 0.92, y: 1 }}
              style={styles.heroCard}
            >
              <View style={styles.heroTopRow}>
                <Pressable
                  accessibilityRole="button"
                  onPress={handleGoBack}
                  style={({ pressed }) => [
                    styles.backButton,
                    pressed && { opacity: 0.85, transform: [{ scale: 0.97 }] },
                  ]}
                >
                  <FontAwesome name="chevron-left" size={18} color="#E5E7EB" />
                </Pressable>

                <View style={styles.heroTopMeta}>
                  <View style={styles.badgeRow}>
                    <View style={styles.badge}>
                      <FontAwesome name="rocket" size={12} color="#E0F2FE" />
                      <Text style={styles.badgeText}>Lesson</Text>
                    </View>
                    {worldTitle ? (
                      <View style={styles.pill}>
                        <Text style={styles.pillText}>{worldTitle}</Text>
                      </View>
                    ) : null}
                  </View>

                  <View style={styles.coinWrap}>
                    <CoinPill coins={coins} />
                  </View>
                </View>
              </View>

              <View style={styles.titleBlock}>
                <Text style={styles.heading} numberOfLines={2}>
                  {lessonTitle || lesson?.title || 'Lesson'}
                </Text>
                <Text style={styles.subheading} numberOfLines={2}>
                  {missionLine}
                </Text>
              </View>

              <View style={styles.heroMetersRow}>
                <View style={styles.progressBadge}>
                  <Text style={styles.progressLabel}>Progress</Text>
                  <Text style={styles.progressValue}>{percent}%</Text>
                  <View style={styles.progressTrack}>
                    <View style={[styles.progressFill, { width: `${Math.max(percent, 4)}%` }]} />
                  </View>
                </View>
                <View style={styles.heroMiniPills}>
                  <View style={styles.progressPill}>
                    <FontAwesome name="code" size={12} color="#E0F2FE" />
                    <Text style={styles.progressPillText} numberOfLines={1}>
                      Repairs {solvedCount}/{totalExercises}
                    </Text>
                  </View>
                  <View style={styles.progressPill}>
                    <FontAwesome name="book" size={12} color="#E0F2FE" />
                    <Text style={styles.progressPillText} numberOfLines={1}>
                      Intel {theoryCount}
                    </Text>
                  </View>
                </View>
              </View>

              <View style={styles.missionBlip}>
                <View style={styles.missionTag}>
                  <Text style={styles.missionTagText}>{lesson?.intelTag ?? 'Briefing'}</Text>
                </View>
                <Text style={styles.missionIntro} numberOfLines={3}>
                  {lesson?.missionIntro ?? 'Short briefing coming soon. Jump in and learn by doing.'}
                </Text>
              </View>

              <View style={styles.flowHint}>
                <Text style={styles.flowHintLabel}>Pick your flow</Text>
                <Text style={styles.flowHintCopy} numberOfLines={2}>
                  Mission = story, intel, all repairs in order. Next repair = skip story and start coding right away.
                </Text>
              </View>

              <View style={styles.heroActionRow}>
                <Pressable
                  accessibilityRole="button"
                  onPress={handleStartMission}
                  style={({ pressed }) => [
                    styles.missionCta,
                    pressed && { opacity: 0.94, transform: [{ translateY: 1 }] },
                  ]}
                >
                  <LinearGradient
                    colors={[
                      withAlpha(colors.accent, theme === 'dark' ? 0.85 : 0.75),
                      withAlpha(colors.accentSecondary, theme === 'dark' ? 0.28 : 0.22),
                    ]}
                    start={{ x: 0.08, y: 0.08 }}
                    end={{ x: 0.92, y: 1 }}
                    style={styles.missionCtaFill}
                  >
                    <View style={styles.missionCtaRow}>
                      <View style={styles.missionIconCircle}>
                        <FontAwesome name="play-circle" size={20} color="#E0F2FE" />
                      </View>
                      <View style={styles.missionCopy}>
                        <Text style={styles.missionCtaTitle}>{missionStarted ? 'Continue mission' : 'Guided mission'}</Text>
                        <Text style={styles.missionCtaSubtitle} numberOfLines={1}>
                          Story + intel + all repairs
                        </Text>
                      </View>
                      <FontAwesome name="chevron-right" size={14} color="#E5E7EB" />
                    </View>
                  </LinearGradient>
                </Pressable>

                {nextExercise ? (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => handleStartExercise(nextExercise.id)}
                    style={({ pressed }) => [
                      styles.secondaryCta,
                      pressed && { opacity: 0.92, transform: [{ translateY: 1 }] },
                    ]}
                  >
                    <View style={styles.secondaryCtaInner}>
                      <View style={styles.secondaryIconCircle}>
                        <FontAwesome name="flash" size={16} color="#C7D2FE" />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.secondaryTitle} numberOfLines={1}>
                          Next repair only
                        </Text>
                        <Text style={styles.secondarySubtitle} numberOfLines={1}>
                          Skip story, go straight to code
                        </Text>
                      </View>
                      <FontAwesome name="chevron-right" size={12} color="#E5E7EB" />
                    </View>
                  </Pressable>
                ) : null}
              </View>
            </LinearGradient>
          </View>

          {loading ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="large" color="#7C3AED" />
              <Text style={styles.loadingText}>Loading lesson…</Text>
            </View>
          ) : error ? (
            <View style={styles.centered}>
              <Text style={styles.errorText}>{error}</Text>
              <Pressable onPress={handleGoBack} style={styles.backLink}>
                <Text style={styles.backLinkText}>Go back</Text>
              </Pressable>
            </View>
          ) : lesson ? (
            <View style={styles.contentWrapper}>
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionTitle}>Mission deck</Text>
                <Text style={styles.sectionHint}>Swipe to preview intel + repairs</Text>
              </View>

              {deckItems.length > 0 ? (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.deckScroll}
                  snapToAlignment="start"
                  decelerationRate="fast"
                  snapToInterval={Math.min(w * 0.86, 360) + 14}
                >
                  {deckItems.map((item, idx) => {
                    const isIntel = item.type === 'intel';
                    const expanded = isIntel && expandedTheoryIds.has(item.sourceId);
                    const isCompleted = item.type === 'repair' && item.status === 'done';
                    const isLast = idx === deckItems.length - 1;
                    const cardWidth = Math.min(w * 0.86, 360);

                    return (
                      <View
                        key={item.id}
                        style={[styles.deckCardShell, { width: cardWidth, marginRight: isLast ? 4 : 14 }]}
                      >
                        <LinearGradient
                          colors={
                            isIntel
                              ? [
                                withAlpha(colors.accent, theme === 'dark' ? 0.18 : 0.12),
                                withAlpha(colors.accentSecondary, theme === 'dark' ? 0.16 : 0.12),
                                withAlpha(colors.card, theme === 'dark' ? 0.88 : 0.94),
                              ]
                              : [
                                withAlpha(colors.accentSecondary, theme === 'dark' ? 0.18 : 0.14),
                                withAlpha(colors.info, theme === 'dark' ? 0.16 : 0.12),
                                withAlpha(colors.card, theme === 'dark' ? 0.88 : 0.94),
                              ]
                          }
                          start={{ x: 0, y: 0 }}
                          end={{ x: 1, y: 1 }}
                          style={[
                            styles.deckGradient,
                            isCompleted && styles.deckGradientDone,
                            isIntel ? styles.deckGradientIntel : styles.deckGradientRepair,
                          ]}
                        >
                          <Pressable
                            accessibilityRole={isIntel ? 'button' : undefined}
                            disabled={!isIntel}
                            onPress={isIntel ? () => toggleTheory(item.sourceId) : undefined}
                            style={({ pressed }) => [
                              styles.deckBodyPressable,
                              isIntel && pressed && { opacity: 0.96, transform: [{ translateY: 1 }] },
                            ]}
                          >
                            <View style={styles.deckTopRow}>
                              <View style={[styles.deckBadge, isIntel ? styles.deckBadgeIntel : styles.deckBadgeRepair]}>
                                <Text style={styles.deckBadgeText}>
                                  {isIntel ? 'Intel' : isCompleted ? 'Repair (done)' : 'Repair'}
                                </Text>
                              </View>
                              <View style={styles.stepPill}>
                                <Text style={styles.stepPillText}>
                                  Step {item.step}/{item.total}
                                </Text>
                              </View>
                            </View>

                            <Text style={styles.deckTitle} numberOfLines={2}>
                              {item.title}
                            </Text>
                            <Text style={styles.deckSubtitle} numberOfLines={expanded ? 8 : 3}>
                              {item.text}
                            </Text>

                            {item.codeSample ? (
                              <View style={styles.deckCodeBlock}>
                                <Text style={styles.deckCodeText} numberOfLines={expanded ? 6 : 3}>
                                  {item.codeSample}
                                </Text>
                              </View>
                            ) : null}
                          </Pressable>

                          <View style={styles.deckFooterRow}>
                            <View style={styles.deckStatusRow}>
                              <FontAwesome
                                name={isCompleted ? 'check-circle' : isIntel ? 'book' : 'wrench'}
                                size={12}
                                color={isCompleted ? '#34D399' : '#C7D2FE'}
                              />
                              <Text style={styles.deckStatusText}>
                                {isIntel ? 'Read this first' : isCompleted ? 'Completed' : 'Ready to start'}
                              </Text>
                            </View>

                            {isIntel ? (
                              <Pressable
                                accessibilityRole="button"
                                onPress={() => handleStartMission(Math.max(item.step - 1, 0))}
                                style={({ pressed }) => [styles.deckButton, pressed && { opacity: 0.9 }]}
                              >
                                <Text style={styles.deckButtonText}>Open mission</Text>
                              </Pressable>
                            ) : (
                              <Pressable
                                accessibilityRole="button"
                                onPress={() => handleStartExercise(item.sourceId)}
                                style={({ pressed }) => [
                                  styles.deckButton,
                                  pressed && { opacity: 0.9 },
                                  isCompleted && styles.deckButtonDone,
                                ]}
                              >
                                <Text style={[styles.deckButtonText, isCompleted && styles.deckButtonTextDone]}>
                                  {isCompleted ? 'Review repair' : 'Start repair'}
                                </Text>
                              </Pressable>
                            )}
                          </View>
                          <View pointerEvents="none" style={styles.deckGlow} />
                        </LinearGradient>
                      </View>
                    );
                  })}
                </ScrollView>
              ) : (
                <View style={styles.emptyState}>
                  <Text style={styles.emptyTitle}>No intel or repairs yet</Text>
                  <Text style={styles.emptySubtitle}>Content for this lesson will appear here soon.</Text>
                </View>
              )}
            </View>
          ) : null}

          <View style={{ height: (insets?.bottom ?? 0) + 48 }} />
        </ScrollView>
      </SafeAreaView>
    </LinearGradient>
  );
}

const createStyles = (colors: ThemeTokens, theme: ThemeName) => StyleSheet.create({
  safeArea: { flex: 1 },
  scroll: { flex: 1 },
  scrollContent: { paddingHorizontal: 18, paddingVertical: 12 },

  heroWrap: { marginBottom: 18 },
  heroCard: {
    borderRadius: 22,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
    gap: 14,
  },
  heroGlowA: {
    position: 'absolute',
    width: 260,
    height: 260,
    borderRadius: 130,
    backgroundColor: withAlpha(colors.accent, theme === 'dark' ? 0.2 : 0.16),
    top: -90,
    left: -90,
  },
  heroGlowB: {
    position: 'absolute',
    width: 240,
    height: 240,
    borderRadius: 120,
    backgroundColor: withAlpha(colors.accentSecondary, theme === 'dark' ? 0.12 : 0.1),
    bottom: -90,
    right: -90,
  },

  heroTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  heroTopMeta: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexShrink: 1,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(148,163,184,0.22)',
    backgroundColor: 'rgba(11,16,33,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  coinWrap: { transform: [{ scale: 0.72 }], flexShrink: 0, marginLeft: 6 },

  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: 'rgba(11,16,33,0.35)',
    borderWidth: 1,
    borderColor: 'rgba(224,231,255,0.16)',
  },
  badgeText: {
    color: colors.textPrimary,
    fontWeight: '900',
    fontSize: 10,
    letterSpacing: 0.3,
    paddingVertical: 3,
    paddingHorizontal: 4,
    textTransform: 'uppercase',
  },
  pill: {
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: 'rgba(148,163,184,0.16)',
  },
  pillText: { color: colors.textPrimary, fontWeight: '800', fontSize: 11 },

  titleBlock: { flex: 1, gap: 6 },
  heading: { color: colors.textPrimary, fontSize: 22, fontWeight: '900', letterSpacing: 0.1 },
  subheading: { color: colors.accent, fontSize: 13, lineHeight: 18 },

  heroMetersRow: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  progressBadge: {
    flex: 1,
    backgroundColor: 'rgba(15,23,42,0.62)',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: 'rgba(148,163,184,0.22)',
    gap: 6,
  },
  progressLabel: { color: 'rgba(199,210,254,0.85)', fontSize: 12, fontWeight: '800' },
  progressValue: { color: colors.textPrimary, fontSize: 18, fontWeight: '900' },
  progressPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(148,163,184,0.16)',
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  progressPillText: { color: colors.textPrimary, fontSize: 12, fontWeight: '800' },
  progressTrack: {
    height: 8,
    borderRadius: 999,
    backgroundColor: withAlpha(colors.textPrimary, theme === 'dark' ? 0.12 : 0.1),
    overflow: 'hidden',
  },
  progressFill: { height: '100%', borderRadius: 999, backgroundColor: colors.accent },
  heroMiniPills: { gap: 8 },

  missionBlip: {
    gap: 8,
    padding: 12,
    borderRadius: 14,
    backgroundColor: theme === 'dark' ? withAlpha(colors.card, 0.9) : withAlpha(colors.surface, 0.94),
    borderWidth: 1,
    borderColor: withAlpha(colors.accent, 0.32),
  },
  missionTag: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: withAlpha(colors.accent, theme === 'dark' ? 0.16 : 0.12),
    borderWidth: 1,
    borderColor: withAlpha(colors.accent, 0.4),
    alignSelf: 'flex-start',
  },
  missionTagText: { color: colors.accent, fontSize: 11, fontWeight: '800', letterSpacing: 0.2, textTransform: 'uppercase' },
  missionIntro: { color: colors.textPrimary, fontSize: 13, lineHeight: 18 },

  flowHint: { gap: 4, paddingHorizontal: 2 },
  flowHintLabel: { color: colors.accent, fontSize: 12, fontWeight: '800' },
  flowHintCopy: { color: colors.textSecondary, fontSize: 12 },

  heroActionRow: { gap: 10 },
  missionCta: { borderRadius: 16, overflow: 'hidden' },
  missionCtaFill: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    padding: 10,
    backgroundColor: 'rgba(11,16,33,0.65)',
  },
  missionCtaRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  missionIconCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  missionCopy: { flex: 1, gap: 2 },
  missionCtaTitle: { color: colors.textPrimary, fontSize: 14, fontWeight: '900' },
  missionCtaSubtitle: { color: colors.accent, fontSize: 12 },

  secondaryCta: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(148,163,184,0.22)',
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  secondaryCtaInner: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 10 },
  secondaryIconCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(148,163,184,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  secondaryTitle: { color: colors.textPrimary, fontSize: 13, fontWeight: '900' },
  secondarySubtitle: { color: colors.accent, fontSize: 12 },

  loadingContainer: { marginTop: 32, alignItems: 'center', justifyContent: 'center', gap: 12 },
  loadingText: { color: colors.textPrimary, fontSize: 16 },

  centered: { marginTop: 32, alignItems: 'center', justifyContent: 'center', gap: 12, paddingHorizontal: 16 },
  errorText: { color: colors.danger, fontSize: 15, textAlign: 'center', lineHeight: 20 },

  backLink: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(148,163,184,0.22)',
    backgroundColor: 'rgba(11,16,33,0.55)',
  },
  backLinkText: { color: colors.textPrimary, fontWeight: '800' },

  contentWrapper: { gap: 18 },
  sectionHeader: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', paddingHorizontal: 2 },
  sectionTitle: { color: colors.textPrimary, fontSize: 18, fontWeight: '900' },
  sectionHint: { color: colors.textSecondary, fontSize: 12 },

  theoryCard: {
    backgroundColor: 'rgba(18,24,40,0.90)',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: 'rgba(148,163,184,0.18)',
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 6 },
    gap: 8,
  },
  theoryHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 2 },
  theoryBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(148,163,184,0.18)',
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  theoryBadgeText: { color: '#E0E7FF', fontWeight: '800', fontSize: 12 },
  theoryToggle: { color: colors.accent, fontWeight: '700', fontSize: 12 },
  theoryText: { color: colors.textPrimary, fontSize: 15, lineHeight: 22 },

  codeBlock: {
    marginTop: 8,
    backgroundColor: 'rgba(11, 17, 32, 0.85)',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: 'rgba(148,163,184,0.16)',
  },
  codeText: { color: colors.textPrimary, fontSize: 13, lineHeight: 20, fontFamily: 'monospace' },

  emptyState: { alignItems: 'center', gap: 6, paddingVertical: 20 },
  emptyTitle: { color: colors.textPrimary, fontSize: 16, fontWeight: '900' },
  emptySubtitle: { color: colors.textSecondary, fontSize: 14, textAlign: 'center', lineHeight: 20 },

  deckScroll: { paddingHorizontal: 2, paddingRight: 10 },
  deckCardShell: { borderRadius: 18, overflow: 'hidden' },
  deckBodyPressable: { flex: 1, gap: 8 },
  deckGradient: {
    flex: 1,
    padding: 14,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    gap: 10,
    position: 'relative',
  },
  deckGradientIntel: { borderColor: withAlpha(colors.accent, 0.45) },
  deckGradientRepair: { borderColor: 'rgba(94,234,212,0.28)' },
  deckGradientDone: { borderColor: 'rgba(34,197,94,0.45)' },
  deckGlow: {
    position: 'absolute',
    right: -40,
    bottom: -40,
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: withAlpha(colors.accent, theme === 'dark' ? 0.22 : 0.18),
    opacity: 0.4,
  },
  deckTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  deckBadge: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    backgroundColor: 'rgba(11,16,33,0.45)',
    borderColor: 'rgba(148,163,184,0.16)',
  },
  deckBadgeIntel: { borderColor: withAlpha(colors.accent, 0.65), backgroundColor: withAlpha(colors.accent, 0.14) },
  deckBadgeRepair: { borderColor: 'rgba(94,234,212,0.55)', backgroundColor: 'rgba(94,234,212,0.12)' },
  deckBadgeText: { color: colors.textPrimary, fontWeight: '800', fontSize: 12 },
  stepPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: 'rgba(148,163,184,0.14)',
  },
  stepPillText: { color: colors.accent, fontWeight: '800', fontSize: 12 },
  deckTitle: { color: colors.textPrimary, fontSize: 17, fontWeight: '900', lineHeight: 22 },
  deckSubtitle: { color: colors.textSecondary, fontSize: 13, lineHeight: 19 },
  deckCodeBlock: {
    backgroundColor: 'rgba(8,12,24,0.85)',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: 'rgba(148,163,184,0.18)',
  },
  deckCodeText: { color: colors.textPrimary, fontSize: 13, lineHeight: 19, fontFamily: 'monospace' },
  deckFooterRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  deckStatusRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 },
  deckStatusText: { color: colors.accent, fontSize: 12, fontWeight: '700' },
  deckButton: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: withAlpha(colors.accent, theme === 'dark' ? 0.9 : 0.82),
    borderWidth: 1,
    borderColor: withAlpha(colors.accent, 0.45),
  },
  deckButtonDone: { backgroundColor: 'rgba(16,185,129,0.18)', borderWidth: 1, borderColor: 'rgba(16,185,129,0.45)' },
  deckButtonText: { color: colors.consoleText, fontWeight: '900', fontSize: 13 },
  deckButtonTextDone: { color: colors.success },

  exerciseList: { gap: 12 },
  exerciseCard: {
    backgroundColor: 'rgba(11,16,33,0.85)',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: 'rgba(148,163,184,0.16)',
    gap: 10,
  },
  exerciseCardDone: { borderColor: 'rgba(16,185,129,0.55)', backgroundColor: 'rgba(13,26,18,0.72)' },
  exerciseHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  exerciseTitle: { color: colors.textPrimary, fontSize: 16, fontWeight: '900', flex: 1 },
  exerciseDescription: { color: colors.textSecondary, fontSize: 14, lineHeight: 20 },

  typeChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: 'rgba(148,163,184,0.16)',
  },
  typeChipText: { color: '#C4B5FD', fontWeight: '900', fontSize: 12 },
  typeChipDone: { backgroundColor: '#0B1C12', borderColor: 'rgba(21,128,61,0.55)' },
  typeChipDoneText: { color: '#6EE7B7' },

  startButton: { borderRadius: 14, overflow: 'hidden' },
  startGradient: {
    height: 48,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
  },
  startButtonText: { color: '#FFFFFF', fontSize: 15, fontWeight: '900', letterSpacing: 0.2 },
  doneButton: { opacity: 0.9 },
  doneButtonText: { color: '#ECFDF3' },
});
