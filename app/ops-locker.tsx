import { FontAwesome, FontAwesome5 } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter, usePathname, useLocalSearchParams } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Animated,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import Starfield from '../src/components/Starfield';
import { fetchSecretOps, fetchSignalPuzzleById, fetchSignalPuzzles } from '../src/services/operationsService';
import { getUserPuzzleState, getUserSecretOpState } from '../src/services/userOperationsService';
import { fetchQuestById, getQuestProgress } from '../src/services/questService';
import { ThemeName, ThemeTokens } from '../src/theme/tokens';
import { useTheme } from '../src/theme/useTheme';
import { withAlpha } from '../src/theme/utils';
import { useAuth } from '../src/services/AuthContext';
import { SecretOp, SignalPuzzle, UserPuzzleState, QuestProgress } from '../src/types/models';

const resolveParam = (value?: string | string[]) => (Array.isArray(value) ? value[0] : value);
let lockerScrollOffset = 0;

export default function OpsLockerScreen() {
  const { user } = useAuth();
  const { colors, theme } = useTheme();
  const styles = useMemo(() => createStyles(colors, theme), [colors, theme]);
  const router = useRouter();
  const pathname = usePathname();
  const { from, returnTo } = useLocalSearchParams<{ from?: string | string[]; returnTo?: string | string[] }>();
  const backTarget = useMemo(
    () => resolveParam(returnTo) ?? resolveParam(from) ?? null,
    [from, returnTo],
  );
  const insets = useSafeAreaInsets();
  const orbitAnim = useRef(new Animated.Value(0)).current;
  const scrollRef = useRef<ScrollView>(null);
  const needsScrollRestoreRef = useRef(false);
  const isRestoringRef = useRef(false);
  const contentHeightRef = useRef(0);
  const containerHeightRef = useRef(0);

  const [loading, setLoading] = useState(false);
  const [unlockedOps, setUnlockedOps] = useState<{ op: SecretOp; unlockedAt?: Date | null; unlockedVia?: 'coins' | 'puzzle' }[]>([]);
  const [storedPuzzles, setStoredPuzzles] = useState<{ puzzle: SignalPuzzle; state: UserPuzzleState }[]>([]);
  const [opProgress, setOpProgress] = useState<Record<string, QuestProgress | null>>({});
  const [openingOpId, setOpeningOpId] = useState<string | null>(null);
  const [openingPuzzleId, setOpeningPuzzleId] = useState<string | null>(null);

  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(orbitAnim, { toValue: 1, duration: 2400, useNativeDriver: true }),
        Animated.timing(orbitAnim, { toValue: 0, duration: 2400, useNativeDriver: true }),
      ]),
    ).start();
  }, [orbitAnim]);

  const scrollToSavedPosition = useCallback(
    (animated: boolean) => {
      requestAnimationFrame(() => {
        scrollRef.current?.scrollTo({ y: lockerScrollOffset, animated });
      });
    },
    [],
  );

  const tryRestoreScroll = useCallback(() => {
    if (!needsScrollRestoreRef.current || lockerScrollOffset <= 0) return;
    const contentHeight = contentHeightRef.current;
    const containerHeight = containerHeightRef.current;
    const maxOffset = Math.max(0, contentHeight - containerHeight);
    const targetOffset = Math.min(lockerScrollOffset, maxOffset);
    if (contentHeight > 0 && containerHeight > 0 && maxOffset > 0 && targetOffset > 0) {
      isRestoringRef.current = true;
      requestAnimationFrame(() => {
        scrollRef.current?.scrollTo({ y: targetOffset, animated: true });
      });
      // allow the animated scroll to finish before re-enabling saves
      setTimeout(() => {
        isRestoringRef.current = false;
      }, 280);
      needsScrollRestoreRef.current = false;
    }
  }, [scrollToSavedPosition]);

  const haloScale = orbitAnim.interpolate({ inputRange: [0, 1], outputRange: [0.95, 1.05] });
  const haloOpacity = orbitAnim.interpolate({ inputRange: [0, 1], outputRange: [0.2, 0.5] });

  const loadOpsLocker = useCallback(async () => {
    if (!user?.uid) {
      setUnlockedOps([]);
      setStoredPuzzles([]);
      setOpProgress({});
      return;
    }
    setLoading(true);
    try {
      const [ops, puzzles] = await Promise.all([fetchSecretOps(), fetchSignalPuzzles()]);
      const unlocked = await Promise.all(
        ops.map(async (op) => {
          const state = await getUserSecretOpState(user.uid!, op.id);
          if (!state) return null;
          return { op, unlockedAt: state.unlockedAt, unlockedVia: state.unlockedVia };
        }),
      );
      const unlockedFiltered = unlocked.filter(Boolean) as { op: SecretOp; unlockedAt?: Date | null; unlockedVia?: 'coins' | 'puzzle' }[];
      const progressEntries = await Promise.all(
        unlockedFiltered.map(async ({ op }) => {
          const progress = await getQuestProgress(user.uid!, op.questId);
          return [op.id, progress] as const;
        }),
      );
      const progressMap = progressEntries.reduce<Record<string, QuestProgress | null>>((acc, [id, progress]) => {
        acc[id] = progress;
        return acc;
      }, {});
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
        unlockedFiltered,
      );
      setStoredPuzzles(puzzleEntries.filter(Boolean) as { puzzle: SignalPuzzle; state: UserPuzzleState }[]);
      setOpProgress(progressMap);
    } catch (error) {
      console.error('Failed to load ops locker', error);
    } finally {
      setLoading(false);
    }
  }, [user?.uid]);

  useFocusEffect(
    useCallback(() => {
      if (lockerScrollOffset > 0) {
        needsScrollRestoreRef.current = true;
        isRestoringRef.current = true;
      }
      void loadOpsLocker();
      return () => {
        // Persist last offset when leaving screen
        // lockerScrollOffset is updated via onScroll
      };
    }, [loadOpsLocker]),
  );

  useEffect(() => {
    tryRestoreScroll();
  }, [tryRestoreScroll, loading, unlockedOps.length, storedPuzzles.length]);

  const handleBack = useCallback(() => {
    if (backTarget) {
      router.replace(String(backTarget) as any);
      return;
    }
    if (router.canGoBack?.()) {
      router.back();
      return;
    }
    router.replace('/(tabs)/profile');
  }, [backTarget, router]);

  const handleOpenSecretOp = useCallback(
    async (op: SecretOp) => {
      if (openingOpId || openingPuzzleId) return;
      setOpeningOpId(op.id);
      try {
        const quest = await fetchQuestById(op.questId);
        if (!quest) {
          Alert.alert('Mission unavailable', 'This mission is not available yet. Try again later.');
          return;
        }
        router.push({
          pathname: '/quest/[questId]',
          params: {
            questId: op.questId,
            returnTo: '/ops-locker',
            from: backTarget ?? undefined,
          },
        });
      } catch (error) {
        console.error('Failed to open secret op quest', error);
        Alert.alert('Error', 'Could not open this mission. Please try again.');
      } finally {
        setOpeningOpId(null);
      }
    },
    [backTarget, openingOpId, openingPuzzleId, router],
  );

  const handleOpenPuzzle = useCallback(
    async (puzzleId: string) => {
      if (openingOpId || openingPuzzleId) return;
      setOpeningPuzzleId(puzzleId);
      try {
        const puzzle = await fetchSignalPuzzleById(puzzleId);
        if (!puzzle) {
          Alert.alert('Puzzle unavailable', 'This signal puzzle is not available yet. Try again later.');
          return;
        }
        router.push({
          pathname: '/operations/puzzle/[puzzleId]',
          params: {
            puzzleId,
            returnTo: '/ops-locker',
            from: backTarget ?? undefined,
          },
        });
      } catch (error) {
        console.error('Failed to open signal puzzle', error);
        Alert.alert('Error', 'Could not open this signal puzzle. Please try again.');
      } finally {
        setOpeningPuzzleId(null);
      }
    },
    [backTarget, openingOpId, openingPuzzleId, router],
  );

  return (
    <SafeAreaView style={[styles.safeArea, { paddingTop: insets.top }]}>
      <LinearGradient colors={['#050816', '#090f24', '#050b18']} style={StyleSheet.absoluteFill} />
      <Starfield />
      <View style={styles.headerRow}>
        <Pressable
          onPress={handleBack}
          hitSlop={8}
          style={({ pressed }) => [
            styles.headerBackButton,
            pressed && styles.headerBackButtonPressed,
          ]}
        >
          <FontAwesome name="chevron-left" size={16} color={colors.textPrimary} />
          <Text style={styles.headerBackText}>Back</Text>
        </Pressable>
        <View style={styles.headerText}>
          <Text style={styles.title}>Ops Locker</Text>
          <Text style={styles.subtitle}>All covert ops and signal puzzles you’ve stashed.</Text>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: (insets.bottom ?? 0) + 32 }]}
        showsVerticalScrollIndicator={false}
        ref={scrollRef}
        onScroll={(event) => {
          const y = event.nativeEvent.contentOffset.y;
          if (!isRestoringRef.current) {
            lockerScrollOffset = y;
          }
        }}
        scrollEventThrottle={16}
        onContentSizeChange={(_w, h) => {
          contentHeightRef.current = h;
          tryRestoreScroll();
        }}
        onLayout={(event) => {
          const { height } = event.nativeEvent.layout;
          if (height && Math.abs(containerHeightRef.current - height) > 1) {
            containerHeightRef.current = height;
          }
          tryRestoreScroll();
        }}
      >
        <View style={styles.chipRow}>
          <View style={styles.chip}>
            <FontAwesome5 name="user-secret" size={12} color={colors.accent} />
            <Text style={styles.chipText}>{unlockedOps.length} secret ops</Text>
          </View>
          <View style={[styles.chip, styles.chipAlt]}>
            <FontAwesome5 name="puzzle-piece" size={12} color={colors.info} />
            <Text style={[styles.chipText, styles.chipTextAlt]}>{storedPuzzles.length} signal puzzles</Text>
          </View>
        </View>

        <View style={styles.lockerCard}>
          <Animated.View
            pointerEvents="none"
            style={[
              styles.opsGlow,
              { opacity: haloOpacity, transform: [{ scale: haloScale }] },
            ]}
          />
          <Animated.View pointerEvents="none" style={styles.opsScanline} />
          <Text style={styles.sectionTitle}>Secret Ops</Text>
          {user && unlockedOps.length === 0 && !loading ? (
            <Text style={styles.emptyText}>Nothing stashed yet. Unlock an operation to see it filed here.</Text>
          ) : null}
          {unlockedOps.map(({ op, unlockedAt, unlockedVia }) => (
            <View key={op.id} style={styles.itemCard}>
              <View style={styles.itemHeader}>
                <Text style={styles.itemTitle}>{op.title}</Text>
                <Text style={styles.itemMeta}>
                  {unlockedAt ? unlockedAt.toLocaleDateString?.() ?? '' : ''}
                </Text>
              </View>
              <Text style={styles.itemSubtitle}>{op.description}</Text>
              <View style={styles.itemTags}>
                <View style={styles.tag}>
                  <FontAwesome5
                    name={unlockedVia === 'puzzle' ? 'puzzle-piece' : 'coins'}
                    size={11}
                    color={colors.accent}
                  />
                  <Text style={styles.tagText}>
                    {unlockedVia === 'puzzle' ? 'Unlocked via puzzle' : 'Unlocked with coins'}
                  </Text>
                </View>
              </View>
              <Pressable
                style={[styles.primaryButton, openingOpId === op.id && styles.buttonDisabled]}
                disabled={openingOpId === op.id}
                onPress={() => handleOpenSecretOp(op)}
              >
                <Text style={styles.primaryButtonText}>
                  {openingOpId === op.id
                    ? 'Opening...'
                    : opProgress[op.id] && !opProgress[op.id]?.completed
                      ? 'Continue'
                      : 'Start'}
                </Text>
              </Pressable>
            </View>
          ))}
        </View>

        <View style={styles.lockerCard}>
          <Text style={styles.sectionTitle}>Signal Puzzles</Text>
          {user && storedPuzzles.length === 0 && !loading ? (
            <Text style={styles.emptyText}>No signals tucked away. Buy an attempt to stash puzzles in the locker.</Text>
          ) : null}
          {storedPuzzles.map(({ puzzle, state }) => {
            const attemptCount = Math.max(0, state.attempts ?? 0);
            const session = state.sessionState;
            const hasProgress =
              Boolean(session?.messages?.length) ||
              Boolean(session?.currentStepIndex && session.currentStepIndex > 0) ||
              Boolean(session?.selectedOptionId) ||
              Boolean(session?.inputValue && session.inputValue.trim().length > 0) ||
              Boolean(session?.unlockedHints?.length) ||
              Boolean(session?.tokenFillState && Object.keys(session.tokenFillState).length > 0) ||
              Boolean(session?.failureCounts && Object.keys(session.failureCounts).length > 0);
            const isInProgress = hasProgress && !state.solved;
            const displayAttempts = state.solved || isInProgress ? attemptCount : 0;
            const statusLabel = state.solved ? 'Solved' : `Attempts: ${displayAttempts}`;
            const tagLabel = state.solved ? 'Solved' : isInProgress ? 'Puzzle in progress' : 'Ready to start';
            const actionLabel = state.solved ? 'Review' : isInProgress ? 'Resume' : 'Start';

            return (
            <View key={puzzle.id} style={styles.itemCard}>
              <View style={styles.itemHeader}>
                <Text style={styles.itemTitle}>{puzzle.title}</Text>
                <Text style={styles.itemMeta}>
                  {statusLabel}
                </Text>
              </View>
              <Text style={styles.itemSubtitle}>{puzzle.description}</Text>
              <View style={styles.itemTags}>
                <View style={[styles.tag, styles.tagAlt]}>
                  <FontAwesome5
                    name={state.solved ? 'check-circle' : 'puzzle-piece'}
                    size={11}
                    color={colors.info}
                  />
                  <Text style={[styles.tagText, { color: colors.info }]}>
                    {tagLabel}
                  </Text>
                </View>
              </View>
              <Pressable
                style={[styles.primaryButton, openingPuzzleId === puzzle.id && styles.buttonDisabled]}
                disabled={openingPuzzleId === puzzle.id}
                onPress={() => handleOpenPuzzle(puzzle.id)}
              >
                <Text style={styles.primaryButtonText}>
                  {openingPuzzleId === puzzle.id ? 'Opening...' : actionLabel}
                </Text>
              </Pressable>
            </View>
            );
          })}
        </View>

        {!user ? (
          <Text style={styles.emptyText}>
            Sign in to keep your Ops Locker synced across devices.
          </Text>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const createStyles = (colors: ThemeTokens, theme: ThemeName) => {
  const cardBg = withAlpha('#0b1220', theme === 'dark' ? 0.7 : 0.9);
  const border = withAlpha(colors.border, 0.6);
  return StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: '#050816',
    },
    headerRow: {
      paddingHorizontal: 16,
      paddingTop: 16,
      paddingBottom: 10,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
    headerText: {
      flex: 1,
    },
    headerBackButton: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: withAlpha(colors.cardMuted ?? '#0b1220', 0.6),
    },
    headerBackButtonPressed: {
      opacity: 0.8,
      transform: [{ scale: 0.98 }],
    },
    headerBackText: {
      color: colors.textPrimary,
      fontWeight: '700',
    },
    title: {
      color: '#f1f5f9',
      fontSize: 24,
      fontWeight: '800',
    },
    subtitle: {
      color: withAlpha('#e2e8f0', 0.7),
      fontSize: 14,
    },
    content: {
      paddingHorizontal: 16,
      gap: 16,
    },
    chipRow: {
      flexDirection: 'row',
      gap: 10,
      flexWrap: 'wrap',
    },
    chip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 12,
      backgroundColor: withAlpha(colors.accent, 0.12),
      borderWidth: 1,
      borderColor: withAlpha(colors.accent, 0.25),
    },
    chipAlt: {
      backgroundColor: withAlpha(colors.info, 0.12),
      borderColor: withAlpha(colors.info, 0.3),
    },
    chipText: {
      color: colors.accent,
      fontWeight: '800',
    },
    chipTextAlt: {
      color: colors.info,
    },
    lockerCard: {
      backgroundColor: cardBg,
      borderRadius: 20,
      padding: 16,
      borderWidth: 1,
      borderColor: border,
      gap: 12,
      overflow: 'hidden',
    },
    sectionTitle: {
      color: colors.textPrimary,
      fontSize: 17,
      fontWeight: '900',
    },
    emptyText: {
      color: colors.textSecondary,
      fontSize: 13,
      lineHeight: 18,
    },
    itemCard: {
      borderWidth: 1,
      borderColor: border,
      borderRadius: 14,
      padding: 12,
      gap: 8,
      backgroundColor: withAlpha(colors.card, 0.6),
    },
    itemHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    itemTitle: {
      color: colors.textPrimary,
      fontWeight: '800',
      fontSize: 15,
      flex: 1,
    },
    itemMeta: {
      color: colors.textSecondary,
      fontSize: 12,
      marginLeft: 8,
    },
    itemSubtitle: {
      color: colors.textSecondary,
      fontSize: 13,
      lineHeight: 18,
    },
    itemTags: {
      flexDirection: 'row',
      gap: 8,
      flexWrap: 'wrap',
    },
    tag: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 10,
      backgroundColor: withAlpha(colors.accent, 0.12),
      borderWidth: 1,
      borderColor: withAlpha(colors.accent, 0.3),
    },
    tagAlt: {
      backgroundColor: withAlpha(colors.info, 0.12),
      borderColor: withAlpha(colors.info, 0.3),
    },
    tagText: {
      color: colors.accent,
      fontWeight: '700',
      fontSize: 12,
    },
    primaryButton: {
      backgroundColor: colors.accent,
      paddingVertical: 10,
      borderRadius: 12,
      alignItems: 'center',
    },
    buttonDisabled: {
      opacity: 0.6,
    },
    primaryButtonText: {
      color: '#fff',
      fontWeight: '800',
    },
    opsGlow: {
      position: 'absolute',
      width: 280,
      height: 220,
      top: -60,
      left: -80,
      borderRadius: 200,
      backgroundColor: 'rgba(147,51,234,0.18)',
      opacity: 0.6,
    },
    opsScanline: {
      position: 'absolute',
      width: 220,
      height: '140%',
      top: -30,
      left: -20,
      opacity: 0.4,
      backgroundColor: withAlpha(colors.accent, 0.08),
      transform: [{ rotate: '-6deg' }],
    },
  });
};
