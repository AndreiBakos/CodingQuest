import { useFocusEffect } from '@react-navigation/native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { FontAwesome } from '@expo/vector-icons';
import CoinPill from '../../../src/components/CoinPill';
import Starfield from '../../../src/components/Starfield';
import { useCosmetics } from '../../../src/contexts/CosmeticsContext';
import { useUserCoins } from '../../../src/hooks/useUserCoins';
import { useTheme } from '../../../src/theme/useTheme';
import { ThemeName, ThemeTokens } from '../../../src/theme/tokens';
import { useAuth } from '../../../src/services/AuthContext';
import { createOrUpdateUserProfile, getUserProfile } from '../../../src/services/firestoreService';
import { fetchSignalPuzzleById } from '../../../src/services/operationsService';
import {
  markPuzzleSolved,
  recordPuzzleAttempt,
  unlockSecretOp,
  purchasePuzzleHint,
  getUserPuzzleState,
  savePuzzleSessionState,
} from '../../../src/services/userOperationsService';
import { spendCoins } from '../../../src/services/economyService';
import { grantCosmetic } from '../../../src/services/userCosmeticsService';
import { validateStep } from '../../../src/services/questStepEngine';
import { PuzzleSessionState, SignalPuzzle, QuestStep } from '../../../src/types/models';

type ChatMessage = { id: string; role: 'system' | 'user'; text: string };

const formatTemplate = (step: QuestStep, tokenFillState: Record<string, string>): string => {
  let template = step.codeTemplate ?? '';
  const blanks = step.blanks ?? [];
  blanks.forEach((blank) => {
    const value = tokenFillState[blank.id] ?? `__${blank.placeholder}__`;
    template = template.replace(/__/, value);
  });
  return template;
};

const nextBlankId = (step: QuestStep, tokenFillState: Record<string, string>): string | null => {
  const blanks = step.blanks ?? [];
  const blank = blanks.find((b) => !tokenFillState[b.id]);
  return blank?.id ?? null;
};

const resolveParam = (value?: string | string[]) => (Array.isArray(value) ? value[0] : value);

