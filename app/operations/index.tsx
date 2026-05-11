import { useFocusEffect } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Animated,
  Dimensions,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { FontAwesome, FontAwesome5 } from '@expo/vector-icons';

import CoinPill from '../../src/components/CoinPill';
import Starfield from '../../src/components/Starfield';
import { getCosmeticGradient } from '../../src/config/cosmeticGradients';
import { BorderVisual, getBorderVisual } from '../../src/config/borderVisuals';
import { getSkinAsset } from '../../src/config/skinAssets';
import { useUserCoins } from '../../src/hooks/useUserCoins';
import { useTheme } from '../../src/theme/useTheme';
import { ThemeName, ThemeTokens } from '../../src/theme/tokens';
import { withAlpha } from '../../src/theme/utils';
import { useCosmetics } from '../../src/contexts/CosmeticsContext';
import { useAuth } from '../../src/services/AuthContext';
import { addCoins, spendCoins } from '../../src/services/economyService';
import { fetchMysteryCrates, fetchSecretOps, fetchSignalPuzzles } from '../../src/services/operationsService';
import { fetchQuestById, getQuestProgress } from '../../src/services/questService';
import {
  getUserPuzzleState,
  getUserSecretOpState,
  recordPuzzleAttempt,
  unlockSecretOp,
} from '../../src/services/userOperationsService';
import { grantCosmetic } from '../../src/services/userCosmeticsService';
import {
  Cosmetic,
  MysteryCrate,
  QuestProgress,
  SecretOp,
  SignalPuzzle,
  UserPuzzleState,
} from '../../src/types/models';

type CrateFlowStage = 'confirm' | 'reveal' | 'choose' | 'result';

type CrateRewardState = {
  cosmeticId: string;
  rerolled?: boolean;
  refundCoins?: number;
  refundedAll?: boolean;
  duplicateRefunded?: boolean;
};

type CrateFlowState = {
  crate: MysteryCrate | null;
  options: string[];
  reward?: CrateRewardState | null;
  stage: CrateFlowStage;
  processing: boolean;
};

const rotatingSubtitles = [
  'Galaxy-grade ops, curated for captains.',
  'Crates, signals, and covert actions await.',
  'Decrypt transmissions, earn cosmetics, stay sharp.',
];

const difficultyLabel: Record<string, string> = {
  beginner: 'Beginner',
  intermediate: 'Intermediate',
  hard: 'Hard',
};

const COSMETIC_TYPE_LABELS: Record<Cosmetic['type'], string> = {
  badge: 'Badge',
  border: 'Border',
  mascotSkin: 'Mascot Skin',
  consoleTheme: 'Console Theme',
  emote: 'Emote',
};

const { height: SCREEN_HEIGHT, width: SCREEN_WIDTH } = Dimensions.get('window');
const MODAL_MAX_HEIGHT = SCREEN_HEIGHT * 0.86;
const MODAL_MAX_WIDTH = Math.min(SCREEN_WIDTH - 32, 520);
const REWARD_SCROLL_MAX_HEIGHT = SCREEN_HEIGHT * 0.45;
const IS_COMPACT_SCREEN = SCREEN_WIDTH < 420;
const REWARD_CARD_WIDTH = IS_COMPACT_SCREEN ? '100%' : '48%';

const BorderPreview = ({ visual, size = 32 }: { visual: BorderVisual; size?: number }) => {
  const ring = size + 12;
  const accentColor = visual.accentColor ?? visual.glowColor;
  const ringStyle = visual.ringStyle === 'dashed' ? 'dashed' : 'solid';

  return (
    <View style={{ width: ring + 6, height: ring + 6, alignItems: 'center', justifyContent: 'center' }}>
      <View
        style={{
          position: 'absolute',
          width: ring + 4,
          height: ring + 4,
          borderRadius: (ring + 4) / 2,
          backgroundColor: withAlpha(visual.glowColor, visual.glowOpacity ?? 0.2),
          opacity: 0.85,
        }}
      />
      <LinearGradient
        colors={visual.gradient}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{
          width: ring,
          height: ring,
          borderRadius: ring / 2,
          padding: Math.max(2, size * 0.18),
          overflow: 'hidden',
          shadowColor: accentColor,
          shadowOpacity: 0.35,
          shadowRadius: 6,
        }}
      >
        <View
          style={{
            flex: 1,
            borderRadius: (ring / 2) - 4,
            borderWidth: 1.3,
            borderColor: withAlpha(accentColor, 0.7),
            borderStyle: ringStyle,
            backgroundColor: 'rgba(3,7,18,0.6)',
          }}
        />
      </LinearGradient>

      {visual.accent === 'grid' ? (
        <>
          <View
            style={{
              position: 'absolute',
              width: 1,
              height: ring - 12,
              backgroundColor: withAlpha(accentColor, 0.3),
              left: ring * 0.3,
            }}
          />
          <View
            style={{
              position: 'absolute',
              width: 1,
              height: ring - 12,
              backgroundColor: withAlpha(accentColor, 0.3),
              right: ring * 0.3,
            }}
          />
          <View
            style={{
              position: 'absolute',
              height: 1,
              width: ring - 12,
              backgroundColor: withAlpha(accentColor, 0.3),
              top: ring * 0.32,
            }}
          />
          <View
            style={{
              position: 'absolute',
              height: 1,
              width: ring - 12,
              backgroundColor: withAlpha(accentColor, 0.3),
              bottom: ring * 0.32,
            }}
          />
        </>
      ) : null}

      {visual.accent === 'spark' || visual.accent === 'orbit' ? (
        <>
          {[{ top: 4, left: 10 }, { top: 6, right: 8 }, { bottom: 8, left: 6 }, { bottom: 10, right: 10 }].map(
            (pos, idx) => (
              <View
                // eslint-disable-next-line react/no-array-index-key
                key={`spark-${idx}`}
                style={{
                  position: 'absolute',
                  width: visual.accent === 'orbit' ? 6 : 5,
                  height: visual.accent === 'orbit' ? 6 : 5,
                  borderRadius: 10,
                  backgroundColor: withAlpha(accentColor, 0.65),
                  ...pos,
                }}
              />
            ),
          )}
        </>
      ) : null}

      {visual.accent === 'flare' ? (
        <>
          <LinearGradient
            colors={[withAlpha(accentColor, 0), withAlpha(accentColor, 0.45)]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={{
              position: 'absolute',
              width: ring + 8,
              height: 8,
              transform: [{ rotate: '-18deg' }],
              borderRadius: 10,
              opacity: 0.6,
            }}
          />
          <LinearGradient
            colors={[withAlpha(accentColor, 0.35), withAlpha(accentColor, 0)]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={{
              position: 'absolute',
              width: ring + 8,
              height: 6,
              transform: [{ rotate: '28deg' }],
              borderRadius: 10,
              opacity: 0.5,
            }}
          />
        </>
      ) : null}
    </View>
  );
};

const drawWeightedReward = (pool: MysteryCrate['rewardPool'], exclude: Set<string> = new Set()): string | null => {
  const filtered = pool.filter((entry) => entry.cosmeticId && !exclude.has(entry.cosmeticId));
  if (filtered.length === 0) return null;
  const totalWeight = filtered.reduce((sum, entry) => sum + (entry.weight || 1), 0);
  let roll = Math.random() * totalWeight;
  for (const entry of filtered) {
    roll -= entry.weight || 1;
    if (roll <= 0) {
      return entry.cosmeticId;
    }
  }
  return filtered[filtered.length - 1]?.cosmeticId ?? null;
};

const buildCrateOptions = (
  crate: MysteryCrate,
  owned: Set<string>,
  catalog: Cosmetic[] = [],
): { options: string[]; exhausted: boolean } => {
  // Merge catalog cosmetics into reward pool dynamically
  // This ensures new cosmetics from the workspace are available in crates
  const existingIds = new Set(crate.rewardPool.map((e) => e.cosmeticId));
  const dynamicPool = [...crate.rewardPool];
  
  // Add catalog cosmetics not already in the pool with a default weight based on rarity
  for (const cosmetic of catalog) {
    if (!existingIds.has(cosmetic.id)) {
      const weight = cosmetic.rarity === 'epic' ? 1 : cosmetic.rarity === 'rare' ? 2 : 3;
      dynamicPool.push({ cosmeticId: cosmetic.id, weight });
    }
  }

  const options: string[] = [];
  const desired = crate.choicesCount || 3;
  const exclude = new Set<string>(owned);
  const availableNonOwned = dynamicPool.some(
    (entry) => entry.cosmeticId && !owned.has(entry.cosmeticId),
  );
  if (!availableNonOwned) return { options: [], exhausted: true };

  const maxAttempts = dynamicPool.length * 6;
  let attempts = 0;

  while (options.length < desired && attempts < maxAttempts) {
    const pick = drawWeightedReward(dynamicPool, exclude);
    attempts += 1;
    if (!pick) break;
    options.push(pick);
    exclude.add(pick);
  }
  return { options, exhausted: options.length === 0 };
};

const renderCosmeticPreview = (cosmetic?: Cosmetic, options?: { size?: number }) => {
  const size = options?.size ?? 28;
  if (!cosmetic) return <Text style={{ color: '#fff' }}>Unknown</Text>;

  if (cosmetic.type === 'border') {
    const visual = getBorderVisual(cosmetic.id, cosmetic.metadata);
    if (visual) {
      return <BorderPreview visual={visual} size={size + 4} />;
    }
  }

  if (cosmetic.type === 'mascotSkin') {
    const asset = getSkinAsset(cosmetic.id);
    if (asset) {
      return (
        <Image
          source={asset}
          style={{ width: size + 6, height: size + 6, borderRadius: 14, resizeMode: 'cover' }}
        />
      );
    }
  }

  if (cosmetic.preview.kind === 'emoji') {
    return <Text style={{ fontSize: size }}>{cosmetic.preview.value}</Text>;
  }

  if (cosmetic.preview.kind === 'icon') {
    return <FontAwesome name={cosmetic.preview.value as any} size={size} color="#e5e7eb" />;
  }

  if (cosmetic.preview.kind === 'gradient') {
    const gradientColors = getCosmeticGradient(cosmetic.preview.value);
    return (
      <LinearGradient
        colors={gradientColors}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{ width: size + 6, height: size + 6, borderRadius: 14, opacity: 0.95 }}
      />
    );
  }

  return <Text style={{ fontSize: size - 4 }}>{cosmetic.preview.value}</Text>;
};

