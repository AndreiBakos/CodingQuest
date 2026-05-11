import { FontAwesome } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Animated,
  Keyboard,
  KeyboardAvoidingView,
  LayoutAnimation,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  UIManager,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import CoinPill from '../../src/components/CoinPill';

import { getNextMissionCosmeticId } from '../../src/config/missionCosmetics';
import { useCosmetics } from '../../src/contexts/CosmeticsContext';
import { useUserCoins } from '../../src/hooks/useUserCoins';
import { ThemeName, ThemeTokens } from '../../src/theme/tokens';
import { useTheme } from '../../src/theme/useTheme';

import { useAuth } from '../../src/services/AuthContext';
import { markDailyActivity } from '../../src/services/dailyActivity';
import { attemptDailyChallengeClaim } from '../../src/services/dailyChallengeService';
import { createOrUpdateUserProfile, getUserProfile } from '../../src/services/firestoreService';
import {
  fetchPracticeQuestById,
  getPracticeQuestProgress,
  upsertPracticeQuestProgress,
} from '../../src/services/practiceQuestService';
import {
  logQuestAbandoned,
  logQuestCompleted,
  logQuestStarted,
  logQuestStepFailed,
} from '../../src/services/questAnalytics';
import { fetchQuestById, getQuestProgress, upsertQuestProgress } from '../../src/services/questService';
import { validateStep } from '../../src/services/questStepEngine';
import { grantCosmetic } from '../../src/services/userCosmeticsService';
import {
  GuidedQuest,
  PracticeQuest,
  PracticeQuestProgress,
  Quest,
  QuestProgress,
  QuestStep,
  QuestStepType,
} from '../../src/types/models';
import { withAlpha } from '../../src/theme/utils';

interface ChatMessage {
  id: string;
  role: 'system' | 'user';
  text: string;
}

function hasQuestSteps(
  quest?: GuidedQuest | PracticeQuest | Quest | null,
): quest is GuidedQuest | PracticeQuest {
  return Boolean(quest && Array.isArray((quest as any).steps));
}

function formatTemplate(step: QuestStep, tokenFillState: Record<string, string>): string {
  let template = step.codeTemplate ?? '';
  const blanks = step.blanks ?? [];
  blanks.forEach((blank) => {
    const value = tokenFillState[blank.id] ?? `__${blank.placeholder}__`;
    template = template.replace(/__/, value);
  });
  return template;
}

function nextBlankId(step: QuestStep, tokenFillState: Record<string, string>): string | null {
  const blanks = step.blanks ?? [];
  const blank = blanks.find((b) => !tokenFillState[b.id]);
  return blank?.id ?? null;
}

type StartMode = 'mission' | 'repairOnly';

const computeStartIndex = (mode: StartMode, steps: QuestStep[], completedStepIds: string[]): number => {
  if (!steps.length) return 0;
  const completed = new Set(completedStepIds);
  const firstIncompleteAny = steps.findIndex((step) => !completed.has(step.id));
  const firstIncompleteExercise = steps.findIndex(
    (step) => step.isExercise && !completed.has(step.id),
  );

  if (mode === 'repairOnly') {
    if (firstIncompleteExercise >= 0) return firstIncompleteExercise;
    if (firstIncompleteAny >= 0) return firstIncompleteAny;
    return 0;
  }

  if (firstIncompleteAny >= 0) return firstIncompleteAny;
  return 0;
};

