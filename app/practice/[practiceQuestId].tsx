/**
 * Practice Quest Detail Screen
 *
 * This is a thin wrapper that reuses the shared quest detail logic from the
 * main quest screen but loads practice quests from the "practiceQuests"
 * collection and stores progress separately in "practiceQuestProgress".
 */

import { FontAwesome } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    Animated,
    Dimensions,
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
    View
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import CoinPill from '../../src/components/CoinPill';
import Starfield from '../../src/components/Starfield';
import { getNextMissionCosmeticId } from '../../src/config/missionCosmetics';
import { useCosmetics } from '../../src/contexts/CosmeticsContext';
import { useUserCoins } from '../../src/hooks/useUserCoins';
import { useAuth } from '../../src/services/AuthContext';
import { createOrUpdateUserProfile, getUserProfile } from '../../src/services/firestoreService';
import {
    fetchPracticeQuestById,
    getPracticeQuestProgress,
    upsertPracticeQuestProgress,
} from '../../src/services/practiceQuestService';
import { validateStep } from '../../src/services/questStepEngine';
import { grantCosmetic } from '../../src/services/userCosmeticsService';
import { ThemeName, ThemeTokens } from '../../src/theme/tokens';
import { useTheme } from '../../src/theme/useTheme';
import { withAlpha } from '../../src/theme/utils';
import {
    PracticeDifficulty,
    PracticeQuest,
    PracticeQuestProgress,
    QuestStep,
} from '../../src/types/models';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

// Difficulty-based glow colors
const getDifficultyColors = (difficulty: PracticeDifficulty) => {
  switch (difficulty) {
    case 'beginner':
      return { glow: '#34D399', accent: '#10B981', emoji: '⭐', label: 'Beginner' };
    case 'intermediate':
      return { glow: '#FBBF24', accent: '#F59E0B', emoji: '⚡', label: 'Intermediate' };
    case 'hard':
      return { glow: '#F472B6', accent: '#EC4899', emoji: '🚀', label: 'Hard' };
    default:
      return { glow: '#818CF8', accent: '#6366F1', emoji: '✨', label: 'Practice' };
  }
};

