import { FontAwesome } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import type { ComponentProps } from 'react';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Animated, NativeScrollEvent, NativeSyntheticEvent, Pressable, ScrollView, SectionList, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import CoinPill from '../../src/components/CoinPill';
import Starfield from '../../src/components/Starfield';
import { useUserCoins } from '../../src/hooks/useUserCoins';
import { useI18n } from '../../src/i18n/useI18n';
import { useAuth } from '../../src/services/AuthContext';
import { fetchPracticeQuests, getPracticeQuestProgress } from '../../src/services/practiceQuestService';
import { ThemeName, ThemeTokens } from '../../src/theme/tokens';
import { useTheme } from '../../src/theme/useTheme';
import { withAlpha } from '../../src/theme/utils';
import { PracticeDifficulty, PracticeQuest } from '../../src/types/models';

type FontAwesomeIconName = ComponentProps<typeof FontAwesome>['name'];

type QuestStatus = 'not_started' | 'in_progress' | 'completed';
type StatusFilter = 'all' | QuestStatus;
type DifficultyFilter = 'all' | PracticeDifficulty;

type PracticeProgressSummary = {
  completedSteps: number;
  totalSteps: number;
  completed: boolean;
};

type PracticeSection = {
  title: string;
  difficulty: PracticeDifficulty;
  data: PracticeQuest[];
};

// Module-level variables to persist state across component renders
let savedScrollOffset = 0;
let savedDifficultyFilter: DifficultyFilter = 'all';
let savedStatusFilter: StatusFilter = 'all';
let savedShowFilters = false;

