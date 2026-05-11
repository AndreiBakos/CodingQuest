import { FontAwesome } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    ActivityIndicator,
    Animated,
    Dimensions,
    LayoutAnimation,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import ByteAvatar from '@/src/components/ByteAvatar';
import CoinPill from '@/src/components/CoinPill';
import Starfield from '@/src/components/Starfield';
import WorldMapNode from '@/src/components/worlds/WorldMapNode';
import { STORY_CANON } from '@/src/config/storyCanon';
import { useCosmetics } from '@/src/contexts/CosmeticsContext';
import { useWorldContext } from '@/src/context/WorldContext';
import { useUserCoins } from '@/src/hooks/useUserCoins';
import { ResolvedWorld, resolveWorld } from '@/src/i18n/content';
import { useI18n } from '@/src/i18n/useI18n';
import { useAuth } from '@/src/services/AuthContext';
import { getWorlds } from '@/src/services/firestoreService';
import { fetchQuestsByWorldId, getQuestProgress } from '@/src/services/questService';
import {
    buildWorldAccessMap,
    getCurrentWorldId,
    WorldCompletion,
} from '@/src/services/worldAccess';
import {
    getDismissedWorldUnlocks,
    getPendingWorldUnlock,
    getUnlockState,
    markWorldUnlockCelebrated,
    markWorldUnlockDismissed,
    persistUnlockState,
    setPendingWorldUnlock,
} from '@/src/services/worldUnlocks';
import { ThemeName, ThemeTokens } from '@/src/theme/tokens';
import { useTheme } from '@/src/theme/useTheme';
import { withAlpha } from '@/src/theme/utils';
import { GuidedQuest, QuestProgress, World } from '@/src/types/models';

type Palette = { primary: string; rim: string; glow: string };

type QuestProgressSummary = Record<
  string,
  { percent: number; completed: boolean; completedSteps: number; totalSteps: number }
>;

function clamp(n: number, min: number, max: number) {
  return Math.max(min, Math.min(max, n));
}

/**
 * Subtle stardust burst (no "moving line"):
 * - quick nebula pulse + sparkles
 * Triggered by `triggerKey`
 */
function StardustBurst({
  triggerKey,
  width,
  height,
  palette,
}: {
  triggerKey: number;
  width: number;
  height: number;
  palette: Palette;
}) {
  const burst = useRef(new Animated.Value(0)).current;
  const [stars, setStars] = useState(
    () =>
      Array.from({ length: 7 }).map(() => ({
        x: Math.random() * (width - 40) + 20,
        y: Math.random() * (height - 60) + 20,
        r: Math.random() * 2.2 + 1.6,
        o: Math.random() * 0.35 + 0.55,
      })) as { x: number; y: number; r: number; o: number }[],
  );

  useEffect(() => {
    if (triggerKey <= 0) return;

    setStars(
      Array.from({ length: 7 }).map(() => ({
        x: Math.random() * (width - 40) + 20,
        y: Math.random() * (height - 70) + 18,
        r: Math.random() * 2.2 + 1.6,
        o: Math.random() * 0.35 + 0.55,
      })),
    );

    burst.setValue(0);
    Animated.sequence([
      Animated.timing(burst, { toValue: 1, duration: 320, useNativeDriver: true }),
      Animated.timing(burst, { toValue: 0, duration: 520, useNativeDriver: true }),
    ]).start();
  }, [triggerKey, width, height, burst]);

  const glowOpacity = burst.interpolate({ inputRange: [0, 1], outputRange: [0, 0.85] });
  const glowScale = burst.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1.12] });

  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFillObject, { opacity: glowOpacity }]}>
      <Animated.View
        style={[
          {
            position: 'absolute',
            left: -40,
            top: 10,
            width: 200,
            height: 200,
            borderRadius: 999,
            opacity: 0.9,
            backgroundColor: palette.glow,
            transform: [{ scale: glowScale }],
          },
        ]}
      />
      <Animated.View
        style={[
          {
            position: 'absolute',
            right: -60,
            bottom: -40,
            width: 220,
            height: 220,
            borderRadius: 999,
            opacity: 0.8,
            backgroundColor: `${palette.primary}22`,
            transform: [{ scale: glowScale }],
          },
        ]}
      />

      {stars.map((s, idx) => {
        const pop = burst.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1.25] });
        const fade = burst.interpolate({ inputRange: [0, 0.15, 1], outputRange: [0, s.o, 0] });

        const driftX = burst.interpolate({
          inputRange: [0, 1],
          outputRange: [0, (idx % 2 === 0 ? 1 : -1) * (6 + idx)],
        });

        const driftY = burst.interpolate({
          inputRange: [0, 1],
          outputRange: [0, (idx % 3 === 0 ? -1 : 1) * (5 + idx)],
        });

        return (
          <Animated.View
            key={`${idx}-${triggerKey}`}
            style={{
              position: 'absolute',
              backgroundColor: 'rgba(248,250,252,0.95)',
              shadowColor: '#fff',
              shadowOpacity: 0.25,
              shadowRadius: 8,
              shadowOffset: { width: 0, height: 0 },
              left: s.x,
              top: s.y,
              width: s.r * 2,
              height: s.r * 2,
              borderRadius: s.r,
              opacity: fade,
              transform: [{ translateX: driftX }, { translateY: driftY }, { scale: pop }],
            }}
          />
        );
      })}
    </Animated.View>
  );
}