interface ChatMessage {
  id: string;
  role: 'system' | 'user';
  text: string;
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

export default function PracticeQuestDetailScreen() {
  const { practiceQuestId } = useLocalSearchParams<{ practiceQuestId: string }>();
  const router = useRouter();
  const { user } = useAuth();
  const { coins, refreshCoins } = useUserCoins();
  const { ownedCosmeticIds, refreshCosmetics, catalog, getCosmeticById } = useCosmetics();
  const { colors, theme } = useTheme();
  const styles = useMemo(() => createStyles(colors, theme), [colors, theme]);

  const scrollRef = useRef<ScrollView>(null);
  const [quest, setQuest] = useState<PracticeQuest | null>(null);
  const [loadingQuest, setLoadingQuest] = useState<boolean>(true);
  const successScale = useRef(new Animated.Value(1)).current;
  const completionOpacity = useRef(new Animated.Value(0)).current;

  const messageIdCounter = useRef(0);
  const makeMessageId = (prefix: string) => `${prefix}-${messageIdCounter.current++}`;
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
  const [startMode] = useState<StartMode>('mission');
  const [assembledCodeLines, setAssembledCodeLines] = useState<string[]>([]);
  const [codeCollapsed, setCodeCollapsed] = useState(false);
  const [questProgress, setQuestProgress] = useState<PracticeQuestProgress | null>(null);
  const [, setSavedSolutionLines] = useState<string[]>([]);
  const [lastAddedLineIndex, setLastAddedLineIndex] = useState<number | null>(null);
  const [sessionId, setSessionId] = useState(0);
  const [failureCounts, setFailureCounts] = useState<Record<string, number>>({});
  const [hintShownForStep, setHintShownForStep] = useState<Record<string, boolean>>({});
  const [suppressAutoScroll, setSuppressAutoScroll] = useState(false);
  const [autoScrollEnabled, setAutoScrollEnabled] = useState(false);
  const suppressAutoScrollRef = useRef(suppressAutoScroll);
  const autoScrollEnabledRef = useRef(autoScrollEnabled);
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

  const isRewardMessage = (id: string) => id.startsWith('reward');
  const isCompletionMessage = (id: string) => id.startsWith('complete');
  const isErrorMessage = (id: string) => id.startsWith('hint-') || id.startsWith('tip-');

  const steps = useMemo(() => quest?.steps ?? [], [quest?.steps]);
  const currentStep: QuestStep | null = steps[currentStepIndex] ?? null;
  const displayStepNumber = Math.min(currentStepIndex + 1, steps.length);
  const completedStepSet = useMemo(() => new Set(completedStepIds), [completedStepIds]);
  const missionComplete = steps.length > 0 && completedStepSet.size >= steps.length;
  const questRewards = quest?.rewards ?? { xp: 0, coins: 0 };
  const progressPercent = steps.length
    ? Math.min(
        Math.round((Math.max(completedStepSet.size, displayStepNumber) / steps.length) * 100),
        100,
      )
    : 0;
  const currentOutput = currentStep ? lastOutputByStep[currentStep.id] ?? null : null;

  const bootstrapSession = useCallback(
    (initialLines: string[], startIndex = 0, note?: string) => {
      const nextIndex = Math.min(Math.max(startIndex, 0), Math.max(steps.length - 1, 0));
      setSessionId((prev) => prev + 1);
      setSuppressAutoScrollState(false);
      setAutoScrollEnabledState(false);
      setMessages([
        makeChatMessage(makeMessageId('welcome'), 'system', "Let's practice! I'll guide you step by step."),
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
    },
    [makeChatMessage, steps.length],
  );

  useEffect(() => {
    if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
      UIManager.setLayoutAnimationEnabledExperimental(true);
    }
  }, []);

  // Load quest
  useEffect(() => {
    let isMounted = true;
    const loadQuest = async () => {
      if (!practiceQuestId) return;
      try {
        setLoadingQuest(true);
        const questDoc = await fetchPracticeQuestById(String(practiceQuestId));
        if (isMounted) {
          setQuest(questDoc);
        }
      } catch (error) {
        console.error('Failed to load practice quest', error);
        if (isMounted) setQuest(null);
      } finally {
        if (isMounted) setLoadingQuest(false);
      }
    };

    void loadQuest();
    return () => {
      isMounted = false;
    };
  }, [practiceQuestId]);

  // Load progress
  useEffect(() => {
    let isMounted = true;

    const loadProgress = async () => {
      if (!user?.uid || !quest?.id) {
        setQuestProgress(null);
        bootstrapSession([], 0);
        return;
      }
      try {
        const progress = await getPracticeQuestProgress(user.uid, quest.id);
        if (!isMounted) return;
        
        if (progress) {
          setQuestProgress(progress);
          const completedIds = progress?.completedStepIds ?? [];
          setCompletedStepIds(completedIds);
          const startIndex = computeStartIndex(startMode, steps, completedIds);
          const isQuestComplete = progress.completed || (steps.length > 0 && completedIds.length >= steps.length);
          
          // Restore session state if available (preserves chat and exercise state)
          if (progress.sessionState) {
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
            }
          } else {
            // No session state, bootstrap normally
            bootstrapSession([], startIndex);
          }
          
          // If quest is complete, show completion UI
          if (isQuestComplete) {
            completionOpacity.setValue(1);
            successScale.setValue(1);
          }
        } else {
          // No progress record, bootstrap fresh
          setQuestProgress(null);
          bootstrapSession([], 0);
        }
      } catch (error) {
        console.error('Error loading practice progress', error);
        if (isMounted) {
          setQuestProgress(null);
          bootstrapSession([], 0);
        }
      }
    };

    void loadProgress();

    return () => {
      isMounted = false;
    };
  }, [bootstrapSession, completionOpacity, quest?.id, startMode, steps, successScale, user, user?.uid]);

  // Scroll to bottom on new messages
  useEffect(() => {
    if (suppressAutoScrollRef.current) return;
    if (!autoScrollEnabledRef.current) return;
    if (messages.length <= prevMessageCount.current) return;
    prevMessageCount.current = messages.length;

    if (scrollPending.current) return;
    scrollPending.current = true;

    if (scrollTimeout.current) clearTimeout(scrollTimeout.current);
    scrollTimeout.current = setTimeout(() => {
      scrollRef.current?.scrollToEnd({ animated: true });
      scrollPending.current = false;
    }, 120);
  }, [messages.length]);

  useEffect(() => {
    if (messages.length > 1) {
      setAutoScrollEnabledState(true);
    }
  }, [messages.length]);

  // Scroll to bottom when keyboard opens
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  
  useEffect(() => {
    const keyboardWillShowListener = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow',
      () => {
        setKeyboardVisible(true);
        setTimeout(() => {
          scrollRef.current?.scrollToEnd({ animated: true });
        }, 150);
      }
    );
    
    const keyboardWillHideListener = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide',
      () => {
        setKeyboardVisible(false);
      }
    );

    return () => {
      keyboardWillShowListener.remove();
      keyboardWillHideListener.remove();
    };
  }, []);

  // Add current step prompt as message
  useEffect(() => {
    if (!currentStep) return;
    if (messages.some((m) => m.id === `prompt-${currentStep.id}`)) return;

    const promptText = currentStep.title
      ? `${currentStep.title}\n${currentStep.prompt ?? ''}`
      : currentStep.prompt ?? 'Complete this step.';

    setMessages((prev) => [...prev, makeChatMessage(`prompt-${currentStep.id}`, 'system', promptText)]);
  }, [currentStep, makeChatMessage, messages, sessionId]);

  const recordProgress = async (
    updates: Partial<PracticeQuestProgress>,
    sessionOverride?: PracticeQuestProgress['sessionState'] | null,
  ) => {
    if (!quest || !user?.uid) return;
    const now = new Date();
    const nextCompletedIds = updates.completedStepIds ?? completedStepIds;
    const nextAttempts = updates.attempts ?? questProgress?.attempts ?? 0;
    const completed = updates.completed ?? questProgress?.completed ?? false;
    const completedAt = updates.completedAt ?? questProgress?.completedAt ?? null;
    const lastAttemptAt = updates.lastAttemptAt ?? now;
    const nextCode =
      updates.lastCode ??
      (assembledCodeLines.length ? assembledCodeLines.join('\n') : questProgress?.lastCode ?? null);
    const sessionState =
      sessionOverride === null
        ? undefined
        : sessionOverride ?? {
            currentStepIndex,
            messages: messages.map((m) => ({ id: m.id, role: m.role, text: m.text })),
            assembledCodeLines,
            lastOutputByStep,
          };

    const payload: PracticeQuestProgress = {
      id: questProgress?.id ?? `${user.uid}_${quest.id}`,
      userId: user.uid,
      practiceQuestId: quest.id,
      completed,
      completedAt,
      lastAttemptAt,
      attempts: nextAttempts,
      lastStepIndex: updates.lastStepIndex ?? currentStepIndex,
      lastCode: nextCode,
      completedStepIds: nextCompletedIds,
      sessionState,
      rewardsClaimedAt: updates.rewardsClaimedAt ?? questProgress?.rewardsClaimedAt ?? null,
      cosmeticRewardsClaimedAt:
        updates.cosmeticRewardsClaimedAt ?? questProgress?.cosmeticRewardsClaimedAt ?? null,
    };

    setQuestProgress(payload);
    try {
      await upsertPracticeQuestProgress(user.uid, quest.id, payload);
    } catch (err) {
      console.error('Failed to save practice quest progress', err);
    }
  };

  const handleCompletionRewards = async (updates: Partial<PracticeQuestProgress>) => {
    if (!quest || !user?.uid) {
      await recordProgress(updates);
      return;
    }

    let rewardsClaimedAt = questProgress?.rewardsClaimedAt ?? null;
    let cosmeticClaimedAt = questProgress?.cosmeticRewardsClaimedAt ?? null;

    if (!rewardsClaimedAt) {
      rewardsClaimedAt = new Date();
      if (questRewards.xp > 0 || questRewards.coins > 0) {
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
              makeMessageId('reward'),
              'system',
              `Rewards added: ${rewardParts.join(', ')}.`,
            ),
          ]);
        } catch (error) {
          console.error('Failed to grant practice rewards', error);
        }
      }
    }

    if (!cosmeticClaimedAt) {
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
          cosmeticClaimedAt = new Date();
        } catch (error) {
          console.error('Failed to grant practice cosmetic reward', error);
        }
      }
    }

    await recordProgress({
      ...updates,
      rewardsClaimedAt,
      cosmeticRewardsClaimedAt: cosmeticClaimedAt,
    });
  };

  const handleSubmit = async () => {
    if (submitting || !currentStep) return;
    setSubmitting(true);

    try {
      let answer: string | null = null;
      let selectedOptionValue: string | undefined;
      let tokenState: Record<string, string> | undefined;

      if (currentStep.stepType === 'text') {
        // No validation, just advance
        answer = '';
      } else if (currentStep.stepType === 'pick_one') {
        if (!selectedOptionId) {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
          setMessages((prev) => [
            ...prev,
            makeChatMessage(makeMessageId('hint'), 'system', 'Pick an option to continue.'),
          ]);
          setSubmitting(false);
          return;
        }
        // Find the option value for the selected option id
        const selectedOption = currentStep.options?.find((o) => o.id === selectedOptionId);
        selectedOptionValue = selectedOption?.value ?? selectedOptionId;
        answer = selectedOptionValue;
      } else if (currentStep.stepType === 'pick_tokens') {
        const blanks = currentStep.blanks ?? [];
        const allFilled = blanks.every((b) => tokenFillState[b.id] != null);
        if (!allFilled) {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
          setMessages((prev) => [
            ...prev,
            makeChatMessage(makeMessageId('hint'), 'system', 'Fill in all blanks to continue.'),
          ]);
          setSubmitting(false);
          return;
        }
        tokenState = tokenFillState;
        answer = '';
      } else if (currentStep.stepType === 'expect_exact' || currentStep.stepType === 'expect_regex') {
        answer = inputValue.trim();
        if (!answer) {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
          setMessages((prev) => [
            ...prev,
            makeChatMessage(makeMessageId('hint'), 'system', 'Please enter a response.'),
          ]);
          setSubmitting(false);
          return;
        }
      }

      const result = validateStep(currentStep, answer ?? '', selectedOptionValue, tokenState);

      if (!result.ok && currentStep.stepType !== 'text') {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        setFailureCounts((prev) => {
          const count = (prev[currentStep.id] ?? 0) + 1;
          return { ...prev, [currentStep.id]: count };
        });

        const newCount = (failureCounts[currentStep.id] ?? 0) + 1;
        const hintThreshold = currentStep.hintAfterAttempts ?? 2;
        const hints = currentStep.errorHints ?? [];
        const showHint = hints.length > 0 && newCount >= hintThreshold && !hintShownForStep[currentStep.id];

        if (showHint) {
          setHintShownForStep((prev) => ({ ...prev, [currentStep.id]: true }));
          setMessages((prev) => [
            ...prev,
            makeChatMessage(makeMessageId('tip'), 'system', hints[0]),
          ]);
        } else {
          const errorText = currentStep.errorMessage ?? result.feedback ?? 'Not quite—try again.';
          setMessages((prev) => [
            ...prev,
            makeChatMessage(makeMessageId('hint'), 'system', errorText),
          ]);
        }
        setSubmitting(false);
        return;
      }

      // Success
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

      // Add user message
      if (currentStep.stepType === 'pick_one') {
        const selectedOption = currentStep.options?.find((o) => o.id === selectedOptionId);
        if (selectedOption) {
          setMessages((prev) => [
            ...prev,
            makeChatMessage(makeMessageId('user'), 'user', selectedOption.label),
          ]);
        }
      } else if (currentStep.stepType === 'pick_tokens') {
        const formatted = formatTemplate(currentStep, tokenFillState);
        setMessages((prev) => [
          ...prev,
          makeChatMessage(makeMessageId('user'), 'user', formatted),
        ]);
      } else if (currentStep.stepType !== 'text') {
        setMessages((prev) => [
          ...prev,
          makeChatMessage(makeMessageId('user'), 'user', inputValue.trim()),
        ]);
      }

      // Update output
      if (currentStep.output) {
        setLastOutputByStep((prev) => ({ ...prev, [currentStep.id]: currentStep.output }));
      }

      // Add code line
      if (currentStep.appendCodeLine) {
        LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
        setAssembledCodeLines((prev) => {
          const newLines = [...prev, currentStep.appendCodeLine!];
          setLastAddedLineIndex(newLines.length - 1);
          return newLines;
        });
        setSavedSolutionLines((prev) => [...prev, currentStep.appendCodeLine!]);
      }

      const newCompletedStepIds = [...new Set([...completedStepIds, currentStep.id])];
      setCompletedStepIds(newCompletedStepIds);

      // Save progress
      const isCompleting = currentStepIndex + 1 >= steps.length;
      const progressUpdates: Partial<PracticeQuestProgress> = {
        completedStepIds: newCompletedStepIds,
        lastStepIndex: currentStepIndex + 1,
        lastAttemptAt: new Date(),
        attempts: (questProgress?.attempts ?? 0) + 1,
        completed: isCompleting,
        completedAt: isCompleting ? new Date() : null,
      };

      if (user?.uid && quest?.id && !isCompleting) {
        void recordProgress(progressUpdates);
      }

      // Success message
      if (currentStep.successMessage) {
        setMessages((prev) => [
          ...prev,
          makeChatMessage(makeMessageId('success'), 'system', currentStep.successMessage!),
        ]);
      }

      // Advance or complete
      if (currentStepIndex + 1 >= steps.length) {
        setMessages((prev) => [
          ...prev,
          makeChatMessage(makeMessageId('complete'), 'system', '🎉 Practice complete! Great job!'),
        ]);
        Animated.sequence([
          Animated.timing(completionOpacity, { toValue: 1, duration: 300, useNativeDriver: true }),
          Animated.spring(successScale, { toValue: 1.15, friction: 3, useNativeDriver: true }),
          Animated.spring(successScale, { toValue: 1, friction: 3, useNativeDriver: true }),
        ]).start();
        await handleCompletionRewards(progressUpdates);
      } else {
        setCurrentStepIndex((prev) => prev + 1);
        setInputValue('');
        setSelectedOptionId(null);
        setTokenFillState({});
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleTokenTap = (token: string) => {
    if (!currentStep || currentStep.stepType !== 'pick_tokens') return;
    const targetBlankId = nextBlankId(currentStep, tokenFillState);
    if (!targetBlankId) return;
    Haptics.selectionAsync();
    setTokenFillState((prev) => ({ ...prev, [targetBlankId]: token }));
  };

  const handleClearToken = (blankId: string) => {
    Haptics.selectionAsync();
    setTokenFillState((prev) => {
      const { [blankId]: _, ...rest } = prev;
      return rest;
    });
  };

  const handleRestart = () => {
    const rewardClaimedAt = questProgress?.rewardsClaimedAt ?? null;
    const cosmeticClaimedAt = questProgress?.cosmeticRewardsClaimedAt ?? null;
    setCompletedStepIds([]);
    setQuestProgress(null);
    completionOpacity.setValue(0);
    successScale.setValue(1);
    bootstrapSession([], 0);
    if (user?.uid && quest?.id) {
      void recordProgress(
        {
          completedStepIds: [],
          lastStepIndex: 0,
          attempts: 0,
          completed: false,
          completedAt: null,
          lastCode: null,
          rewardsClaimedAt: rewardClaimedAt,
          cosmeticRewardsClaimedAt: cosmeticClaimedAt,
        },
        null,
      );
    }
  };

  const handleBack = async () => {
    // Persist session state before navigating away so progress is not lost
    if (user?.uid && quest?.id && !questProgress?.completed) {
      await recordProgress({
        lastStepIndex: currentStepIndex,
        lastAttemptAt: new Date(),
        completedStepIds,
      });
    }
    router.replace('/(tabs)/quest-lab');
  };

  const renderCodeEditor = () => {
    if (!assembledCodeLines.length && !codeCollapsed) return null;
    return (
      <View style={styles.codeEditorBox}>
        <Pressable
          onPress={() => {
            LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
            setCodeCollapsed((prev) => !prev);
          }}
          style={styles.codeEditorHeader}
        >
          <Text style={styles.codeEditorHeaderText}>Your Code</Text>
          <FontAwesome
            name={codeCollapsed ? 'chevron-down' : 'chevron-up'}
            size={12}
            color={colors.textSecondary}
          />
        </Pressable>
        {!codeCollapsed && (
          <ScrollView
            style={styles.codeEditorScroll}
            contentContainerStyle={styles.codeEditorContent}
            showsVerticalScrollIndicator={false}
          >
            {assembledCodeLines.map((line, index) => (
              <Text
                key={`code-${index}`}
                style={[
                  styles.codeEditorLine,
                  index === lastAddedLineIndex && styles.codeEditorLineHighlight,
                ]}
              >
                {line}
              </Text>
            ))}
          </ScrollView>
        )}
      </View>
    );
  };

  const renderOutput = () => {
    if (!currentOutput) return null;
    const isConsole = currentOutput.kind === 'console';
    const isAlert = currentOutput.kind === 'alert';

    if (isConsole && currentOutput.lines?.length) {
      return (
        <View style={styles.consoleBox}>
          <Text style={styles.consoleLabel}>Console</Text>
          {currentOutput.lines.map((line, idx) => (
            <Text key={idx} style={styles.consoleLine}>
              {line}
            </Text>
          ))}
        </View>
      );
    }

    if (isAlert && currentOutput.message) {
      return (
        <View style={styles.alertBox}>
          <Text style={styles.alertLabel}>Alert</Text>
          <Text style={styles.alertMessage}>{currentOutput.message}</Text>
        </View>
      );
    }

    return null;
  };

  const renderStepInput = () => {
    if (!currentStep) return null;

    if (currentStep.stepType === 'text') {
      return (
        <Pressable onPress={handleSubmit} style={styles.continueButton}>
          <Text style={styles.continueButtonText}>Continue</Text>
        </Pressable>
      );
    }

    if (currentStep.stepType === 'pick_one') {
      return (
        <View style={styles.pickOneContainer}>
          {currentStep.options?.map((option) => (
            <Pressable
              key={option.id}
              onPress={() => setSelectedOptionId(option.id)}
              style={[
                styles.pickOneOption,
                selectedOptionId === option.id && styles.pickOneOptionSelected,
              ]}
            >
              <Text
                style={[
                  styles.pickOneOptionText,
                  selectedOptionId === option.id && styles.pickOneOptionTextSelected,
                ]}
              >
                {option.label}
              </Text>
            </Pressable>
          ))}
          <Pressable
            onPress={handleSubmit}
            disabled={!selectedOptionId}
            style={[styles.submitButton, !selectedOptionId && styles.submitButtonDisabled]}
          >
            <Text style={styles.submitButtonText}>Submit</Text>
          </Pressable>
        </View>
      );
    }

    if (currentStep.stepType === 'pick_tokens') {
      const blanks = currentStep.blanks ?? [];
      const allFilled = blanks.every((b) => tokenFillState[b.id] != null);
      const usedTokenCounts = Object.values(tokenFillState).reduce<Record<string, number>>(
        (acc, token) => {
          acc[token] = (acc[token] ?? 0) + 1;
          return acc;
        },
        {},
      );
      const usedTracker: Record<string, number> = {};
      return (
        <View style={styles.pickTokensContainer}>
          <View style={styles.templateContainer}>
            <Text style={styles.templateText}>
              {formatTemplate(currentStep, tokenFillState)}
            </Text>
          </View>
          <View style={styles.tokenBlanksRow}>
            {blanks.map((blank) => (
              <Pressable
                key={blank.id}
                onPress={() => handleClearToken(blank.id)}
                style={[
                  styles.tokenBlank,
                  tokenFillState[blank.id] && styles.tokenBlankFilled,
                ]}
              >
                <Text style={styles.tokenBlankText}>
                  {tokenFillState[blank.id] ?? blank.placeholder}
                </Text>
              </Pressable>
            ))}
          </View>
          <View style={styles.tokenOptionsRow}>
            {currentStep.tokens?.map((token, idx) => {
              const usedCount = usedTokenCounts[token] ?? 0;
              const seenCount = usedTracker[token] ?? 0;
              const isUsed = seenCount < usedCount;
              usedTracker[token] = seenCount + 1;

              if (isUsed) {
                return (
                  <View key={`token-${idx}`} style={[styles.tokenOption, styles.tokenOptionUsed]}>
                    <Text style={[styles.tokenOptionText, styles.tokenOptionTextUsed]}>{token}</Text>
                  </View>
                );
              }

              return (
                <Pressable
                  key={`token-${idx}`}
                  onPress={() => handleTokenTap(token)}
                  style={styles.tokenOption}
                >
                  <Text style={styles.tokenOptionText}>{token}</Text>
                </Pressable>
              );
            })}
          </View>
          <Pressable
            onPress={handleSubmit}
            disabled={!allFilled}
            style={[styles.submitButton, !allFilled && styles.submitButtonDisabled]}
          >
            <Text style={styles.submitButtonText}>Submit</Text>
          </Pressable>
        </View>
      );
    }

    if (currentStep.stepType === 'expect_exact' || currentStep.stepType === 'expect_regex') {
      return (
        <View style={styles.textInputContainer}>
          <TextInput
            value={inputValue}
            onChangeText={setInputValue}
            placeholder="Type your answer..."
            placeholderTextColor={colors.textSecondary}
            style={styles.textInput}
            autoCapitalize="none"
            autoCorrect={false}
          />
          <Pressable
            onPress={handleSubmit}
            disabled={!inputValue.trim()}
            style={[styles.submitButton, !inputValue.trim() && styles.submitButtonDisabled]}
          >
            <Text style={styles.submitButtonText}>Submit</Text>
          </Pressable>
        </View>
      );
    }

    return null;
  };

  const difficultyInfo = useMemo(() => getDifficultyColors(quest?.difficulty ?? 'beginner'), [quest?.difficulty]);

  if (loadingQuest) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <LinearGradient
          colors={[colors.background, withAlpha(colors.accent, 0.08), colors.background]}
          style={StyleSheet.absoluteFill}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
        />
        <Starfield width={SCREEN_WIDTH} height={SCREEN_HEIGHT} />
        <View style={styles.loadingContainer}>
          <Animated.Text style={styles.loadingEmoji}>🚀</Animated.Text>
          <Text style={styles.loadingText}>Loading practice...</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (!quest) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <LinearGradient
          colors={[colors.background, withAlpha(colors.accent, 0.08), colors.background]}
          style={StyleSheet.absoluteFill}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
        />
        <Starfield width={SCREEN_WIDTH} height={SCREEN_HEIGHT} />
        <View style={styles.loadingContainer}>
          <Text style={styles.loadingText}>Practice quest not found.</Text>
          <Pressable onPress={handleBack} style={styles.backButton}>
            <Text style={styles.backButtonText}>Go back</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      {/* Galaxy Background */}
      <LinearGradient
        colors={[
          colors.background,
          withAlpha(difficultyInfo.glow, 0.06),
          withAlpha(colors.accent, 0.04),
          colors.background,
        ]}
        style={StyleSheet.absoluteFill}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
      />
      <Starfield width={SCREEN_WIDTH} height={SCREEN_HEIGHT} />

      {/* Cosmic glow orbs */}
      <View style={styles.glowContainer} pointerEvents="none">
        <View style={[styles.glowOrb, styles.glowOrbA, { backgroundColor: difficultyInfo.glow }]} />
        <View style={[styles.glowOrb, styles.glowOrbB, { backgroundColor: colors.accent }]} />
      </View>

      {/* Header */}
      <View style={styles.header}>
        <Pressable onPress={handleBack} style={styles.headerBackButton}>
          <LinearGradient
            colors={[withAlpha(colors.surface, 0.6), withAlpha(colors.surface, 0.3)]}
            style={styles.headerBackButtonBg}
          >
            <FontAwesome name="chevron-left" size={14} color={colors.textPrimary} />
          </LinearGradient>
        </Pressable>
        <View style={styles.headerTitleContainer}>
          <View style={styles.headerTitleRow}>
            <Text style={styles.headerEmoji}>{difficultyInfo.emoji}</Text>
            <Text style={styles.headerTitle} numberOfLines={1}>
              {quest.title}
            </Text>
          </View>
          <Text style={styles.headerSubtitle}>
            Step {displayStepNumber} of {steps.length} • {difficultyInfo.label}
          </Text>
        </View>
        <CoinPill coins={coins ?? 0} />
      </View>

      {/* Progress bar */}
      <View style={styles.progressBarContainer}>
        <LinearGradient
          colors={[difficultyInfo.glow, difficultyInfo.accent]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={[styles.progressBarFill, { width: `${progressPercent}%` }]}
        />
        <View style={[styles.progressGlow, { width: `${progressPercent}%`, backgroundColor: difficultyInfo.glow }]} />
      </View>

      <KeyboardAvoidingView
        style={styles.keyboardAvoidingView}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 0}
      >
        <ScrollView
          ref={scrollRef}
          style={styles.chatContainer}
          contentContainerStyle={[
            styles.chatContent,
            keyboardVisible && { paddingBottom: 8 }
          ]}
          keyboardShouldPersistTaps="handled"
          onScrollBeginDrag={() => setSuppressAutoScrollState(true)}
          onScrollEndDrag={() => setSuppressAutoScrollState(false)}
          onContentSizeChange={() => {
            if (keyboardVisible) {
              scrollRef.current?.scrollToEnd({ animated: false });
            }
          }}
        >
          {renderCodeEditor()}
          {messages.map((msg) => (
            <View
              key={msg.id}
              style={[
                styles.messageBubble,
                msg.role === 'user' && styles.messageBubbleUser,
                isRewardMessage(msg.id) && styles.messageBubbleReward,
                isCompletionMessage(msg.id) && styles.messageBubbleComplete,
                isErrorMessage(msg.id) && styles.messageBubbleError,
              ]}
            >
              <Text
                style={[
                  styles.messageText,
                  msg.role === 'user' && styles.messageTextUser,
                ]}
              >
                {msg.text}
              </Text>
            </View>
          ))}
          {renderOutput()}
        </ScrollView>

        {!missionComplete && <View style={styles.inputArea}>{renderStepInput()}</View>}

        {missionComplete && (
          <View style={styles.completionContainer}>
            <Animated.View
              style={[
                styles.completionBox,
                { opacity: completionOpacity, transform: [{ scale: successScale }] },
              ]}
            >
              <LinearGradient
                colors={[withAlpha(difficultyInfo.glow, 0.15), withAlpha(colors.surface, 0.95)]}
                style={StyleSheet.absoluteFill}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
              />
              <View style={styles.completionGlow} />
              <Text style={styles.completionEmoji}>🎉</Text>
              <Text style={styles.completionTitle}>Practice Complete!</Text>
              <Text style={styles.completionSubtitle}>Great job finishing this {difficultyInfo.label.toLowerCase()} challenge!</Text>
              <View style={styles.completionButtons}>
                <Pressable onPress={handleRestart} style={styles.restartButton}>
                  <FontAwesome name="refresh" size={14} color={colors.textPrimary} style={{ marginRight: 8 }} />
                  <Text style={styles.restartButtonText}>Restart</Text>
                </Pressable>
                <Pressable onPress={handleBack}>
                  <LinearGradient
                    colors={[difficultyInfo.glow, difficultyInfo.accent]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={styles.doneButton}
                  >
                    <Text style={styles.doneButtonText}>Done</Text>
                    <FontAwesome name="check" size={14} color="#fff" style={{ marginLeft: 8 }} />
                  </LinearGradient>
                </Pressable>
              </View>
            </Animated.View>
          </View>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const createStyles = (colors: ThemeTokens, themeName: ThemeName) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.background,
    },
    glowContainer: {
      ...StyleSheet.absoluteFillObject,
      overflow: 'hidden',
    },
    glowOrb: {
      position: 'absolute',
      borderRadius: 999,
      opacity: 0.12,
    },
    glowOrbA: {
      width: 280,
      height: 280,
      top: -60,
      right: -80,
    },
    glowOrbB: {
      width: 200,
      height: 200,
      bottom: 100,
      left: -60,
    },
    loadingContainer: {
      flex: 1,
      justifyContent: 'center',
      alignItems: 'center',
      paddingHorizontal: 24,
    },
    loadingEmoji: {
      fontSize: 48,
      marginBottom: 16,
    },
    loadingText: {
      color: colors.textSecondary,
      fontSize: 16,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 16,
      paddingVertical: 12,
      borderBottomWidth: 1,
      borderBottomColor: withAlpha(colors.border, 0.2),
    },
    headerBackButton: {
      marginRight: 12,
    },
    headerBackButtonBg: {
      width: 36,
      height: 36,
      borderRadius: 12,
      justifyContent: 'center',
      alignItems: 'center',
      borderWidth: 1,
      borderColor: withAlpha(colors.border, 0.3),
    },
    headerTitleContainer: {
      flex: 1,
    },
    headerTitleRow: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    headerEmoji: {
      fontSize: 16,
      marginRight: 6,
    },
    headerTitle: {
      color: colors.textPrimary,
      fontSize: 17,
      fontWeight: '700',
      flex: 1,
    },
    headerSubtitle: {
      color: colors.textSecondary,
      fontSize: 11,
      marginTop: 3,
      letterSpacing: 0.3,
    },
    progressBarContainer: {
      height: 5,
      backgroundColor: withAlpha(colors.surface, 0.3),
      position: 'relative',
      overflow: 'hidden',
    },
    progressBarFill: {
      height: '100%',
      borderRadius: 3,
    },
    progressGlow: {
      position: 'absolute',
      top: 0,
      left: 0,
      height: '100%',
      opacity: 0.4,
      shadowColor: '#fff',
      shadowOffset: { width: 0, height: 0 },
      shadowOpacity: 0.8,
      shadowRadius: 4,
    },
    keyboardAvoidingView: {
      flex: 1,
    },
    chatContainer: {
      flex: 1,
    },
    chatContent: {
      paddingHorizontal: 16,
      paddingTop: 12,
      paddingBottom: 16,
    },
    codeEditorBox: {
      backgroundColor: withAlpha(colors.surface, 0.7),
      borderRadius: 14,
      marginBottom: 12,
      overflow: 'hidden',
      borderWidth: 1,
      borderColor: withAlpha(colors.accent, 0.2),
    },
    codeEditorHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      padding: 12,
      borderBottomWidth: 1,
      borderBottomColor: withAlpha(colors.border, 0.2),
      backgroundColor: withAlpha(colors.surface, 0.3),
    },
    codeEditorHeaderText: {
      color: colors.textSecondary,
      fontSize: 11,
      fontWeight: '700',
      textTransform: 'uppercase',
      letterSpacing: 0.5,
    },
    codeEditorScroll: {
      maxHeight: 120,
    },
    codeEditorContent: {
      padding: 12,
      backgroundColor: withAlpha('#0a0a0f', 0.6),
    },
    codeEditorLine: {
      color: colors.textPrimary,
      fontSize: 13,
      fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
      marginVertical: 2,
    },
    codeEditorLineHighlight: {
      color: colors.success,
      textShadowColor: withAlpha(colors.success, 0.5),
      textShadowOffset: { width: 0, height: 0 },
      textShadowRadius: 4,
    },
    messageBubble: {
      backgroundColor: withAlpha(colors.surface, 0.8),
      borderRadius: 18,
      paddingHorizontal: 16,
      paddingVertical: 12,
      marginBottom: 10,
      maxWidth: '85%',
      alignSelf: 'flex-start',
      borderWidth: 1,
      borderColor: withAlpha(colors.border, 0.15),
    },
    messageBubbleUser: {
      backgroundColor: withAlpha(colors.accent, 0.9),
      alignSelf: 'flex-end',
      borderColor: withAlpha(colors.accent, 0.5),
    },
    messageBubbleReward: {
      backgroundColor: withAlpha(colors.warning, 0.15),
      borderWidth: 1,
      borderColor: withAlpha(colors.warning, 0.4),
    },
    messageBubbleComplete: {
      backgroundColor: withAlpha(colors.success, 0.15),
      borderWidth: 1,
      borderColor: withAlpha(colors.success, 0.4),
    },
    messageBubbleError: {
      backgroundColor: withAlpha(colors.danger, 0.12),
      borderWidth: 1,
      borderColor: withAlpha(colors.danger, 0.3),
    },
    messageText: {
      color: colors.textPrimary,
      fontSize: 15,
      lineHeight: 21,
    },
    messageTextUser: {
      color: '#fff',
    },
    consoleBox: {
      backgroundColor:
        colors.consoleCard ?? withAlpha(colors.accent, theme === 'dark' ? 0.16 : 0.1),
      borderRadius: 10,
      padding: 12,
      marginTop: 8,
      marginBottom: 8,
      borderWidth: 1,
      borderColor: withAlpha(colors.accent, 0.35),
    },
    consoleLabel: {
      color: withAlpha(colors.consoleText ?? colors.textSecondary, 0.85),
      fontSize: 10,
      fontWeight: '600',
      textTransform: 'uppercase',
      marginBottom: 4,
    },
    consoleLine: {
      color: colors.consoleText ?? colors.textPrimary,
      fontSize: 13,
      fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
    },
    alertBox: {
      backgroundColor: withAlpha(colors.warning, 0.12),
      borderRadius: 10,
      padding: 12,
      marginTop: 8,
      marginBottom: 8,
      borderWidth: 1,
      borderColor: withAlpha(colors.warning, 0.3),
    },
    alertLabel: {
      color: colors.warning,
      fontSize: 10,
      fontWeight: '700',
      textTransform: 'uppercase',
      marginBottom: 4,
      letterSpacing: 0.5,
    },
    alertMessage: {
      color: colors.textPrimary,
      fontSize: 14,
      lineHeight: 20,
    },
    inputArea: {
      paddingHorizontal: 16,
      paddingBottom: 8,
      borderTopWidth: 1,
      borderTopColor: withAlpha(colors.border, 0.15),
      paddingTop: 12,
      backgroundColor: withAlpha(colors.background, 0.95),
    },
    continueButton: {
      backgroundColor: colors.accent,
      borderRadius: 14,
      paddingVertical: 15,
      alignItems: 'center',
      shadowColor: colors.accent,
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.3,
      shadowRadius: 8,
      elevation: 4,
    },
    continueButtonText: {
      color: '#fff',
      fontSize: 16,
      fontWeight: '700',
    },
    pickOneContainer: {
      gap: 10,
    },
    pickOneOption: {
      backgroundColor: withAlpha(colors.surface, 0.7),
      borderRadius: 14,
      paddingHorizontal: 18,
      paddingVertical: 14,
      borderWidth: 2,
      borderColor: withAlpha(colors.border, 0.2),
    },
    pickOneOptionSelected: {
      borderColor: colors.accent,
      backgroundColor: withAlpha(colors.accent, 0.12),
    },
    pickOneOptionText: {
      color: colors.textPrimary,
      fontSize: 15,
    },
    pickOneOptionTextSelected: {
      color: colors.accent,
      fontWeight: '700',
    },
    submitButton: {
      backgroundColor: colors.accent,
      borderRadius: 14,
      paddingVertical: 15,
      alignItems: 'center',
      marginTop: 10,
      shadowColor: colors.accent,
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.3,
      shadowRadius: 8,
      elevation: 4,
    },
    submitButtonDisabled: {
      backgroundColor: withAlpha(colors.accent, 0.35),
      shadowOpacity: 0,
      elevation: 0,
    },
    submitButtonText: {
      color: '#fff',
      fontSize: 16,
      fontWeight: '700',
    },
    pickTokensContainer: {
      gap: 14,
    },
    templateContainer: {
      backgroundColor: withAlpha(colors.surface, 0.7),
      borderRadius: 10,
      padding: 14,
      borderWidth: 1,
      borderColor: withAlpha(colors.border, 0.2),
    },
    templateText: {
      color: colors.textPrimary,
      fontSize: 14,
      fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
    },
    tokenBlanksRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 10,
    },
    tokenBlank: {
      backgroundColor: withAlpha(colors.surface, 0.5),
      borderRadius: 10,
      paddingHorizontal: 14,
      paddingVertical: 10,
      borderWidth: 1.5,
      borderColor: withAlpha(colors.border, 0.4),
      borderStyle: 'dashed',
    },
    tokenBlankFilled: {
      backgroundColor: withAlpha(colors.accent, 0.15),
      borderColor: colors.accent,
      borderStyle: 'solid',
    },
    tokenBlankText: {
      color: colors.textPrimary,
      fontSize: 14,
      fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
    },
    tokenOptionsRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 10,
    },
    tokenOption: {
      backgroundColor: withAlpha(colors.surface, 0.7),
      borderRadius: 10,
      paddingHorizontal: 14,
      paddingVertical: 10,
      borderWidth: 1,
      borderColor: withAlpha(colors.border, 0.2),
    },
    tokenOptionUsed: {
      backgroundColor: withAlpha(colors.surface, 0.35),
      borderColor: withAlpha(colors.border, 0.25),
    },
    tokenOptionText: {
      color: colors.textPrimary,
      fontSize: 14,
      fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
    },
    tokenOptionTextUsed: {
      color: 'transparent',
    },
    textInputContainer: {
      gap: 10,
    },
    textInput: {
      backgroundColor: withAlpha(colors.surface, 0.7),
      borderRadius: 14,
      paddingHorizontal: 18,
      paddingVertical: 14,
      color: colors.textPrimary,
      fontSize: 15,
      borderWidth: 1,
      borderColor: withAlpha(colors.border, 0.3),
    },
    completionContainer: {
      paddingHorizontal: 16,
      paddingBottom: 24,
    },
    completionBox: {
      borderRadius: 20,
      padding: 28,
      alignItems: 'center',
      borderWidth: 1,
      borderColor: withAlpha(colors.success, 0.25),
      overflow: 'hidden',
    },
    completionGlow: {
      position: 'absolute',
      top: -50,
      right: -50,
      width: 150,
      height: 150,
      borderRadius: 75,
      backgroundColor: withAlpha(colors.success, 0.15),
    },
    completionEmoji: {
      fontSize: 48,
      marginBottom: 12,
    },
    completionTitle: {
      color: colors.success,
      fontSize: 24,
      fontWeight: '800',
      marginBottom: 8,
    },
    completionSubtitle: {
      color: colors.textSecondary,
      fontSize: 14,
      textAlign: 'center',
      marginBottom: 24,
      lineHeight: 20,
    },
    completionButtons: {
      flexDirection: 'row',
      gap: 14,
    },
    restartButton: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: withAlpha(colors.surface, 0.7),
      borderRadius: 14,
      paddingHorizontal: 20,
      paddingVertical: 14,
      borderWidth: 1,
      borderColor: withAlpha(colors.border, 0.3),
    },
    restartButtonText: {
      color: colors.textPrimary,
      fontSize: 14,
      fontWeight: '600',
    },
    doneButton: {
      flexDirection: 'row',
      alignItems: 'center',
      borderRadius: 14,
      paddingHorizontal: 24,
      paddingVertical: 14,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.2,
      shadowRadius: 8,
      elevation: 4,
    },
    doneButtonText: {
      color: '#fff',
      fontSize: 14,
      fontWeight: '700',
    },
    backButton: {
      marginTop: 20,
      paddingHorizontal: 24,
      paddingVertical: 14,
      backgroundColor: colors.accent,
      borderRadius: 14,
      shadowColor: colors.accent,
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.3,
      shadowRadius: 8,
      elevation: 4,
    },
    backButtonText: {
      color: '#fff',
      fontSize: 14,
      fontWeight: '700',    },
  });