export default function QuestLabScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const { colors, theme } = useTheme();
  const { t } = useI18n();
  const styles = useMemo(() => createStyles(colors, theme), [colors, theme]);
  const difficultyColorMap = useMemo<Record<string, string>>(
    () => ({
      beginner: colors.success,
      intermediate: colors.warning,
      advanced: colors.danger,
      hard: colors.danger,
    }),
    [colors.danger, colors.success, colors.warning],
  );
  const [progressById, setProgressById] = useState<Record<string, PracticeProgressSummary>>({});
  const [loading, setLoading] = useState<boolean>(false);
  const [practiceQuests, setPracticeQuests] = useState<PracticeQuest[]>([]);
  const [loadingQuests, setLoadingQuests] = useState<boolean>(true);
  const { coins } = useUserCoins();
  
  // Filter state - initialize from saved values to persist across navigation
  const [difficultyFilter, setDifficultyFilterState] = useState<DifficultyFilter>(savedDifficultyFilter);
  const [statusFilter, setStatusFilterState] = useState<StatusFilter>(savedStatusFilter);
  const [showFilters, setShowFiltersState] = useState<boolean>(savedShowFilters);
  const filterHeight = useRef(new Animated.Value(savedShowFilters ? 1 : 0)).current;
  
  // Wrapper functions to persist filter state
  const setDifficultyFilter = useCallback((value: DifficultyFilter) => {
    savedDifficultyFilter = value;
    setDifficultyFilterState(value);
  }, []);
  
  const setStatusFilter = useCallback((value: StatusFilter) => {
    savedStatusFilter = value;
    setStatusFilterState(value);
  }, []);
  
  const setShowFilters = useCallback((value: boolean) => {
    savedShowFilters = value;
    setShowFiltersState(value);
  }, []);
  
  // Scroll position preservation
  const listRef = useRef<SectionList<PracticeQuest, PracticeSection>>(null);
  const needsScrollRestoreRef = useRef<boolean>(false);
  const isRestoringRef = useRef<boolean>(false);

  useEffect(() => {
    let isMounted = true;

    const loadQuests = async () => {
      try {
        setLoadingQuests(true);
        const data = await fetchPracticeQuests();
        if (isMounted) setPracticeQuests(data);
      } catch (error) {
        console.error('Failed to load quests', error);
        if (isMounted) setPracticeQuests([]);
      } finally {
        if (isMounted) setLoadingQuests(false);
      }
    };

    void loadQuests();
    return () => {
      isMounted = false;
    };
  }, []);

  // Mark scroll restoration needed when screen gains focus
  useFocusEffect(
    useCallback(() => {
      if (savedScrollOffset > 0) {
        needsScrollRestoreRef.current = true;
        isRestoringRef.current = true;
      }
    }, []),
  );

  // Refetch progress every time the screen gains focus
  useFocusEffect(
    useCallback(() => {
      const fetchProgress = async () => {
        if (!user) {
          setProgressById({});
          return;
        }
        if (!practiceQuests.length) {
          setProgressById({});
          return;
        }
        try {
          setLoading(true);
          const entries = await Promise.all(
            practiceQuests.map(async (quest) => {
              try {
                const progress = await getPracticeQuestProgress(user.uid, quest.id);
                const totalSteps = quest.steps?.length ?? 0;
                const completedSteps = progress?.completedStepIds?.length ?? 0;
                const completed = Boolean(progress?.completed) || (totalSteps > 0 && completedSteps >= totalSteps);
                return [
                  quest.id,
                  { completed, completedSteps, totalSteps },
                ] as const;
              } catch (err) {
                console.error('Failed to load practice quest progress', quest.id, err);
                return [
                  quest.id,
                  { completed: false, completedSteps: 0, totalSteps: quest.steps?.length ?? 0 },
                ] as const;
              }
            }),
          );
          setProgressById(Object.fromEntries(entries));
        } finally {
          setLoading(false);
        }
      };

      fetchProgress();
    }, [practiceQuests, user]),
  );

  const getProgressSummary = (quest: PracticeQuest): PracticeProgressSummary => {
    const totalSteps = quest.steps?.length ?? 0;
    const summary = progressById[quest.id];
    if (!summary) return { completed: false, completedSteps: 0, totalSteps };
    const completedSteps = summary.completedSteps ?? 0;
    const completed = summary.completed || (totalSteps > 0 && completedSteps >= totalSteps);
    return { completed, completedSteps, totalSteps };
  };

  const renderStatusKey = (quest: PracticeQuest): QuestStatus => {
    if (!user) return 'not_started';
    const summary = getProgressSummary(quest);
    if (summary.completed) return 'completed';
    if (summary.completedSteps > 0) return 'in_progress';
    return 'not_started';
  };

  const renderStatus = (quest: PracticeQuest) => {
    if (!user) return t('questLabStatusGuest');
    const key = renderStatusKey(quest);
    if (key === 'completed') return t('questLabStatusCompleted');
    if (key === 'in_progress') return t('questLabStatusInProgress');
    return t('questLabStatusNotStarted');
  };

  const renderStepCount = (quest: PracticeQuest) => {
    const summary = getProgressSummary(quest);
    if (!summary.totalSteps) return '0 steps';
    return `${Math.min(summary.completedSteps, summary.totalSteps)}/${summary.totalSteps} steps`;
  };

  const difficultyLabel = (difficulty: PracticeDifficulty) => {
    if (difficulty === 'intermediate') return t('difficultyIntermediate');
    if (difficulty === 'hard') return t('difficultyHard');
    return t('difficultyBeginner');
  };

  // Toggle filter panel animation
  const toggleFilters = useCallback(() => {
    const toValue = showFilters ? 0 : 1;
    setShowFilters(!showFilters);
    Animated.spring(filterHeight, {
      toValue,
      useNativeDriver: false,
      friction: 10,
      tension: 100,
    }).start();
  }, [showFilters, filterHeight, setShowFilters]);

  // Get quest status for filtering
  const getQuestStatus = useCallback((quest: PracticeQuest): QuestStatus => {
    if (!user) return 'not_started';
    const summary = progressById[quest.id];
    if (!summary) return 'not_started';
    const totalSteps = quest.steps?.length ?? 0;
    const completedSteps = summary.completedSteps ?? 0;
    const completed = summary.completed || (totalSteps > 0 && completedSteps >= totalSteps);
    if (completed) return 'completed';
    if (completedSteps > 0) return 'in_progress';
    return 'not_started';
  }, [user, progressById]);

  const sections = useMemo<PracticeSection[]>(
    () => {
      const groups: Record<PracticeDifficulty, PracticeQuest[]> = {
        beginner: [],
        intermediate: [],
        hard: [],
      };

      practiceQuests.forEach((quest) => {
        // Apply difficulty filter
        if (difficultyFilter !== 'all' && quest.difficulty !== difficultyFilter) {
          return;
        }
        
        // Apply status filter
        if (statusFilter !== 'all') {
          const questStatus = getQuestStatus(quest);
          if (questStatus !== statusFilter) {
            return;
          }
        }
        
        if (groups[quest.difficulty]) {
          groups[quest.difficulty].push(quest);
        }
      });

      // Only include sections that have matching quests or if we're showing all difficulties
      const allSections = [
        { title: t('difficultyBeginner'), difficulty: 'beginner' as PracticeDifficulty, data: groups.beginner },
        { title: t('difficultyIntermediate'), difficulty: 'intermediate' as PracticeDifficulty, data: groups.intermediate },
        { title: t('difficultyHard'), difficulty: 'hard' as PracticeDifficulty, data: groups.hard },
      ];

      // When difficulty filter is active, only show that section
      if (difficultyFilter !== 'all') {
        return allSections.filter(section => section.difficulty === difficultyFilter);
      }

      return allSections;
    },
    [practiceQuests, t, difficultyFilter, statusFilter, getQuestStatus],
  );

  const difficultyIconMap = useMemo<Record<PracticeDifficulty, FontAwesomeIconName>>(
    () => ({
      beginner: 'star',
      intermediate: 'bolt',
      hard: 'rocket',
    }),
    [],
  );

  const renderItem = ({ item }: { item: PracticeQuest }) => {
    const statusLabel = renderStatus(item);
    const statusKey = renderStatusKey(item);
    const summary = getProgressSummary(item);
    const isCompleted = summary.completed;
    const isInProgress = statusKey === 'in_progress';
    const stepCountLabel = renderStepCount(item);
    const difficultyColor = difficultyColorMap[item.difficulty] ?? colors.accent;

    return (
      <Pressable
        onPress={() => router.push({ pathname: '/practice/[practiceQuestId]', params: { practiceQuestId: item.id } })}
        style={({ pressed }) => [
          styles.card,
          isCompleted && styles.cardCompleted,
          isInProgress && styles.cardInProgress,
          pressed && { opacity: 0.96, transform: [{ translateY: 1 }] },
        ]}
      >
        <View style={[styles.cardGlow, { backgroundColor: withAlpha(difficultyColor, theme === 'dark' ? 0.15 : 0.1) }]} pointerEvents="none" />
        <View style={[styles.cardGlowSecondary, { backgroundColor: withAlpha(colors.accentSecondary, theme === 'dark' ? 0.08 : 0.06) }]} pointerEvents="none" />

        <View style={styles.cardHeader}>
          <View style={styles.cardTitleRow}>
            <FontAwesome 
              name={difficultyIconMap[item.difficulty] ?? 'star'} 
              size={14} 
              color={difficultyColor} 
              style={styles.cardIcon}
            />
            <Text style={styles.title} numberOfLines={1}>
              {item.title ?? t('questLabUntitled')}
            </Text>
          </View>

          <View style={[styles.badge, { backgroundColor: difficultyColor }]}>
            <Text style={styles.badgeText} numberOfLines={1}>
              {difficultyLabel(item.difficulty)}
            </Text>
          </View>
        </View>

        <Text style={styles.description} numberOfLines={2}>
          {item.description}
        </Text>

        <View style={styles.footer}>
          <View style={[styles.statusRow, isCompleted && styles.statusPillCompleted, isInProgress && styles.statusPillInProgress]}>
            <FontAwesome
              name={isCompleted ? 'check-circle' : isInProgress ? 'spinner' : 'circle-o'}
              size={14}
              color={isCompleted ? colors.success : isInProgress ? colors.accent : colors.textSecondary}
            />
            <Text style={[styles.statusText, isCompleted && styles.statusTextCompleted, isInProgress && styles.statusTextInProgress]} numberOfLines={1}>
              {statusLabel}
            </Text>
          </View>

          <View style={styles.stepCountPill}>
            <FontAwesome name="tasks" size={10} color={colors.accent} style={{ marginRight: 5 }} />
            <Text style={styles.stepCountText} numberOfLines={1}>
              {stepCountLabel}
            </Text>
          </View>
        </View>

        {/* Progress bar for in-progress quests */}
        {isInProgress && summary.totalSteps > 0 && (
          <View style={styles.progressBarContainer}>
            <View style={[styles.progressBarFill, { width: `${(summary.completedSteps / summary.totalSteps) * 100}%` }]} />
          </View>
        )}
      </Pressable>
    );
  };

  const renderSectionHeader = ({ section }: { section: PracticeSection }) => {
    const sectionColor = difficultyColorMap[section.difficulty] ?? colors.accent;
    const sectionIcon = difficultyIconMap[section.difficulty] ?? 'star';
    
    return (
      <View style={styles.sectionHeaderContainer}>
        <View style={[styles.sectionIconWrap, { backgroundColor: withAlpha(sectionColor, 0.15), borderColor: withAlpha(sectionColor, 0.3) }]}>
          <FontAwesome name={sectionIcon} size={12} color={sectionColor} />
        </View>
        <Text style={[styles.sectionTitle, { color: sectionColor }]}>{section.title}</Text>
        <View style={[styles.sectionLine, { backgroundColor: withAlpha(sectionColor, 0.25) }]} />
      </View>
    );
  };

  return (
    <LinearGradient colors={colors.gradient as [string, string, ...string[]]} style={styles.gradient}>
      <SafeAreaView style={styles.safeArea}>
        <SectionList
          ref={listRef}
          sections={sections}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          renderSectionHeader={renderSectionHeader}
          onContentSizeChange={(width, height) => {
            // Restore scroll position after content is fully rendered
            if (needsScrollRestoreRef.current && savedScrollOffset > 0 && height > savedScrollOffset) {
              const targetOffset = savedScrollOffset;
              needsScrollRestoreRef.current = false;
              isRestoringRef.current = true;
              
              const list = listRef.current as any;
              const scrollView = list?.getScrollResponder?.() 
                || list?._wrapperListRef?._scrollRef 
                || list?._listRef?._scrollRef
                || list?.getNativeScrollRef?.();
              
              if (scrollView?.scrollTo) {
                scrollView.scrollTo({ y: targetOffset, animated: true });
              } else if (list?.scrollToOffset) {
                list.scrollToOffset({ offset: targetOffset, animated: true });
              }
              
              setTimeout(() => {
                isRestoringRef.current = false;
              }, 100);
            }
          }}
          onScroll={(event: NativeSyntheticEvent<NativeScrollEvent>) => {
            // Don't update saved position while restoring
            if (!isRestoringRef.current) {
              savedScrollOffset = event.nativeEvent.contentOffset.y;
            }
          }}
          scrollEventThrottle={16}
          renderSectionFooter={({ section }) =>
            !loadingQuests && section.data.length === 0 ? (
              <Text style={styles.sectionEmpty} numberOfLines={2}>
                {t('questLabEmpty')}
              </Text>
            ) : null
          }
          stickySectionHeadersEnabled={false}
          contentContainerStyle={[styles.listContent, { paddingBottom: (insets?.bottom ?? 0) + 18 }]}
          ListHeaderComponent={
            <View style={styles.heroWrap}>
              <View style={styles.heroGlowA} />
              <View style={styles.heroGlowB} />
              <View style={styles.heroGlowC} />

              <View style={styles.starfieldWrap} pointerEvents="none">
                <Starfield width={420} height={150} />
              </View>

              <View style={styles.heroRow}>
                <View style={styles.heroLeft}>
                  <Text style={styles.heading} numberOfLines={1}>
                    {t('questLabTitle')}
                  </Text>
                  <Text style={styles.subheading} numberOfLines={2}>
                    {t('questLabSubtitle')}
                  </Text>
                </View>

                <View style={styles.heroRight}>
                  <View style={styles.coinWrap}>
                    <CoinPill coins={coins} />
                  </View>
                </View>
              </View>

              <View style={styles.heroChips}>
                <View style={styles.heroChip}>
                  <FontAwesome name="magic" size={12} color={colors.accent} />
                  <Text style={styles.heroChipText} numberOfLines={1}>
                    {t('questLabChipAi')}
                  </Text>
                </View>
                <View style={styles.heroChip}>
                  <FontAwesome name="trophy" size={12} color={colors.accent} />
                  <Text style={styles.heroChipText} numberOfLines={1}>
                    {t('questLabChipXp')}
                  </Text>
                </View>
                <View style={styles.heroChip}>
                  <FontAwesome name="rocket" size={12} color={colors.accent} />
                  <Text style={styles.heroChipText} numberOfLines={1}>
                    {t('questLabChipLaunch')}
                  </Text>
                </View>
              </View>

              {/* Filter Toggle Button */}
              {(() => {
                const hasActiveFilters = difficultyFilter !== 'all' || statusFilter !== 'all';
                const isFilterHighlighted = showFilters || hasActiveFilters;
                const activeFilterCount = (difficultyFilter !== 'all' ? 1 : 0) + (statusFilter !== 'all' ? 1 : 0);
                
                return (
                  <Pressable
                    onPress={toggleFilters}
                    style={({ pressed }) => [
                      styles.filterToggle,
                      pressed && { opacity: 0.8 },
                    ]}
                  >
                    <FontAwesome 
                      name="filter" 
                      size={14} 
                      color={isFilterHighlighted ? colors.accent : colors.textSecondary} 
                    />
                    <Text style={[
                      styles.filterToggleText,
                      isFilterHighlighted && { color: colors.accent }
                    ]}>
                      {t('filterStatus')} & {t('filterDifficulty')}
                    </Text>
                    <FontAwesome 
                      name={showFilters ? 'chevron-up' : 'chevron-down'} 
                      size={10} 
                      color={showFilters ? colors.accent : colors.textSecondary} 
                    />
                    {hasActiveFilters && (
                      <View style={styles.filterBadge}>
                        <Text style={styles.filterBadgeText}>
                          {activeFilterCount}
                        </Text>
                      </View>
                    )}
                  </Pressable>
                );
              })()}

              {/* Expandable Filter Panel */}
              <Animated.View style={[
                styles.filterPanel,
                {
                  maxHeight: filterHeight.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0, 200],
                  }),
                  opacity: filterHeight,
                  overflow: 'hidden',
                }
              ]}>
                {/* Difficulty Filter */}
                <View style={styles.filterSection}>
                  <Text style={styles.filterLabel}>{t('filterDifficulty')}</Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filterChipsScroll}>
                    <View style={styles.filterChips}>
                      <Pressable
                        onPress={() => setDifficultyFilter('all')}
                        style={[
                          styles.filterChip,
                          difficultyFilter === 'all' && styles.filterChipActive,
                        ]}
                      >
                        <Text style={[
                          styles.filterChipText,
                          difficultyFilter === 'all' && styles.filterChipTextActive,
                        ]}>
                          {t('filterAll')}
                        </Text>
                      </Pressable>
                      <Pressable
                        onPress={() => setDifficultyFilter('beginner')}
                        style={[
                          styles.filterChip,
                          difficultyFilter === 'beginner' && [styles.filterChipActive, { backgroundColor: withAlpha(colors.success, 0.2), borderColor: colors.success }],
                        ]}
                      >
                        <FontAwesome name="star" size={10} color={difficultyFilter === 'beginner' ? colors.success : colors.textSecondary} style={{ marginRight: 4 }} />
                        <Text style={[
                          styles.filterChipText,
                          difficultyFilter === 'beginner' && [styles.filterChipTextActive, { color: colors.success }],
                        ]}>
                          {t('difficultyBeginner')}
                        </Text>
                      </Pressable>
                      <Pressable
                        onPress={() => setDifficultyFilter('intermediate')}
                        style={[
                          styles.filterChip,
                          difficultyFilter === 'intermediate' && [styles.filterChipActive, { backgroundColor: withAlpha(colors.warning, 0.2), borderColor: colors.warning }],
                        ]}
                      >
                        <FontAwesome name="bolt" size={10} color={difficultyFilter === 'intermediate' ? colors.warning : colors.textSecondary} style={{ marginRight: 4 }} />
                        <Text style={[
                          styles.filterChipText,
                          difficultyFilter === 'intermediate' && [styles.filterChipTextActive, { color: colors.warning }],
                        ]}>
                          {t('difficultyIntermediate')}
                        </Text>
                      </Pressable>
                      <Pressable
                        onPress={() => setDifficultyFilter('hard')}
                        style={[
                          styles.filterChip,
                          difficultyFilter === 'hard' && [styles.filterChipActive, { backgroundColor: withAlpha(colors.danger, 0.2), borderColor: colors.danger }],
                        ]}
                      >
                        <FontAwesome name="rocket" size={10} color={difficultyFilter === 'hard' ? colors.danger : colors.textSecondary} style={{ marginRight: 4 }} />
                        <Text style={[
                          styles.filterChipText,
                          difficultyFilter === 'hard' && [styles.filterChipTextActive, { color: colors.danger }],
                        ]}>
                          {t('difficultyHard')}
                        </Text>
                      </Pressable>
                    </View>
                  </ScrollView>
                </View>

                {/* Status Filter */}
                <View style={styles.filterSection}>
                  <Text style={styles.filterLabel}>{t('filterStatus')}</Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filterChipsScroll}>
                    <View style={styles.filterChips}>
                      <Pressable
                        onPress={() => setStatusFilter('all')}
                        style={[
                          styles.filterChip,
                          statusFilter === 'all' && styles.filterChipActive,
                        ]}
                      >
                        <Text style={[
                          styles.filterChipText,
                          statusFilter === 'all' && styles.filterChipTextActive,
                        ]}>
                          {t('filterAll')}
                        </Text>
                      </Pressable>
                      <Pressable
                        onPress={() => setStatusFilter('completed')}
                        style={[
                          styles.filterChip,
                          statusFilter === 'completed' && [styles.filterChipActive, { backgroundColor: withAlpha(colors.success, 0.2), borderColor: colors.success }],
                        ]}
                      >
                        <FontAwesome name="check-circle" size={10} color={statusFilter === 'completed' ? colors.success : colors.textSecondary} style={{ marginRight: 4 }} />
                        <Text style={[
                          styles.filterChipText,
                          statusFilter === 'completed' && [styles.filterChipTextActive, { color: colors.success }],
                        ]}>
                          {t('filterCompleted')}
                        </Text>
                      </Pressable>
                      <Pressable
                        onPress={() => setStatusFilter('in_progress')}
                        style={[
                          styles.filterChip,
                          statusFilter === 'in_progress' && [styles.filterChipActive, { backgroundColor: withAlpha(colors.accent, 0.2), borderColor: colors.accent }],
                        ]}
                      >
                        <FontAwesome name="spinner" size={10} color={statusFilter === 'in_progress' ? colors.accent : colors.textSecondary} style={{ marginRight: 4 }} />
                        <Text style={[
                          styles.filterChipText,
                          statusFilter === 'in_progress' && [styles.filterChipTextActive, { color: colors.accent }],
                        ]}>
                          {t('filterInProgress')}
                        </Text>
                      </Pressable>
                      <Pressable
                        onPress={() => setStatusFilter('not_started')}
                        style={[
                          styles.filterChip,
                          statusFilter === 'not_started' && styles.filterChipActive,
                        ]}
                      >
                        <FontAwesome name="circle-o" size={10} color={statusFilter === 'not_started' ? colors.accent : colors.textSecondary} style={{ marginRight: 4 }} />
                        <Text style={[
                          styles.filterChipText,
                          statusFilter === 'not_started' && styles.filterChipTextActive,
                        ]}>
                          {t('filterNotStarted')}
                        </Text>
                      </Pressable>
                    </View>
                  </ScrollView>
                </View>
              </Animated.View>
            </View>
          }
          ListEmptyComponent={
            <View style={styles.loadingRow}>
              {loadingQuests ? (
                <ActivityIndicator size="small" color={colors.accent} />
              ) : (
                <FontAwesome name="flag" size={16} color={colors.textSecondary} />
              )}
              <Text style={styles.loadingText} numberOfLines={2}>
                {loadingQuests ? t('questLabLoading') : t('questLabEmpty')}
              </Text>
            </View>
          }
          ItemSeparatorComponent={() => <View style={{ height: 12 }} />}
          SectionSeparatorComponent={() => <View style={{ height: 18 }} />}
          ListFooterComponent={
            loading ? (
              <View style={styles.loadingRow}>
                <ActivityIndicator size="small" color={colors.accent} />
                <Text style={styles.loadingText} numberOfLines={1}>
                  {t('questLabSyncing')}
                </Text>
              </View>
            ) : null
          }
        />
      </SafeAreaView>
    </LinearGradient>
  );
}