export default function WorldsScreen() {
  const router = useRouter();
  const { selectedWorldId, setSelectedWorldId } = useWorldContext();
  const params = useLocalSearchParams<{ worldId?: string | string[] }>();

  const paramWorldId = useMemo(() => {
    if (!params?.worldId) return undefined;
    return Array.isArray(params.worldId) ? params.worldId[0] : params.worldId;
  }, [params?.worldId]);

  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const { colors, theme } = useTheme();
  const { t, translateContent } = useI18n();
  const { coins } = useUserCoins();
  const { equipped } = useCosmetics();

  const [worldsRaw, setWorldsRaw] = useState<World[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [questsByWorld, setQuestsByWorld] = useState<Record<string, GuidedQuest[]>>({});
  const [questProgress, setQuestProgress] = useState<QuestProgressSummary>({});
  const [worldCompletion, setWorldCompletion] = useState<Record<string, WorldCompletion>>({});
  const [worldAccess, setWorldAccess] = useState<Record<string, { unlocked: boolean; completed: boolean }>>({});
  const [celebratedUnlocks, setCelebratedUnlocks] = useState<Set<string>>(new Set());
  const [recordedUnlocked, setRecordedUnlocked] = useState<Set<string>>(new Set());
  const [dismissedUnlocks, setDismissedUnlocks] = useState<Set<string>>(new Set());
  const [pendingUnlockId, setPendingUnlockId] = useState<string | null>(null);

  const [unlockCelebration, setUnlockCelebration] = useState<{ worldId: string; title: string; chapterTitle?: string } | null>(null);
  const [highlightWorldId, setHighlightWorldId] = useState<string | null>(null);
  const [lockedMessage, setLockedMessage] = useState<string | null>(null);

  const [loadingQuestsFor, setLoadingQuestsFor] = useState<string | null>(null);
  const worlds = useMemo<ResolvedWorld[]>(
    () => worldsRaw.map((world) => resolveWorld(world, translateContent)),
    [translateContent, worldsRaw],
  );

  const pendingWorld = useMemo(
    () => (pendingUnlockId ? worlds.find((w) => w.id === pendingUnlockId) ?? null : null),
    [pendingUnlockId, worlds],
  );
  const allowLayoutAnim = useRef(false);
  const hasInteractedRef = useRef(false);
  useEffect(() => {
    allowLayoutAnim.current = true;
  }, []);

  const runLayoutAnimation = useCallback(
    (options?: { force?: boolean }) => {
      if (!allowLayoutAnim.current) return;
      if (!options?.force && !hasInteractedRef.current) return;
      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    },
    [],
  );

  const orderedWorlds = useMemo(
    () =>
      [...worlds].sort((a, b) => {
        const aOrder = a.order ?? 0;
        const bOrder = b.order ?? 0;
        if (aOrder === bOrder) return a.title.localeCompare(b.title);
        return aOrder - bOrder;
      }),
    [worlds],
  );
  const preferredWorldId = useMemo(() => {
    if (!orderedWorlds.length) return null;
    
    // Use the getCurrentWorldId function to find the current world
    const current = getCurrentWorldId(orderedWorlds, worldCompletion);
    if (current) return current;
    
    // If all worlds are complete, return the last unlocked world
    const lastUnlocked = [...orderedWorlds].reverse().find((world) => worldAccess[world.id]?.unlocked);
    if (lastUnlocked) return lastUnlocked.id;

    return orderedWorlds[0]?.id ?? null;
  }, [orderedWorlds, worldAccess, worldCompletion]);

  const topSpacing = (insets.top ?? 0) + 10;

  // Carousel
  const windowWidth = Dimensions.get('window').width;
  const planetCardWidth = Math.min(windowWidth * 0.76, 340);
  const planetSpacing = 28;
  const orbitSidePadding = Math.max((windowWidth - planetCardWidth) / 2 - planetSpacing / 3, 3);
  const snapInterval = planetCardWidth + planetSpacing;

  const scrollX = useRef(new Animated.Value(0)).current;
  const lastLiveIndexRef = useRef(0);
  const [activeWorldIndex, setActiveWorldIndex] = useState(0);
  const [heroWorldIndex, setHeroWorldIndex] = useState(0);
  const scrollRef = useRef<Animated.ScrollView | null>(null);
  const lockToastTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Burst trigger: every ~2–3 real swipes (index changes)
  const swipeCounterRef = useRef(0);
  const nextBurstAtRef = useRef<number>(2);
  const [burstKey, setBurstKey] = useState(0);
  const pendingScrollRef = useRef<number | null>(null);

  // Zoom animation
  const zoomAnim = useRef(new Animated.Value(0)).current;
  const lockToastAnim = useRef(new Animated.Value(0)).current;
  const unlockOverlayAnim = useRef(new Animated.Value(0)).current;
  const unlockPulseAnim = useRef(new Animated.Value(0)).current;
  const activePulseAnim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(zoomAnim, {
      toValue: selectedWorldId ? 1 : 0,
      duration: 260,
      useNativeDriver: true,
    }).start();
  }, [selectedWorldId, zoomAnim]);

  const scrollToWorldIndex = useCallback(
    (index: number, animated: boolean) => {
      const clampedIndex = clamp(index, 0, Math.max(0, worlds.length - 1));
      const x = clampedIndex * snapInterval;
      const node: any = scrollRef.current;
      if (node?.scrollTo) {
        node.scrollTo({ x, y: 0, animated });
      } else if (node?.getNode?.()?.scrollTo) {
        node.getNode().scrollTo({ x, y: 0, animated });
      } else {
        pendingScrollRef.current = x;
      }
    },
    [snapInterval, worlds.length],
  );

  const flushPendingScroll = useCallback(() => {
    const pending = pendingScrollRef.current;
    if (pending == null) return;
    const node: any = scrollRef.current;
    if (node?.scrollTo) {
      node.scrollTo({ x: pending, y: 0, animated: false });
      pendingScrollRef.current = null;
    } else if (node?.getNode?.()?.scrollTo) {
      node.getNode().scrollTo({ x: pending, y: 0, animated: false });
      pendingScrollRef.current = null;
    }
  }, []);

  const consoleThemeId = equipped?.consoleThemeId ?? null;

  const accentPalette = useMemo<Palette[]>(() => {
    const basePalette: Palette[] = [
      { primary: '#8B5CF6', rim: '#C084FC', glow: withAlpha('#8B5CF6', theme === 'dark' ? 0.32 : 0.24) },
      { primary: '#22D3EE', rim: '#67E8F9', glow: withAlpha('#22D3EE', theme === 'dark' ? 0.28 : 0.2) },
      { primary: '#FB7185', rim: '#F472B6', glow: withAlpha('#FB7185', theme === 'dark' ? 0.28 : 0.2) },
      { primary: '#38BDF8', rim: '#22D3EE', glow: withAlpha('#38BDF8', theme === 'dark' ? 0.26 : 0.18) },
    ];

    if (!consoleThemeId) {
      return basePalette;
    }

    const consolePalette: Palette[] = [
      { primary: colors.accent, rim: colors.accentSecondary, glow: withAlpha(colors.accent, theme === 'dark' ? 0.32 : 0.24) },
      { primary: colors.accentSecondary, rim: colors.accent, glow: withAlpha(colors.accentSecondary, theme === 'dark' ? 0.26 : 0.2) },
    ];

    const seen = new Set<string>();
    return [...consolePalette, ...basePalette].filter((entry) => {
      if (seen.has(entry.primary)) return false;
      seen.add(entry.primary);
      return true;
    });
  }, [colors.accent, colors.accentSecondary, consoleThemeId, theme]);

  useEffect(() => {
    const fetchWorlds = async () => {
      try {
        setLoading(true);
        setError(null);
        const data = await getWorlds();
        setWorldsRaw(data);
      } catch (err) {
        console.error('Failed to load worlds', err);
        setError(t('worldsLoadError'));
      } finally {
        setLoading(false);
      }
    };

    fetchWorlds();
  }, [t]);

  useEffect(() => {
    let isActive = true;

    const hydrateCelebrations = async () => {
      try {
        const [unlockState, dismissed, pending] = await Promise.all([
          getUnlockState(user?.uid),
          getDismissedWorldUnlocks(),
          getPendingWorldUnlock(),
        ]);
        if (isActive) {
          setCelebratedUnlocks(unlockState.shown);
          setRecordedUnlocked(unlockState.unlocked);
          setDismissedUnlocks(dismissed);
          setPendingUnlockId(pending);
        }
      } catch (err) {
        console.error('Failed to load unlock celebrations', err);
      }
    };

    hydrateCelebrations();
    return () => {
      isActive = false;
    };
  }, [user?.uid]);

  // Deep link open
  useEffect(() => {
    if (!paramWorldId) return;
    setSelectedWorldId(paramWorldId);
  }, [paramWorldId, setSelectedWorldId]);

  // Ensure scroll snaps back to the selected world when returning from a mission detail view
  useEffect(() => {
    if (!worlds.length) return;
    const targetId = selectedWorldId ?? paramWorldId;
    if (!targetId) return;
    const idx = worlds.findIndex((w) => w.id === targetId);
    if (idx >= 0) {
      setActiveWorldIndex(idx);
      setHeroWorldIndex(idx);
      scrollToWorldIndex(idx, false);
    }
  }, [paramWorldId, selectedWorldId, scrollToWorldIndex, worlds]);

  useEffect(() => {
    flushPendingScroll();
  }, [flushPendingScroll]);

  useEffect(() => {
    return () => {
      if (lockToastTimeoutRef.current) {
        clearTimeout(lockToastTimeoutRef.current);
        lockToastTimeoutRef.current = null;
      }
    };
  }, []);

  const getPreviousWorld = useCallback(
    (world: World | null | undefined) => {
      if (!world) return null;
      const ordered = [...worlds].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
      const idx = ordered.findIndex((w) => w.id === world.id);
      if (idx <= 0) return null;
      return ordered[idx - 1];
    },
    [worlds],
  );

  const showLockedToast = useCallback(
    (world: World) => {
      if (lockToastTimeoutRef.current) {
        clearTimeout(lockToastTimeoutRef.current);
        lockToastTimeoutRef.current = null;
      }

      const prevWorld = getPreviousWorld(world);
      const prevLabel = prevWorld?.chapterTitle ?? prevWorld?.title ?? 'the previous chapter';

      setLockedMessage(`Byte: Sector encrypted. Complete ${prevLabel} to unlock.`);
      lockToastAnim.setValue(0);
      Animated.timing(lockToastAnim, { toValue: 1, duration: 180, useNativeDriver: true }).start();

      lockToastTimeoutRef.current = setTimeout(() => {
        Animated.timing(lockToastAnim, { toValue: 0, duration: 180, useNativeDriver: true }).start(() => {
          setLockedMessage(null);
        });
      }, 2200);
    },
    [getPreviousWorld, lockToastAnim],
  );

  const dismissLockedToast = useCallback(() => {
    if (lockToastTimeoutRef.current) {
      clearTimeout(lockToastTimeoutRef.current);
      lockToastTimeoutRef.current = null;
    }
    Animated.timing(lockToastAnim, { toValue: 0, duration: 160, useNativeDriver: true }).start(() => {
      setLockedMessage(null);
    });
  }, [lockToastAnim]);

  useEffect(() => {
    if (!worlds.length) return;
    refreshAllWorldProgress();
  }, [refreshAllWorldProgress, worlds]);

  // When entering the Worlds tab, center on the first unlocked-but-incomplete world (or the furthest unlocked)
  useFocusEffect(
    useCallback(() => {
      if (!preferredWorldId) return;
      if (selectedWorldId || paramWorldId) return;
      const targetIndex = worlds.findIndex((w) => w.id === preferredWorldId);
      if (targetIndex < 0) return;
      lastLiveIndexRef.current = targetIndex;
      setActiveWorldIndex(targetIndex);
      setHeroWorldIndex(targetIndex);
      let frame: number | null = requestAnimationFrame(() => {
        scrollToWorldIndex(targetIndex, true);
      });
      return () => {
        if (frame !== null) cancelAnimationFrame(frame);
      };
    }, [paramWorldId, preferredWorldId, scrollToWorldIndex, selectedWorldId, worlds]),
  );

  useFocusEffect(
    useCallback(() => {
      return () => {
        hasInteractedRef.current = false;
      };
    }, []),
  );

  useFocusEffect(
    useCallback(() => {
      if (!worlds.length) return;
      refreshAllWorldProgress();
    }, [refreshAllWorldProgress, worlds.length]),
  );

  useEffect(() => {
    if (!Object.keys(worldAccess).length || !worlds.length) return;

    const ordered = [...worlds].sort((a, b) => {
      const aOrder = a.order ?? 0;
      const bOrder = b.order ?? 0;
      if (aOrder === bOrder) return a.title.localeCompare(b.title);
      return aOrder - bOrder;
    });

    const unlockedNow = new Set<string>();
    ordered.forEach((world, idx) => {
      const access = worldAccess[world.id];
      if (access?.unlocked || idx === 0 || world.order === 1) {
        unlockedNow.add(world.id);
      }
    });

    const seen = celebratedUnlocks;
    const knownUnlocked = recordedUnlocked;
    const isBootstrap = knownUnlocked.size === 0 && seen.size === 0;

    if (isBootstrap) {
      const baselineUnlocked = new Set(unlockedNow);
      const baselineShown = new Set(unlockedNow);
      setRecordedUnlocked(baselineUnlocked);
      setCelebratedUnlocks(baselineShown);
      void persistUnlockState(baselineUnlocked, baselineShown, user?.uid);
      return;
    }

    const newlyUnlockedIds = [...unlockedNow].filter((id) => !knownUnlocked.has(id));
    const mergedUnlocked = new Set([...knownUnlocked, ...unlockedNow]);
    if (mergedUnlocked.size !== knownUnlocked.size) {
      setRecordedUnlocked(mergedUnlocked);
      void persistUnlockState(mergedUnlocked, seen, user?.uid);
    }

    const candidateWorld = ordered.find(
      (world, idx) =>
        idx > 0 &&
        world.order !== 1 &&
        newlyUnlockedIds.includes(world.id) &&
        !dismissedUnlocks.has(world.id) &&
        !seen.has(world.id) &&
        (worldAccess[ordered[idx - 1].id]?.completed ?? false),
    );

    if (!candidateWorld) return;

    // Persist pending so it survives reseeds/reopens and show immediately
    void setPendingWorldUnlock(candidateWorld.id);
    setPendingUnlockId(candidateWorld.id);
    setHighlightWorldId(candidateWorld.id);
  }, [celebratedUnlocks, dismissedUnlocks, recordedUnlocked, user?.uid, worldAccess, worlds]);

  useEffect(() => {
    if (!pendingUnlockId) {
      setUnlockCelebration(null);
      return;
    }

    const world = worlds.find((w) => w.id === pendingUnlockId);
    setHighlightWorldId(pendingUnlockId);
    if (world) {
      setUnlockCelebration({
        worldId: world.id,
        title: world.title,
        chapterTitle: world.chapterTitle ?? world.title,
      });
    }
  }, [pendingUnlockId, worlds]);

  useEffect(() => {
    if (!pendingUnlockId) return;
    unlockOverlayAnim.setValue(0);
    Animated.timing(unlockOverlayAnim, { toValue: 1, duration: 160, useNativeDriver: true }).start();
  }, [pendingUnlockId, unlockOverlayAnim]);

  useEffect(() => {
    if (!highlightWorldId) return;
    unlockPulseAnim.setValue(0);
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(unlockPulseAnim, { toValue: 1, duration: 520, useNativeDriver: true }),
        Animated.timing(unlockPulseAnim, { toValue: 0, duration: 520, useNativeDriver: true }),
      ]),
      { iterations: 3 },
    );
    loop.start();
    return () => {
      loop.stop();
    };
  }, [highlightWorldId, unlockPulseAnim]);

  const resolveUnlockCelebration = useCallback(
    (action: 'enter' | 'later' = 'later') => {
      Animated.timing(unlockOverlayAnim, { toValue: 0, duration: 180, useNativeDriver: true }).start(() => {
        setHighlightWorldId(null);
      });
      const pendingId = pendingUnlockId;
      if (!pendingId) return;

      const nextCelebrated = new Set(celebratedUnlocks);
      const nextUnlocked = new Set(recordedUnlocked);
      nextCelebrated.add(pendingId);
      nextUnlocked.add(pendingId);

      setCelebratedUnlocks(nextCelebrated);
      setRecordedUnlocked(nextUnlocked);
      void persistUnlockState(nextUnlocked, nextCelebrated, user?.uid);
      void markWorldUnlockCelebrated(pendingId, user?.uid);
      void markWorldUnlockDismissed(pendingId);
      void setPendingWorldUnlock(null);
      setPendingUnlockId(null);
      setUnlockCelebration(null);

      if (action === 'enter') {
        const idx = worlds.findIndex((w) => w.id === pendingId);
        if (idx >= 0) {
          void handleWorldPress(worlds[idx], idx);
        }
      }
    },
    [celebratedUnlocks, handleWorldPress, pendingUnlockId, recordedUnlocked, unlockOverlayAnim, user?.uid, worlds],
  );

  const computeQuestProgress = useCallback(
    async (worldId: string, quests: GuidedQuest[]): Promise<WorldCompletion> => {
      if (!quests?.length) {
        return {
          completedLessons: 0,
          totalLessons: 0,
          solvedExercises: 0,
          totalExercises: 0,
          isComplete: false,
          percent: 0,
        };
      }

      const entries = await Promise.all(
        quests.map(async (quest) => {
          try {
            const totalSteps = quest.steps?.length ?? 0;

            if (!user) {
              return [
                quest.id,
                { percent: 0, completed: false, completedSteps: 0, totalSteps },
              ] as const;
            }

            const progress: QuestProgress | null = await getQuestProgress(user.uid, quest.id);
            const completedSteps = progress?.completed
              ? totalSteps
              : Math.min(progress?.completedStepIds?.length ?? 0, totalSteps);
            const percent = progress?.completed
              ? 100
              : totalSteps > 0
                ? Math.round((completedSteps / totalSteps) * 100)
                : 0;

            return [
              quest.id,
              {
                percent,
                completed: progress?.completed ?? false,
                completedSteps,
                totalSteps,
              },
            ] as const;
          } catch (err) {
            console.error('Failed to load quest progress', quest.id, err);
            const totalSteps = quest.steps?.length ?? 0;
            return [
              quest.id,
              { percent: 0, completed: false, completedSteps: 0, totalSteps },
            ] as const;
          }
        }),
      );

      const map = Object.fromEntries(entries);
      setQuestProgress((prev) => ({ ...prev, ...map }));

      const totals = Object.values(map).reduce(
        (acc, item) => {
          acc.completedSteps += item.completedSteps;
          acc.totalSteps += item.totalSteps;
          acc.completedMissions += item.completed ? 1 : 0;
          acc.totalMissions += 1;
          return acc;
        },
        { completedSteps: 0, totalSteps: 0, completedMissions: 0, totalMissions: 0 },
      );

      const percent =
        totals.totalSteps > 0
          ? Math.round((totals.completedSteps / totals.totalSteps) * 100)
          : totals.totalMissions > 0
            ? Math.round((totals.completedMissions / totals.totalMissions) * 100)
            : 0;

      return {
        completedLessons: totals.completedMissions,
        totalLessons: totals.totalMissions,
        solvedExercises: totals.completedSteps,
        totalExercises: totals.totalSteps,
        isComplete:
          totals.totalMissions > 0 ? totals.completedMissions >= totals.totalMissions : false,
        percent,
      };
    },
    [user],
  );

  const loadQuestsForWorld = useCallback(
    async (worldId: string, options?: { silent?: boolean }) => {
      const silent = options?.silent;
      const emptyCompletion: WorldCompletion = {
        completedLessons: 0,
        totalLessons: 0,
        solvedExercises: 0,
        totalExercises: 0,
        isComplete: false,
        percent: 0,
      };

      try {
        if (!silent) setLoadingQuestsFor(worldId);

        const cached = questsByWorld[worldId];
        const questList = cached ?? (await fetchQuestsByWorldId(worldId));
        if (!cached) {
          setQuestsByWorld((prev) => ({ ...prev, [worldId]: questList }));
        }

        const completion = await computeQuestProgress(worldId, questList);
        setWorldCompletion((prev) => ({ ...prev, [worldId]: completion }));
        return completion;
      } catch (err) {
        console.error('Failed to load quests for world', worldId, err);
        setError('Unable to load missions right now. Please try again.');
        setWorldCompletion((prev) => ({ ...prev, [worldId]: emptyCompletion }));
        return emptyCompletion;
      } finally {
        if (!silent) setLoadingQuestsFor(null);
      }
    },
    [computeQuestProgress, questsByWorld],
  );

  const refreshAllWorldProgress = useCallback(async () => {
    if (!worlds.length) return;
    try {
      await Promise.all(worlds.map((w) => loadQuestsForWorld(w.id, { silent: true })));
    } catch (err) {
      console.error('Failed to refresh world progress', err);
    }
  }, [loadQuestsForWorld, worlds]);

  useEffect(() => {
    if (!worlds.length) return;
    const accessMap = buildWorldAccessMap(worlds, worldCompletion);
    setWorldAccess(accessMap);
  }, [worldCompletion, worlds]);

  /**
   * ✅ IMPORTANT FIX:
   * Update activeWorldIndex continuously while swiping (no delay until momentum end)
   */
  useEffect(() => {
    const id = scrollX.addListener(({ value }) => {
      if (!worlds.length) return;
      const raw = Math.round(value / snapInterval);
      const idx = clamp(raw, 0, Math.max(0, worlds.length - 1));
      if (idx !== lastLiveIndexRef.current) {
        lastLiveIndexRef.current = idx;
        setActiveWorldIndex(idx);
      }
    });

    return () => {
      scrollX.removeListener(id);
    };
  }, [scrollX, snapInterval, worlds.length]);

  useEffect(() => {
    activePulseAnim.setValue(0);
    Animated.sequence([
      Animated.timing(activePulseAnim, { toValue: 1, duration: 520, useNativeDriver: true }),
      Animated.timing(activePulseAnim, { toValue: 0, duration: 620, useNativeDriver: true }),
    ]).start();
  }, [activeWorldIndex, activePulseAnim]);

  useEffect(() => {
    if (!worlds.length) return;
    setHeroWorldIndex((prev) => clamp(prev, 0, Math.max(0, worlds.length - 1)));
  }, [worlds.length]);

  useEffect(() => {
    runLayoutAnimation();
  }, [heroWorldIndex, runLayoutAnimation]);

  useEffect(() => {
    runLayoutAnimation();
  }, [activeWorldIndex, runLayoutAnimation]);

  // Auto-open selected world and load its quests silently
  useEffect(() => {
    if (!selectedWorldId || !worlds.length) return;
    
    const idx = Math.max(0, worlds.findIndex((w) => w.id === selectedWorldId));
    runLayoutAnimation();
    lastLiveIndexRef.current = idx;
    setActiveWorldIndex(idx);
    setHeroWorldIndex(idx);
    scrollToWorldIndex(idx, false);
    
    // Load quests silently (will use cache if available)
    loadQuestsForWorld(selectedWorldId, { silent: true }).catch((err) => {
      console.error('Failed to load quests', err);
    });
  }, [selectedWorldId, worlds, runLayoutAnimation, scrollToWorldIndex, loadQuestsForWorld]);

  const handleWorldPress = useCallback(
    async (world: World, index: number) => {
      const access = worldAccess[world.id];
      const unlocked = access?.unlocked ?? index === 0;
      if (!unlocked) {
        showLockedToast(world);
        return;
      }

      hasInteractedRef.current = true;
      runLayoutAnimation({ force: true });
      lastLiveIndexRef.current = index;
      setActiveWorldIndex(index);
      setHeroWorldIndex(index);
      setSelectedWorldId(world.id);
      await loadQuestsForWorld(world.id);
    },
    [worldAccess, showLockedToast, runLayoutAnimation, loadQuestsForWorld, setSelectedWorldId],
  );

  const handleBackToMap = () => {
    hasInteractedRef.current = true;
    runLayoutAnimation({ force: true });
    setSelectedWorldId(null);
  };

  const renderUnlockBanner = () => {
    if (!pendingWorld || unlockCelebration) return null;
    const teaser = pendingWorld.byteLine ?? 'Signal decrypted. Set a course for the new sector.';
    return (
      <Animated.View
        style={[
          themedStyles.unlockBanner,
          {
            paddingTop: 0,
            opacity: unlockOverlayAnim,
          },
        ]}
      >
        <View style={themedStyles.unlockBannerCard}>
          <View style={themedStyles.unlockBannerRow}>
            <ByteAvatar mood="success" size="md" floating={false} />
            <View style={themedStyles.unlockBannerTextWrap}>
              <Text style={themedStyles.unlockBannerTitle}>You unlocked access to a new world</Text>
              <Text style={themedStyles.unlockBannerBody} numberOfLines={2}>
                {pendingWorld.chapterTitle ?? pendingWorld.title}
              </Text>
              <Text style={themedStyles.unlockBannerLine} numberOfLines={1}>
                Byte: {teaser}
              </Text>
            </View>
          </View>
          <Pressable
            accessibilityRole="button"
            onPress={() => resolveUnlockCelebration('later')}
            style={({ pressed }) => [
              themedStyles.unlockBannerButton,
              pressed && { opacity: 0.9, transform: [{ translateY: 1 }] },
            ]}
          >
            <Text style={themedStyles.unlockBannerButtonText}>OK</Text>
          </Pressable>
        </View>
      </Animated.View>
    );
  };

  const selectedWorld = useMemo(
    () => worlds.find((w) => w.id === selectedWorldId) ?? null,
    [selectedWorldId, worlds],
  );

  const previewWorld = worlds[heroWorldIndex] ?? worlds[0];
  const previewPalette = accentPalette[heroWorldIndex % accentPalette.length];

  const renderGalaxyHero = (world: World | undefined) => {
    const palette = accentPalette[activeWorldIndex % accentPalette.length];
    const stats = world ? worldCompletion[world.id] : undefined;
    const access = world ? worldAccess[world.id] : undefined;
    const fallbackUnlocked = world
      ? (world.order ?? activeWorldIndex + 1) <= 1 || activeWorldIndex === 0
      : true;
    const unlocked = world ? access?.unlocked ?? fallbackUnlocked : true;
    const locked = world ? !unlocked : false;
    const completed = access?.completed ?? false;
    const previousWorld = world ? getPreviousWorld(world) : null;

    const percent = Math.round(stats?.percent ?? 0);
    const solved = stats?.solvedExercises ?? 0;
    const total = stats?.totalExercises ?? 0;
    const totalMissions = stats?.totalLessons ?? (world ? questsByWorld[world.id]?.length ?? 0 : 0);
    const chapterTitle = world?.chapterTitle;
    const missionLine =
      world?.missionBrief ??
      world?.storyIntro ??
      world?.description ??
      'Explore worlds full of missions and challenges.';

    return (
      <View style={themedStyles.heroWrap}>
        <View style={themedStyles.heroGlowA} />
        <View style={themedStyles.heroGlowB} />
        <View style={themedStyles.heroGlowC} />

          <View style={themedStyles.heroTopRow}>
            <View style={themedStyles.heroLeft}>
              <Text style={themedStyles.heroBrand} numberOfLines={1}>
                {`${STORY_CANON.universeName} Map`}
              </Text>
              <Text style={themedStyles.heroTagline} numberOfLines={1}>
                Swipe planets. Tap to enter orbit. Progress syncs automatically.
              </Text>
            </View>

            <View style={themedStyles.heroRight}>
              <View style={themedStyles.miniPill}>
                <FontAwesome name="compass" size={14} color={theme === 'dark' ? '#E5E7EB' : colors.textSecondary} />
                <Text style={themedStyles.miniPillText} numberOfLines={1}>Navigator</Text>
              </View>

              {/* keep pill compact; avoid overflow */}
              <View style={themedStyles.coinPillWrap}>
                <CoinPill coins={coins} />
              </View>
            </View>
          </View>

        {renderUnlockBanner()}

        <LinearGradient
          colors={theme === 'dark' 
            ? [`${palette.primary}E6`, 'rgba(34,211,238,0.34)', 'rgba(11,16,33,0.92)']
            : [`${palette.primary}40`, 'rgba(34,211,238,0.15)', 'rgba(255,255,255,0.95)']
          }
          start={{ x: 0.08, y: 0.1 }}
          end={{ x: 0.92, y: 0.95 }}
          style={themedStyles.heroCard}
        >
          <View style={themedStyles.heroCardContent}>
            <View style={themedStyles.heroHeaderRow}>
              <View style={themedStyles.heroBadge}>
                <FontAwesome name="rocket" size={14} color={theme === 'dark' ? '#E0F2FE' : colors.textSecondary} />
                <Text style={themedStyles.heroBadgeText} numberOfLines={1}>Current destination</Text>
              </View>

              {/* compact meta on the right */}
              <View style={themedStyles.heroMetaRight}>
                <Text style={themedStyles.heroMetaSmall} numberOfLines={1}>
                  {solved}/{total}
                </Text>
                {completed ? (
                  <View style={themedStyles.heroMetaPill}>
                    <FontAwesome name="check" size={12} color="#34D399" />
                    <Text style={themedStyles.heroMetaPillText}>World clear</Text>
                  </View>
                ) : null}
              </View>
            </View>

            {chapterTitle ? (
              <Text style={themedStyles.heroChapter} numberOfLines={1}>
                {chapterTitle}
              </Text>
            ) : null}

            <Text style={themedStyles.heroTitle} numberOfLines={1}>
              {world?.title ?? 'Select a planet'}
            </Text>

            <Text style={themedStyles.heroSubtitle} numberOfLines={2}>
              {missionLine}
            </Text>

            <View style={themedStyles.heroProgressWrap}>
              <View style={themedStyles.heroProgressMeta}>
                <Text style={themedStyles.heroProgressLabel}>World progress</Text>
                <Text style={themedStyles.heroProgressValue}>{percent}%</Text>
              </View>
              <View style={themedStyles.heroProgressTrack}>
                <View
                  style={[
                    themedStyles.heroProgressFill,
                    { width: `${percent}%`, backgroundColor: palette.primary },
                  ]}
                />
              </View>
            </View>

            <View style={themedStyles.heroActionsRow}>
              <Pressable
                accessibilityRole="button"
                onPress={() => (world ? handleWorldPress(world, activeWorldIndex) : undefined)}
                style={({ pressed }) => [
                  themedStyles.heroPrimaryAction,
                  locked && themedStyles.heroPrimaryActionLocked,
                  pressed && !locked && { opacity: 0.92, transform: [{ scale: 0.99 }] },
                ]}
              >
                <LinearGradient
                  colors={theme === 'dark' 
                    ? [
                      locked ? 'rgba(148,163,184,0.36)' : `${palette.primary}C4`,
                      locked ? 'rgba(148,163,184,0.24)' : `${palette.primary}62`,
                      'rgba(11,16,33,0.12)',
                    ]
                    : [
                      locked ? 'rgba(148,163,184,0.5)' : `${palette.primary}E6`,
                      locked ? 'rgba(148,163,184,0.3)' : `${palette.primary}80`,
                      'rgba(255,255,255,0.4)',
                    ]
                  }
                  start={{ x: 0.05, y: 0.2 }}
                  end={{ x: 0.95, y: 0.8 }}
                  style={[themedStyles.heroPrimaryGradient, { borderColor: `${palette.rim}55` }]}
                >
                  <View style={[themedStyles.heroPrimaryInnerGlow, { backgroundColor: palette.glow }]} />
                  <Text style={[themedStyles.heroPrimaryText, {fontSize: locked ? 12 : 10}]} numberOfLines={1}>
                    {locked ? 'Locked' : 'Enter orbit'}
                  </Text>
                </LinearGradient>
              </Pressable>

              <View style={themedStyles.heroPillsRow}>
                <View style={themedStyles.heroPill}>
                  <FontAwesome name="book" size={12} color={theme === 'dark' ? '#E0F2FE' : colors.textSecondary} />
                  <Text style={themedStyles.heroPillText} numberOfLines={1}>Missions {totalMissions || 0}</Text>
                </View>
                <View style={themedStyles.heroPill}>
                  <FontAwesome name="check" size={12} color={theme === 'dark' ? '#E0F2FE' : colors.textSecondary} />
                  <Text style={themedStyles.heroPillText} numberOfLines={1}>Steps {solved}/{total}</Text>
                </View>
              </View>
            </View>

            {!unlocked && previousWorld && !world?.comingSoon ? (
              <View style={themedStyles.lockNotice}>
                <FontAwesome name="lock" size={14} color="#FACC15" />
                <View style={{ flex: 1 }}>
                  <Text style={themedStyles.lockNoticeTitle}>Sector encrypted</Text>
                  <Text style={themedStyles.lockNoticeText} numberOfLines={2}>
                    Byte: Complete {previousWorld.chapterTitle ?? previousWorld.title ?? 'the previous chapter'} to unlock this sector.
                  </Text>
                </View>
              </View>
            ) : null}


            {error ? <Text style={themedStyles.errorText} numberOfLines={2}>{error}</Text> : null}
          </View>
        </LinearGradient>
      </View>
    );
  };

  const themedStyles = useMemo(() => createStyles(colors, theme), [colors, theme]);

  if (loading) {
    return (
      <LinearGradient colors={colors.gradient as [string, string, ...string[]]} style={themedStyles.gradient}>
        <SafeAreaView style={themedStyles.safeArea}>
          <View style={themedStyles.loadingContainer}>
            <ActivityIndicator size="large" color={colors.accent} />
            <Text style={themedStyles.loadingText}>Loading worlds…</Text>
          </View>
        </SafeAreaView>
      </LinearGradient>
    );
  }

  const renderWorldMap = () => {
    return (
      <ScrollView
        contentContainerStyle={[
          themedStyles.mapContent,
          { paddingTop: topSpacing, paddingBottom: (insets.bottom ?? 0) + 40 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {renderGalaxyHero(previewWorld)}

        <View style={themedStyles.starryContainer}>
          <View style={themedStyles.starfieldLayer} />
          <View style={themedStyles.glowOne} />
          <View style={themedStyles.glowTwo} />
          <View style={themedStyles.glowThree} />

          <Animated.View
            pointerEvents="none"
            style={[
              StyleSheet.absoluteFillObject,
              {
                transform: [
                  {
                    translateX: scrollX.interpolate({
                      inputRange: [0, snapInterval * Math.max(1, worlds.length)],
                      outputRange: [0, -40],
                      extrapolate: 'clamp',
                    }),
                  },
                ],
              },
            ]}
          >
            <Starfield width={windowWidth + 80} height={300} />
          </Animated.View>

          <View pointerEvents="none" style={themedStyles.orbitRailBackdrop} />

          <StardustBurst triggerKey={burstKey} width={windowWidth} height={300} palette={previewPalette} />

          <Animated.ScrollView
            horizontal
            snapToInterval={snapInterval}
            snapToAlignment="center"
            decelerationRate="fast"
            showsHorizontalScrollIndicator={false}
            ref={scrollRef}
            contentContainerStyle={{
              paddingHorizontal: orbitSidePadding,
              paddingVertical: 22,
            }}
            onLayout={flushPendingScroll}
            onContentSizeChange={flushPendingScroll}
            onScrollBeginDrag={() => {
              hasInteractedRef.current = true;
            }}
            scrollEventThrottle={16}
            onScroll={Animated.event([{ nativeEvent: { contentOffset: { x: scrollX } } }], {
              useNativeDriver: true,
            })}
            onMomentumScrollEnd={(event) => {
              runLayoutAnimation();
              // still use momentum end for the burst cadence
              const raw = Math.round(event.nativeEvent.contentOffset.x / snapInterval);
              const index = clamp(raw, 0, Math.max(0, worlds.length - 1));

              lastLiveIndexRef.current = index;
              setActiveWorldIndex(index);
              setHeroWorldIndex(index);

              // burst every 2–3 swipes
              swipeCounterRef.current += 1;
              if (swipeCounterRef.current >= nextBurstAtRef.current) {
                setBurstKey((k) => k + 1);
                swipeCounterRef.current = 0;
                nextBurstAtRef.current = Math.random() < 0.5 ? 2 : 3;
              }
            }}
          >
            <View
              pointerEvents="none"
              style={[
                themedStyles.orbitPath,
                {
                  width: Math.max(snapInterval * Math.max(1, worlds.length), windowWidth + 80),
                  left: orbitSidePadding - planetSpacing / 2,
                },
              ]}
            />

            {worlds.map((world, index) => {
              const palette = accentPalette[index % accentPalette.length];
              const p =
                worldCompletion[world.id] ??
                {
                  percent: 0,
                  solvedExercises: 0,
                  totalExercises: 0,
                  completedLessons: 0,
                  totalLessons: questsByWorld[world.id]?.length ?? 0,
                  isComplete: false,
                };
              const missionLine =
                world.missionBrief ??
                world.storyIntro ??
                world.description ??
                'A pocket of challenges waiting to be explored.';
              const chapterLabel = world.chapterTitle;
              const access = worldAccess[world.id];
              const fallbackUnlocked = (world.order ?? index + 1) <= 1 || index === 0;
              const unlocked = access?.unlocked ?? fallbackUnlocked;
              const locked = !unlocked;
              const completedWorld = access?.completed ?? false;
              const lockLabel = world.comingSoon ? 'Coming Soon' : 'Locked';
              const highlightActive = highlightWorldId === world.id;
              const isCurrent = preferredWorldId === world.id; // Use the preferred world ID which is the current world
              const solvedExercises = p.solvedExercises ?? 0;
              const totalExercises = p.totalExercises ?? 0;
              const missionsTotal = p.totalLessons ?? questsByWorld[world.id]?.length ?? 0;
              const missionsComplete = p.completedLessons ?? 0;

              const inputRange = [
                (index - 1) * snapInterval,
                index * snapInterval,
                (index + 1) * snapInterval,
              ];

              const focusScale = scrollX.interpolate({
                inputRange,
                outputRange: [0.92, 1.08, 0.92],
                extrapolate: 'clamp',
              });

              const cardOpacity = scrollX.interpolate({
                inputRange,
                outputRange: [0.9, 1, 0.9],
                extrapolate: 'clamp',
              });

              const translateY = scrollX.interpolate({
                inputRange,
                outputRange: [18, 0, 18],
                extrapolate: 'clamp',
              });
              const highlightScale = highlightActive
                ? unlockPulseAnim.interpolate({ inputRange: [0, 1], outputRange: [1, 1.035] })
                : null;
              const orbitScale = highlightScale ? Animated.multiply(focusScale, highlightScale) : focusScale;
              const orbitOffset = ((index % 3) - 1) * 10;
              const planetBaseSize = locked ? 98 : 112;
              const haloSize = planetBaseSize + 34;
              const rimSize = planetBaseSize + 14;
              const pulseScale = isCurrent
                ? activePulseAnim.interpolate({ inputRange: [0, 1], outputRange: [1, 1.06] })
                : 1;
              const glowOpacity = locked ? 0.35 : isCurrent ? 0.92 : 0.78;
              const progressWidth = `${Math.min(100, Math.round(p.percent ?? 0))}%`;

              return (
                <Animated.View
                  key={world.id}
                  style={[
                    themedStyles.planetCardWrap,
                    {
                      width: planetCardWidth,
                      marginHorizontal: planetSpacing / 2,
                      opacity: cardOpacity,
                      transform: [{ translateY }, { translateY: orbitOffset }],
                    },
                  ]}
                >
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => handleWorldPress(world, index)}
                    style={({ pressed }) => [
                      themedStyles.planetCard,
                      { borderColor: `${palette.rim}AA` },
                      locked && themedStyles.planetCardLocked,
                      pressed && !locked && { opacity: 0.95, transform: [{ scale: 0.995 }] },
                    ]}
                  >
                    <View style={themedStyles.planetOrbit}>
                      <Animated.View
                        pointerEvents="none"
                        style={[themedStyles.planetOrbitRingWrap, { transform: [{ scale: orbitScale as any }] }]}
                      >
                        <Animated.View
                          style={[
                            themedStyles.planetHalo,
                            {
                              width: haloSize,
                              height: haloSize,
                              borderRadius: haloSize / 2,
                              backgroundColor: palette.glow,
                              opacity: glowOpacity,
                              transform: [{ scale: pulseScale as any }],
                            },
                          ]}
                        />
                        <View
                          style={[
                            themedStyles.planetRing,
                            {
                              width: rimSize,
                              height: rimSize,
                              borderRadius: rimSize / 2,
                              borderColor: locked ? 'rgba(148,163,184,0.35)' : `${palette.rim}AA`,
                              shadowColor: palette.primary,
                            },
                          ]}
                        />
                      </Animated.View>

                      <LinearGradient
                        colors={theme === 'dark'
                          ? [locked ? 'rgba(148,163,184,0.32)' : `${palette.primary}E6`, '#0B1021']
                          : [locked ? 'rgba(148,163,184,0.5)' : `${palette.primary}C4`, 'rgba(255,255,255,0.9)']
                        }
                        start={{ x: 0.12, y: 0.12 }}
                        end={{ x: 0.86, y: 0.9 }}
                        style={[
                          themedStyles.planetCore,
                          { width: planetBaseSize, height: planetBaseSize, borderRadius: planetBaseSize / 2 },
                        ]}
                      >
                        <View style={[themedStyles.planetHighlight, { backgroundColor: palette.glow }]} />
                        <FontAwesome name="globe" size={32} color={locked ? '#CBD5E1' : '#E5E7EB'} />
                      </LinearGradient>

                      {locked ? (
                        <View
                          pointerEvents="none"
                          style={[
                            themedStyles.planetLockOverlay,
                            {
                              width: planetBaseSize,
                              height: planetBaseSize,
                              borderRadius: planetBaseSize / 2,
                            },
                          ]}
                        >
                          <FontAwesome name="lock" size={18} color="#E5E7EB" />
                        </View>
                      ) : null}

                      {locked ? (
                        <View style={themedStyles.planetStateBadge}>
                          <FontAwesome name="lock" size={12} color={theme === 'dark' ? '#E5E7EB' : colors.textSecondary} />
                          <Text style={themedStyles.lockBadgeText}>{lockLabel}</Text>
                        </View>
                      ) : null}

                      {!locked && isCurrent && !completedWorld ? (
                        <View style={[themedStyles.planetStateBadge, themedStyles.planetStateBadgeActive]}>
                          <FontAwesome name="dot-circle-o" size={12} color={theme === 'dark' ? '#C7D2FE' : colors.accent} />
                          <Text style={themedStyles.planetStateBadgeText}>Current</Text>
                        </View>
                      ) : null}
                    </View>

                    <View style={themedStyles.planetMeta}>
                      <View style={themedStyles.planetLabelsRow}>
                        {chapterLabel ? (
                          <View style={themedStyles.planetTag}>
                            <Text style={themedStyles.planetTagText} numberOfLines={1}>
                              {chapterLabel}
                            </Text>
                          </View>
                        ) : null}
                        {completedWorld ? (
                          <View style={[themedStyles.planetTag, themedStyles.planetTagComplete]}>
                            <FontAwesome name="check" size={10} color="#34D399" />
                            <Text style={themedStyles.planetTagText}>Cleared</Text>
                          </View>
                        ) : null}
                      </View>

                      <Text style={[themedStyles.planetTitle, locked && themedStyles.lockedText]} numberOfLines={1}>
                        {world.title}
                      </Text>
                      <Text style={[themedStyles.nodeSubtext, locked && themedStyles.lockedText]} numberOfLines={2}>
                        {missionLine}
                      </Text>

                    <View style={themedStyles.progressRow}>
                      <Text style={themedStyles.progressValue} numberOfLines={1}>
                        {Math.round(p.percent)}%
                      </Text>
                      <Text style={[themedStyles.progressCaption, locked && themedStyles.lockedText]} numberOfLines={1}>
                        {`${missionsComplete}/${missionsTotal || 0} missions • ${solvedExercises}/${totalExercises || 0} steps`}
                      </Text>
                    </View>

                      <View style={themedStyles.planetProgressTrack}>
                        <View
                          style={[
                            themedStyles.planetProgressFill,
                            { width: progressWidth, backgroundColor: locked ? '#94A3B8' : palette.primary },
                          ]}
                        />
                      </View>
                    </View>
                  </Pressable>
                </Animated.View>
              );
            })}
          </Animated.ScrollView>
        </View>

        {worlds.length === 0 && (
          <View style={themedStyles.emptyState}>
            <Text style={themedStyles.emptyTitle}>No worlds yet</Text>
            <Text style={themedStyles.emptySubtitle}>Check back soon for new coding adventures.</Text>
          </View>
        )}
      </ScrollView>
    );
  };

  const renderZoomView = () => {
    if (!selectedWorld) return null;

    const quests = questsByWorld[selectedWorld.id] ?? [];
    const worldIndex = Math.max(0, worlds.findIndex((w) => w.id === selectedWorld.id));
    const selectedPalette = accentPalette[worldIndex % accentPalette.length];
    const worldStats =
      worldCompletion[selectedWorld.id] ??
      {
        percent: 0,
        solvedExercises: 0,
        totalExercises: 0,
        completedLessons: 0,
        totalLessons: quests.length,
        isComplete: false,
      };
    const worldPercent = Math.round(worldStats.percent ?? 0);
    const solvedExercises = worldStats.solvedExercises ?? 0;
    const totalExercises = worldStats.totalExercises ?? 0;
    const completedLessons = worldStats.completedLessons ?? 0;
    const totalLessons = worldStats.totalLessons ?? quests.length;
    const missionsLeft = Math.max(totalLessons - completedLessons, 0);
    const exercisesLeft = Math.max(totalExercises - solvedExercises, 0);
    const orbitSummary =
      missionsLeft > 0
        ? `Complete ${missionsLeft} more mission${missionsLeft === 1 ? '' : 's'} to finish this world.`
        : exercisesLeft > 0
          ? `Finish ${exercisesLeft} remaining step${exercisesLeft === 1 ? '' : 's'} to clear this world.`
          : 'Every mission here is clear—jump back in for practice or head to the next planet.';
    const badgeLabel = missionsLeft > 0 ? `${missionsLeft} mission${missionsLeft === 1 ? '' : 's'} left` : 'Orbit clear';
    const isCompactHero = windowWidth < 410;

    const containerStyle = {
      opacity: zoomAnim,
      transform: [
        {
          scale: zoomAnim.interpolate({ inputRange: [0, 1], outputRange: [0.985, 1] }),
        },
        {
          translateY: zoomAnim.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }),
        },
      ],
    } as const;

    return (
      <Animated.View style={[{ flex: 1 }, containerStyle]}>
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[
            themedStyles.zoomContent,
            { paddingTop: topSpacing, paddingBottom: (insets.bottom ?? 0) + 48 },
          ]}
        >
          <View style={themedStyles.zoomHeaderRow}>
            <Pressable
              accessibilityRole="button"
              onPress={handleBackToMap}
              style={({ pressed }) => [
                themedStyles.backButton,
                pressed && { opacity: 0.85, transform: [{ scale: 0.97 }] },
              ]}
            >
              <FontAwesome name="chevron-left" size={18} color={theme === 'dark' ? '#E5E7EB' : colors.textPrimary} />
            </Pressable>

            <View style={{ flex: 1 }}>
              <Text style={themedStyles.zoomTitle} numberOfLines={1}>{selectedWorld.title}</Text>
              <Text style={themedStyles.zoomSubtitle} numberOfLines={1}>Tap a mission card to launch.</Text>
            </View>

            <View style={themedStyles.coinPillWrap}>
              <CoinPill coins={coins} />
            </View>
          </View>

          <LinearGradient
            colors={theme === 'dark'
              ? [
                `${selectedPalette.primary}3A`,
                'rgba(34,211,238,0.12)',
                'rgba(11,16,33,0.92)',
              ]
              : [
                `${selectedPalette.primary}25`,
                'rgba(34,211,238,0.08)',
                'rgba(255,255,255,0.95)',
              ]
            }
            start={{ x: 0.1, y: 0.1 }}
            end={{ x: 0.9, y: 1 }}
            style={[themedStyles.zoomHeroCard, { borderColor: `${selectedPalette.primary}55` }]}
          >
            <View style={[themedStyles.zoomHeroRow, isCompactHero && themedStyles.zoomHeroRowCompact]}>
              <WorldMapNode
                title={selectedWorld.title}
                percent={worldStats.percent ?? 0}
                isSelected
                accentColor={selectedPalette.primary}
                subtitle={null}
                compact
                flat
                ringSizeOverride={86}
                strokeWidthOverride={8}
                style={isCompactHero ? themedStyles.zoomMapNodeFullWidth : undefined}
              />

              <View style={[themedStyles.zoomHeroDetails, isCompactHero && themedStyles.zoomHeroDetailsFull]}>
                <View style={themedStyles.zoomBadge}>
                  <FontAwesome name="star" size={14} color={theme === 'dark' ? '#E0F2FE' : colors.textSecondary} />
                  <Text style={themedStyles.zoomBadgeText} numberOfLines={1}>{badgeLabel}</Text>
                </View>

                {selectedWorld.chapterTitle ? (
                  <Text style={themedStyles.zoomChapter} numberOfLines={1}>{selectedWorld.chapterTitle}</Text>
                ) : null}
                <Text style={themedStyles.zoomHeroHeadline} numberOfLines={1}>{worldPercent}% complete</Text>
                {selectedWorld.missionBrief ? (
                  <Text style={themedStyles.zoomMissionBrief} numberOfLines={2}>{selectedWorld.missionBrief}</Text>
                ) : null}
                <Text style={themedStyles.zoomHeroSubtext} numberOfLines={2}>{orbitSummary}</Text>

                <View style={[themedStyles.zoomHeroPillsRow, isCompactHero && themedStyles.zoomHeroPillsRowCompact]}>
                  <View style={themedStyles.zoomHeroPill}>
                    <FontAwesome name="code" size={12} color={theme === 'dark' ? '#E0F2FE' : colors.textSecondary} />
                    <Text style={themedStyles.zoomHeroPillText} numberOfLines={1}>
                      Steps {solvedExercises}/{totalExercises}
                    </Text>
                  </View>
                  <View style={themedStyles.zoomHeroPill}>
                    <FontAwesome name="book" size={12} color={theme === 'dark' ? '#E0F2FE' : colors.textSecondary} />
                    <Text style={themedStyles.zoomHeroPillText} numberOfLines={1}>
                      Missions {completedLessons}/{quests.length}
                    </Text>
                  </View>
                </View>

                <View style={themedStyles.zoomProgressTrack}>
                  <View
                    style={[
                      themedStyles.zoomProgressFill,
                      { width: `${worldPercent}%`, backgroundColor: selectedPalette.primary },
                    ]}
                  />
                </View>
              </View>
            </View>
          </LinearGradient>

          {error && <Text style={themedStyles.errorText} numberOfLines={2}>{error}</Text>}

          {selectedWorld.comingSoon ? (
            <View style={themedStyles.emptyState}>
              <Text style={themedStyles.emptyTitle}>Coming soon</Text>
              <Text style={themedStyles.emptySubtitle}>This sector is still being charted.</Text>
            </View>
          ) : (
            <View style={themedStyles.lessonTrack}>
              {loadingQuestsFor === selectedWorld.id && (
                <View style={themedStyles.loadingLessonsRow}>
                  <ActivityIndicator color={colors.accent} />
                  <Text style={themedStyles.loadingText}>Preparing missions…</Text>
                </View>
              )}

              {quests.map((quest, idx) => {
                const qp = questProgress[quest.id];
                const totalSteps = qp?.totalSteps ?? quest.steps?.length ?? 0;
                const completedSteps = qp?.completedSteps ?? 0;
                const missionPercent = qp?.completed
                  ? 100
                  : totalSteps > 0
                    ? Math.round((completedSteps / totalSteps) * 100)
                    : 0;
                const xpReward = quest.rewards?.xp ?? 0;
                const coinsReward = quest.rewards?.coins ?? 0;
                const rewardParts: string[] = [];
                if (xpReward > 0) rewardParts.push(`+${xpReward} XP`);
                if (coinsReward > 0) rewardParts.push(`+${coinsReward} coins`);
                const rewardLabel = rewardParts.length ? `Rewards: ${rewardParts.join(' • ')}` : 'Rewards: none';

                return (
                  <React.Fragment key={quest.id}>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() =>
                        router.push({
                          pathname: '/quest/[questId]',
                          params: { questId: quest.id, worldId: selectedWorld.id },
                        })
                      }
                      style={({ pressed }) => [
                        themedStyles.missionCard,
                        { borderColor: `${selectedPalette.primary}55` },
                        pressed && { opacity: 0.9, transform: [{ scale: 0.995 }] },
                      ]}
                    >
                      <View style={themedStyles.missionHeader}>
                        <View style={themedStyles.missionTitleRow}>
                          <View style={themedStyles.missionBadge}>
                            <FontAwesome name="rocket" size={12} color={theme === 'dark' ? '#E0F2FE' : colors.textSecondary} />
                            <Text style={themedStyles.missionBadgeText} numberOfLines={1}>
                              Mission {quest.missionOrder ?? idx + 1}
                            </Text>
                          </View>
                          {qp?.completed ? (
                            <View style={themedStyles.missionStatusPill}>
                              <FontAwesome name="check" size={10} color="#34D399" />
                              <Text style={themedStyles.missionStatusText}>Cleared</Text>
                            </View>
                          ) : null}
                        </View>
                        <Text style={themedStyles.missionTitle} numberOfLines={1}>{quest.title}</Text>
                        <Text style={themedStyles.missionSubtitle} numberOfLines={2}>{quest.description}</Text>
                      </View>

                      <View style={themedStyles.missionMetaRow}>
                        <View style={themedStyles.missionMeta}>
                          <FontAwesome name="star" size={12} color={theme === 'dark' ? '#E0F2FE' : colors.textSecondary} />
                          <Text style={themedStyles.missionMetaText} numberOfLines={1}>
                            {missionPercent}% {qp?.completed ? 'complete' : 'in progress'}
                          </Text>
                        </View>
                        <View style={themedStyles.missionMeta}>
                          <FontAwesome name="gift" size={12} color="#FACC15" />
                          <Text style={themedStyles.missionMetaText} numberOfLines={1}>
                            {rewardLabel}
                          </Text>
                        </View>
                      </View>

                      <View style={themedStyles.missionProgressTrack}>
                        <View
                          style={[
                            themedStyles.missionProgressFill,
                            { width: `${missionPercent}%`, backgroundColor: selectedPalette.primary },
                          ]}
                        />
                      </View>
                    </Pressable>
                    {idx !== quests.length - 1 && <View style={themedStyles.lessonPathLine} />}
                  </React.Fragment>
                );
              })}

              {quests.length === 0 && loadingQuestsFor !== selectedWorld.id && (
                <View style={themedStyles.emptyState}>
                  <Text style={themedStyles.emptyTitle}>No missions found</Text>
                  <Text style={themedStyles.emptySubtitle}>Reseed data in Dev Tools.</Text>
                </View>
              )}
            </View>
          )}
        </ScrollView>
      </Animated.View>
    );
  };

  const renderLockedToast = () => {
    if (!lockedMessage) return null;
    const translateY = lockToastAnim.interpolate({ inputRange: [0, 1], outputRange: [12, 0] });

    return (
      <Animated.View
        pointerEvents="box-none"
        style={[
          themedStyles.lockedToastContainer,
          {
            opacity: lockToastAnim,
            transform: [{ translateY }],
            bottom: (insets.bottom ?? 0) + 12,
          },
        ]}
      >
        <View style={themedStyles.lockedToastCard}>
          <FontAwesome name="lock" size={14} color="#FACC15" />
          <View style={{ flex: 1 }}>
            <Text style={themedStyles.lockedToastTitle}>Access paused</Text>
            <Text style={themedStyles.lockedToastText} numberOfLines={2}>{lockedMessage}</Text>
          </View>
          <Pressable onPress={dismissLockedToast} style={({ pressed }) => [themedStyles.lockedToastClose, pressed && { opacity: 0.8 }]}>
            <Text style={themedStyles.lockedToastCloseText}>OK</Text>
          </Pressable>
        </View>
      </Animated.View>
    );
  };

  const renderUnlockCelebration = () => {
    if (!unlockCelebration) return null;
    const translateY = unlockOverlayAnim.interpolate({ inputRange: [0, 1], outputRange: [16, 0] });
    const chapterTitle = unlockCelebration.chapterTitle ?? unlockCelebration.title;

    return (
      <Animated.View
        pointerEvents="box-none"
        style={[
          StyleSheet.absoluteFillObject,
          {
            alignItems: 'center',
            justifyContent: 'flex-start',
            paddingTop: (insets.top ?? 0) + 20,
            opacity: unlockOverlayAnim,
          },
        ]}
      >
        <View style={themedStyles.unlockBackdrop} />
        <Animated.View style={[themedStyles.unlockCard, { transform: [{ translateY }] }]}>
          <View style={themedStyles.unlockAvatarRow}>
            <ByteAvatar mood="success" size="md" floating={false} />
            <View style={themedStyles.unlockHeaderText}>
              <Text style={themedStyles.unlockTitle}>New sector unlocked</Text>
              <Text style={themedStyles.unlockHeadline} numberOfLines={1}>{chapterTitle}</Text>
            </View>
          </View>
          <Text style={themedStyles.unlockBody} numberOfLines={2}>
            Byte: Signal decrypted. {unlockCelebration.title ? `${unlockCelebration.title} is open—ready to enter?` : 'Ready when you are.'}
          </Text>
          <View style={themedStyles.unlockActions}>
            <Pressable
              onPress={() => resolveUnlockCelebration('later')}
              style={({ pressed }) => [
                themedStyles.unlockSecondaryButton,
                pressed && { opacity: 0.9, transform: [{ translateY: 1 }] },
              ]}
            >
              <Text style={themedStyles.unlockSecondaryText}>Later</Text>
            </Pressable>
            <Pressable
              onPress={() => resolveUnlockCelebration('enter')}
              style={({ pressed }) => [
                themedStyles.unlockButton,
                pressed && { opacity: 0.92, transform: [{ translateY: 1 }] },
              ]}
            >
              <Text style={themedStyles.unlockButtonText}>Enter sector</Text>
            </Pressable>
          </View>
        </Animated.View>
      </Animated.View>
    );
  };

  return (
    <LinearGradient colors={colors.gradient as [string, string, ...string[]]} style={themedStyles.gradient}>
      <SafeAreaView style={themedStyles.safeArea}>
        {selectedWorldId ? renderZoomView() : renderWorldMap()}
        {!selectedWorldId ? renderLockedToast() : null}
        {renderUnlockCelebration()}
      </SafeAreaView>
    </LinearGradient>
  );
}