export default function OperationsHubScreen() {
  const { user } = useAuth();
  const { coins, refreshCoins } = useUserCoins();
  const insets = useSafeAreaInsets();
  const { colors, theme } = useTheme();
  const { ownedCosmeticIds, refreshCosmetics, getCosmeticById, catalog } = useCosmetics();
  const styles = useMemo(() => createStyles(colors, theme), [colors, theme]);
  const rarityColors = useMemo<Record<Cosmetic['rarity'], string>>(
    () => ({
      common: colors.info,
      rare: colors.accentSecondary,
      epic: colors.accent,
    }),
    [colors.accent, colors.accentSecondary, colors.info],
  );
  const router = useRouter();
  const { from } = useLocalSearchParams<{ from?: string | string[] }>();
  const originPath = useMemo(() => (Array.isArray(from) ? from[0] : from) ?? null, [from]);

  const [loading, setLoading] = useState(false);
  const [secretOps, setSecretOps] = useState<SecretOp[]>([]);
  const [crates, setCrates] = useState<MysteryCrate[]>([]);
  const [puzzles, setPuzzles] = useState<SignalPuzzle[]>([]);
  const [secretOpState, setSecretOpState] = useState<Record<string, { unlockedVia: 'coins' | 'puzzle'; unlockedAt: Date }>>({});
  const [puzzleState, setPuzzleState] = useState<Record<string, UserPuzzleState>>({});
  const [secretOpProgress, setSecretOpProgress] = useState<Record<string, QuestProgress | null>>({});
  const [unlockingOpId, setUnlockingOpId] = useState<string | null>(null);
  const [openingOpId, setOpeningOpId] = useState<string | null>(null);
  const [subtitleIndex, setSubtitleIndex] = useState(0);
  const [crateFlow, setCrateFlow] = useState<CrateFlowState>({
    crate: null,
    options: [],
    reward: null,
    stage: 'confirm',
    processing: false,
  });
  const [claimToast, setClaimToast] = useState<string | null>(null);
  const [activeClaimId, setActiveClaimId] = useState<string | null>(null);
  const [purchasingPuzzleId, setPurchasingPuzzleId] = useState<string | null>(null);

  const handleBack = useCallback(() => {
    if (originPath) {
      router.replace(originPath);
      return;
    }
    if (router.canGoBack?.()) {
      router.back();
      return;
    }
    router.replace('/(tabs)');
  }, [originPath, router]);

  const floatAnim = useRef(new Animated.Value(0)).current;
  const nebulaAnim = useRef(new Animated.Value(0)).current;
  const glitchAnim = useRef(new Animated.Value(0)).current;
  const revealAnim = useRef(new Animated.Value(0)).current;
  const scanAnim = useRef(new Animated.Value(0)).current;
  const toastAnim = useRef(new Animated.Value(0)).current;
  const rewardPreviewPulse = useRef(new Animated.Value(0)).current;
  const rewardEntryAnims = useRef<Animated.Value[]>([]);
  const emptyWave = useRef(new Animated.Value(0)).current;

  const ownedSet = useMemo(() => new Set(ownedCosmeticIds), [ownedCosmeticIds]);
  const bottomSpacing = useMemo(() => (insets.bottom ?? 0) + 28, [insets.bottom]);
  const availableSecretOps = useMemo(
    () => secretOps.filter((op) => !secretOpState[op.id]),
    [secretOps, secretOpState],
  );
  const availablePuzzles = useMemo(
    () => puzzles.filter((puzzle) => !puzzleState[puzzle.id]),
    [puzzles, puzzleState],
  );

  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(floatAnim, { toValue: 1, duration: 2600, useNativeDriver: true }),
        Animated.timing(floatAnim, { toValue: 0, duration: 2600, useNativeDriver: true }),
      ]),
    ).start();

    Animated.loop(
      Animated.sequence([
        Animated.timing(nebulaAnim, { toValue: 1, duration: 7000, useNativeDriver: true }),
        Animated.timing(nebulaAnim, { toValue: 0, duration: 7000, useNativeDriver: true }),
      ]),
    ).start();

    Animated.loop(
      Animated.sequence([
        Animated.timing(glitchAnim, { toValue: 1, duration: 180, useNativeDriver: true }),
        Animated.timing(glitchAnim, { toValue: 0, duration: 180, useNativeDriver: true }),
        Animated.delay(7800),
      ]),
    ).start();
    Animated.loop(
      Animated.sequence([
        Animated.timing(rewardPreviewPulse, { toValue: 1, duration: 2200, useNativeDriver: true }),
        Animated.timing(rewardPreviewPulse, { toValue: 0, duration: 2200, useNativeDriver: true }),
      ]),
    ).start();
  }, [floatAnim, nebulaAnim, glitchAnim, rewardPreviewPulse]);

  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(emptyWave, { toValue: 1, duration: 2600, useNativeDriver: true }),
        Animated.timing(emptyWave, { toValue: 0, duration: 2600, useNativeDriver: true }),
      ]),
    ).start();
  }, [emptyWave]);

  useEffect(() => {
    const id = setInterval(() => {
      setSubtitleIndex((prev) => (prev + 1) % rotatingSubtitles.length);
    }, 4200);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (!claimToast) return;
    toastAnim.setValue(0);
    Animated.timing(toastAnim, { toValue: 1, duration: 180, useNativeDriver: true }).start();
    const timeout = setTimeout(() => {
      Animated.timing(toastAnim, { toValue: 0, duration: 180, useNativeDriver: true }).start(({ finished }) => {
        if (finished) setClaimToast(null);
      });
    }, 1200);
    return () => clearTimeout(timeout);
  }, [claimToast, toastAnim]);

  const loadOperationsHub = useCallback(async () => {
    setLoading(true);
    try {
      const [ops, crateDefs, puzzleDefs] = await Promise.all([
        fetchSecretOps(),
        fetchMysteryCrates(),
        fetchSignalPuzzles(),
      ]);

      setSecretOps(ops);
      setCrates(crateDefs);
      setPuzzles(puzzleDefs);

      if (user?.uid) {
        const opStatesEntries = await Promise.all(
          ops.map(async (op) => {
            const state = await getUserSecretOpState(user.uid!, op.id);
            return [op.id, state] as const;
          }),
        );
        const opStateMap = opStatesEntries.reduce<Record<string, { unlockedVia: 'coins' | 'puzzle'; unlockedAt: Date }>>((acc, [id, state]) => {
          if (state) {
            acc[id] = { unlockedVia: state.unlockedVia, unlockedAt: state.unlockedAt };
          }
          return acc;
        }, {});

        const puzzleStateEntries = await Promise.all(
          puzzleDefs.map(async (puzzle) => {
            const state = await getUserPuzzleState(user.uid!, puzzle.id);
            return [puzzle.id, state] as const;
          }),
        );
        const puzzleStateMap = puzzleStateEntries.reduce<Record<string, UserPuzzleState>>((acc, [id, state]) => {
          if (state) acc[id] = state;
          return acc;
        }, {});

        const unlockedOps = ops.filter((op) => opStateMap[op.id]);
        const progressEntries = await Promise.all(
          unlockedOps.map(async (op) => {
            const progress = await getQuestProgress(user.uid!, op.questId);
            return [op.id, progress] as const;
          }),
        );
        const opProgressMap = progressEntries.reduce<Record<string, QuestProgress | null>>((acc, [id, progress]) => {
          acc[id] = progress;
          return acc;
        }, {});

        setSecretOpState(opStateMap);
        setPuzzleState(puzzleStateMap);
        setSecretOpProgress(opProgressMap);
        await refreshCosmetics();
      } else {
        setSecretOpState({});
        setPuzzleState({});
        setSecretOpProgress({});
        await refreshCosmetics();
      }
    } catch (error) {
      console.error('Failed to load operations hub', error);
    } finally {
      setLoading(false);
    }
  }, [refreshCosmetics, user?.uid]);

  useFocusEffect(
    useCallback(() => {
      void loadOperationsHub();
    }, [loadOperationsHub]),
  );

  useEffect(() => {
    if (!user?.uid) return;
    const autoUnlock = async () => {
      const updated: Record<string, { unlockedVia: 'coins' | 'puzzle'; unlockedAt: Date }> = {};
      let grantedCosmetic = false;
      await Promise.all(
        secretOps.map(async (op) => {
          const requiredSolved = op.requiredPuzzleId ? puzzleState[op.requiredPuzzleId]?.solved : false;
          const alreadyUnlocked = Boolean(secretOpState[op.id]);
          if (requiredSolved && !alreadyUnlocked) {
            await unlockSecretOp(user.uid!, op.id, 'puzzle');
            updated[op.id] = { unlockedVia: 'puzzle', unlockedAt: new Date() };
            if (op.grantsOnUnlock?.length) {
              for (const cosmeticId of op.grantsOnUnlock) {
                if (!ownedSet.has(cosmeticId)) {
                  await grantCosmetic(user.uid!, cosmeticId);
                  grantedCosmetic = true;
                }
              }
            }
          }
        }),
      );
      if (Object.keys(updated).length > 0) {
        setSecretOpState((prev) => ({ ...prev, ...updated }));
      }
      if (grantedCosmetic) {
        await refreshCosmetics();
      }
    };
    void autoUnlock();
  }, [puzzleState, secretOpState, secretOps, refreshCosmetics, user?.uid, ownedSet]);

  useEffect(() => {
    if (crateFlow.stage !== 'reveal') return;
    revealAnim.setValue(0);
    scanAnim.setValue(0);
    Animated.timing(revealAnim, { toValue: 1, duration: 420, useNativeDriver: true }).start();
    const scanLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(scanAnim, { toValue: 1, duration: 650, useNativeDriver: true }),
        Animated.timing(scanAnim, { toValue: 0, duration: 650, useNativeDriver: true }),
      ]),
      { iterations: 2 },
    );
    scanLoop.start();

    const timeout = setTimeout(() => {
      setCrateFlow((prev) => (prev.crate ? { ...prev, stage: 'choose' } : prev));
    }, 1200);
    return () => {
      scanLoop.stop();
      clearTimeout(timeout);
    };
  }, [crateFlow.stage, revealAnim, scanAnim]);

  useEffect(() => {
    if (crateFlow.stage !== 'choose') return;
    rewardEntryAnims.current = crateFlow.options.map(
      (_, idx) => rewardEntryAnims.current[idx] ?? new Animated.Value(0),
    );
    rewardEntryAnims.current.forEach((val) => val.setValue(0));
    const animations = rewardEntryAnims.current.map((val, idx) =>
      Animated.timing(val, { toValue: 1, duration: 340, delay: idx * 90, useNativeDriver: true }),
    );
    Animated.stagger(80, animations).start();
  }, [crateFlow.stage, crateFlow.options]);

  const isUnlocked = (op: SecretOp) => Boolean(secretOpState[op.id]);

  const handleUnlockOp = async (op: SecretOp) => {
    if (!user?.uid) {
      Alert.alert('Login needed', 'Sign in to unlock secret operations.');
      return;
    }
    setUnlockingOpId(op.id);
    try {
      const result = await spendCoins(user.uid, op.costCoins, `unlock_secret_op:${op.id}`);
      if (!result.success) {
        Alert.alert('Not enough coins', 'Earn more coins to unlock this secret op.');
        await refreshCoins();
        return;
      }
      await unlockSecretOp(user.uid, op.id, 'coins');
      const state = await getUserSecretOpState(user.uid, op.id);
      if (state) {
        setSecretOpState((prev) => ({ ...prev, [op.id]: { unlockedVia: state.unlockedVia, unlockedAt: state.unlockedAt } }));
      }

      if (op.grantsOnUnlock?.length) {
        for (const cosmeticId of op.grantsOnUnlock) {
          if (!ownedSet.has(cosmeticId)) {
            await grantCosmetic(user.uid, cosmeticId);
          }
        }
        await refreshCosmetics();
      }
      Alert.alert(
        'Secret Op unlocked',
        'We stashed this op in Ops Locker (Profile tab). Launch it from there or jump in now.',
        [
          {
            text: 'Open Ops Locker',
            onPress: () =>
              router.push({
                pathname: '/ops-locker',
                params: { returnTo: '/operations' },
              }),
          },
          { text: 'Close', style: 'cancel' },
        ],
      );
      await refreshCoins();
    } catch (error) {
      console.error('Failed to unlock secret op', error);
      Alert.alert('Error', 'Could not unlock this operation. Try again.');
    } finally {
      setUnlockingOpId(null);
    }
  };

  const handlePurchasePuzzle = async (puzzle: SignalPuzzle) => {
    if (!user?.uid) {
      Alert.alert('Login needed', 'Sign in to buy signal puzzles.');
      return;
    }
    if (purchasingPuzzleId) return;
    setPurchasingPuzzleId(puzzle.id);
    try {
      const spent = await spendCoins(
        user.uid,
        puzzle.attemptCostCoins,
        `puzzle_attempt:${puzzle.id}`,
      );
      if (!spent.success) {
        Alert.alert('Not enough coins', 'Earn more coins before buying this puzzle.');
        await refreshCoins();
        return;
      }

      const state = await recordPuzzleAttempt(user.uid, puzzle.id);
      setPuzzleState((prev) => ({ ...prev, [puzzle.id]: state }));
      await refreshCoins();

      Alert.alert(
        'Puzzle purchased',
        'We stashed this signal in Ops Locker (Profile tab). Start it when you are ready.',
        [
          {
            text: 'Open puzzle',
            onPress: () =>
              router.push({
                pathname: '/operations/puzzle/[puzzleId]',
                params: { puzzleId: puzzle.id, returnTo: '/operations' },
              }),
          },
          { text: 'Later', style: 'cancel' },
        ],
      );
    } catch (error) {
      console.error('Failed to purchase puzzle', error);
      Alert.alert('Error', 'Could not buy this puzzle. Try again.');
    } finally {
      setPurchasingPuzzleId(null);
    }
  };

  const handleOpenSecretOp = useCallback(
    async (op: SecretOp) => {
      if (openingOpId) return;
      setOpeningOpId(op.id);
      try {
        const quest = await fetchQuestById(op.questId);
        if (!quest) {
          Alert.alert('Mission unavailable', 'This mission is not available yet. Try again later.');
          return;
        }
        router.push({
          pathname: '/quest/[questId]',
          params: { questId: op.questId, returnTo: '/operations' },
        });
      } catch (error) {
        console.error('Failed to open secret op quest', error);
        Alert.alert('Error', 'Could not open this mission. Please try again.');
      } finally {
        setOpeningOpId(null);
      }
    },
    [openingOpId, router],
  );

  const startCrateFlow = (crate: MysteryCrate) => {
    setClaimToast(null);
    setActiveClaimId(null);
    rewardEntryAnims.current = [];
    setCrateFlow({ crate, options: [], reward: null, stage: 'confirm', processing: false });
  };

  const resetCrateFlow = () => {
    setClaimToast(null);
    setActiveClaimId(null);
    rewardEntryAnims.current = [];
    setCrateFlow({ crate: null, options: [], reward: null, stage: 'confirm', processing: false });
  };

  const handleOpenCrate = async (crate: MysteryCrate) => {
    if (!user?.uid) {
      Alert.alert('Login needed', 'Sign in to open data caches.');
      return;
    }
    setCrateFlow((prev) => ({ ...prev, processing: true }));
    try {
      const { options, exhausted } = buildCrateOptions(crate, ownedSet, catalog);
      if (exhausted || options.length === 0) {
        Alert.alert(
          'Nothing new to drop',
          'You already own everything in this cache. Coins were not spent.',
        );
        resetCrateFlow();
        return;
      }
      const spent = await spendCoins(user.uid, crate.costCoins, `crate:${crate.id}`);
      if (!spent.success) {
        Alert.alert('Not enough coins', 'Earn more coins to open this cache.');
        await refreshCoins();
        resetCrateFlow();
        return;
      }
      await refreshCoins();
      setCrateFlow({ crate, options, reward: null, stage: 'reveal', processing: false });
    } catch (error) {
      console.error('Failed to open crate', error);
      Alert.alert('Error', 'Could not open this cache. Try again.');
      resetCrateFlow();
    }
  };

  const handleSelectCrateReward = async (cosmeticId: string) => {
    if (!user?.uid || !crateFlow.crate) return;
    setActiveClaimId(cosmeticId);
    setCrateFlow((prev) => ({ ...prev, processing: true }));
    let finalId = cosmeticId;
    let rerolled = false;
    let duplicateRefunded = false;
    const cratePool = crateFlow.crate.rewardPool;

    if (ownedSet.has(cosmeticId)) {
      const reroll = drawWeightedReward(cratePool, new Set([...ownedSet, cosmeticId]));
      if (reroll && !ownedSet.has(reroll)) {
        finalId = reroll;
        rerolled = true;
      }
    }

    try {
      if (ownedSet.has(finalId)) {
        duplicateRefunded = true;
        const refund = crateFlow.crate.costCoins;
        await addCoins(user.uid, refund, `crate_refund:${crateFlow.crate.id}`);
        await refreshCoins();
        setCrateFlow((prev) => ({
          ...prev,
          reward: {
            cosmeticId: finalId,
            rerolled,
            refundCoins: refund,
            duplicateRefunded,
          },
          stage: 'result',
          processing: false,
        }));
        return;
      }

      await grantCosmetic(user.uid, finalId);
      await refreshCosmetics();
      setCrateFlow((prev) => ({
        ...prev,
        reward: { cosmeticId: finalId, rerolled },
        stage: 'result',
        processing: false,
      }));
    } catch (error) {
      console.error('Failed to grant cosmetic', error);
      Alert.alert('Error', 'Could not grant this cosmetic. Try again.');
      setCrateFlow((prev) => ({ ...prev, processing: false }));
    } finally {
      setActiveClaimId(null);
    }
  };

  const floatingTranslate = floatAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, -8],
  });

  const nebulaScale = nebulaAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 1.08],
  });

  const glitchOpacity = glitchAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.1, 0.4],
  });

  const emptyPulseScale = emptyWave.interpolate({
    inputRange: [0, 1],
    outputRange: [0.96, 1.06],
  });

  const emptyPulseOpacity = emptyWave.interpolate({
    inputRange: [0, 1],
    outputRange: [0.35, 0.6],
  });

  const emptyPulseTranslate = emptyWave.interpolate({
    inputRange: [0, 1],
    outputRange: [-10, 10],
  });

  const renderSecretOpCard = (op: SecretOp) => {
    const unlocked = isUnlocked(op);
    const requiredPuzzle = op.requiredPuzzleId
      ? puzzles.find((p) => p.id === op.requiredPuzzleId)
      : null;
    const puzzleSolved = op.requiredPuzzleId ? puzzleState[op.requiredPuzzleId]?.solved : false;
    const puzzleUnlockReady = Boolean(op.requiredPuzzleId && puzzleSolved);
    const progress = secretOpProgress[op.id];
    const missionInProgress = Boolean(progress && !progress.completed);
    const missionCtaLabel = missionInProgress ? 'Continue Mission' : 'Start Mission';

    return (
      <View key={op.id} style={styles.card}>
        {!unlocked ? (
          <Animated.View style={[styles.glitchOverlay, { opacity: glitchOpacity }]} pointerEvents="none" />
        ) : null}
        <View style={styles.cardHeader}>
          <View style={{ flex: 1 }}>
            <Text style={styles.cardTitle}>{op.title}</Text>
            <Text style={styles.cardSubtitle}>{op.description}</Text>
          </View>
          {!unlocked && (
            <View style={styles.costPill}>
              <FontAwesome5 name="coins" size={12} color={colors.warning} />
              <Text style={styles.costText}>{op.costCoins}</Text>
            </View>
          )}
        </View>
        {unlocked ? (
          <Pressable
            style={[
              styles.primaryButton,
              styles.buttonFull,
              openingOpId === op.id && styles.buttonDisabled,
            ]}
            disabled={openingOpId === op.id}
            onPress={() => handleOpenSecretOp(op)}
          >
            <Text style={styles.primaryButtonText}>
              {openingOpId === op.id ? 'Opening...' : missionCtaLabel}
            </Text>
          </Pressable>
        ) : (
          <>
            {op.requiredPuzzleId ? (
              <Pressable
                style={[
                  styles.secondaryButton,
                  styles.buttonFull,
                  puzzleUnlockReady && styles.puzzleReadyButton,
                ]}
                onPress={() =>
                  router.push({
                    pathname: '/operations/puzzle/[puzzleId]',
                    params: {
                      puzzleId: op.requiredPuzzleId ?? '',
                      returnTo: '/operations',
                    },
                  })
                }
              >
                <Text
                  style={[
                    styles.secondaryButtonText,
                    puzzleUnlockReady && styles.puzzleReadyText,
                  ]}
                >
                  {requiredPuzzle
                    ? puzzleSolved
                      ? 'Solved • Tap to unlock'
                      : `Solve ${requiredPuzzle.title}`
                    : 'Solve linked puzzle'}
                </Text>
              </Pressable>
            ) : null}
            <Pressable
              style={[
                styles.primaryButton,
                styles.buttonFull,
                unlockingOpId === op.id && styles.buttonDisabled,
              ]}
              disabled={unlockingOpId === op.id}
              onPress={() => handleUnlockOp(op)}
            >
              <Text style={styles.primaryButtonText}>
                {unlockingOpId === op.id ? 'Unlocking...' : `Unlock for ${op.costCoins} coins`}
              </Text>
            </Pressable>
          </>
        )}
      </View>
    );
  };

  const renderCrateCard = (crate: MysteryCrate, index: number) => (
    <Animated.View
      key={crate.id}
      style={[
        styles.crateCard,
        { transform: [{ translateY: floatingTranslate }, { rotateZ: index % 2 ? '1deg' : '-1deg' }] },
      ]}
    >
      <Pressable onPress={() => startCrateFlow(crate)} style={styles.cratePressable}>
        <View style={styles.crateHeaderRow}>
          <Text style={styles.crateTier}>{crate.id.toUpperCase()}</Text>
          <View style={styles.crateCostPill}>
            <FontAwesome5 name="coins" size={11} color={colors.warning} />
            <Text style={styles.crateCostText}>{crate.costCoins}</Text>
          </View>
        </View>
        <Text style={styles.crateTitle}>{crate.title}</Text>
        <Text style={styles.cardSubtitle}>{crate.description}</Text>
        <View style={styles.crateFooter}>
          <Text style={styles.cardMeta}>Contains cosmetics only</Text>
          <Text style={styles.cardMeta}>{crate.choicesCount} choices</Text>
        </View>
      </Pressable>
    </Animated.View>
  );

  const renderPuzzleCard = (puzzle: SignalPuzzle) => {
    const state = puzzleState[puzzle.id];
    const solved = state?.solved;
    const badgeColor =
      puzzle.difficulty === 'hard'
        ? colors.danger
        : puzzle.difficulty === 'intermediate'
        ? colors.warning
        : colors.success;

    return (
      <View key={puzzle.id} style={styles.card}>
        <View style={styles.cardHeader}>
          <View style={{ flex: 1 }}>
            <Text style={styles.cardTitle}>{puzzle.title}</Text>
            <Text style={styles.cardSubtitle}>{puzzle.description}</Text>
            <Text style={styles.cardMeta}>Attempt cost: {puzzle.attemptCostCoins} coins</Text>
          </View>
          <View style={[styles.badge, { backgroundColor: `${badgeColor}22`, borderColor: badgeColor }]}>
            <Text style={[styles.badgeText, { color: badgeColor }]}>{difficultyLabel[puzzle.difficulty]}</Text>
          </View>
        </View>
        {solved ? (
          <View style={[styles.solvedPill, { borderColor: colors.success }]}>
            <Text style={[styles.solvedText, { color: colors.success }]}>SOLVED</Text>
          </View>
        ) : null}

        {!solved ? (
          <Pressable
            style={[
              styles.primaryButton,
              styles.buttonFull,
              purchasingPuzzleId === puzzle.id && styles.buttonDisabled,
            ]}
            disabled={purchasingPuzzleId === puzzle.id}
            onPress={() => handlePurchasePuzzle(puzzle)}
          >
            <Text style={styles.primaryButtonText}>
              {purchasingPuzzleId === puzzle.id
                ? 'Purchasing...'
                : `Buy for ${puzzle.attemptCostCoins} coins`}
            </Text>
          </Pressable>
        ) : null}
      </View>
    );
  };

  const renderEmptyStore = (type: 'ops' | 'puzzles') => {
    const color = type === 'ops' ? colors.accent : colors.info;
    const title = type === 'ops' ? 'Secret Ops' : 'Signal Puzzles';
    const copy =
      type === 'ops'
        ? 'You already own every contract. Check Ops Locker (Profile tab) or await fresh drops.'
        : 'All signals are in your locker. Check back for new frequencies.';
    const badgeText = type === 'ops' ? 'Ops bay clear' : 'Signals cracked';
    const icon = type === 'ops' ? 'user-secret' : 'satellite-dish';

    return (
      <View style={styles.emptyStoreShell}>
        <Animated.View
          pointerEvents="none"
          style={[
            styles.emptyStoreGlow,
            {
              opacity: emptyPulseOpacity,
              transform: [{ scale: emptyPulseScale }],
              backgroundColor: withAlpha(color, 0.25),
            },
          ]}
        />
        <Animated.View
          pointerEvents="none"
          style={[
            styles.emptyStoreScan,
            {
              transform: [
                { translateX: emptyPulseTranslate },
                { rotate: type === 'ops' ? '-8deg' : '8deg' },
              ],
              backgroundColor: withAlpha(color, 0.18),
            },
          ]}
        />
        <View
          style={[
            styles.emptyStoreBadge,
            {
              borderColor: withAlpha(color, 0.4),
              backgroundColor: withAlpha(color, 0.08),
            },
          ]}
        >
          <FontAwesome5 name={icon as any} size={12} color={color} />
          <Text style={[styles.emptyStoreBadgeText, { color }]}>{badgeText.toUpperCase()}</Text>
        </View>
        <Text style={styles.emptyStoreTitle}>No {title} to buy</Text>
        <Text style={styles.emptyStoreSubtitle}>{copy}</Text>
      </View>
    );
  };

  if (loading) {
    return (
      <SafeAreaView style={[styles.safeArea, { paddingTop: insets.top }]} edges={['top']}>
        <LinearGradient colors={['#040712', '#060d1f', '#050a18']} style={StyleSheet.absoluteFill} />
        <Starfield />
        <View style={styles.overlay}>
          <View style={styles.headerTop}>
            <Pressable
              onPress={handleBack}
              style={({ pressed }) => [
                styles.backButton,
                pressed && styles.backButtonPressed,
              ]}
              hitSlop={10}
            >
              <FontAwesome name="chevron-left" size={14} color={colors.textPrimary} />
              <Text style={[styles.backText, { color: colors.textPrimary }]}>Back</Text>
            </Pressable>
            <CoinPill coins={coins} onPress={() => refreshCoins()} />
          </View>
          <View style={styles.headerTitle}>
            <View>
              <Text style={styles.title}>Operations Hub</Text>
              <Text style={styles.subtitle}>Classified Control Room</Text>
            </View>
          </View>
          <View style={styles.loadingState}>
            <Text style={styles.cardSubtitle}>Loading operations...</Text>
          </View>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.safeArea, { paddingTop: insets.top }]} edges={['top']}>
      <LinearGradient colors={['#050918', '#080f26', '#060b1c']} style={StyleSheet.absoluteFill} />
      <Starfield />
      <Animated.View
        pointerEvents="none"
        style={[
          styles.nebulaBlob,
          { top: 120, left: -60, transform: [{ scale: nebulaScale }] },
        ]}
      />
      <Animated.View
        pointerEvents="none"
        style={[
          styles.nebulaBlobAlt,
          { bottom: 180, right: -40, transform: [{ scale: nebulaScale }] },
        ]}
      />
      <View style={styles.overlay}>
        <View style={styles.headerTop}>
          <Pressable
            onPress={handleBack}
            style={({ pressed }) => [
              styles.backButton,
              pressed && styles.backButtonPressed,
            ]}
            hitSlop={10}
          >
            <FontAwesome name="chevron-left" size={14} color={colors.textPrimary} />
            <Text style={[styles.backText, { color: colors.textPrimary }]}>Back</Text>
          </Pressable>
          <CoinPill coins={coins} onPress={() => refreshCoins()} />
        </View>
        <View style={styles.headerTitle}>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>Operations Hub</Text>
            <Text style={styles.subtitle}>{rotatingSubtitles[subtitleIndex]}</Text>
          </View>
        </View>

        <ScrollView
          contentContainerStyle={[styles.scrollContent, { paddingBottom: bottomSpacing }]}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Secret Ops</Text>
            <Text style={styles.sectionSubtitle}>Unlock covert missions and push the story forward.</Text>
            {availableSecretOps.length === 0
              ? renderEmptyStore('ops')
              : availableSecretOps.map(renderSecretOpCard)}
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Data Caches</Text>
            <Text style={styles.sectionSubtitle}>Cosmetic-only crates drifting in the bay.</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.crateRow}>
              {crates.map(renderCrateCard)}
            </ScrollView>
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Signal Puzzles</Text>
            <Text style={styles.sectionSubtitle}>Skill checks that fund the ops bay.</Text>
            {availablePuzzles.length === 0
              ? renderEmptyStore('puzzles')
              : availablePuzzles.map(renderPuzzleCard)}
          </View>

          <Pressable
            style={styles.inventoryCta}
            onPress={() =>
              router.push({
                pathname: '/inventory',
                params: { from: '/operations' },
              })
            }
          >
            <Text style={styles.inventoryText}>Inventory</Text>
            <Text style={styles.cardMeta}>Manage cosmetics (Ops Locker lives in Profile)</Text>
          </Pressable>
        </ScrollView>
      </View>

      <Modal transparent visible={Boolean(crateFlow.crate)} animationType="fade">
        <View
          style={[
            styles.modalOverlay,
            {
              paddingTop: Math.max(16, insets.top + 10),
              paddingBottom: Math.max(16, insets.bottom + 10),
            },
          ]}
        >
          <View style={styles.modalCard}>
            {crateFlow.stage === 'confirm' && crateFlow.crate ? (
              <>
                <Text style={styles.modalTitle}>{crateFlow.crate.title}</Text>
                <Text style={styles.cardSubtitle}>{crateFlow.crate.description}</Text>
                <Text style={styles.cardMeta}>Cost: {crateFlow.crate.costCoins} coins</Text>
                <View style={styles.modalActions}>
                  <Pressable
                    style={[styles.secondaryButton, styles.buttonFull]}
                    onPress={resetCrateFlow}
                  >
                    <Text style={styles.secondaryButtonText}>Cancel</Text>
                  </Pressable>
                  <Pressable
                    style={[styles.primaryButton, styles.buttonFull]}
                    onPress={() => handleOpenCrate(crateFlow.crate!)}
                  >
                    <Text style={styles.primaryButtonText}>Open Cache</Text>
                  </Pressable>
                </View>
              </>
            ) : null}

            {(crateFlow.stage === 'choose' || crateFlow.stage === 'reveal') && crateFlow.crate ? (
              <>
                <View style={styles.modalHeaderStack}>
                  <View
                    style={[
                      styles.modalPill,
                      { backgroundColor: withAlpha(colors.accent, 0.14), borderColor: withAlpha(colors.accent, 0.35) },
                    ]}
                  >
                    <FontAwesome name="cube" size={11} color={colors.accent} />
                    <Text style={[styles.modalPillText, { color: colors.accent }]} numberOfLines={1}>
                      {crateFlow.crate.title}
                    </Text>
                  </View>
                  <Text style={styles.modalTitle}>Choose your reward</Text>
                  <Text style={styles.cardSubtitle}>Lock in one drop before the others drift back into the void.</Text>
                </View>
                {claimToast ? (
                  <Animated.View
                    style={[
                      styles.inlineToast,
                      {
                        opacity: toastAnim,
                        transform: [
                          {
                            translateY: toastAnim.interpolate({
                              inputRange: [0, 1],
                              outputRange: [-6, 0],
                            }),
                          },
                        ],
                      },
                    ]}
                  >
                    <Text style={styles.inlineToastText}>{claimToast}</Text>
                  </Animated.View>
                ) : null}
                {crateFlow.stage === 'reveal' ? (
                  <View style={styles.revealShell}>
                    <Animated.View
                      style={[
                        styles.revealCore,
                        {
                          opacity: revealAnim,
                          transform: [
                            {
                              scale: revealAnim.interpolate({
                                inputRange: [0, 1],
                                outputRange: [0.95, 1],
                              }),
                            },
                          ],
                        },
                      ]}
                    >
                      <Text style={styles.revealText}>Decrypting cache...</Text>
                      <Text style={styles.revealSubtext}>Stabilizing drops</Text>
                      <Animated.Text
                        style={[
                          styles.revealGlyphs,
                          {
                            opacity: scanAnim.interpolate({ inputRange: [0, 1], outputRange: [0.3, 0.85] }),
                            transform: [
                              {
                                translateX: scanAnim.interpolate({
                                  inputRange: [0, 1],
                                  outputRange: [-6, 6],
                                }),
                              },
                            ],
                          },
                        ]}
                        numberOfLines={1}
                      >
                        {`/* ${crateFlow.crate.title.toUpperCase()} • decompress */`}
                      </Animated.Text>
                      <Animated.View
                        style={[
                          styles.revealScan,
                          {
                            opacity: revealAnim,
                            transform: [
                              {
                                translateY: scanAnim.interpolate({
                                  inputRange: [0, 1],
                                  outputRange: [-14, 14],
                                }),
                              },
                            ],
                          },
                        ]}
                      />
                    </Animated.View>
                  </View>
                ) : (
                  <ScrollView
                    style={styles.rewardScroll}
                    contentContainerStyle={styles.rewardScrollContent}
                    showsVerticalScrollIndicator={false}
                  >
                    <View style={styles.rewardGrid}>
                      {crateFlow.options.map((cosmeticId, index) => {
                        const cosmetic = getCosmeticById(cosmeticId);
                        if (!cosmetic) return null;
                        const rarityColor = rarityColors[cosmetic.rarity];
                        const typeLabel = COSMETIC_TYPE_LABELS[cosmetic.type] ?? cosmetic.type;
                        const cardAnim =
                          rewardEntryAnims.current[index] ??
                          new Animated.Value(crateFlow.stage === 'choose' ? 0 : 1);
                        if (!rewardEntryAnims.current[index]) {
                          rewardEntryAnims.current[index] = cardAnim;
                        }
                        return (
                          <Animated.View
                            key={cosmetic.id}
                            style={[
                              styles.rewardCardAnimated,
                              {
                                opacity: cardAnim,
                                transform: [
                                  {
                                    scale: cardAnim.interpolate({
                                      inputRange: [0, 1],
                                      outputRange: [0.95, 1],
                                    }),
                                  },
                                  {
                                    translateY: cardAnim.interpolate({
                                      inputRange: [0, 1],
                                      outputRange: [10, 0],
                                    }),
                                  },
                                ],
                              },
                            ]}
                          >
                            <Pressable
                              key={cosmetic.id}
                              style={({ pressed }) => [
                                styles.rewardCard,
                                {
                                  borderColor: withAlpha(rarityColor, 0.5),
                                  backgroundColor: withAlpha(rarityColor, theme === 'dark' ? 0.14 : 0.12),
                                },
                                pressed && styles.rewardCardPressed,
                                activeClaimId === cosmetic.id && styles.rewardCardActive,
                              ]}
                              disabled={crateFlow.processing}
                              onPress={() => {
                                if (crateFlow.processing) return;
                                setClaimToast(`Locking ${cosmetic.name}`);
                                void handleSelectCrateReward(cosmetic.id);
                              }}
                            >
                              <View style={styles.rewardCardHeader}>
                                <View
                                  style={[
                                    styles.rarityPill,
                                    {
                                      backgroundColor: withAlpha(rarityColor, 0.15),
                                      borderColor: withAlpha(rarityColor, 0.35),
                                    },
                                  ]}
                                >
                                  <Text style={[styles.rarityText, { color: rarityColor }]}>{cosmetic.rarity.toUpperCase()}</Text>
                                </View>
                              </View>
                              <View style={styles.rewardContentRow}>
                                <Animated.View
                                  style={[
                                    styles.previewFrame,
                                    {
                                      borderColor: withAlpha(rarityColor, 0.4),
                                      backgroundColor: withAlpha(rarityColor, theme === 'dark' ? 0.12 : 0.1),
                                      transform: [
                                        {
                                          translateY: rewardPreviewPulse.interpolate({
                                            inputRange: [0, 1],
                                            outputRange: [2, -2],
                                          }),
                                        },
                                        activeClaimId === cosmetic.id ? { scale: 1.03 } : { scale: 1 },
                                      ],
                                      shadowColor: rarityColor,
                                    },
                                  ]}
                                >
                                  {renderCosmeticPreview(cosmetic, { size: 30 })}
                                </Animated.View>
                                <View style={{ flex: 1, gap: 4 }}>
                                  <Text style={styles.rewardTitle} numberOfLines={2}>
                                    {cosmetic.name}
                                  </Text>
                                  <Text style={styles.rewardType} numberOfLines={1}>
                                    {typeLabel}
                                  </Text>
                                  <Text style={styles.rewardDescription} numberOfLines={3}>
                                    {cosmetic.description}
                                  </Text>
                                </View>
                              </View>
                            </Pressable>
                          </Animated.View>
                        );
                      })}
                    </View>
                  </ScrollView>
                )}
                <Pressable
                  style={[styles.secondaryButton, styles.buttonFull]}
                  onPress={resetCrateFlow}
                >
                  <Text style={styles.secondaryButtonText}>Close</Text>
                </Pressable>
              </>
            ) : null}

            {crateFlow.stage === 'result' && crateFlow.reward
              ? (() => {
                  const claimedCosmetic = getCosmeticById(crateFlow.reward.cosmeticId);
                  const rarityColor = claimedCosmetic ? rarityColors[claimedCosmetic.rarity] : colors.accent;
                  const title =
                    claimedCosmetic?.name ??
                    (crateFlow.reward.refundedAll
                      ? 'All items owned'
                      : crateFlow.reward.duplicateRefunded
                      ? 'Duplicate refunded'
                      : crateFlow.reward.cosmeticId);
                  let equipHint: string | null = null;
                  if (claimedCosmetic?.type === 'border') {
                    equipHint = 'Border saved to Inventory -> Borders. It wraps your profile avatar when equipped.';
                  } else if (claimedCosmetic?.type === 'badge') {
                    equipHint = 'Badge saved to Inventory -> Badges. Equip it to show beside your name.';
                  } else if (claimedCosmetic?.type === 'mascotSkin') {
                    equipHint = 'Mascot skin saved to Inventory -> Skins. Equip to update Byte’s look.';
                  } else if (claimedCosmetic?.type === 'consoleTheme') {
                    equipHint = 'Console theme saved to Inventory -> Console. Equip to recolor your UI chrome.';
                  } else if (crateFlow.reward.refundCoins) {
                    equipHint = 'Coins routed back to your wallet so you can chase the next drop.';
                  }

                  return (
                    <>
                      <View style={styles.modalHeaderStack}>
                        <View
                          style={[
                            styles.modalPill,
                            {
                              backgroundColor: withAlpha(rarityColor, 0.16),
                              borderColor: withAlpha(rarityColor, 0.4),
                            },
                          ]}
                        >
                          <FontAwesome5
                            name={
                              crateFlow.reward.refundCoins
                                ? 'coins'
                                : crateFlow.reward.rerolled
                                ? 'sync-alt'
                                : 'check'
                            }
                            size={11}
                            color={rarityColor}
                          />
                          <Text style={[styles.modalPillText, { color: rarityColor }]}>
                            {crateFlow.reward.refundCoins
                              ? crateFlow.reward.refundedAll
                                ? 'All owned -> coins refunded'
                                : 'Duplicate -> coins refunded'
                              : crateFlow.reward.rerolled
                              ? 'Rerolled duplicate'
                              : 'Unlocked'}
                          </Text>
                        </View>
                        <Text style={styles.modalTitle}>Claimed</Text>
                      </View>
                      <View
                        style={[
                          styles.rewardResultRow,
                          {
                            borderColor: withAlpha(rarityColor, 0.35),
                            backgroundColor: withAlpha(rarityColor, theme === 'dark' ? 0.12 : 0.1),
                          },
                        ]}
                      >
                        <View
                          style={[
                            styles.previewFrame,
                            {
                              borderColor: withAlpha(rarityColor, 0.5),
                              shadowColor: rarityColor,
                            },
                          ]}
                        >
                          {renderCosmeticPreview(claimedCosmetic, { size: 30 })}
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.rewardTitle}>{title}</Text>
                          {claimedCosmetic ? (
                            <Text style={[styles.rewardType, { color: rarityColor }]}>
                              {claimedCosmetic.rarity.toUpperCase()}
                            </Text>
                          ) : null}
                          {crateFlow.reward.refundCoins ? (
                            <Text style={styles.cardMeta}>
                              {crateFlow.reward.refundedAll
                                ? 'All drops owned—coins refunded'
                                : 'Duplicate owned—coins refunded'}{' '}
                              (+{crateFlow.reward.refundCoins} coins)
                            </Text>
                          ) : crateFlow.reward.rerolled ? (
                            <Text style={styles.cardMeta}>{'Original pick owned -> rerolled'}</Text>
                          ) : null}
                        </View>
                      </View>
                      {equipHint ? <Text style={styles.claimNote}>{equipHint}</Text> : null}
                      <Pressable
                        style={[styles.primaryButton, styles.buttonFull]}
                        onPress={resetCrateFlow}
                      >
                        <Text style={styles.primaryButtonText}>Return</Text>
                      </Pressable>
                    </>
                  );
                })()
              : null}
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const createStyles = (colors: ThemeTokens, theme: ThemeName) => {
  const cardBg = withAlpha(theme === 'dark' ? '#0f172a' : '#0b1220', 0.7);
  const border = withAlpha(colors.border, 0.5);

  return StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: '#050816',
    },
    overlay: {
      flex: 1,
      paddingHorizontal: 16,
    },
    nebulaBlob: {
      position: 'absolute',
      width: 220,
      height: 220,
      borderRadius: 200,
      backgroundColor: 'rgba(82,115,255,0.35)',
      opacity: 0.65,
    },
    nebulaBlobAlt: {
      position: 'absolute',
      width: 260,
      height: 260,
      borderRadius: 240,
      backgroundColor: 'rgba(147,51,234,0.32)',
      opacity: 0.6,
    },
    headerTop: {
      paddingTop: 14,
      paddingBottom: 4,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 10,
    },
    headerTitle: {
      paddingBottom: 12,
    },
    backButton: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: border,
      backgroundColor: withAlpha(colors.cardMuted ?? '#0b1220', 0.7),
    },
    backButtonPressed: {
      opacity: 0.85,
      transform: [{ scale: 0.98 }],
    },
    backText: {
      marginLeft: 6,
      fontWeight: '700',
      fontSize: 13,
    },
    title: {
      fontSize: 26,
      fontWeight: '800',
      color: '#e2e8f0',
    },
    subtitle: {
      fontSize: 14,
      color: withAlpha('#e2e8f0', 0.7),
    },
    scrollContent: {
      gap: 18,
    },
    section: {
      gap: 12,
    },
    sectionTitle: {
      color: '#e5e7eb',
      fontSize: 18,
      fontWeight: '700',
    },
    sectionSubtitle: {
      color: withAlpha('#e5e7eb', 0.7),
      fontSize: 14,
    },
    emptyStoreShell: {
      borderWidth: 1,
      borderColor: withAlpha(colors.border, 0.6),
      borderRadius: 16,
      padding: 14,
      backgroundColor: withAlpha(colors.cardMuted ?? '#0b1220', 0.82),
      overflow: 'hidden',
      gap: 6,
      marginTop: 4,
    },
    emptyStoreGlow: {
      position: 'absolute',
      width: 380,
      height: 220,
      top: -40,
      left: -40,
      borderRadius: 24,
    },
    emptyStoreScan: {
      position: 'absolute',
      width: 220,
      height: '140%',
      top: -30,
      left: -20,
      opacity: 0.65,
      shadowColor: '#000',
      shadowOpacity: 0.35,
      shadowRadius: 20,
      shadowOffset: { width: 0, height: 0 },
    },
    emptyStoreBadge: {
      alignSelf: 'flex-start',
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 12,
      borderWidth: 1,
    },
    emptyStoreBadgeText: {
      fontWeight: '800',
      fontSize: 11,
      letterSpacing: 0.6,
    },
    emptyStoreTitle: {
      color: colors.textPrimary,
      fontWeight: '800',
      fontSize: 16,
      marginTop: 6,
    },
    emptyStoreSubtitle: {
      color: colors.textSecondary,
      fontSize: 13,
      lineHeight: 18,
    },
    card: {
      backgroundColor: cardBg,
      borderColor: border,
      borderWidth: 1,
      borderRadius: 20,
      padding: 16,
      gap: 10,
      shadowColor: '#000',
      shadowOpacity: theme === 'dark' ? 0.4 : 0.2,
      shadowRadius: 14,
      shadowOffset: { width: 0, height: 8 },
      overflow: 'hidden',
    },
    cardHeader: {
      flexDirection: 'row',
      gap: 12,
      alignItems: 'center',
    },
    cardTitle: {
      color: '#f8fafc',
      fontSize: 16,
      fontWeight: '700',
    },
    cardSubtitle: {
      color: withAlpha('#e5e7eb', 0.75),
      fontSize: 13,
      marginTop: 2,
    },
    cardMeta: {
      color: withAlpha('#e5e7eb', 0.6),
      fontSize: 12,
      marginTop: 4,
    },
    costPill: {
      borderWidth: 1,
      borderColor: colors.warning,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 12,
      backgroundColor: `${colors.warning}16`,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    costText: {
      color: colors.warning,
      fontWeight: '700',
      fontSize: 13,
    },
    primaryButton: {
      backgroundColor: colors.accent,
      paddingVertical: 12,
      paddingHorizontal: 16,
      borderRadius: 14,
      alignItems: 'center',
      justifyContent: 'center',
    },
    primaryButtonText: {
      color: '#fff',
      fontWeight: '700',
    },
    secondaryButton: {
      borderWidth: 1,
      borderColor: colors.border,
      paddingVertical: 12,
      paddingHorizontal: 16,
      borderRadius: 14,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: withAlpha(colors.cardMuted ?? '#0b1220', 0.6),
    },
    secondaryButtonText: {
      color: colors.textPrimary,
      fontWeight: '700',
    },
    puzzleReadyButton: {
      borderColor: withAlpha(colors.accent, 0.7),
      backgroundColor: withAlpha(colors.accent, 0.12),
    },
    puzzleReadyText: {
      color: colors.accent,
    },
    buttonFull: {
      width: '100%',
    },
    buttonDisabled: {
      opacity: 0.6,
    },
    crateRow: {
      gap: 12,
      paddingVertical: 6,
    },
    crateCard: {
      width: 240,
    },
    cratePressable: {
      backgroundColor: cardBg,
      borderColor: border,
      borderWidth: 1,
      borderRadius: 18,
      padding: 16,
      gap: 6,
      shadowColor: '#000',
      shadowOpacity: theme === 'dark' ? 0.25 : 0.1,
      shadowRadius: 10,
      shadowOffset: { width: 0, height: 6 },
    },
    crateHeaderRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: 6,
    },
    crateTitle: {
      color: '#f1f5f9',
      fontSize: 15,
      fontWeight: '700',
    },
    crateCostPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.warning,
      backgroundColor: `${colors.warning}16`,
    },
    crateCostText: {
      color: colors.warning,
      fontWeight: '700',
      fontSize: 12,
    },
    crateFooter: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginTop: 8,
    },
    crateTier: {
      color: colors.info,
      fontWeight: '700',
      fontSize: 12,
    },
    crateCost: {
      color: withAlpha('#e5e7eb', 0.7),
      fontSize: 12,
    },
    badge: {
      borderWidth: 1,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 12,
    },
    badgeText: {
      fontWeight: '700',
      fontSize: 12,
    },
    solvedPill: {
      alignSelf: 'flex-start',
      borderWidth: 1,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 12,
      backgroundColor: `${colors.success}15`,
    },
    solvedText: {
      fontWeight: '700',
      fontSize: 12,
    },
    modalOverlay: {
      flex: 1,
      backgroundColor: 'rgba(0,0,0,0.7)',
      alignItems: 'center',
      justifyContent: 'center',
      padding: 16,
    },
    modalCard: {
      width: '100%',
      maxWidth: MODAL_MAX_WIDTH,
      maxHeight: MODAL_MAX_HEIGHT,
      alignSelf: 'center',
      backgroundColor: cardBg,
      borderRadius: 18,
      padding: 18,
      borderWidth: 1,
      borderColor: border,
      gap: 16,
    },
    modalHeaderStack: {
      gap: 6,
    },
    modalPill: {
      flexDirection: 'row',
      alignItems: 'center',
      alignSelf: 'flex-start',
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 999,
      borderWidth: 1,
      gap: 6,
    },
    modalPillText: {
      fontWeight: '700',
      fontSize: 12,
      letterSpacing: 0.2,
    },
    modalTitle: {
      color: '#f8fafc',
      fontSize: 20,
      fontWeight: '900',
    },
    modalActions: {
      flexDirection: 'column',
      gap: 10,
    },
    inlineToast: {
      alignSelf: 'flex-start',
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 12,
      borderWidth: 1,
      backgroundColor: withAlpha(colors.info, 0.12),
      borderColor: withAlpha(colors.info, 0.3),
      marginBottom: 2,
    },
    inlineToastText: {
      color: colors.info,
      fontWeight: '700',
      fontSize: 12,
      letterSpacing: 0.2,
    },
    revealShell: {
      height: 180,
      borderWidth: 1,
      borderColor: withAlpha(colors.border, 0.6),
      borderRadius: 16,
      backgroundColor: withAlpha(colors.cardMuted ?? '#0b1220', 0.8),
      overflow: 'hidden',
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 4,
    },
    revealCore: {
      width: '100%',
      height: '100%',
      alignItems: 'center',
      justifyContent: 'center',
      padding: 14,
      gap: 6,
    },
    revealText: {
      color: colors.textPrimary,
      fontWeight: '800',
      fontSize: 16,
      letterSpacing: 0.2,
    },
    revealSubtext: {
      color: withAlpha(colors.textPrimary, 0.68),
      fontSize: 12,
    },
    revealGlyphs: {
      color: withAlpha(colors.textSecondary, 0.75),
      fontSize: 12,
      letterSpacing: 0.8,
    },
    revealScan: {
      position: 'absolute',
      width: '110%',
      height: 36,
      backgroundColor: withAlpha(colors.accent, 0.08),
      top: '50%',
      marginTop: -18,
      shadowColor: colors.accent,
      shadowOpacity: 0.45,
      shadowRadius: 24,
      shadowOffset: { width: 0, height: 0 },
      borderWidth: 0,
    },
    rewardScroll: {
      maxHeight: REWARD_SCROLL_MAX_HEIGHT,
    },
    rewardScrollContent: {
      paddingBottom: 12,
    },
    rewardGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 12,
      justifyContent: IS_COMPACT_SCREEN ? 'flex-start' : 'space-between',
      width: '100%',
    },
    rewardCardAnimated: {
      width: REWARD_CARD_WIDTH,
      flexShrink: 0,
    },
    rewardCard: {
      width: '100%',
      borderWidth: 1,
      borderColor: border,
      borderRadius: 14,
      padding: 14,
      backgroundColor: withAlpha(colors.cardMuted ?? '#0b1220', 0.82),
      gap: 12,
      flexShrink: 0,
      flexGrow: 1,
      shadowColor: '#000',
      shadowOpacity: theme === 'dark' ? 0.3 : 0.14,
      shadowRadius: 12,
      shadowOffset: { width: 0, height: 6 },
      elevation: 6,
    },
    rewardCardHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    rarityPill: {
      borderWidth: 1,
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: 999,
    },
    rarityText: {
      fontWeight: '800',
      fontSize: 11,
      letterSpacing: 0.5,
    },
    rewardTitle: {
      color: colors.textPrimary,
      fontWeight: '800',
      fontSize: 14,
      letterSpacing: 0.1,
    },
    rewardType: {
      color: withAlpha(colors.textPrimary, 0.7),
      fontWeight: '700',
      fontSize: 12,
    },
    rewardDescription: {
      color: colors.textSecondary,
      fontSize: 12,
      lineHeight: 16,
    },
    previewFrame: {
      width: 60,
      height: 60,
      borderRadius: 14,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1,
      shadowOpacity: theme === 'dark' ? 0.3 : 0.15,
      shadowRadius: 10,
      shadowOffset: { width: 0, height: 4 },
      elevation: 5,
    },
    rewardContentRow: {
      flexDirection: 'row',
      gap: 12,
      alignItems: 'flex-start',
    },
    rewardCardPressed: {
      transform: [{ translateY: 2 }, { scale: 0.985 }],
      opacity: 0.97,
      borderColor: withAlpha(colors.accent, 0.5),
    },
    rewardCardActive: {
      shadowColor: colors.accent,
      shadowOpacity: theme === 'dark' ? 0.4 : 0.22,
      shadowRadius: 16,
      borderColor: withAlpha(colors.accent, 0.65),
    },
    rewardResultRow: {
      flexDirection: 'row',
      gap: 10,
      alignItems: 'center',
      borderWidth: 1,
      borderRadius: 14,
      padding: 12,
    },
    claimNote: {
      color: colors.textSecondary,
      fontSize: 12.5,
      lineHeight: 18,
    },
    loadingState: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
    },
    inventoryCta: {
      borderWidth: 1,
      borderColor: border,
      borderRadius: 18,
      padding: 14,
      backgroundColor: withAlpha(colors.accent, 0.1),
      gap: 6,
    },
    inventoryText: {
      color: colors.accent,
      fontWeight: '800',
      fontSize: 15,
    },
    glitchOverlay: {
      ...StyleSheet.absoluteFillObject,
      backgroundColor: 'rgba(255,255,255,0.04)',
    },
  });
};