export default function QuestDetailScreen() {
  const { questId, practiceQuestId, mode, returnTo, from, fromDaily } = useLocalSearchParams<{
    questId?: string;
    practiceQuestId?: string;
    mode?: string;
    returnTo?: string;
    from?: string;
    fromDaily?: string;
  }>();
  const resolveParam = (value?: string | string[]) => (Array.isArray(value) ? value[0] : value);
  const questIdParam = resolveParam(questId);
  const practiceQuestIdParam = resolveParam(practiceQuestId);
  const modeParam = resolveParam(mode);
  const isPractice = modeParam === 'practice' || Boolean(practiceQuestIdParam);
  const questIdentifier = practiceQuestIdParam ?? questIdParam ?? null;
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const { coins, refreshCoins } = useUserCoins();
  const { ownedCosmeticIds, refreshCosmetics, catalog, getCosmeticById } = useCosmetics();
  const { colors, theme } = useTheme();
  const styles = useMemo(() => createStyles(colors, theme), [colors, theme]);
  const scrollRef = useRef<ScrollView>(null);
  const [quest, setQuest] = useState<GuidedQuest | PracticeQuest | null>(null);
  const [loadingQuest, setLoadingQuest] = useState<boolean>(true);
  const [loadingProgress, setLoadingProgress] = useState<boolean>(true);
  const successScale = useRef(new Animated.Value(1)).current;
  const completionOpacity = useRef(new Animated.Value(0)).current;
  const scrollToTopOpacity = useRef(new Animated.Value(0)).current;
  const inputButtonOpacity = useRef(new Animated.Value(1)).current;
  const guidePulse = useRef(new Animated.Value(0)).current;
  const [showCelebration, setShowCelebration] = useState(false);
  const sessionStartRef = useRef<number | null>(null);
  const hasInteractedRef = useRef(false);
  const hasLoggedStartRef = useRef<string | null>(null);
  const completedRef = useRef(false);
  const lastStepIdRef = useRef<string | null>(null);

  const messageIdCounter = useRef(0);
  const makeMessageId = useCallback((prefix: string) => `${prefix}-${messageIdCounter.current++}`, []);
  const makeChatMessage = useCallback(
    (id: string, role: ChatMessage['role'], text: string): ChatMessage => ({
      id,
      role,
      text,
    }),
    [],
  );
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [currentStepIndex, setCurrentStepIndex] = useState(0);
  const [inputValue, setInputValue] = useState('');
  const [selectedOptionId, setSelectedOptionId] = useState<string | null>(null);
  const [tokenFillState, setTokenFillState] = useState<Record<string, string>>({});
  const [completedStepIds, setCompletedStepIds] = useState<string[]>([]);
  const [lastOutputByStep, setLastOutputByStep] = useState<Record<string, QuestStep['output'] | null>>({});
  const [startMode, setStartMode] = useState<StartMode>('mission');
  const [assembledCodeLines, setAssembledCodeLines] = useState<string[]>([]);
  const [codeCollapsed, setCodeCollapsed] = useState(false);
  const [questProgress, setQuestProgress] = useState<QuestProgress | PracticeQuestProgress | null>(null);
  const [savedSolutionLines, setSavedSolutionLines] = useState<string[]>([]);
  const [lastAddedLineIndex, setLastAddedLineIndex] = useState<number | null>(null);
  const [sessionId, setSessionId] = useState(0);
  const [failureCounts, setFailureCounts] = useState<Record<string, number>>({});
  const [hintShownForStep, setHintShownForStep] = useState<Record<string, boolean>>({});
  const [suppressAutoScroll, setSuppressAutoScroll] = useState(false);
  const [autoScrollEnabled, setAutoScrollEnabled] = useState(false);
  const suppressAutoScrollRef = useRef(suppressAutoScroll);
  const autoScrollEnabledRef = useRef(autoScrollEnabled);
  const redirectedAfterDailyRef = useRef(false);
  const setSuppressAutoScrollState = (value: boolean) => {
    suppressAutoScrollRef.current = value;
    setSuppressAutoScroll(value);
  };
  const setAutoScrollEnabledState = (value: boolean) => {
    autoScrollEnabledRef.current = value;
    setAutoScrollEnabled(value);
  };
  const scrollPending = useRef(false);
  const scrollTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const prevMessageCount = useRef(0);
  const guidePulseAnim = useRef<Animated.CompositeAnimation | null>(null);

  const isRewardMessage = (id: string) => id.startsWith('reward');
  const isCompletionMessage = (id: string) => id.startsWith('complete');
  const isErrorMessage = (id: string) => id.startsWith('hint-') || id.startsWith('tip-');

  const questWithSteps = hasQuestSteps(quest) ? quest : null;
  const steps = useMemo(() => questWithSteps?.steps ?? [], [questWithSteps?.steps]);
  const currentStep: QuestStep | null = steps[currentStepIndex] ?? null;
  const displayStepNumber = Math.min(currentStepIndex + 1, steps.length);
  const completedStepSet = useMemo(() => new Set(completedStepIds), [completedStepIds]);
  const questRewards = questWithSteps?.rewards ?? { xp: 0, coins: 0 };
  const missionComplete = steps.length > 0 && completedStepSet.size >= steps.length;
  const progressPercent = steps.length
    ? Math.min(
        Math.round((Math.max(completedStepSet.size, displayStepNumber) / steps.length) * 100),
        100,
      )
    : 0;
  const currentOutput = currentStep ? lastOutputByStep[currentStep.id] ?? null : null;
  const visibleMessages = useMemo(
    // Remove duplicates: keep only first occurrence of each message text+role combo
    () =>
      messages.filter((message, index, arr) => {
        const firstIndex = arr.findIndex(
          (m) => m.text === message.text && m.role === message.role,
        );
        return firstIndex === index;
      }),
    [messages],
  );
  const lastGuideMessageId = useMemo(() => {
    for (let i = visibleMessages.length - 1; i >= 0; i -= 1) {
      if (visibleMessages[i].role === 'system') {
        return visibleMessages[i].id;
      }
    }
    return null;
  }, [visibleMessages]);
  const guidePulseScale = useMemo(
    () => guidePulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.03] }),
    [guidePulse],
  );
  const guidePulseOpacity = useMemo(
    () => guidePulse.interpolate({ inputRange: [0, 1], outputRange: [0.35, 0.9] }),
    [guidePulse],
  );

  const bootstrapSession = useCallback(
    (initialLines: string[], startIndex = 0, note?: string) => {
      const nextIndex = Math.min(Math.max(startIndex, 0), Math.max(steps.length - 1, 0));
      setSessionId((prev) => prev + 1);
      setSuppressAutoScrollState(false);
      setAutoScrollEnabledState(false);
      setMessages([
      makeChatMessage(makeMessageId('welcome'), 'system', "Let’s build this together! I’ll nudge you step by step."),
      ...(note ? [makeChatMessage(makeMessageId('note'), 'system', note)] : []),
    ]);
    setCurrentStepIndex(nextIndex);
    setInputValue('');
    setSelectedOptionId(null);
    setTokenFillState({});
    setLastOutputByStep({});
    setAssembledCodeLines(initialLines);
    setLastAddedLineIndex(initialLines.length ? initialLines.length - 1 : null);
    setCodeCollapsed(false);
    setFailureCounts({});
    setHintShownForStep({});
      sessionStartRef.current = Date.now();
      hasInteractedRef.current = false;
      completedRef.current = false;
      lastStepIdRef.current = null;
    },
    [makeChatMessage, makeMessageId, steps.length],
  );

  useEffect(() => {
    if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
      UIManager.setLayoutAnimationEnabledExperimental(true);
    }
  }, []);

  useEffect(() => {
    let isMounted = true;
    const loadQuest = async () => {
      if (!questIdentifier) {
        if (isMounted) {
          setQuest(null);
          setLoadingQuest(false);
          setLoadingProgress(false);
        }
        return;
      }
      try {
        setLoadingQuest(true);
        setLoadingProgress(true);
        
        // Add timeout to prevent indefinite loading
        const timeoutPromise = new Promise<null>((resolve) => {
          setTimeout(() => resolve(null), 10000); // 10 second timeout
        });
        
        const questPromise = isPractice
          ? fetchPracticeQuestById(String(questIdentifier))
          : fetchQuestById(String(questIdentifier));
        
        const questDoc = await Promise.race([questPromise, timeoutPromise]);
        
        if (isMounted) {
          if (questDoc === null) {
            // Timeout occurred
            console.warn('Quest loading timed out', questIdentifier);
            setQuest(null);
            setLoadingProgress(false);
          } else {
            setQuest(questDoc);
          }
        }
      } catch (error) {
        console.error('Failed to load quest', error);
        if (isMounted) {
          setQuest(null);
          setLoadingProgress(false);
        }
      } finally {
        if (isMounted) {
          setLoadingQuest(false);
        }
      }
    };

    void loadQuest();

    return () => {
      isMounted = false;
    };
  }, [isPractice, questIdentifier]);

  // Only reset progress-related state when quest changes, but DON'T bootstrap yet
  // The loadProgress effect will either restore saved session state or bootstrap fresh
  useEffect(() => {
    if (quest) {
      setQuestProgress(null);
      setSavedSolutionLines([]);
      setCompletedStepIds([]);
      setLastOutputByStep({});
      setStartMode('mission');
      // Don't bootstrap here - let loadProgress handle it
    }
  }, [quest, quest?.id]);

  useEffect(() => {
    if (quest?.id && hasLoggedStartRef.current !== quest.id) {
      hasLoggedStartRef.current = quest.id;
      sessionStartRef.current = Date.now();
      if (!isPractice) {
        void logQuestStarted(quest.id, user?.uid);
      }
    }
  }, [isPractice, quest, user?.uid]);

  useEffect(() => {
    if (messages.length > prevMessageCount.current) {
      LayoutAnimation.configureNext({
        duration: 160,
        create: {
          type: LayoutAnimation.Types.easeInEaseOut,
          property: LayoutAnimation.Properties.opacity,
        },
        update: {
          type: LayoutAnimation.Types.easeInEaseOut,
          property: LayoutAnimation.Properties.scaleXY,
        },
      });
    }
    prevMessageCount.current = messages.length;
  }, [messages.length]);

  useEffect(() => {
    guidePulseAnim.current?.stop();
    guidePulseAnim.current = null;
    if (!lastGuideMessageId) return;

    guidePulse.setValue(0);
    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(guidePulse, { toValue: 1, duration: 900, useNativeDriver: true }),
        Animated.timing(guidePulse, { toValue: 0, duration: 900, useNativeDriver: true }),
      ]),
    );
    guidePulseAnim.current = pulse;
    pulse.start();

    return () => {
      pulse.stop();
      guidePulseAnim.current = null;
    };
  }, [guidePulse, lastGuideMessageId]);

  useEffect(() => {
    const handleKeyboard = () => {
      setAutoScrollEnabledState(true);
      scrollToBottom(true, true);
    };
    const showSub = Keyboard.addListener('keyboardDidShow', handleKeyboard);
    const hideSub = Keyboard.addListener('keyboardDidHide', handleKeyboard);
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  useEffect(() => {
    let isMounted = true;

    const loadProgress = async () => {
      if (!quest || !questIdentifier) return;

      setLoadingProgress(true);

      if (!user) {
        setQuestProgress(null);
        setSavedSolutionLines([]);
        setCompletedStepIds([]);
        // Bootstrap fresh for non-logged-in users
        bootstrapSession([], 0);
        setLoadingProgress(false);
        return;
      }

      try {
        const progress = isPractice
          ? await getPracticeQuestProgress(user.uid, questIdentifier)
          : await getQuestProgress(user.uid, questIdentifier);
        if (!isMounted) return;
        if (progress) {
          setQuestProgress(progress);
          const savedLines = progress.lastCode ? progress.lastCode.split('\n') : [];
          const completedIds = progress.completedStepIds ?? [];
          setCompletedStepIds(completedIds);
          setSavedSolutionLines(savedLines);
          const startIndex = computeStartIndex(startMode, steps, completedIds);
          const resumeNote = isPractice
            ? startIndex > 0
              ? `Resuming at step ${startIndex + 1}.`
              : progress.completed && steps.length > 0
                ? 'Practice complete. Replay any drill.'
                : undefined
            : progress.completed && steps.length > 0
              ? 'Replay the walkthrough anytime. Rewards are already saved.'
              : startIndex > 0
                ? `Resuming at step ${startIndex + 1}.`
                : undefined;

          // Restore session state if available (preserves chat and exercise state)
          if (progress.sessionState && !progress.completed) {
            const { currentStepIndex: savedIndex, messages: savedMessages, assembledCodeLines: savedCode, lastOutputByStep: savedOutput } = progress.sessionState;
            
            // Restore messages (chat history)
            if (savedMessages && savedMessages.length > 0) {
              setMessages(savedMessages.map(m => ({
                id: m.id,
                role: m.role as ChatMessage['role'],
                text: m.text,
              })));
              messageIdCounter.current = savedMessages.length;
            }
            
            // Restore assembled code
            if (savedCode && savedCode.length > 0) {
              setAssembledCodeLines(savedCode);
            }
            
            // Restore output state
            if (savedOutput) {
              setLastOutputByStep(savedOutput);
            }
            
            // Restore step index
            if (typeof savedIndex === 'number' && savedIndex >= 0 && savedIndex < steps.length) {
              setCurrentStepIndex(savedIndex);
            } else {
              setCurrentStepIndex(startIndex);
              if (resumeNote) {
                setMessages((prev) => [...prev, makeChatMessage(makeMessageId('resume'), 'system', resumeNote)]);
              }
            }
          } else {
            // No session state, bootstrap normally
            bootstrapSession(savedLines.length ? savedLines : [], startIndex, resumeNote);
          }
        } else {
          // No progress record exists, bootstrap fresh
          setQuestProgress(null);
          setCompletedStepIds([]);
          bootstrapSession([], 0);
        }
      } catch (error) {
        console.error('Failed to load quest progress', error);
        // Bootstrap on error to ensure UI is usable
        bootstrapSession([], 0);
      } finally {
        if (isMounted) {
          setLoadingProgress(false);
        }
      }
    };

    loadProgress();

    return () => {
      isMounted = false;
    };
  }, [bootstrapSession, isPractice, makeChatMessage, makeMessageId, quest, questIdentifier, startMode, steps, user]);

  useEffect(() => {
    if (messages.length && autoScrollEnabled) {
      scrollToBottom();
    }
  }, [messages, autoScrollEnabled]);

  useEffect(() => {
    if (inputValue.length && autoScrollEnabled) {
      scrollToBottom();
    }
  }, [inputValue, autoScrollEnabled]);

  useEffect(() => {
    if (suppressAutoScroll) {
      const timer = setTimeout(() => setSuppressAutoScrollState(false), 250);
      return () => clearTimeout(timer);
    }
  }, [suppressAutoScroll]);

  useEffect(() => {
    return () => {
      if (scrollTimeout.current) {
        clearTimeout(scrollTimeout.current);
      }
    };
  }, []);

  useEffect(() => {
    return () => {
      if (quest?.id && hasInteractedRef.current && !completedRef.current && !isPractice) {
        void logQuestAbandoned(quest.id, lastStepIdRef.current, user?.uid);
      }
    };
  }, [isPractice, quest?.id, user?.uid]);

  useEffect(() => {
    Animated.parallel([
      Animated.timing(scrollToTopOpacity, {
        toValue: missionComplete ? 1 : 0,
        duration: 400,
        useNativeDriver: true,
      }),
      Animated.timing(inputButtonOpacity, {
        toValue: missionComplete ? 0 : 1,
        duration: 400,
        useNativeDriver: true,
      }),
    ]).start();
  }, [missionComplete, scrollToTopOpacity, inputButtonOpacity]);

  useEffect(() => {
    if (!currentStep) return;
    
    const promptText = currentStep.title
      ? `${currentStep.title}\n${currentStep.prompt}`
      : currentStep.prompt;
    setMessages((prev) => [
      ...prev,
      makeChatMessage(makeMessageId(`prompt-${currentStep.id}`), 'system', promptText),
    ]);
    setInputValue('');
    setSelectedOptionId(null);
    setTokenFillState({});
    setFailureCounts((prev) => ({ ...prev, [currentStep.id]: 0 }));
    setHintShownForStep((prev) => ({ ...prev, [currentStep.id]: false }));
    setLastOutputByStep((prev) => ({ ...prev, [currentStep.id]: null }));
  }, [currentStep, makeChatMessage, makeMessageId, sessionId]);

  const assembledCode = assembledCodeLines.join('\n');
  const recapLines = assembledCodeLines.length ? assembledCodeLines : savedSolutionLines;

  const clearOutputForStep = (stepId?: string | null) => {
    if (!stepId) return;
    setLastOutputByStep((prev) => {
      if (prev[stepId] === undefined || prev[stepId] === null) return prev;
      return { ...prev, [stepId]: null };
    });
  };

  const recordProgress = async (
    attempts: number,
    updates: Partial<QuestProgress> & Partial<PracticeQuestProgress>,
    lastCodeOverride?: string,
  ): Promise<void> => {
    if (!quest || !questIdentifier) return;
    const now = new Date();
    const nextCode = lastCodeOverride ?? assembledCode;
    const nextCompletedIds = updates.completedStepIds ?? completedStepIds;
    const baseCompleted = updates.completed ?? questProgress?.completed ?? false;
    const completedAt = updates.completedAt ?? questProgress?.completedAt ?? null;
    const lastAttemptAt = updates.lastAttemptAt ?? now;
    
    // Save session state for resuming later
    const sessionState = {
      currentStepIndex,
      messages: messages.map(m => ({ id: m.id, role: m.role, text: m.text })),
      assembledCodeLines,
      lastOutputByStep,
    };
    
    const practicePayload: PracticeQuestProgress = {
      id: questProgress?.id ?? `${user?.uid ?? 'guest'}_${quest.id}`,
      userId: user?.uid ?? 'guest',
      practiceQuestId: quest.id,
      completed: baseCompleted,
      attempts,
      lastAttemptAt,
      completedAt,
      rewardsClaimedAt:
        (updates as PracticeQuestProgress).rewardsClaimedAt ??
        (questProgress as PracticeQuestProgress | null)?.rewardsClaimedAt ??
        null,
      cosmeticRewardsClaimedAt:
        (updates as PracticeQuestProgress).cosmeticRewardsClaimedAt ??
        (questProgress as PracticeQuestProgress | null)?.cosmeticRewardsClaimedAt ??
        null,
      lastStepIndex: updates.lastStepIndex ?? currentStepIndex,
      lastCode: nextCode,
      completedStepIds: nextCompletedIds,
      sessionState,
    };

    const guidedPayload: QuestProgress = {
      id: questProgress?.id ?? `${user?.uid ?? 'guest'}_${quest.id}`,
      userId: user?.uid ?? 'guest',
      questId: quest.id,
      completed: baseCompleted,
      attempts,
      lastAttemptAt,
      completedAt,
      rewardsClaimedAt:
        (updates as QuestProgress).rewardsClaimedAt ??
        (questProgress as QuestProgress | null)?.rewardsClaimedAt ??
        null,
      cosmeticRewardsClaimedAt:
        (updates as QuestProgress).cosmeticRewardsClaimedAt ??
        (questProgress as QuestProgress | null)?.cosmeticRewardsClaimedAt ??
        null,
      lastCode: nextCode,
      completedStepIds: nextCompletedIds,
      sessionState,
    };

    setQuestProgress(isPractice ? practicePayload : guidedPayload);

    if (!user) return;

    try {
      if (isPractice) {
        await upsertPracticeQuestProgress(user.uid, quest.id, {
          completed: practicePayload.completed,
          completedAt: practicePayload.completedAt,
          lastAttemptAt: practicePayload.lastAttemptAt,
          attempts: practicePayload.attempts,
          lastStepIndex: practicePayload.lastStepIndex,
          lastCode: nextCode,
          completedStepIds: nextCompletedIds,
          rewardsClaimedAt: practicePayload.rewardsClaimedAt ?? null,
          cosmeticRewardsClaimedAt: practicePayload.cosmeticRewardsClaimedAt ?? null,
          sessionState,
        });
      } else {
        await upsertQuestProgress(user.uid, quest.id, {
          attempts,
          lastAttemptAt: now,
          lastCode: nextCode,
          completedStepIds: nextCompletedIds,
          sessionState,
          ...updates,
        });
      }
    } catch (err) {
      console.error('Failed to save quest progress', err);
    }
  };

  const handleGoBack = async () => {
    // Persist session state before navigating away so progress is not lost
    if (user && quest && questIdentifier && !questProgress?.completed) {
      try {
        await recordProgress(questProgress?.attempts ?? 0, {
          lastStepIndex: currentStepIndex,
        });
      } catch (err) {
        console.error('Failed to save session state on back navigation', err);
      }
    }

    const returnToParam = resolveParam(returnTo);
    const fromParam = resolveParam(from);
    if (returnToParam) {
      router.replace({
        pathname: String(returnToParam),
        params: fromParam ? { from: fromParam } : undefined,
      });
    } else if (isPractice) {
      router.replace('/(tabs)/quest-lab');
    } else {
      router.replace('/(tabs)/worlds');
    }
  };

  const handleCompletionRewards = async (attempts: number, latestCode: string) => {
    if (!quest) return;
    setSavedSolutionLines(latestCode.split('\n'));

    if (isPractice) {
      const completionAt = questProgress?.completedAt ?? new Date();
      const practiceMessage = user
        ? 'Practice complete! Progress saved separately from guided missions.'
        : 'Practice complete! Sign in to keep this progress synced.';
      setMessages((prev) => [
        ...prev,
        makeChatMessage(makeMessageId('practice-complete'), 'system', practiceMessage),
      ]);
      if (!user) {
        await recordProgress(attempts, { completed: true, completedAt: completionAt }, latestCode);
        return;
      }

      const alreadyClaimed = Boolean((questProgress as PracticeQuestProgress | null)?.rewardsClaimedAt);
      const updates: Partial<PracticeQuestProgress> = {
        completed: true,
        completedAt: completionAt,
        rewardsClaimedAt: (questProgress as PracticeQuestProgress | null)?.rewardsClaimedAt ?? completionAt,
      };

      await recordProgress(attempts, updates, latestCode);

      if (!alreadyClaimed && (questRewards.xp > 0 || questRewards.coins > 0)) {
        try {
          const profile = await getUserProfile(user.uid);
          await createOrUpdateUserProfile(user.uid, {
            totalXp: (profile?.totalXp ?? 0) + questRewards.xp,
            coins: (profile?.coins ?? 0) + questRewards.coins,
            lastActiveAt: new Date(),
          });
          await refreshCoins();
          const rewardParts = [];
          if (questRewards.xp > 0) rewardParts.push(`+${questRewards.xp} XP`);
          if (questRewards.coins > 0) rewardParts.push(`+${questRewards.coins} coins`);
          setMessages((prev) => [
            ...prev,
            makeChatMessage(
              makeMessageId('reward-practice'),
              'system',
              `Rewards added: ${rewardParts.join(', ')}.`,
            ),
          ]);
        } catch (error) {
          console.error('Failed to grant practice rewards', error);
        }
      }

      const cosmeticAlreadyClaimed = Boolean(
        (questProgress as PracticeQuestProgress | null)?.cosmeticRewardsClaimedAt,
      );
      if (!cosmeticAlreadyClaimed) {
        const cosmeticId = getNextMissionCosmeticId(ownedCosmeticIds, catalog);
        if (cosmeticId) {
          try {
            await grantCosmetic(user.uid, cosmeticId);
            await refreshCosmetics();
            const cosmetic = getCosmeticById(cosmeticId);
            setMessages((prev) => [
              ...prev,
              makeChatMessage(
                makeMessageId('reward-cosmetic-practice'),
                'system',
                `🎉 Cosmetic unlocked: ${cosmetic?.name ?? cosmeticId}.`,
              ),
            ]);
            await recordProgress(
              attempts,
              { ...updates, cosmeticRewardsClaimedAt: new Date() },
              latestCode,
            );
          } catch (error) {
            console.error('Failed to grant practice cosmetic reward', error);
          }
        }
      }

      return;
    }

    if (!user) {
      setMessages((prev) => [
        ...prev,
        makeChatMessage(
          makeMessageId('complete-guest'),
          'system',
          'Quest complete! Sign in to save your rewards and keep progress synced.',
        ),
      ]);
      await recordProgress(attempts, { completed: true, completedAt: new Date() }, latestCode);
      return;
    }

    const now = new Date();
    const alreadyClaimed = Boolean(questProgress?.rewardsClaimedAt);
    const cosmeticAlreadyClaimed = Boolean(
      (questProgress as QuestProgress | null)?.cosmeticRewardsClaimedAt,
    );
    const updates: Partial<QuestProgress> = {
      completed: true,
      completedAt: questProgress?.completedAt ?? now,
      rewardsClaimedAt: questProgress?.rewardsClaimedAt ?? now,
    };

    await recordProgress(attempts, updates, latestCode);

    if (!alreadyClaimed) {
      try {
        const profile = await getUserProfile(user.uid);
        await createOrUpdateUserProfile(user.uid, {
          totalXp: (profile?.totalXp ?? 0) + questRewards.xp,
          coins: (profile?.coins ?? 0) + questRewards.coins,
          lastActiveAt: new Date(),
        });
        await refreshCoins();
        setMessages((prev) => [
          ...prev,
          makeChatMessage(
            makeMessageId('reward'),
            'system',
            `Rewards added: +${questRewards.xp} XP, +${questRewards.coins} coins!`,
          ),
        ]);
      } catch (error) {
        console.error('Failed to grant quest rewards', error);
      }
    }

    if (!cosmeticAlreadyClaimed) {
      const cosmeticId = getNextMissionCosmeticId(ownedCosmeticIds, catalog);
      if (cosmeticId) {
        try {
          await grantCosmetic(user.uid, cosmeticId);
          await refreshCosmetics();
          const cosmetic = getCosmeticById(cosmeticId);
          setMessages((prev) => [
            ...prev,
            makeChatMessage(
              makeMessageId('reward-cosmetic'),
              'system',
              `🎉 Cosmetic unlocked: ${cosmetic?.name ?? cosmeticId}.`,
            ),
          ]);
          await recordProgress(
            attempts,
            { ...updates, cosmeticRewardsClaimedAt: new Date() },
            latestCode,
          );
        } catch (error) {
          console.error('Failed to grant cosmetic reward', error);
        }
      }
    }

    try {
      await markDailyActivity(user.uid);
      const claim = await attemptDailyChallengeClaim(user.uid, { type: 'quest', refId: quest.id });
      if (claim.rewardGranted) {
        setMessages((prev) => [
          ...prev,
          makeChatMessage(
            makeMessageId('daily-bonus'),
            'system',
            `Daily bonus secured: +${claim.xpAwarded ?? 50} XP, +${claim.coinsAwarded ?? 20} coins.`,
          ),
        ]);
      }
    } catch (error) {
      console.error('Failed to update daily streak/bonus', error);
    }
  };

  const handleReplayMission = () => {
    const preservedLines = assembledCodeLines.length ? assembledCodeLines : savedSolutionLines;
    setStartMode('mission');
    bootstrapSession(preservedLines, 0, 'Replay from step 1. Progress stays saved.');
  };

  const handleResetProgress = () => {
    if (!quest) return;
    const resetTitle = isPractice ? 'Reset practice progress?' : 'Reset mission progress?';
    const resetMessage = isPractice
      ? 'This clears your completion for this practice quest.'
      : 'This clears your completion for this mission. Rewards already claimed will stay saved.';
    Alert.alert(
      resetTitle,
      resetMessage,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Reset',
          style: 'destructive',
          onPress: async () => {
            setCompletedStepIds([]);
            setSavedSolutionLines([]);
            setAssembledCodeLines([]);
            setLastAddedLineIndex(null);
            setMessages([]); // Clear chat messages
            setLastOutputByStep({}); // Clear output history
            messageIdCounter.current = 0; // Reset message counter
            await recordProgress(questProgress?.attempts ?? 0, {
              completed: false,
              completedAt: null,
              ...(isPractice
                ? {}
                : { rewardsClaimedAt: (questProgress as QuestProgress | null)?.rewardsClaimedAt ?? null }),
              completedStepIds: [],
              sessionState: undefined, // Clear session state
            }, '');
            bootstrapSession([], 0, 'Progress reset. Start from step 1.');
          },
        },
      ],
    );
  };

  const handleStartModeSelect = (mode: StartMode) => {
    const targetIndex = computeStartIndex(mode, steps, completedStepIds);
    const preservedLines = assembledCodeLines.length ? assembledCodeLines : savedSolutionLines;
    setStartMode(mode);
    bootstrapSession(
      preservedLines,
      targetIndex,
      mode === 'repairOnly'
        ? 'Jumping to the next repair. Story steps stay optional.'
        : 'Mission flow resumed with story + repairs.',
    );
  };

  const triggerSuccessFeedback = () => {
    Animated.sequence([
      Animated.timing(successScale, { toValue: 1.03, duration: 120, useNativeDriver: true }),
      Animated.timing(successScale, { toValue: 1, duration: 120, useNativeDriver: true }),
    ]).start();

    if (Haptics.selectionAsync) {
      void Haptics.selectionAsync();
    }
  };

  const triggerCompletionCelebration = () => {
    if (fromDaily === '1') return;
    setShowCelebration(true);
    completionOpacity.setValue(0);
    Animated.sequence([
      Animated.timing(completionOpacity, { toValue: 1, duration: 200, useNativeDriver: true }),
      Animated.timing(completionOpacity, { toValue: 0, duration: 500, delay: 600, useNativeDriver: true }),
    ]).start(() => {
      setShowCelebration(false);
    });
  };

  const handleSubmit = async (step: QuestStep, submissionText: string, selectedValue?: string) => {
    if (submitting) return;
    setAutoScrollEnabledState(true);
    setSubmitting(true);
    clearOutputForStep(step.id);

    const userMessageText = submissionText || selectedValue || 'Continue';
    setMessages((prev) => [
      ...prev,
      makeChatMessage(makeMessageId(`user-${step.id}`), 'user', userMessageText),
    ]);

    hasInteractedRef.current = true;
    lastStepIdRef.current = step.id;

    const result = validateStep(step, submissionText, selectedValue, tokenFillState, {
      previousFailures: failureCounts[step.id] ?? 0,
    });

    const newAttempts = (questProgress?.attempts ?? 0) + 1;

    if (!result.ok) {
      await recordProgress(newAttempts, {
        completed: questProgress?.completed ?? missionComplete,
        completedStepIds,
      });
      const nextFailCount = (failureCounts[step.id] ?? 0) + 1;
      setFailureCounts((prev) => ({ ...prev, [step.id]: nextFailCount }));

      const hintUnlocked = result.hintUnlocked ?? nextFailCount >= (step.hintAfterAttempts ?? 5);
      const shouldShowHint = hintUnlocked && !hintShownForStep[step.id];
      const baseHint =
        step.errorHints && step.errorHints.length > 0
          ? step.errorHints[Math.min(step.errorHints.length - 1, 1)] ?? step.errorHints[0]
          : null;
      const deepHint =
        baseHint ??
        'Look at the prompt again, then rebuild the line step by step (keyword, name, operator, value).';

      setMessages((prev) => [
        ...prev,
        makeChatMessage(makeMessageId(`hint-${step.id}`), 'system', result.feedback),
        ...(shouldShowHint
          ? [
              makeChatMessage(
                makeMessageId(`tip-${step.id}`),
                'system',
                result.feedback === deepHint
                  ? `Got stuck? Try this: ${deepHint}`
                  : `Got stuck? Here’s a different clue: ${deepHint}`,
              ),
            ]
          : []),
      ]);

      if (shouldShowHint) {
        setHintShownForStep((prev) => ({ ...prev, [step.id]: true }));
      }

      if (!isPractice && quest && nextFailCount >= 2) {
        void logQuestStepFailed(quest.id, step.id, nextFailCount, user?.uid);
      }

      setSubmitting(false);
      return;
    }

    const updatedLines = result.appendLine
      ? [...assembledCodeLines, result.appendLine]
      : [...assembledCodeLines];
    setAssembledCodeLines(updatedLines);
    setLastAddedLineIndex(result.appendLine ? updatedLines.length - 1 : null);
    const wasCompleteBefore = missionComplete;
    const nextCompleted = new Set(completedStepIds);
    nextCompleted.add(step.id);
    const nextCompletedIds = Array.from(nextCompleted);
    setCompletedStepIds(nextCompletedIds);

    if (result.output) {
      setLastOutputByStep((prev) => ({ ...prev, [step.id]: result.output }));
    }

    const allCompletedNow = steps.length > 0 && nextCompleted.size >= steps.length;
    const newlyCompleted = allCompletedNow && !wasCompleteBefore;
    const completionAt = allCompletedNow ? questProgress?.completedAt ?? new Date() : questProgress?.completedAt ?? null;
    if (allCompletedNow && !newlyCompleted) {
      completedRef.current = true;
    }

    await recordProgress(
      newAttempts,
      {
        completed: (allCompletedNow || questProgress?.completed) ?? false,
        completedAt: completionAt,
        rewardsClaimedAt: questProgress?.rewardsClaimedAt ?? null,
        completedStepIds: nextCompletedIds,
      },
      updatedLines.join('\n'),
    );

    triggerSuccessFeedback();

    setMessages((prev) => [
      ...prev,
      makeChatMessage(makeMessageId(`ok-${step.id}`), 'system', result.feedback),
    ]);

    if (newlyCompleted) {
      setMessages((prev) => [
        ...prev,
        makeChatMessage(
          makeMessageId('complete'),
          'system',
          isPractice
            ? 'Practice complete! Replay the drill anytime.'
            : 'Quest completed! Your helper is ready to use.',
        ),
      ]);
      const duration = sessionStartRef.current ? Date.now() - sessionStartRef.current : 0;
      if (quest) {
        completedRef.current = true;
        if (!isPractice) {
          void logQuestCompleted(quest.id, newAttempts, duration, user?.uid);
        }
      }
      await handleCompletionRewards(newAttempts, updatedLines.join('\n'));
      triggerCompletionCelebration();
      setCurrentStepIndex(steps.length);
      if (fromDaily === '1' && returnTo && !redirectedAfterDailyRef.current) {
        redirectedAfterDailyRef.current = true;
        router.replace(String(returnTo));
      }
    } else if (allCompletedNow) {
      setCurrentStepIndex((prev) => Math.min(prev + 1, Math.max(steps.length - 1, 0)));
    } else {
      setCurrentStepIndex((prev) => Math.min(prev + 1, Math.max(steps.length - 1, 0)));
    }

    setSubmitting(false);
  };

  const handleOptionSelect = (step: QuestStep, optionId: string) => {
    if (submitting) return;
    setAutoScrollEnabledState(true);
    const option = step.options?.find((opt) => opt.id === optionId);
    if (!option) return;
    setSelectedOptionId(optionId);
    void handleSubmit(step, option.label, option.value);
  };

  const handleTokenFill = (step: QuestStep, token: string) => {
    const targetId = nextBlankId(step, tokenFillState);
    if (!targetId) return;
    setAutoScrollEnabledState(true);
    clearOutputForStep(step.id);
    setTokenFillState((prev) => ({ ...prev, [targetId]: token }));
  };

  const handleTokenCheck = (step: QuestStep) => {
    if (submitting) return;
    void handleSubmit(step, formatTemplate(step, tokenFillState));
  };

  const scrollToTop = () => {
    scrollRef.current?.scrollTo({ y: 0, animated: true });
  };

  const scrollToBottom = (animated = true, force = false) => {
    if (suppressAutoScrollRef.current || scrollPending.current || (!autoScrollEnabledRef.current && !force)) return;
    scrollPending.current = true;
    if (scrollTimeout.current) {
      clearTimeout(scrollTimeout.current);
    }
    scrollTimeout.current = setTimeout(() => {
      scrollRef.current?.scrollToEnd({ animated });
      scrollPending.current = false;
      scrollTimeout.current = null;
    }, 0);
  };

  const renderCodePreview = (
    lines: string[],
    highlightIndex: number | null,
    emptyText: string,
  ) => {
    if (!lines.length) {
      return <Text style={styles.helperText}>{emptyText}</Text>;
    }

    return (
      <View style={styles.codeLines}>
        {lines.map((line, idx) => (
          <View
            key={`${idx}-${line}-${idx}`}
            style={[styles.codeLineRow, highlightIndex === idx && styles.codeLineHighlight]}
          >
            <Text
              style={[
                styles.codeText,
                highlightIndex === idx && styles.codeLineTextHighlight,
              ]}
            >
              {line || ' '}
            </Text>
          </View>
        ))}
      </View>
    );
  };

  const renderInputForStep = (step: QuestStep | undefined) => {
    if (!step) return null;
    const stepType: QuestStepType = step.stepType;
    switch (stepType) {
      case 'text':
        return (
          <Pressable
            onPress={() => handleSubmit(step, 'Got it')}
            style={({ pressed }) => [
              styles.primaryButton,
              pressed && { opacity: 0.9, transform: [{ scale: 0.99 }] },
            ]}
          >
            <Text style={styles.primaryButtonText}>Continue</Text>
          </Pressable>
        );
      case 'expect_exact':
      case 'expect_regex':
        return (
          <View style={styles.inputRow}>
            <TextInput
              style={styles.textInput}
              placeholder="Type your quick answer"
              placeholderTextColor="#6B7280"
              value={inputValue}
              onChangeText={(text) => {
                setInputValue(text);
                clearOutputForStep(step.id);
              }}
              multiline
              autoCapitalize="none"
              autoCorrect={false}
              onFocus={() => {
                setAutoScrollEnabledState(true);
                scrollToBottom(true, true);
              }}
              onContentSizeChange={() => {
                if (autoScrollEnabled) scrollToBottom();
              }}
            />
            <Pressable
              onPress={!submitting && inputValue.trim() ? () => handleSubmit(step, inputValue) : undefined}
              style={({ pressed }) => [
                styles.sendButton,
                (!inputValue.trim() || submitting) && { opacity: 0.5 },
                pressed && inputValue.trim() && !submitting && { transform: [{ scale: 0.97 }] },
              ]}
            >
              <FontAwesome name="send" size={16} color="#E5E7EB" />
            </Pressable>
          </View>
        );
      case 'pick_one':
        return (
          <View style={styles.optionGrid}>
            {step.options?.map((option) => {
              const selected = selectedOptionId === option.id;
              return (
                <Pressable
                  key={option.id}
                  onPress={() => handleOptionSelect(step, option.id)}
                  style={({ pressed }) => [
                    styles.optionPill,
                    selected && styles.optionPillSelected,
                    pressed && { opacity: 0.9, transform: [{ scale: 0.98 }] },
                  ]}
                >
                  <Text style={[styles.optionText, selected && styles.optionTextSelected]}>{option.label}</Text>
                </Pressable>
              );
            })}
          </View>
        );
      case 'pick_tokens': {
        const filledTemplate = formatTemplate(step, tokenFillState);
        const usedTokenCounts = Object.values(tokenFillState).reduce<Record<string, number>>(
          (acc, token) => {
            acc[token] = (acc[token] ?? 0) + 1;
            return acc;
          },
          {},
        );
        const usedTracker: Record<string, number> = {};
        return (
          <View style={{ gap: 12 }}>
            <View style={styles.codeBlock}>
              <Text style={styles.codeText}>{filledTemplate}</Text>
            </View>
            <View style={styles.tokenRow}>
              {step.tokens?.map((token, index) => {
                const usedCount = usedTokenCounts[token] ?? 0;
                const seenCount = usedTracker[token] ?? 0;
                const isUsed = seenCount < usedCount;
                usedTracker[token] = seenCount + 1;

                if (isUsed) {
                  return (
                    <View key={`token-${index}`} style={[styles.tokenChip, styles.tokenChipUsed]}>
                      <Text style={[styles.tokenText, styles.tokenTextUsed]}>{token}</Text>
                    </View>
                  );
                }

                return (
                  <Pressable
                    key={`token-${index}`}
                    onPress={() => handleTokenFill(step, token)}
                    style={({ pressed }) => [
                      styles.tokenChip,
                      pressed && { opacity: 0.9, transform: [{ scale: 0.97 }] },
                    ]}
                  >
                    <Text style={styles.tokenText}>{token}</Text>
                  </Pressable>
                );
              })}
            </View>
            <View style={styles.tokenActions}>
              <Pressable
                onPress={() => {
                  setTokenFillState({});
                  clearOutputForStep(step.id);
                }}
                style={({ pressed }) => [
                  styles.secondaryButton,
                  pressed && { opacity: 0.9, transform: [{ scale: 0.99 }] },
                ]}
              >
                <Text style={styles.secondaryButtonText}>Clear</Text>
              </Pressable>
              <Pressable
                onPress={() => handleTokenCheck(step)}
                style={({ pressed }) => [
                  styles.primaryButton,
                  styles.primaryButtonSmall,
                  pressed && { opacity: 0.9, transform: [{ scale: 0.99 }] },
                ]}
              >
                <Text style={styles.primaryButtonText}>Check</Text>
              </Pressable>
            </View>
          </View>
        );
      }
      default:
        return null;
    }
  };

  if (loadingQuest || loadingProgress) {
    return (
      <SafeAreaView style={[styles.safeArea, { padding: 16 }]} edges={['top']}>
        <LinearGradient
          colors={colors.gradient as [string, string, ...string[]]}
          style={styles.backgroundGradient}
          start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
    />
    <View style={styles.centered}>
      <Text style={styles.heading}>{loadingQuest ? 'Loading quest…' : 'Restoring progress…'}</Text>
      <Text style={styles.subheading}>{loadingQuest ? 'Fetching the steps for you.' : 'Getting you back on track.'}</Text>
    </View>
  </SafeAreaView>
);
  }

  if (!quest || !questWithSteps) {
    const isPracticeQuest = Boolean(practiceQuestIdParam);
    const errorMessage = isPracticeQuest
      ? 'This practice quest could not be loaded. It may not exist or may not be published yet.'
      : 'This quest could not be loaded. It may not exist or may not be published yet.';
    const actionMessage = isPracticeQuest
      ? 'Return to Quest Lab to pick a practice challenge.'
      : 'Return to Worlds to pick a mission.';
    
    return (
      <SafeAreaView style={[styles.safeArea, { padding: 16 }]} edges={['top']}>
        <LinearGradient
          colors={colors.gradient as [string, string, ...string[]]}
          style={styles.backgroundGradient}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
        />
        <View style={styles.centered}>
          <Pressable
            onPress={handleGoBack}
            style={({ pressed }) => [
              styles.backButton,
              { marginBottom: 20 },
              pressed && { opacity: 0.85, transform: [{ scale: 0.98 }] },
            ]}
          >
            <FontAwesome name="chevron-left" size={16} color={theme === 'dark' ? '#E5E7EB' : colors.textPrimary} />
            <Text style={[styles.heading, { marginLeft: 8 }]}>Back</Text>
          </Pressable>
          <Text style={styles.heading}>Quest not found</Text>
          <Text style={styles.subheading}>{errorMessage}</Text>
          <Text style={[styles.subheading, { marginTop: 8 }]}>{actionMessage}</Text>
        </View>
      </SafeAreaView>
    );
  }

  const completed = missionComplete || questProgress?.completed;

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <LinearGradient
        colors={colors.gradient as [string, string, ...string[]]}
        style={styles.backgroundGradient}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
      />
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={0}
      >
        <ScrollView
          ref={scrollRef}
          contentContainerStyle={[
            styles.scrollContent,
            {
              paddingTop: (insets?.top ?? 0) + 16,
              paddingBottom: (insets?.bottom ?? 0) + 16,
            },
          ]}
          keyboardShouldPersistTaps="handled"
          onContentSizeChange={() => {
            if (!suppressAutoScroll) {
              scrollToBottom();
            }
          }}
        >
          <View style={styles.headerRow}>
            <View style={styles.headerLeft}>
              <Pressable
                accessibilityRole="button"
                onPress={handleGoBack}
                style={({ pressed }) => [
                  styles.backButton,
                  pressed && { opacity: 0.85, transform: [{ scale: 0.98 }] },
                ]}
              >
                <FontAwesome name="chevron-left" size={16} color={theme === 'dark' ? '#E5E7EB' : colors.textPrimary} />
              </Pressable>
              <Text style={styles.heading}>{quest.title}</Text>
            </View>
            <CoinPill coins={coins} />
          </View>

          <View style={[styles.card, styles.heroShell]}>
            <LinearGradient
              colors={theme === 'dark' 
                ? ['#111936', '#0B122A', '#0A0F24']
                : [`${colors.accent}25`, 'rgba(34,211,238,0.08)', 'rgba(255,255,255,0.95)']
              }
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.heroGradient}
            >
              <View style={styles.heroTopRow}>
                <Text style={styles.heroBadge}>{isPractice ? 'Practice' : 'Mission'}</Text>
                <View style={styles.heroProgressPill}>
                  <Text style={styles.heroProgressText}>
                    Step {displayStepNumber} / {steps.length || 1}
                  </Text>
                </View>
              </View>
              <Text style={styles.cardTitle}>{quest.title}</Text>
              <Text style={styles.cardDescription}>
                {'longDescription' in questWithSteps && questWithSteps.longDescription
                  ? questWithSteps.longDescription
                  : questWithSteps.description}
              </Text>
              <View style={styles.pillsRow}>
                <View style={[styles.pill, styles.difficultyPill]}>
                  <Text style={styles.pillText}>{quest.difficulty}</Text>
                </View>
                {isPractice ? (
                  <>
                    <View style={[styles.pill, styles.rewardPill]}>
                      <Text style={styles.pillText}>Practice run</Text>
                    </View>
                    <View style={[styles.pill, styles.vibePill]}>
                      <Text style={styles.pillText}>Separate progress</Text>
                    </View>
                  </>
                ) : (
                  <>
                    <View style={[styles.pill, styles.rewardPill]}>
                      <Text style={styles.pillText}>+{questRewards.xp} XP</Text>
                    </View>
                    <View style={[styles.pill, styles.rewardPill]}>
                      <Text style={styles.pillText}>+{questRewards.coins} coins</Text>
                    </View>
                    <View style={[styles.pill, styles.vibePill]}>
                      <Text style={styles.pillText}>Chill pace</Text>
                    </View>
                  </>
                )}
              </View>
              <View style={styles.heroProgressBar}>
                <View style={[styles.heroProgressFill, { width: `${Math.max(progressPercent, steps.length ? 8 : 0)}%` }]} />
              </View>
              <Text style={styles.heroHint}>
                {isPractice
                  ? 'Practice runs do not affect world progress.'
                  : 'Designed for beginners: shorter text, big visuals, steady rewards.'}
              </Text>
              {!user && (
                <Text style={[styles.helperText, styles.heroHelperText]}>
                  {isPractice
                    ? 'Not signed in. You can still solve this practice quest, but progress will stay on this device.'
                    : 'Not signed in. You can still solve this quest, but progress and rewards won’t be saved.'}
                </Text>
              )}
              <View style={styles.modeRow}>
                <Pressable
                  onPress={() => handleStartModeSelect('mission')}
                  style={[
                    styles.modePill,
                    startMode === 'mission' && styles.modePillActive,
                  ]}
                >
                  <Text style={[styles.modePillTitle, startMode === 'mission' && styles.modePillTitleActive]}>
                    Continue mission
                  </Text>
                  <Text style={styles.modePillSubtitle}>Story + intel + all repairs</Text>
                </Pressable>
                <Pressable
                  onPress={() => handleStartModeSelect('repairOnly')}
                  style={[
                    styles.modePill,
                    startMode === 'repairOnly' && styles.modePillActive,
                  ]}
                >
                  <Text style={[styles.modePillTitle, startMode === 'repairOnly' && styles.modePillTitleActive]}>
                    Next repair only
                  </Text>
                  <Text style={styles.modePillSubtitle}>Skip story, jump to code</Text>
                </Pressable>
              </View>
              {missionComplete && (
                <View style={styles.completeBanner}>
                  <Text style={styles.completeBannerTitle}>
                    {isPractice ? 'Practice completed' : 'Mission already completed'}
                  </Text>
                  <Text style={styles.completeBannerText}>
                    {isPractice
                      ? 'Replay any step. Practice progress is separate from world missions.'
                      : 'Replay any step. Rewards stay safe unless you reset progress.'}
                  </Text>
                  <View style={styles.completeBannerActions}>
                    <Pressable
                      onPress={handleReplayMission}
                      style={({ pressed }) => [
                        styles.secondaryButton,
                        styles.bannerButton,
                        pressed && { opacity: 0.9 },
                      ]}
                    >
                      <Text style={styles.secondaryButtonText}>
                        {isPractice ? 'Replay practice' : 'Replay mission'}
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={handleResetProgress}
                      style={({ pressed }) => [
                        styles.secondaryButton,
                        styles.bannerDestructive,
                        pressed && { opacity: 0.9 },
                      ]}
                    >
                      <Text style={[styles.secondaryButtonText, styles.bannerDestructiveText]}>
                        {isPractice ? 'Reset practice' : 'Reset progress'}
                      </Text>
                    </Pressable>
                  </View>
                </View>
              )}
            </LinearGradient>
            <View style={styles.heroGlowOne} />
            <View style={styles.heroGlowTwo} />
          </View>

          <View style={styles.card}>
            <Pressable
              style={styles.cardHeaderRow}
              onPress={() => {
                setSuppressAutoScrollState(true);
                setCodeCollapsed((prev) => !prev);
              }}
            >
              <View>
                <Text style={styles.cardLabel}>Build log</Text>
                <Text style={styles.cardTitleSmall}>Watch the code grow with each win</Text>
              </View>
              <FontAwesome
                name={codeCollapsed ? 'chevron-down' : 'chevron-up'}
                size={14}
                color={theme === 'dark' ? '#E5E7EB' : colors.textSecondary}
              />
            </Pressable>
            {!codeCollapsed && (
              <View style={styles.codeBlock}>
                {renderCodePreview(
                  assembledCodeLines,
                  lastAddedLineIndex,
                  'Your code will appear here as you clear steps.',
                )}
                {savedSolutionLines.length > 0 && (
                  <View style={styles.savedCodeSection}>
                    <Text style={styles.savedCodeLabel}>Saved solution from your last completion</Text>
                    {renderCodePreview(savedSolutionLines, null, 'No saved code yet.')}
                  </View>
                )}
              </View>
            )}
          </View>

          <View style={styles.card}>
            <View style={styles.cardHeaderRow}>
              <View style={styles.cardHeaderText}>
                <Text style={styles.cardLabel}>Mission rail</Text>
                <Text style={styles.cardTitleSmall} numberOfLines={2}>
                  Swipe to peek ahead without the scroll fatigue
                </Text>
              </View>
              <View style={styles.railProgressPill}>
                <Text style={styles.railProgressText} numberOfLines={1}>
                  {progressPercent}% ready
                </Text>
              </View>
            </View>
            <View style={styles.progressTrack}>
              <View style={[styles.progressFill, { width: `${Math.max(progressPercent, steps.length ? 6 : 0)}%` }]} />
            </View>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.stepRail}
            >
              {steps.map((step, idx) => {
                const isDone = missionComplete || completedStepSet.has(step.id);
                const isActive = idx === currentStepIndex && !isDone;
                const status = isDone ? 'done' : isActive ? 'active' : 'pending';
                const codeLine = recapLines[idx];
                const statusLabel = status === 'done' ? 'Cleared' : status === 'active' ? 'Live' : 'Next';
                return (
                  <View
                    key={step.id}
                    style={[
                      styles.stepCard,
                      status === 'done' && styles.stepCardDone,
                      status === 'active' && styles.stepCardActive,
                    ]}
                  >
                    <View style={styles.stepCardHeader}>
                      <Text style={styles.stepCardIndex}>#{idx + 1}</Text>
                      <Text
                        style={[
                          styles.stepCardStatus,
                          status === 'done' && styles.stepCardStatusDone,
                          status === 'active' && styles.stepCardStatusActive,
                        ]}
                      >
                        {statusLabel}
                      </Text>
                    </View>
                    <Text style={styles.stepCardPrompt} numberOfLines={2}>
                      {step.prompt}
                    </Text>
                    {codeLine && (
                      <Text style={styles.stepCardCode} numberOfLines={1}>
                        {codeLine}
                      </Text>
                    )}
                  </View>
                );
              })}
            </ScrollView>
          </View>

          <View style={styles.card}>
            <View style={styles.cardHeaderRow}>
              <View>
                <Text style={styles.cardLabel}>Mission control</Text>
                <Text style={styles.cardTitleSmall}>
                  Step {displayStepNumber} of {steps.length} • {progressPercent}% synced
                </Text>
              </View>
              <View style={styles.chatHeaderActions}>
                {completed && <Text style={styles.completeBadge}>Completed</Text>}
                <Pressable onPress={handleReplayMission} style={({ pressed }) => pressed && { opacity: 0.8 }}>
                  <Text style={styles.replayLink}>Replay</Text>
                </Pressable>
              </View>
            </View>
            <View style={styles.promptHighlight}>
              <View style={styles.promptChips}>
                <Text style={styles.promptChip}>Live step</Text>
                <Text style={[styles.promptChip, styles.promptChipSecondary]}>No walls of text</Text>
              </View>
              <Text style={styles.promptText}>
                {currentStep
                  ? currentStep.title
                    ? `${currentStep.title}\n${currentStep.prompt}`
                    : currentStep.prompt
                  : 'Mission complete! Jump back in anytime to speed-run it.'}
              </Text>
              <Text style={styles.helperText}>Send a quick reply or tap a choice—your guide stays chill.</Text>
            </View>
            {completed && (
              <Text style={[styles.helperText, { marginBottom: 10 }]}>
                Re-run the steps to watch the code rebuild. Rewards stay saved.
              </Text>
            )}
            {showCelebration && (
              <Animated.View style={[styles.celebrationOverlay, { opacity: completionOpacity }]}>
                <View
                  style={[
                    styles.celebrationDot,
                    { backgroundColor: colors.accent, transform: [{ translateY: -3 }] },
                  ]}
                />
                <View style={[styles.celebrationDot, { backgroundColor: '#34D399', transform: [{ translateY: 2 }] }]} />
                <View style={[styles.celebrationDot, { backgroundColor: '#FCD34D', transform: [{ translateY: -1 }] }]} />
              </Animated.View>
            )}
            <View style={styles.messagesContainer}>
              {visibleMessages.map((message) => {
                const isGuide = message.role === 'system';
                const isLastGuide = isGuide && message.id === lastGuideMessageId;

                return (
                  <Animated.View
                    key={message.id}
                    style={[
                      styles.messageBubble,
                      isGuide ? styles.assistantBubble : styles.userBubble,
                      (isRewardMessage(message.id) || isCompletionMessage(message.id)) && styles.rewardBubble,
                      isErrorMessage(message.id) && styles.errorBubble,
                      isLastGuide && styles.lastGuideBubble,
                      isLastGuide && { transform: [{ scale: guidePulseScale }] },
                    ]}
                  >
                    {isLastGuide ? (
                      <Animated.View
                        pointerEvents="none"
                        style={[
                          styles.lastGuideGlow,
                          { opacity: guidePulseOpacity, transform: [{ scale: guidePulseScale }] },
                        ]}
                      />
                    ) : null}
                    <Text style={styles.messageRole}>{isGuide ? 'Guide' : 'You'}</Text>
                    <Text
                      style={[
                        styles.messageText,
                        (isRewardMessage(message.id) || isCompletionMessage(message.id)) && styles.rewardText,
                        isErrorMessage(message.id) && styles.errorText,
                      ]}
                    >
                      {message.text}
                    </Text>
                  </Animated.View>
                );
              })}
            </View>
            <Animated.View style={[styles.inlineCodePreview, { transform: [{ scale: successScale }] }]}>
              <View style={styles.inlineCodeHeader}>
                <Text style={styles.cardLabel}>Live code</Text>
                {lastAddedLineIndex !== null && <Text style={styles.inlineCodeBadge}>Updated</Text>}
              </View>
              {renderCodePreview(
                assembledCodeLines,
                lastAddedLineIndex,
                'Follow the steps to see the code assemble here.',
              )}
            </Animated.View>
            {currentOutput?.kind === 'console' && (
              <View style={styles.outputCard}>
                <Text style={styles.cardLabel}>Ship Console</Text>
                <View style={styles.consoleLines}>
                  {(currentOutput.lines ?? ['(no output)']).map((line, idx) => (
                    <Text key={`${currentStep?.id ?? 'output'}-${idx}`} style={styles.consoleText}>
                      {line}
                    </Text>
                  ))}
                </View>
              </View>
            )}
            {currentOutput?.kind === 'alert' && (
              <View style={styles.alertCard}>
                <Text style={styles.cardLabel}>Alert Preview</Text>
                <View style={styles.alertBubble}>
                  <Text style={styles.alertTitle}>Alert</Text>
                  <Text style={styles.alertMessage}>{currentOutput.message ?? ''}</Text>
                </View>
              </View>
            )}
            <View style={{ position: 'relative', minHeight: 68 }}>
              <Animated.View style={{ opacity: inputButtonOpacity }}>
                {renderInputForStep(currentStep)}
              </Animated.View>
              <Animated.View 
                style={[
                  { opacity: scrollToTopOpacity },
                  styles.scrollToTopContainer,
                ]}
                pointerEvents={missionComplete ? 'auto' : 'none'}
              >
                <Pressable
                  onPress={scrollToTop}
                  style={({ pressed }) => [
                    styles.scrollToTopButton,
                    pressed && { opacity: 0.8, transform: [{ scale: 0.9 }] },
                  ]}
                >
                  <FontAwesome name="arrow-up" size={16} color="#FFFFFF" />
                </Pressable>
              </Animated.View>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const createStyles = (colors: ThemeTokens, theme: ThemeName) => StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: theme === 'dark' ? '#050816' : colors.background,
  },
  backgroundGradient: {
    ...StyleSheet.absoluteFillObject,
    opacity: 0.9,
  },
  scrollContent: {
    paddingHorizontal: 16,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
    justifyContent: 'space-between',
    gap: 12,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  backButton: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: theme === 'dark' ? '#111827' : colors.card,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
  },
  heading: {
    color: colors.textPrimary,
    fontSize: 22,
    fontWeight: '800',
    flex: 1,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  subheading: {
    color: colors.textSecondary,
    fontSize: 15,
    marginTop: 4,
    textAlign: 'center',
  },
  card: {
    backgroundColor: theme === 'dark' ? '#0B1021' : colors.card,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: theme === 'dark' ? '#111827' : colors.border,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    marginBottom: 14,
    position: 'relative',
    overflow: 'visible',
  },
  cardLabel: {
    color: colors.textSecondary,
    fontSize: 13,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginBottom: 6,
  },
  cardTitle: {
    color: theme === 'dark' ? '#F3F4F6' : colors.textPrimary,
    fontSize: 18,
    fontWeight: '800',
    marginBottom: 6,
  },
  cardTitleSmall: {
    color: theme === 'dark' ? '#D1D5DB' : colors.textSecondary,
    fontSize: 14,
    fontWeight: '600',
  },
  cardDescription: {
    color: theme === 'dark' ? '#D1D5DB' : colors.textSecondary,
    fontSize: 14,
    lineHeight: 20,
  },
  heroShell: {
    padding: 0,
    borderWidth: 0,
    backgroundColor: 'transparent',
  },
  heroGradient: {
    borderRadius: 18,
    padding: 18,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  heroTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  heroBadge: {
    color: colors.accent,
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  heroProgressPill: {
    backgroundColor: theme === 'dark' ? '#0F172A' : 'rgba(255, 255, 255, 0.8)',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: colors.border,
  },
  heroProgressText: {
    color: colors.textPrimary,
    fontWeight: '800',
    fontSize: 12,
  },
  vibePill: {
    backgroundColor: theme === 'dark' ? '#111827' : 'rgba(255, 255, 255, 0.8)',
    borderColor: colors.border,
  },
  heroProgressBar: {
    height: 10,
    borderRadius: 10,
    backgroundColor: theme === 'dark' ? '#0E1426' : 'rgba(0, 0, 0, 0.08)',
    borderWidth: 1,
    borderColor: theme === 'dark' ? '#111827' : colors.border,
    marginTop: 12,
    marginBottom: 8,
    overflow: 'hidden',
  },
  heroProgressFill: {
    height: '100%',
    backgroundColor: colors.accent,
    borderRadius: 10,
  },
  heroHint: {
    color: colors.textPrimary,
    fontWeight: '700',
    fontSize: 13,
    marginTop: 8,
  },
  heroHelperText: {
    marginTop: 8,
  },
  modeRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 12,
  },
  modePill: {
    flex: 1,
    backgroundColor: theme === 'dark' ? '#0F172A' : 'rgba(255, 255, 255, 0.85)',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.border,
  },
  modePillActive: {
    borderColor: colors.accent,
    backgroundColor: theme === 'dark' ? withAlpha(colors.accent, 0.16) : withAlpha(colors.accent, 0.12),
  },
  modePillTitle: {
    color: colors.textPrimary,
    fontWeight: '800',
    fontSize: 13,
  },
  modePillTitleActive: {
    color: colors.accent,
  },
  modePillSubtitle: {
    color: colors.textSecondary,
    fontSize: 12,
    marginTop: 2,
  },
  completeBanner: {
    marginTop: 12,
    backgroundColor: theme === 'dark' ? '#0C1224' : 'rgba(209, 250, 229, 0.7)',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#10B981',
    padding: 12,
    gap: 6,
  },
  completeBannerTitle: {
    color: theme === 'dark' ? '#D1FAE5' : '#047857',
    fontWeight: '800',
    fontSize: 14,
  },
  completeBannerText: {
    color: colors.textSecondary,
    fontSize: 13,
    lineHeight: 18,
  },
  completeBannerActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  bannerButton: {
    flex: 1,
  },
  bannerDestructive: {
    flex: 1,
    backgroundColor: theme === 'dark' ? '#1C0F13' : 'rgba(254, 226, 226, 0.9)',
    borderColor: '#EF4444',
  },
  bannerDestructiveText: {
    color: colors.danger,
    fontWeight: '700',
  },
  heroGlowOne: {
    position: 'absolute',
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: withAlpha(colors.accent, 0.33),
    top: -20,
    right: -30,
    opacity: 0.6,
    pointerEvents: 'none',
  },
  heroGlowTwo: {
    position: 'absolute',
    width: 110,
    height: 110,
    borderRadius: 55,
    backgroundColor: withAlpha(colors.accentSecondary, 0.27),
    bottom: -30,
    left: -20,
    opacity: 0.5,
    pointerEvents: 'none',
  },
  scrollToTopContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  scrollToTopButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 16,
    marginBottom: 12,
    borderWidth: 2,
    borderColor: withAlpha(colors.accent, 0.65),
    shadowColor: colors.accent,
    shadowOpacity: 0.4,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
  },
  pillsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 10,
    flexWrap: 'wrap',
  },
  pill: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
  },
  difficultyPill: {
    backgroundColor: theme === 'dark' ? '#111827' : 'rgba(241, 245, 249, 0.9)',
  },
  rewardPill: {
    backgroundColor: theme === 'dark' ? '#1F2937' : 'rgba(241, 245, 249, 0.9)',
  },
  pillText: {
    color: colors.textPrimary,
    fontWeight: '700',
    fontSize: 12,
    textTransform: 'capitalize',
  },
  helperText: {
    color: colors.textSecondary,
    fontSize: 13,
    lineHeight: 18,
  },
  railProgressText: {
    color: colors.textPrimary,
    fontWeight: '800',
    fontSize: 12.5,
  },
  railProgressPill: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: theme === 'dark' ? '#111827' : 'rgba(255, 255, 255, 0.8)',
    borderWidth: 1,
    borderColor: colors.border,
  },
  progressTrack: {
    height: 8,
    borderRadius: 8,
    backgroundColor: theme === 'dark' ? '#0D1122' : 'rgba(0, 0, 0, 0.08)',
    borderWidth: 1,
    borderColor: theme === 'dark' ? '#111827' : colors.border,
    overflow: 'hidden',
    marginBottom: 14,
  },
  progressFill: {
    height: '100%',
    backgroundColor: colors.accent,
  },
  stepRail: {
    flexDirection: 'row',
    gap: 12,
  },
  stepCard: {
    width: 220,
    backgroundColor: theme === 'dark' ? '#0D1222' : 'rgba(255, 255, 255, 0.9)',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 12,
    gap: 8,
  },
  stepCardDone: {
    borderColor: '#10B981',
    backgroundColor: theme === 'dark' ? '#0B1322' : 'rgba(209, 250, 229, 0.4)',
  },
  stepCardActive: {
    borderColor: colors.accent,
    backgroundColor: theme === 'dark' ? withAlpha(colors.accent, 0.14) : withAlpha(colors.accent, 0.12),
  },
  stepCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  stepCardIndex: {
    color: colors.textPrimary,
    fontWeight: '800',
    fontSize: 13,
  },
  stepCardStatus: {
    color: colors.textSecondary,
    fontWeight: '700',
    fontSize: 12,
  },
  stepCardStatusDone: {
    color: colors.success,
  },
  stepCardStatusActive: {
    color: colors.accent,
  },
  stepCardPrompt: {
    color: theme === 'dark' ? '#D1D5DB' : colors.textSecondary,
    fontSize: 14,
    lineHeight: 19,
  },
  stepCardCode: {
    color: colors.accent,
    fontFamily: Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' }),
    fontSize: 12,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 10,
  },
  cardHeaderText: {
    flex: 1,
    minWidth: 0,
  },
  codeBlock: {
    backgroundColor: theme === 'dark' ? '#0C1224' : 'rgba(241, 245, 249, 0.9)',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: theme === 'dark' ? '#1F2A44' : colors.border,
    padding: 12,
    gap: 8,
  },
  codeText: {
    color: colors.textPrimary,
    fontFamily: Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' }),
    fontSize: 14,
    lineHeight: 20,
  },
  codeLines: {
    gap: 6,
  },
  codeLineRow: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 10,
  },
  codeLineHighlight: {
    backgroundColor: theme === 'dark' ? '#111827' : withAlpha(colors.accent, 0.08),
    borderWidth: 1,
    borderColor: withAlpha(colors.accent, 0.33),
  },
  codeLineTextHighlight: {
    color: theme === 'dark' ? '#F3F4F6' : colors.textPrimary,
    fontWeight: '700',
  },
  savedCodeSection: {
    marginTop: 6,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#1F2937',
    gap: 6,
  },
  savedCodeLabel: {
    color: colors.textSecondary,
    fontSize: 13,
    fontWeight: '700',
  },
  promptHighlight: {
    backgroundColor: theme === 'dark' ? '#0C1224' : 'rgba(241, 245, 249, 0.9)',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 12,
    gap: 6,
    marginBottom: 12,
  },
  promptChips: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  promptChip: {
    backgroundColor: theme === 'dark' ? '#111827' : withAlpha(colors.accent, 0.1),
    color: colors.accent,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
    fontWeight: '800',
    fontSize: 12,
    borderWidth: 1,
    borderColor: theme === 'dark' ? colors.border : withAlpha(colors.accent, 0.25),
  },
  promptChipSecondary: {
    color: colors.accentSecondary,
    borderColor: colors.accentSecondary,
    backgroundColor: theme === 'dark' ? '#111827' : withAlpha(colors.accentSecondary, 0.1),
  },
  promptText: {
    color: theme === 'dark' ? '#F3F4F6' : colors.textPrimary,
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '800',
  },
  messagesContainer: {
    gap: 10,
    marginBottom: 12,
  },
  celebrationOverlay: {
    position: 'absolute',
    right: 12,
    top: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    pointerEvents: 'none',
  },
  celebrationDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    opacity: 0.9,
  },
  messageBubble: {
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    shadowColor: '#000',
    shadowOpacity: theme === 'dark' ? 0.12 : 0.06,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
  },
  assistantBubble: {
    backgroundColor: theme === 'dark' ? '#0C1224' : 'rgba(241, 245, 249, 0.95)',
    borderColor: theme === 'dark' ? '#1F2A44' : colors.border,
  },
  rewardBubble: {
    borderColor: '#10B981',
    backgroundColor: theme === 'dark' ? '#0A1323' : 'rgba(209, 250, 229, 0.8)',
  },
  lastGuideBubble: {
    borderColor: withAlpha(colors.accent, 0.65),
    shadowColor: colors.accent,
    shadowOpacity: theme === 'dark' ? 0.32 : 0.22,
    shadowRadius: 14,
  },
  lastGuideGlow: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 14,
    backgroundColor: theme === 'dark'
      ? withAlpha(colors.accent, 0.16)
      : withAlpha(colors.accent, 0.12),
  },
  errorBubble: {
    borderColor: '#EF4444',
    backgroundColor: theme === 'dark' ? '#1C0F13' : 'rgba(254, 226, 226, 0.9)',
  },
  userBubble: {
    backgroundColor: theme === 'dark' ? '#111827' : 'rgba(255, 255, 255, 0.9)',
    borderColor: colors.border,
  },
  messageRole: {
    color: colors.textSecondary,
    fontSize: 12,
    marginBottom: 4,
  },
  messageText: {
    color: colors.textPrimary,
    fontSize: 14,
    lineHeight: 20,
  },
  rewardText: {
    color: colors.success,
    fontWeight: '800',
  },
  errorText: {
    color: colors.danger,
    fontWeight: '700',
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  textInput: {
    flex: 1,
    backgroundColor: theme === 'dark' ? '#0B1021' : colors.card,
    color: colors.textPrimary,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    minHeight: 44,
    textAlignVertical: 'center',
  },
  sendButton: {
    width: 44,
    height: 44,
    backgroundColor: colors.accent,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: withAlpha(colors.accent, 0.65),
  },
  optionGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  optionPill: {
    backgroundColor: theme === 'dark' ? '#111827' : 'rgba(255, 255, 255, 0.9)',
    borderColor: colors.border,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
  },
  optionPillSelected: {
    backgroundColor: colors.accent,
    borderColor: withAlpha(colors.accent, 0.65),
  },
  optionText: {
    color: colors.textPrimary,
    fontWeight: '700',
  },
  optionTextSelected: {
    color: colors.consoleText,
  },
  tokenRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  tokenChip: {
    backgroundColor: theme === 'dark' ? '#111827' : 'rgba(255, 255, 255, 0.9)',
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  tokenChipUsed: {
    backgroundColor: withAlpha(colors.surface, 0.35),
    borderColor: withAlpha(colors.border, 0.3),
  },
  tokenText: {
    color: colors.textPrimary,
    fontWeight: '700',
  },
  tokenTextUsed: {
    color: 'transparent',
  },
  tokenActions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  primaryButton: {
    backgroundColor: colors.accent,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 6,
  },
  primaryButtonSmall: {
    paddingVertical: 10,
    paddingHorizontal: 14,
    marginTop: 0,
  },
  primaryButtonText: {
    color: colors.consoleText,
    fontWeight: '700',
    fontSize: 15,
  },
  secondaryButton: {
    backgroundColor: theme === 'dark' ? '#111827' : 'rgba(241, 245, 249, 0.9)',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryButtonText: {
    color: colors.textPrimary,
    fontWeight: '700',
    fontSize: 14,
  },
  chatHeaderActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  completeBadge: {
    color: colors.success,
    fontWeight: '800',
    fontSize: 14,
  },
  replayLink: {
    color: colors.accent,
    fontWeight: '700',
    fontSize: 13,
  },
  inlineCodePreview: {
    backgroundColor: theme === 'dark' ? '#0C1224' : 'rgba(241, 245, 249, 0.9)',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: theme === 'dark' ? '#1F2A44' : colors.border,
    padding: 12,
    marginBottom: 12,
    gap: 6,
  },
  inlineCodeHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  inlineCodeBadge: {
    color: colors.accent,
    fontWeight: '700',
    fontSize: 12,
  },
  outputCard: {
    backgroundColor: theme === 'dark' ? '#0C1224' : 'rgba(241, 245, 249, 0.9)',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: theme === 'dark' ? '#1F2A44' : colors.border,
    padding: 12,
    marginBottom: 12,
    gap: 6,
  },
  consoleLines: {
    backgroundColor: theme === 'dark' ? '#0B1021' : colors.card,
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: colors.border,
    gap: 4,
  },
  consoleText: {
    color: colors.textPrimary,
    fontFamily: Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' }),
    fontSize: 13,
  },
  alertCard: {
    backgroundColor: theme === 'dark' ? '#0C1224' : 'rgba(241, 245, 249, 0.9)',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: theme === 'dark' ? '#1F2A44' : colors.border,
    padding: 12,
    marginBottom: 12,
    gap: 8,
  },
  alertBubble: {
    backgroundColor: theme === 'dark' ? '#111827' : 'rgba(255, 255, 255, 0.95)',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.border,
  },
  alertTitle: {
    color: colors.textPrimary,
    fontWeight: '800',
    fontSize: 13,
    marginBottom: 4,
  },
  alertMessage: {
    color: colors.textPrimary,
    fontSize: 15,
    lineHeight: 20,
  },
});