const createStyles = (colors: ThemeTokens, theme: ThemeName) => {
  const heroBackground = theme === 'dark' ? withAlpha(colors.surface, 0.65) : withAlpha(colors.surface, 0.96);
  const cardBackground = theme === 'dark' ? withAlpha(colors.card, 0.82) : withAlpha(colors.card, 0.98);
  const glowA = withAlpha(colors.accent, theme === 'dark' ? 0.18 : 0.12);
  const glowB = withAlpha(colors.accentSecondary, theme === 'dark' ? 0.14 : 0.12);
  const glowC = withAlpha(colors.danger, theme === 'dark' ? 0.12 : 0.1);
  const chipBg = withAlpha(colors.accent, theme === 'dark' ? 0.12 : 0.16);
  const chipBorder = withAlpha(colors.accent, 0.26);
  const shadowColor = withAlpha(colors.textPrimary, theme === 'dark' ? 0.35 : 0.14);
  const statusBg = theme === 'dark' ? withAlpha(colors.surface, 0.72) : withAlpha(colors.surface, 0.9);

  return StyleSheet.create({
    gradient: { flex: 1 },
    safeArea: { flex: 1, backgroundColor: 'transparent' },

    listContent: { paddingHorizontal: 16, paddingTop: 16 },
    
    // Section header styles
    sectionHeaderContainer: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      marginBottom: 12,
      marginTop: 8,
    },
    sectionIconWrap: {
      width: 28,
      height: 28,
      borderRadius: 14,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1,
    },
    sectionTitle: {
      fontSize: 15,
      fontWeight: '900',
      textTransform: 'uppercase',
      letterSpacing: 1,
    },
    sectionLine: {
      flex: 1,
      height: 1,
      marginLeft: 8,
    },
    sectionEmpty: { color: colors.textSecondary, fontSize: 13, paddingVertical: 4, paddingLeft: 38 },

    heroWrap: {
      marginBottom: 16,
      borderRadius: 22,
      padding: 16,
      backgroundColor: heroBackground,
      borderWidth: 1,
      borderColor: colors.border,
      overflow: 'hidden',
      gap: 12,
    },
    starfieldWrap: {
      position: 'absolute',
      left: -20,
      top: -10,
      right: -20,
      height: 170,
      opacity: 0.95,
    },
    heroGlowA: {
      position: 'absolute',
      width: 220,
      height: 220,
      borderRadius: 110,
      backgroundColor: glowA,
      top: -90,
      left: -70,
    },
    heroGlowB: {
      position: 'absolute',
      width: 200,
      height: 200,
      borderRadius: 100,
      backgroundColor: glowB,
      top: 30,
      right: -90,
    },
    heroGlowC: {
      position: 'absolute',
      width: 160,
      height: 160,
      borderRadius: 80,
      backgroundColor: glowC,
      bottom: -70,
      left: 60,
    },
    heroRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
    heroLeft: { flex: 1, minWidth: 0 },
    heroRight: { alignItems: 'flex-end', flexShrink: 0 },
    coinWrap: { transform: [{ scale: 0.9 }], maxWidth: 150 },

    heading: { fontSize: 24, color: colors.textPrimary, fontWeight: '900' },
    subheading: { color: colors.textSecondary, fontSize: 13.5, lineHeight: 18, marginTop: 6 },

    heroChips: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
    heroChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 7,
      paddingHorizontal: 10,
      paddingVertical: 7,
      borderRadius: 999,
      backgroundColor: chipBg,
      borderWidth: 1,
      borderColor: chipBorder,
    },
    heroChipText: { color: colors.accent, fontSize: 12, fontWeight: '800' },

    card: {
      backgroundColor: cardBackground,
      borderRadius: 18,
      padding: 16,
      borderWidth: 1,
      borderColor: colors.border,
      overflow: 'hidden',
      shadowColor,
      shadowOpacity: theme === 'dark' ? 0.22 : 0.1,
      shadowRadius: 18,
      shadowOffset: { width: 0, height: 10 },
    },
    cardInProgress: {
      borderColor: withAlpha(colors.accent, 0.4),
    },
    cardGlow: {
      position: 'absolute',
      width: 220,
      height: 220,
      borderRadius: 110,
      top: -120,
      right: -100,
    },
    cardGlowSecondary: {
      position: 'absolute',
      width: 180,
      height: 180,
      borderRadius: 90,
      bottom: -100,
      left: -80,
    },
    cardHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 10,
      marginBottom: 8,
    },
    cardTitleRow: {
      flex: 1,
      minWidth: 0,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    cardIcon: {
      opacity: 0.9,
    },
    title: { color: colors.textPrimary, fontSize: 17, fontWeight: '800', flex: 1 },
    badge: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 10 },
    badgeText: { color: colors.background, fontWeight: '800', fontSize: 11, textTransform: 'uppercase', letterSpacing: 0.5 },

    description: { color: colors.textSecondary, fontSize: 14, lineHeight: 20, marginBottom: 12 },

    footer: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
    statusRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 10,
      backgroundColor: statusBg,
      borderWidth: 1,
      borderColor: colors.border,
    },
    statusText: { color: colors.textSecondary, fontSize: 12, fontWeight: '700' },
    statusTextCompleted: { color: colors.success, fontWeight: '800' },
    statusTextInProgress: { color: colors.accent, fontWeight: '800' },

    rewards: { color: colors.accent, fontWeight: '900', fontSize: 13 },
    stepCountPill: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 10,
      backgroundColor: statusBg,
      borderWidth: 1,
      borderColor: colors.border,
    },
    stepCountText: { color: colors.accent, fontWeight: '800', fontSize: 12 },

    statusPillCompleted: {
      backgroundColor: withAlpha(colors.success, theme === 'dark' ? 0.14 : 0.18),
      borderColor: withAlpha(colors.success, 0.32),
    },
    statusPillInProgress: {
      backgroundColor: withAlpha(colors.accent, theme === 'dark' ? 0.12 : 0.16),
      borderColor: withAlpha(colors.accent, 0.28),
    },
    cardCompleted: { borderColor: withAlpha(colors.success, 0.35) },

    progressBarContainer: {
      height: 3,
      backgroundColor: withAlpha(colors.accent, 0.15),
      borderRadius: 2,
      marginTop: 12,
      overflow: 'hidden',
    },
    progressBarFill: {
      height: '100%',
      backgroundColor: colors.accent,
      borderRadius: 2,
    },

    loadingRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 12 },
    loadingText: { color: colors.textSecondary, fontSize: 13, flex: 1 },

    // Filter styles
    filterToggle: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingHorizontal: 14,
      paddingVertical: 10,
      borderRadius: 12,
      backgroundColor: theme === 'dark' ? withAlpha(colors.surface, 0.8) : withAlpha(colors.surface, 0.95),
      borderWidth: 1,
      borderColor: colors.border,
      marginTop: 12,
    },
    filterToggleText: {
      color: colors.textSecondary,
      fontSize: 13,
      fontWeight: '600',
      flex: 1,
    },
    filterBadge: {
      backgroundColor: colors.accent,
      borderRadius: 10,
      minWidth: 20,
      height: 20,
      alignItems: 'center',
      justifyContent: 'center',
      marginLeft: 4,
    },
    filterBadgeText: {
      color: colors.background,
      fontSize: 11,
      fontWeight: '800',
    },
    filterPanel: {
      marginTop: 10,
    },
    filterSection: {
      marginBottom: 12,
    },
    filterLabel: {
      color: colors.textSecondary,
      fontSize: 11,
      fontWeight: '700',
      textTransform: 'uppercase',
      letterSpacing: 0.5,
      marginBottom: 8,
    },
    filterChipsScroll: {
      marginHorizontal: -4,
    },
    filterChips: {
      flexDirection: 'row',
      gap: 8,
      paddingHorizontal: 4,
    },
    filterChip: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 20,
      backgroundColor: theme === 'dark' ? withAlpha(colors.surface, 0.6) : withAlpha(colors.surface, 0.8),
      borderWidth: 1,
      borderColor: colors.border,
    },
    filterChipActive: {
      backgroundColor: withAlpha(colors.accent, 0.15),
      borderColor: colors.accent,
    },
    filterChipText: {
      color: colors.textSecondary,
      fontSize: 12,
      fontWeight: '600',
    },
    filterChipTextActive: {
      color: colors.accent,
      fontWeight: '700',
    },
  });
};