export default function SignalPuzzleScreen() {
  const { puzzleId, from, returnTo } = useLocalSearchParams<{
    puzzleId?: string | string[];
    from?: string | string[];
    returnTo?: string | string[];
  }>();
  const resolvedPuzzleId = resolveParam(puzzleId);
  const backTarget = useMemo(
    () => resolveParam(returnTo) ?? resolveParam(from) ?? null,
    [from, returnTo],
  );
  const { user } = useAuth();
  const { getCosmeticById } = useCosmetics();
  const { coins, refreshCoins } = useUserCoins();
  const { colors, theme } = useTheme();
  const styles = useMemo(() => createStyles(colors, theme), [colors, theme]);
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const scrollRef = useRef<ScrollView>(null);
  const attemptLoggedRef = useRef(false);
  const restoringSessionRef = useRef(false);

  const [puzzle, setPuzzle] = useState<SignalPuzzle | null>(null);
  const [puzzleState, setPuzzleState] = useState<{ attempts: number; hintUsed: boolean; solved: boolean }>({
    attempts: 0,
    hintUsed: false,
    solved: false,
  });
  const [hasHydratedState, setHasHydratedState] = useState(false);
  const [unlockedHints, setUnlockedHints] = useState<Set<string>>(new Set());
  const [currentStepIndex, setCurrentStepIndex] = useState(0);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputValue, setInputValue] = useState('');
  const [selectedOptionId, setSelectedOptionId] = useState<string | null>(null);
  const [tokenFillState, setTokenFillState] = useState<Record<string, string>>({});
  const [failureCounts, setFailureCounts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [showCompletion, setShowCompletion] = useState(false);
  const [completionNote, setCompletionNote] = useState<string | null>(null);
  const [inputCardHeight, setInputCardHeight] = useState(220);

  const steps = puzzle?.steps ?? [];
  const currentStep = steps[currentStepIndex] ?? null;

  const scrollToBottom = () => {
    requestAnimationFrame(() => {
      scrollRef.current?.scrollToEnd({ animated: true });
    });
  };

  const pushMessage = (message: ChatMessage) => {
    setMessages((prev) => [...prev, message]);
    scrollToBottom();
  };

  const resetInputs = useCallback(() => {
    setInputValue('');
    setSelectedOptionId(null);
    setTokenFillState({});
  }, []);

  const hydrateSessionState = useCallback(
    (sessionState: PuzzleSessionState | null | undefined, stepsCount: number) => {
      if (!sessionState) return;
      restoringSessionRef.current = true;
      setMessages(
        Array.isArray(sessionState.messages)
          ? sessionState.messages.map((m) => ({ id: m.id, role: m.role, text: m.text }))
          : [],
      );
      setTokenFillState(sessionState.tokenFillState ?? {});
      setSelectedOptionId(sessionState.selectedOptionId ?? null);
      setInputValue(sessionState.inputValue ?? '');
      setFailureCounts(sessionState.failureCounts ?? {});
      setUnlockedHints(new Set(sessionState.unlockedHints ?? []));
      const index = typeof sessionState.currentStepIndex === 'number' ? sessionState.currentStepIndex : 0;
      const clampedIndex = Math.min(Math.max(index, 0), Math.max(stepsCount - 1, 0));
      setCurrentStepIndex(clampedIndex);
    },
    [],
  );

  const persistSessionState = useCallback(async () => {
    if (!user?.uid || !puzzle || puzzleState.solved || !hasHydratedState) return;
    const sessionState: PuzzleSessionState = {
      currentStepIndex,
      messages,
      tokenFillState,
      selectedOptionId,
      inputValue,
      failureCounts,
      unlockedHints: Array.from(unlockedHints),
    };
    try {
      await savePuzzleSessionState(user.uid, puzzle.id, sessionState);
    } catch (error) {
      console.error('Failed to save puzzle session state', error);
    }
  }, [
    currentStepIndex,
    failureCounts,
    hasHydratedState,
    inputValue,
    messages,
    puzzle,
    puzzleState.solved,
    selectedOptionId,
    tokenFillState,
    unlockedHints,
    user?.uid,
  ]);

  const handleBack = useCallback(async () => {
    await persistSessionState();
    if (router.canGoBack?.()) {
      router.back();
      return;
    }
    if (backTarget) {
      router.replace(String(backTarget) as any);
      return;
    }
    router.replace('/operations');
  }, [backTarget, persistSessionState, router]);

  const handleLoadPuzzle = useCallback(async () => {
    if (!resolvedPuzzleId) return;
    attemptLoggedRef.current = false;
    restoringSessionRef.current = false;
    setHasHydratedState(false);
    setLoading(true);
    setLoadError(null);
    try {
      const data = await fetchSignalPuzzleById(resolvedPuzzleId);
      if (!data) {
        setPuzzle(null);
        setMessages([]);
        resetInputs();
        setUnlockedHints(new Set());
        setCurrentStepIndex(0);
        setPuzzleState({ attempts: 0, hintUsed: false, solved: false });
        setLoadError('This signal puzzle is unavailable. It may be unpublished or removed.');
        return;
      }
      setPuzzle(data);
      setMessages([]);
      resetInputs();
      setUnlockedHints(new Set());
      let restoredSession = false;
      let nextState = { attempts: 0, hintUsed: false, solved: false };

      if (user?.uid && data) {
        const state = await getUserPuzzleState(user.uid, data.id);
        if (state) {
          nextState = {
            attempts: state.attempts ?? 0,
            hintUsed: Boolean(state.hintUsed),
            solved: Boolean(state.solved),
          };
          if (state.solved || (state.attempts ?? 0) > 0) {
            attemptLoggedRef.current = true;
          }
          if (state.sessionState && !state.solved) {
            hydrateSessionState(state.sessionState, data.steps?.length ?? 0);
            restoredSession = true;
          }
        }
      }

      setPuzzleState(nextState);
      if (!restoredSession) {
        setCurrentStepIndex(0);
      }
      setHasHydratedState(true);
    } catch (error) {
      console.error('Failed to load puzzle', error);
      setLoadError('Could not load this signal puzzle. Check your connection and try again.');
      Alert.alert('Error', 'Could not load this signal puzzle.');
    } finally {
      setLoading(false);
    }
  }, [hydrateSessionState, resetInputs, resolvedPuzzleId, user?.uid]);

  useFocusEffect(
    useCallback(() => {
      void handleLoadPuzzle();
    }, [handleLoadPuzzle]),
  );

  useEffect(
    () => () => {
      void persistSessionState();
    },
    [persistSessionState],
  );

  useEffect(() => {
    if (
      !puzzle ||
      !user?.uid ||
      !hasHydratedState ||
      attemptLoggedRef.current ||
      puzzleState.solved ||
      puzzleState.attempts > 0
    ) {
      return;
    }
    const logAttempt = async () => {
      attemptLoggedRef.current = true;
      try {
        if (puzzle.attemptCostCoins > 0) {
          const spent = await spendCoins(user.uid!, puzzle.attemptCostCoins, `puzzle_attempt:${puzzle.id}`);
          if (!spent.success) {
            Alert.alert('Not enough coins', 'Earn more coins before attempting this puzzle.');
            void handleBack();
            return;
          }
          await refreshCoins();
        }
        const state = await recordPuzzleAttempt(user.uid!, puzzle.id);
        setPuzzleState({
          attempts: state.attempts,
          hintUsed: state.hintUsed,
          solved: state.solved,
        });
        if (state.attempts === 1) {
          Alert.alert(
            'Puzzle stored',
            'This signal puzzle is saved in Ops Locker (Profile tab) so you can come back anytime.',
            [
              {
                text: 'Open Ops Locker',
                onPress: () =>
                  router.push({
                    pathname: '/ops-locker',
                    params: { returnTo: backTarget ?? '/operations' },
                  }),
              },
              { text: 'Continue', style: 'cancel' },
            ],
          );
        }
      } catch (error) {
        console.error('Failed to record puzzle attempt', error);
        Alert.alert('Error', 'Could not start this puzzle attempt.');
        attemptLoggedRef.current = false;
        void handleBack();
      }
    };
    void logAttempt();
  }, [
    backTarget,
    handleBack,
    hasHydratedState,
    puzzle,
    puzzleState.attempts,
    puzzleState.solved,
    refreshCoins,
    router,
    user?.uid,
  ]);

  useEffect(() => {
    const step = currentStep;
    if (!step) return;
    setMessages((prev) => {
      const exists = prev.some((m) => m.id === `prompt-${step.id}`);
      if (exists) return prev;
      return [...prev, { id: `prompt-${step.id}`, role: 'system', text: step.prompt }];
    });
    if (restoringSessionRef.current) {
      restoringSessionRef.current = false;
      return;
    }
    resetInputs();
  }, [currentStep, resetInputs]);

  useEffect(() => {
    if (!hasHydratedState) return;
    void persistSessionState();
  }, [
    currentStepIndex,
    failureCounts,
    hasHydratedState,
    inputValue,
    messages,
    persistSessionState,
    selectedOptionId,
    tokenFillState,
    unlockedHints,
  ]);

  const handleTokenPress = (token: string) => {
    if (!currentStep?.blanks?.length) return;
    const targetBlankId = nextBlankId(currentStep, tokenFillState) ?? currentStep.blanks[currentStep.blanks.length - 1]?.id;
    if (!targetBlankId) return;
    setTokenFillState((prev) => ({ ...prev, [targetBlankId]: token }));
  };

  const handleSubmitStep = async () => {
    if (!currentStep) return;
    if (!user?.uid) {
      Alert.alert('Login needed', 'Sign in to progress through puzzles.');
      return;
    }

    const selectedOption = currentStep.stepType === 'pick_one'
      ? currentStep.options?.find((opt) => opt.id === selectedOptionId)
      : undefined;

    if (currentStep.stepType === 'pick_one' && !selectedOption) {
      Alert.alert('Choose an option', 'Select an answer before continuing.');
      return;
    }

    if (currentStep.stepType === 'pick_tokens') {
      const blanks = currentStep.blanks ?? [];
      const missing = blanks.find((blank) => !tokenFillState[blank.id]);
      if (missing) {
        Alert.alert('Fill all blanks', 'Use the tokens to complete the code.');
        return;
      }
    }

    const result = validateStep(
      currentStep,
      inputValue,
      selectedOption?.value,
      tokenFillState,
      { previousFailures: failureCounts[currentStep.id] ?? 0 },
    );

    const submissionText =
      selectedOption?.label ??
      (currentStep.stepType === 'pick_tokens'
        ? formatTemplate(currentStep, tokenFillState)
        : inputValue || 'Continue');

    pushMessage({
      id: `user-${currentStep.id}-${Date.now()}`,
      role: 'user',
      text: submissionText,
    });

    if (result.ok) {
      pushMessage({
        id: `system-${currentStep.id}-${Date.now()}`,
        role: 'system',
        text: result.feedback,
      });

      if (currentStepIndex >= steps.length - 1) {
        await handlePuzzleComplete();
        return;
      }

      setCurrentStepIndex((prev) => prev + 1);
      setFailureCounts((prev) => ({ ...prev, [currentStep.id]: 0 }));
    } else {
      pushMessage({
        id: `system-${currentStep.id}-error-${Date.now()}`,
        role: 'system',
        text: result.feedback,
      });
      setFailureCounts((prev) => ({ ...prev, [currentStep.id]: (prev[currentStep.id] ?? 0) + 1 }));
    }
  };

  const handlePuzzleComplete = async () => {
    if (!puzzle || !user?.uid) {
      setShowCompletion(true);
      return;
    }
    try {
      await markPuzzleSolved(user.uid, puzzle.id);
      if (puzzle.unlocksSecretOpId) {
        await unlockSecretOp(user.uid, puzzle.unlocksSecretOpId, 'puzzle');
      }
      if (puzzle.grantsCosmeticIds?.length) {
        for (const cosmeticId of puzzle.grantsCosmeticIds) {
          await grantCosmetic(user.uid, cosmeticId);
        }
      }
      if (puzzle.rewards) {
        const profile = await getUserProfile(user.uid);
        await createOrUpdateUserProfile(user.uid, {
          coins: (profile?.coins ?? 0) + (puzzle.rewards?.coins ?? 0),
          totalXp: (profile?.totalXp ?? 0) + (puzzle.rewards?.xp ?? 0),
        });
        await refreshCoins();
      }
      await savePuzzleSessionState(user.uid, puzzle.id, null);
      setPuzzleState((prev) => ({ ...prev, solved: true }));
      const cosmeticNames = (puzzle.grantsCosmeticIds ?? [])
        .map((id) => getCosmeticById(id)?.name ?? id)
        .filter(Boolean);
      const rewardNotes = [];
      if (puzzle.rewards) {
        rewardNotes.push(`Rewards granted: +${puzzle.rewards.xp ?? 0} XP, +${puzzle.rewards.coins ?? 0} coins.`);
      }
      if (cosmeticNames.length > 0) {
        rewardNotes.push(`Cosmetics unlocked: ${cosmeticNames.join(', ')}`);
      }
      if (puzzle.unlocksSecretOpId) {
        rewardNotes.push('Secret Op unlocked and saved to Ops Locker (Profile tab).');
      }
      rewardNotes.push('Puzzle stored in Ops Locker under Signal Puzzles.');
      setCompletionNote(rewardNotes.join(' ') || 'Puzzle complete.');
    } catch (error) {
      console.error('Failed to finalize puzzle', error);
    } finally {
      setShowCompletion(true);
    }
  };

  const handleHint = async () => {
    if (!puzzle || !user?.uid || !currentStep) return;
    const hintText = puzzle.stepHints?.[currentStep.id];
    if (!hintText) {
      Alert.alert('No hint', 'This step has no hint available.');
      return;
    }
    if (unlockedHints.has(currentStep.id)) {
      pushMessage({
        id: `hint-${Date.now()}`,
        role: 'system',
        text: `Hint: ${hintText}`,
      });
      return;
    }
    const ok = await purchasePuzzleHint(user.uid, puzzle.id);
    if (!ok) {
      Alert.alert('Not enough coins', 'You need more coins to buy this hint.');
      await refreshCoins();
      return;
    }
    await refreshCoins();
    setPuzzleState((prev) => ({ ...prev, hintUsed: true }));
    setUnlockedHints((prev) => {
      const next = new Set(prev);
      next.add(currentStep.id);
      return next;
    });
    pushMessage({
      id: `hint-${Date.now()}`,
      role: 'system',
      text: `Hint: ${hintText}`,
    });
  };

  if (!loading && !puzzle) {
    const message = loadError ?? 'Puzzle not found.';
    return (
      <SafeAreaView style={styles.safeArea}>
        <Starfield />
        <View style={styles.loadingState}>
          <Text style={styles.loadingText}>{message}</Text>
          <Pressable style={styles.submitButton} onPress={handleBack}>
            <Text style={styles.submitText}>Back to Operations</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  if (loading || !puzzle || !currentStep) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <Starfield />
        <View style={styles.loadingState}>
          <Text style={styles.loadingText}>Loading puzzle...</Text>
        </View>
      </SafeAreaView>
    );
  }

  const templatePreview =
    currentStep.stepType === 'pick_tokens' ? formatTemplate(currentStep, tokenFillState) : null;
  const hintCost = puzzle.hintCostCoins ?? (puzzle as any).hintCost ?? 0;
  const stepHint = puzzle.stepHints?.[currentStep.id];
  const bottomPadding = Math.max(80, inputCardHeight + insets.bottom - 24);

  return (
    <SafeAreaView style={styles.safeArea}>
      <Starfield />
      <View style={styles.header}>
        <Pressable onPress={() => void handleBack()} hitSlop={12}>
          <FontAwesome name="arrow-left" size={18} color={colors.textPrimary} />
        </Pressable>
        <View style={{ flex: 1, marginLeft: 12 }}>
          <Text style={styles.title}>{puzzle.title}</Text>
          <Text style={styles.subtitle}>{puzzle.description}</Text>
        </View>
        <CoinPill coins={coins} />
      </View>

      <View style={styles.metaRow}>
        <Text style={styles.meta}>Difficulty: {puzzle.difficulty}</Text>
        <Text style={styles.meta}>Attempt: {puzzleState.attempts}</Text>
      </View>

      <ScrollView
        ref={scrollRef}
        style={styles.messages}
        contentContainerStyle={{ paddingBottom: bottomPadding, paddingTop: 8, flexGrow: 1 }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {messages.map((msg) => (
          <View
            key={msg.id}
            style={[
              styles.message,
              msg.role === 'user' ? styles.messageUser : styles.messageSystem,
            ]}
          >
            <Text style={msg.role === 'user' ? styles.messageTextUser : styles.messageTextSystem}>
              {msg.text}
            </Text>
          </View>
        ))}
      </ScrollView>

      <View
        style={[styles.inputCard, { paddingBottom: 16 + insets.bottom }]}
        onLayout={(event) => {
          const { height } = event.nativeEvent.layout;
          if (Math.abs(height - inputCardHeight) > 2) {
            setInputCardHeight(height);
          }
        }}
      >
        <View style={styles.stepHeader}>
          <Text style={styles.stepTitle}>
            Step {currentStepIndex + 1} / {steps.length}
          </Text>
          {stepHint ? (
            <Pressable
              style={[
                styles.hintButton,
                unlockedHints.has(currentStep.id) && styles.hintButtonDisabled,
              ]}
              disabled={unlockedHints.has(currentStep.id)}
              onPress={handleHint}
            >
              <Text style={styles.hintButtonText}>
                {unlockedHints.has(currentStep.id) ? 'Hint unlocked' : `Hint (${hintCost}c)`}
              </Text>
            </Pressable>
          ) : null}
        </View>

        <Text style={styles.prompt}>{currentStep.prompt}</Text>

        {currentStep.stepType === 'pick_one' ? (
          <View style={styles.options}>
            {currentStep.options?.map((option) => {
              const selected = option.id === selectedOptionId;
              return (
                <Pressable
                  key={option.id}
                  style={[styles.option, selected && styles.optionSelected]}
                  onPress={() => setSelectedOptionId(option.id)}
                >
                  <Text style={styles.optionText}>{option.label}</Text>
                </Pressable>
              );
            })}
          </View>
        ) : null}

        {currentStep.stepType === 'pick_tokens' && (
          <>
            <View style={styles.codeBlock}>
              <Text style={styles.codeText}>{templatePreview}</Text>
            </View>
            <View style={styles.tokenRow}>
              {currentStep.tokens?.map((token) => (
                <Pressable
                  key={token}
                  style={styles.tokenPill}
                  onPress={() => handleTokenPress(token)}
                >
                  <Text style={styles.tokenText}>{token}</Text>
                </Pressable>
              ))}
            </View>
            <Pressable style={styles.resetTokens} onPress={() => setTokenFillState({})}>
              <Text style={styles.resetTokensText}>Reset tokens</Text>
            </Pressable>
          </>
        )}

        {(currentStep.stepType === 'expect_exact' ||
          currentStep.stepType === 'expect_regex') && (
          <TextInput
            value={inputValue}
            onChangeText={setInputValue}
            placeholder="Type your answer"
            placeholderTextColor={colors.textSecondary}
            style={styles.textInput}
            autoCapitalize="none"
          />
        )}

        {currentStep.stepType === 'text' ? (
          <Text style={styles.meta}>Reading step — tap Continue to proceed.</Text>
        ) : null}

        <Pressable style={styles.submitButton} onPress={handleSubmitStep}>
          <Text style={styles.submitText}>Continue</Text>
        </Pressable>
      </View>

      <Modal transparent visible={showCompletion} animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Puzzle Complete</Text>
            {completionNote ? <Text style={styles.modalBody}>{completionNote}</Text> : null}
            <Pressable style={styles.submitButton} onPress={handleBack}>
              <Text style={styles.submitText}>Back to Operations</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const createStyles = (colors: ThemeTokens, theme: ThemeName) =>
  StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: colors.background,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 16,
      paddingVertical: 14,
      gap: 12,
    },
    title: {
      color: colors.textPrimary,
      fontSize: 18,
      fontWeight: '800',
    },
    subtitle: {
      color: colors.textSecondary,
      fontSize: 13,
    },
    metaRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      paddingHorizontal: 16,
    },
    meta: {
      color: colors.textSecondary,
      fontSize: 12,
    },
    messages: {
      flex: 1,
      paddingHorizontal: 16,
      paddingTop: 8,
    },
    message: {
      maxWidth: '90%',
      padding: 10,
      borderRadius: 12,
      marginVertical: 4,
    },
    messageUser: {
      alignSelf: 'flex-end',
      backgroundColor: colors.accent,
    },
    messageSystem: {
      alignSelf: 'flex-start',
      backgroundColor: colors.card,
      borderWidth: 1,
      borderColor: colors.border,
    },
    messageTextUser: {
      color: '#fff',
    },
    messageTextSystem: {
      color: colors.textPrimary,
    },
    inputCard: {
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: 0,
      padding: 16,
      backgroundColor: theme === 'dark' ? 'rgba(5,8,22,0.96)' : '#fff',
      borderTopLeftRadius: 16,
      borderTopRightRadius: 16,
      borderWidth: 1,
      borderColor: colors.border,
      gap: 12,
    },
    stepHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    stepTitle: {
      color: colors.textPrimary,
      fontWeight: '700',
      fontSize: 14,
    },
    prompt: {
      color: colors.textPrimary,
      fontSize: 14,
    },
    options: {
      flexDirection: 'column',
      gap: 8,
    },
    option: {
      padding: 12,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.card,
    },
    optionSelected: {
      borderColor: colors.accent,
      backgroundColor: `${colors.accent}22`,
    },
    optionText: {
      color: colors.textPrimary,
    },
    codeBlock: {
      backgroundColor: colors.card,
      borderColor: colors.border,
      borderWidth: 1,
      borderRadius: 12,
      padding: 10,
    },
    codeText: {
      color: colors.textPrimary,
      fontFamily: 'Courier',
    },
    tokenRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
    },
    tokenPill: {
      paddingHorizontal: 10,
      paddingVertical: 8,
      borderRadius: 10,
      backgroundColor: colors.card,
      borderWidth: 1,
      borderColor: colors.border,
    },
    tokenText: {
      color: colors.textPrimary,
    },
    resetTokens: {
      alignSelf: 'flex-start',
    },
    resetTokensText: {
      color: colors.textSecondary,
      fontSize: 12,
    },
    textInput: {
      borderWidth: 1,
      borderColor: colors.inputBorder,
      borderRadius: 12,
      padding: 12,
      color: colors.textPrimary,
      backgroundColor: colors.inputBackground,
    },
    submitButton: {
      backgroundColor: colors.accent,
      paddingVertical: 12,
      borderRadius: 12,
      alignItems: 'center',
    },
    submitText: {
      color: '#fff',
      fontWeight: '700',
    },
    hintButton: {
      borderWidth: 1,
      borderColor: colors.info,
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 10,
      backgroundColor: `${colors.info}12`,
    },
    hintButtonDisabled: {
      opacity: 0.6,
    },
    hintButtonText: {
      color: colors.info,
      fontWeight: '700',
      fontSize: 12,
    },
    modalOverlay: {
      flex: 1,
      backgroundColor: 'rgba(0,0,0,0.6)',
      alignItems: 'center',
      justifyContent: 'center',
      padding: 16,
    },
    modalCard: {
      width: '100%',
      backgroundColor: colors.card,
      borderRadius: 16,
      padding: 16,
      borderWidth: 1,
      borderColor: colors.border,
      gap: 12,
    },
    modalTitle: {
      color: colors.textPrimary,
      fontSize: 18,
      fontWeight: '800',
    },
    modalBody: {
      color: colors.textSecondary,
      fontSize: 14,
    },
    loadingState: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
    },
    loadingText: {
      color: colors.textSecondary,
    },
  });