const createStyles = (colors: ThemeTokens, theme: ThemeName) => StyleSheet.create({
  gradient: { flex: 1 },
  safeArea: { flex: 1 },

  mapContent: { paddingHorizontal: 20, gap: 14 },
  zoomContent: { paddingHorizontal: 16, gap: 14, flexGrow: 1 },

  coinPillWrap: {
    alignSelf: 'flex-end',
    transform: [{ scale: 0.9 }],
    maxWidth: 150,
  },

  // HERO
  heroWrap: { gap: 12, marginTop: 2, marginBottom: 4 },
  heroTopRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  heroLeft: { flex: 1, minWidth: 0 },
  heroRight: { alignItems: 'flex-end', gap: 10, flexShrink: 0 },

  heroBrand: { color: colors.textPrimary, fontSize: 24, fontWeight: '900', letterSpacing: 0.2 },
  heroTagline: { color: colors.textSecondary, fontSize: 13, marginTop: 2, lineHeight: 17 },

  miniPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: theme === 'dark' ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.05)',
    borderWidth: 1,
    borderColor: theme === 'dark' ? 'rgba(148, 163, 184, 0.16)' : 'rgba(100, 116, 139, 0.2)',
  },
  miniPillText: { color: colors.textPrimary, fontWeight: '800', fontSize: 13 },

  heroCard: {
    borderRadius: 22,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: theme === 'dark' ? 'rgba(255,255,255,0.10)' : 'rgba(100, 116, 139, 0.25)',
  },
  heroCardContent: { padding: 12, gap: 10 },

  heroHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  heroMetaRight: { flexShrink: 0 },
  heroMetaSmall: { color: theme === 'dark' ? 'rgba(224,231,255,0.92)' : colors.textPrimary, fontSize: 12, fontWeight: '900' },
  heroMetaPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: 'rgba(16,185,129,0.15)',
    borderRadius: 999,
    marginTop: 6,
    borderWidth: 1,
    borderColor: 'rgba(16,185,129,0.4)',
  },
  heroMetaPillText: { color: colors.success, fontSize: 11.5, fontWeight: '800' },

  heroBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: theme === 'dark' ? 'rgba(11,16,33,0.35)' : 'rgba(255,255,255,0.7)',
    borderWidth: 1,
    borderColor: theme === 'dark' ? 'rgba(224, 231, 255, 0.18)' : 'rgba(100, 116, 139, 0.25)',
    maxWidth: '75%',
  },
  heroBadgeText: {
    color: colors.textPrimary,
    fontWeight: '800',
    fontSize: 12,
    letterSpacing: 0.3,
    textTransform: 'uppercase',
  },
  heroChapter: {
    color: colors.accent,
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.3,
    textTransform: 'uppercase',
  },
  heroTitle: { color: colors.textPrimary, fontSize: 19, fontWeight: '900', lineHeight: 24 },
  heroSubtitle: { color: theme === 'dark' ? 'rgba(248,250,252,0.82)' : colors.textSecondary, fontSize: 13.5, lineHeight: 18.5 },

  heroProgressWrap: {
    backgroundColor: theme === 'dark' ? 'rgba(11,16,33,0.18)' : 'rgba(255,255,255,0.6)',
    borderRadius: 14,
    padding: 10,
    borderWidth: 1,
    borderColor: theme === 'dark' ? 'rgba(255,255,255,0.08)' : 'rgba(100, 116, 139, 0.2)',
    gap: 8,
  },
  heroProgressMeta: { 
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12
  },
  heroProgressLabel: {
    color: theme === 'dark' ? 'rgba(248,250,252,0.76)' : colors.textSecondary,
    fontSize: 12,
    fontWeight: '700',
  },
  heroProgressValue: {
    color: theme === 'dark' ? 'rgba(224,231,255,0.92)' : colors.textPrimary,
    fontSize: 12,
    fontWeight: '900',
  },
  heroProgressTrack: {
    height: 8,
    borderRadius: 999,
    backgroundColor: theme === 'dark' ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.08)',
    overflow: 'hidden',
  },
  heroProgressFill: { height: '100%', borderRadius: 999 },

  heroActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },

  heroPrimaryAction: { flex: 1 },
  heroPrimaryActionLocked: { opacity: 0.65 },
  heroPrimaryGradient: {
    height: 35,
    paddingHorizontal: 5,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    overflow: 'hidden',
  },
  heroPrimaryInnerGlow: {
    position: 'absolute',
    width: 180,
    height: 80,
    borderRadius: 999,
    top: -10,
    left: -40,
    opacity: 0.55,
  },
  heroPrimaryText: { color: colors.textPrimary, fontWeight: '900', letterSpacing: 0.2, textAlign: 'center', flexShrink: 1 },

  heroPillsRow: { flexDirection: 'row', gap: 8, flexShrink: 0, flexWrap: 'wrap' },
  heroPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: theme === 'dark' ? 'rgba(148, 163, 184, 0.16)' : 'rgba(100, 116, 139, 0.2)',
    backgroundColor: theme === 'dark' ? 'rgba(255,255,255,0.05)' : 'rgba(255,255,255,0.7)',
  },
  heroPillText: { color: theme === 'dark' ? colors.textPrimary : colors.textSecondary, fontSize: 12, fontWeight: '800' },
  lockNotice: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    padding: 10,
    borderRadius: 12,
    backgroundColor: theme === 'dark' ? 'rgba(15,23,42,0.7)' : 'rgba(254, 243, 199, 0.9)',
    borderWidth: 1,
    borderColor: 'rgba(250, 204, 21, 0.25)',
  },
  lockNoticeTitle: { color: theme === 'dark' ? colors.warning : '#B45309', fontWeight: '900', fontSize: 13 },
  lockNoticeText: { color: theme === 'dark' ? colors.textPrimary : colors.textSecondary, fontSize: 12.5, lineHeight: 16 },
  unlockBanner: {
    width: '100%',
    paddingHorizontal: 0,
    marginTop: 10,
    marginBottom: 10,
  },
  unlockBannerCard: {
    backgroundColor: theme === 'dark' ? 'rgba(11,16,33,0.9)' : withAlpha(colors.card, 0.95),
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: 'rgba(47,197,158,0.26)',
    alignSelf: 'stretch',
    flexDirection: 'column',
    gap: 10,
  },
  unlockBannerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  unlockBannerTextWrap: { flex: 1, gap: 4 },
  unlockBannerTitle: { color: 'rgba(183, 241, 216, 0.78)', fontWeight: '900', fontSize: 14.5 },
  unlockBannerBody: { color: 'rgba(222, 232, 236, 0.78)', fontSize: 13, lineHeight: 18 },
  unlockBannerLine: { color: colors.textSecondary, fontSize: 12, lineHeight: 16 },
  unlockBannerButton: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: '#24B78D',
  },
  unlockBannerButtonText: { color: '#0A1F17', fontWeight: '900', fontSize: 13 },

  // Hero glows
  heroGlowA: {
    position: 'absolute',
    width: 220,
    height: 220,
    borderRadius: 110,
    backgroundColor: 'rgba(124,58,237,0.18)',
    top: -60,
    left: -60,
    pointerEvents: 'none',
  },
  heroGlowB: {
    position: 'absolute',
    width: 200,
    height: 200,
    borderRadius: 100,
    backgroundColor: 'rgba(34,211,238,0.13)',
    top: 40,
    right: -70,
    pointerEvents: 'none',
  },
  heroGlowC: {
    position: 'absolute',
    width: 160,
    height: 160,
    borderRadius: 80,
    backgroundColor: 'rgba(244,114,182,0.10)',
    bottom: -40,
    left: 70,
    pointerEvents: 'none',
  },

  // Burst overlay
  nebula: {
    position: 'absolute',
    left: -40,
    top: 10,
    width: 200,
    height: 200,
    borderRadius: 999,
    opacity: 0.9,
  },
  nebula2: {
    position: 'absolute',
    right: -60,
    bottom: -40,
    width: 220,
    height: 220,
    borderRadius: 999,
    opacity: 0.8,
  },
  sparkle: {
    position: 'absolute',
    backgroundColor: 'rgba(248,250,252,0.95)',
    shadowColor: '#fff',
    shadowOpacity: 0.25,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 0 },
  },

  // Carousel container
  starryContainer: { position: 'relative', paddingVertical: 14, minHeight: 330, marginTop: 2 },
  starfieldLayer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    pointerEvents: 'none',
    borderRadius: 28,
    backgroundColor: theme === 'dark' ? 'rgba(15, 23, 42, 0.5)' : withAlpha(colors.surface, 0.85),
    borderWidth: 1,
    borderColor: 'rgba(148, 163, 184, 0.16)',
    overflow: 'hidden',
  },
  orbitRailBackdrop: {
    position: 'absolute',
    top: 18,
    bottom: 18,
    left: 10,
    right: 10,
    borderRadius: 28,
    backgroundColor: theme === 'dark' ? 'rgba(11,16,33,0.55)' : 'rgba(255,255,255,0.6)',
    borderWidth: 1,
    borderColor: theme === 'dark' ? 'rgba(148, 163, 184, 0.16)' : 'rgba(100, 116, 139, 0.2)',
  },
  glowOne: {
    position: 'absolute',
    width: 220,
    height: 220,
    borderRadius: 110,
    backgroundColor: 'rgba(139, 92, 246, 0.14)',
    top: -40,
    left: -20,
    pointerEvents: 'none',
  },
  glowTwo: {
    position: 'absolute',
    width: 190,
    height: 190,
    borderRadius: 95,
    backgroundColor: 'rgba(56, 189, 248, 0.12)',
    bottom: -10,
    right: -30,
    pointerEvents: 'none',
  },
  glowThree: {
    position: 'absolute',
    width: 200,
    height: 200,
    borderRadius: 100,
    backgroundColor: 'rgba(59, 130, 246, 0.08)',
    top: 40,
    right: 40,
    pointerEvents: 'none',
  },
  orbitPath: {
    position: 'absolute',
    top: 148,
    height: 2,
    borderRadius: 999,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: 'rgba(148, 163, 184, 0.38)',
    backgroundColor: 'rgba(148, 163, 184, 0.12)',
  },

  // Planets
  planetCardWrap: { paddingVertical: 8 },
  planetCard: {
    borderRadius: 22,
    padding: 14,
    gap: 12,
    borderWidth: 1,
    backgroundColor: theme === 'dark' ? 'rgba(11, 16, 33, 0.72)' : withAlpha(colors.card, 0.92),
    shadowColor: '#000',
    shadowOpacity: 0.28,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 10 },
    alignItems: 'center',
    overflow: 'visible',
  },
  planetCardLocked: {
    opacity: 0.82,
    borderColor: 'rgba(148, 163, 184, 0.35)',
  },
  planetOrbit: { alignItems: 'center', justifyContent: 'center', width: '100%', height: 180 },
  planetOrbitRingWrap: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },
  planetHalo: {
    position: 'absolute',
    opacity: 0.7,
    shadowColor: '#000',
    shadowOpacity: 0.35,
    shadowRadius: 26,
    shadowOffset: { width: 0, height: 10 },
  },
  planetRing: {
    position: 'absolute',
    borderWidth: 2,
    opacity: 0.9,
    shadowOpacity: 0.35,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 8 },
  },
  planetCore: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  planetHighlight: {
    position: 'absolute',
    width: '60%',
    height: '60%',
    borderRadius: 999,
    top: 12,
    right: 14,
    opacity: 0.4,
  },
  planetLockOverlay: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(5,8,22,0.45)',
    borderWidth: 1,
    borderColor: 'rgba(148, 163, 184, 0.45)',
  },
  planetMeta: { gap: 8, width: '100%', marginTop: 4 },
  planetLabelsRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  planetTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: theme === 'dark' ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.05)',
    borderWidth: 1,
    borderColor: theme === 'dark' ? 'rgba(224, 231, 255, 0.16)' : 'rgba(100, 116, 139, 0.2)',
  },
  planetTagComplete: {
    backgroundColor: 'rgba(16,185,129,0.14)',
    borderColor: 'rgba(52,211,153,0.6)',
  },
  planetTagText: {
    color: colors.textPrimary,
    fontWeight: '800',
    fontSize: 11.5,
    letterSpacing: 0.2,
    textTransform: 'uppercase',
  },

  planetChapter: {
    color: colors.accent,
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.3,
    textTransform: 'uppercase',
  },
  planetTitle: { color: colors.textPrimary, fontSize: 19, fontWeight: '900', letterSpacing: 0.2 },
  nodeTitle: { color: colors.textPrimary, fontSize: 18, fontWeight: '800' },
  nodeSubtext: { color: colors.textSecondary, fontSize: 14 },
  lockedText: { color: theme === 'dark' ? '#94A3AF' : '#64748B' },
  progressRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
  progressValue: { color: colors.textPrimary, fontWeight: '900', fontSize: 18 },
  progressCaption: { color: colors.textSecondary, fontSize: 13 },
  planetProgressTrack: {
    marginTop: 6,
    height: 8,
    borderRadius: 999,
    backgroundColor: theme === 'dark' ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.08)',
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: theme === 'dark' ? 'rgba(148, 163, 184, 0.18)' : 'rgba(100, 116, 139, 0.15)',
  },
  planetProgressFill: { height: '100%', borderRadius: 999 },
  planetStateBadge: {
    position: 'absolute',
    top: 10,
    right: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: theme === 'dark' ? 'rgba(15,23,42,0.85)' : 'rgba(255,255,255,0.9)',
    borderWidth: 1,
    borderColor: theme === 'dark' ? 'rgba(148, 163, 184, 0.35)' : 'rgba(100, 116, 139, 0.3)',
    zIndex: 3,
    elevation: 3,
  },
  planetStateBadgeActive: { backgroundColor: theme === 'dark' ? 'rgba(99,102,241,0.25)' : 'rgba(99,102,241,0.15)', borderColor: 'rgba(99,102,241,0.5)' },
  planetStateBadgeText: { color: colors.textPrimary, fontWeight: '800', fontSize: 12 },
  lockBadgeText: { color: colors.textPrimary, fontWeight: '800', fontSize: 12 },

  // Zoom view
  zoomHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 2 },
  zoomTitle: { color: colors.textPrimary, fontSize: 26, fontWeight: '900' },
  zoomSubtitle: { color: colors.textSecondary, fontSize: 14, marginTop: 2 },

  zoomHeroCard: {
    borderRadius: 18,
    padding: 12,
    borderWidth: 1,
    overflow: 'hidden',
  },
  zoomHeroRow: { flexDirection: 'row', gap: 14, alignItems: 'center' },
  zoomHeroRowCompact: { flexDirection: 'column', alignItems: 'stretch', gap: 12 },
  zoomMapNodeFullWidth: { width: '100%', alignSelf: 'stretch' },
  zoomHeroDetails: { flex: 1, gap: 8, minWidth: 0 },
  zoomHeroDetailsFull: { width: '100%' },

  zoomBadge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: theme === 'dark' ? 'rgba(11,16,33,0.40)' : 'rgba(255,255,255,0.7)',
    borderWidth: 1,
    borderColor: theme === 'dark' ? 'rgba(224, 231, 255, 0.16)' : 'rgba(100, 116, 139, 0.2)',
    marginRight: 10,
  },
  zoomBadgeText: {
    color: colors.textPrimary,
    fontWeight: '900',
    fontSize: 12,
    letterSpacing: 0.3,
    textTransform: 'uppercase',
  },
  zoomChapter: {
    color: colors.accent,
    fontWeight: '800',
    fontSize: 12,
    letterSpacing: 0.3,
    textTransform: 'uppercase',
  },
  zoomHeroHeadline: { color: colors.textPrimary, fontSize: 16.5, fontWeight: '900' },
  zoomMissionBrief: { color: colors.textPrimary, fontSize: 13, lineHeight: 18 },
  zoomHeroSubtext: { color: colors.textSecondary, fontSize: 12.5, lineHeight: 17 },
  zoomHeroPillsRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  zoomHeroPillsRowCompact: { justifyContent: 'flex-start' },
  zoomHeroPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: theme === 'dark' ? 'rgba(224, 231, 255, 0.16)' : 'rgba(100, 116, 139, 0.2)',
    backgroundColor: theme === 'dark' ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.7)',
  },
  zoomHeroPillText: { color: theme === 'dark' ? colors.textPrimary : colors.textSecondary, fontSize: 12, fontWeight: '800' },
  zoomProgressTrack: {
    height: 8,
    borderRadius: 999,
    backgroundColor: theme === 'dark' ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.08)',
    overflow: 'hidden',
  },
  zoomProgressFill: { height: '100%', borderRadius: 999 },

  // Missions
  lessonTrack: { gap: 14, paddingVertical: 10 },
  lessonPathLine: {
    width: 1.5,
    height: 28,
    backgroundColor: 'rgba(148, 163, 184, 0.35)',
    alignSelf: 'center',
  },
  missionCard: {
    borderRadius: 14,
    padding: 12,
    backgroundColor: theme === 'dark' ? 'rgba(11, 16, 33, 0.82)' : 'rgba(255,255,255,0.92)',
    borderWidth: 1,
    gap: 8,
  },
  missionHeader: { gap: 6 },
  missionTitleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  missionBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: theme === 'dark' ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.05)',
    borderWidth: 1,
    borderColor: theme === 'dark' ? 'rgba(224, 231, 255, 0.18)' : 'rgba(100, 116, 139, 0.2)',
  },
  missionBadgeText: {
    color: theme === 'dark' ? colors.textPrimary : colors.textSecondary,
    fontWeight: '800',
    fontSize: 12,
    letterSpacing: 0.2,
  },
  missionStatusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: 'rgba(16,185,129,0.15)',
    borderWidth: 1,
    borderColor: 'rgba(16,185,129,0.35)',
  },
  missionStatusText: { color: colors.success, fontWeight: '800', fontSize: 11.5 },
  missionTitle: { color: colors.textPrimary, fontSize: 17, fontWeight: '900' },
  missionSubtitle: { color: colors.textSecondary, fontSize: 13.5, lineHeight: 18 },
  missionMetaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'space-between' },
  missionMeta: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  missionMetaText: { color: colors.textPrimary, fontSize: 12.5, fontWeight: '700' },
  missionProgressTrack: {
    height: 8,
    borderRadius: 999,
    backgroundColor: theme === 'dark' ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)',
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: theme === 'dark' ? 'rgba(148, 163, 184, 0.18)' : 'rgba(100, 116, 139, 0.15)',
  },
  missionProgressFill: { height: '100%', borderRadius: 999 },

  // Buttons + states
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: theme === 'dark' ? '#0B1021' : colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },

  emptyState: { alignItems: 'center', justifyContent: 'center', paddingVertical: 32, gap: 8 },
  emptyTitle: { color: colors.textPrimary, fontSize: 18, fontWeight: '800' },
  emptySubtitle: { color: colors.textSecondary, fontSize: 14, textAlign: 'center', lineHeight: 20 },

  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 12 },
  loadingText: { color: colors.textPrimary, fontSize: 16 },

  loadingLessonsRow: { flexDirection: 'row', gap: 10, alignItems: 'center' },

  errorText: { color: colors.danger, fontSize: 13.5, fontWeight: '700' },

  lockedToastContainer: {
    position: 'absolute',
    left: 16,
    right: 16,
    alignItems: 'stretch',
  },
  lockedToastCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 14,
    backgroundColor: theme === 'dark' ? 'rgba(15,23,42,0.92)' : 'rgba(255,255,255,0.95)',
    borderWidth: 1,
    borderColor: theme === 'dark' ? 'rgba(148, 163, 184, 0.28)' : 'rgba(100, 116, 139, 0.25)',
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 8 },
  },
  lockedToastTitle: { color: theme === 'dark' ? colors.warning : '#B45309', fontWeight: '900', fontSize: 13 },
  lockedToastText: { color: colors.textPrimary, fontSize: 12.5, lineHeight: 16 },
  lockedToastClose: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: theme === 'dark' ? 'rgba(148, 163, 184, 0.35)' : 'rgba(100, 116, 139, 0.25)',
    backgroundColor: theme === 'dark' ? 'rgba(30,41,59,0.8)' : 'rgba(241, 245, 249, 0.9)',
  },
  lockedToastCloseText: { color: colors.textPrimary, fontWeight: '800', fontSize: 12 },

  unlockBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: theme === 'dark' ? 'rgba(5, 8, 22, 0.55)' : 'rgba(0, 0, 0, 0.35)',
  },
  unlockCard: {
    width: '92%',
    maxWidth: 420,
    borderRadius: 18,
    padding: 14,
    backgroundColor: theme === 'dark' ? 'rgba(15,23,42,0.95)' : 'rgba(255,255,255,0.98)',
    borderWidth: 1,
    borderColor: 'rgba(124, 58, 237, 0.35)',
    gap: 8,
    shadowColor: '#000',
    shadowOpacity: 0.35,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 10 },
  },
  unlockAvatarRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  unlockHeaderText: { flex: 1 },
  unlockTitle: { color: theme === 'dark' ? '#E0E7FF' : colors.accent, fontWeight: '900', fontSize: 13, letterSpacing: 0.3, textTransform: 'uppercase' },
  unlockHeadline: { color: colors.textPrimary, fontSize: 18, fontWeight: '900' },
  unlockBody: { color: colors.textSecondary, fontSize: 13.5, lineHeight: 18 },
  unlockActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 6,
  },
  unlockButton: {
    flex: 1,
    height: 42,
    borderRadius: 12,
    backgroundColor: theme === 'dark' ? 'rgba(124,58,237,0.22)' : 'rgba(124,58,237,0.15)',
    borderWidth: 1,
    borderColor: 'rgba(124,58,237,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  unlockButtonText: { color: colors.textPrimary, fontWeight: '900', fontSize: 14 },
  unlockSecondaryButton: {
    flex: 1,
    height: 42,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: theme === 'dark' ? 'rgba(148, 163, 184, 0.45)' : 'rgba(100, 116, 139, 0.35)',
    backgroundColor: theme === 'dark' ? 'rgba(17,24,39,0.8)' : 'rgba(241, 245, 249, 0.9)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  unlockSecondaryText: { color: colors.textPrimary, fontWeight: '800', fontSize: 13.5 },
});
