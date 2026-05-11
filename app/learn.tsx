import { FontAwesome } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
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
import { useWorldContext } from '../src/context/WorldContext';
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

import { Exercise, ExerciseSnapshot, LearningNode, Lesson, UserProgress } from '../src/types/models';

type LearnParams = {
  lessonId?: string | string[];
  worldId?: string | string[];
  worldTitle?: string | string[];
  startIndex?: string | string[];
};

const REWARD_XP = 50;
const REWARD_COINS = 10;

const buildLearningPath = (lesson: Lesson): LearningNode[] => {
  if (lesson.learningPath && lesson.learningPath.length > 0) {
    return lesson.learningPath;
  }

  const nodes: LearningNode[] = [];

  if (lesson.theoryBlocks && lesson.theoryBlocks.length > 0) {
    lesson.theoryBlocks.forEach((block, idx) => {
      nodes.push({
        id: `theory-${block.id ?? idx}`,
        type: 'theory',
        title: lesson.missionTitle ?? lesson.title,
        body: block.text,
        codeExample: block.codeSample,
        byteLine: lesson.missionIntro ?? lesson.intelTag,
      });
    });
  } else {
    nodes.push({
      id: `${lesson.id}-intel`,
      type: 'theory',
      title: lesson.missionTitle ?? lesson.title,
      body: lesson.missionIntro ?? 'Walk through this mission to gather intel.',
      byteLine: lesson.intelTag,
    });
  }

  (lesson.exercises ?? []).forEach((exercise, idx) => {
    nodes.push({
      id: `exercise-${exercise.id}-${idx}`,
      type: 'exercise',
      title: exercise.title,
      exerciseId: exercise.id,
      byteLine: lesson.intelTag,
    });
  });

  return nodes;
};

export default function LearnScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<LearnParams>();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const { setSelectedWorldId } = useWorldContext();
  const { colors, theme } = useTheme();
  const styles = useMemo(() => createStyles(colors, theme), [colors, theme]);

  const lessonId = useMemo(
    () => (Array.isArray(params.lessonId) ? params.lessonId[0] : params.lessonId),
    [params.lessonId],
  );
  const worldId = useMemo(
    () => (Array.isArray(params.worldId) ? params.worldId[0] : params.worldId),
    [params.worldId],
  );
  const worldTitle = useMemo(
    () => (Array.isArray(params.worldTitle) ? params.worldTitle[0] : params.worldTitle),
    [params.worldTitle],
  );
  const startIndexParam = useMemo(
    () => (Array.isArray(params.startIndex) ? params.startIndex[0] : params.startIndex),
    [params.startIndex],
  );

  const [lesson, setLesson] = useState<Lesson | null>(null);
  const [progress, setProgress] = useState<UserProgress | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [hasPlacedIndex, setHasPlacedIndex] = useState(false);
  const [disableScroll, setDisableScroll] = useState(false);
  const [nodeMessages, setNodeMessages] = useState<Record<string, string>>({});
  const [reviewMode, setReviewMode] = useState(false);
  const [completionVisible, setCompletionVisible] = useState(false);
  const [exerciseSnapshots, setExerciseSnapshots] = useState<Record<string, ExerciseSnapshot>>({});
  const nodePositions = useRef<Record<string, number>>({});

  const targetIndexFromParams = useMemo(() => {
    if (typeof startIndexParam !== 'string') return undefined;
    const parsed = parseInt(startIndexParam, 10);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : undefined;
  }, [startIndexParam]);

  const scrollRef = useRef<ScrollView>(null);

  const exerciseMap = useMemo(() => {
    const map = new Map<string, Exercise>();
    if (lesson?.exercises) {
      lesson.exercises.forEach((ex) => map.set(ex.id, ex));
    }
    return map;
  }, [lesson?.exercises]);

  const learningPath = useMemo(() => (lesson ? buildLearningPath(lesson) : []), [lesson]);
  const learningNodeIds = useMemo(
    () => new Set(learningPath.map((node) => node.id)),
    [learningPath],
  );
  const completedSet = useMemo(() => {
    const set = new Set<string>();
    (progress?.completedNodeIds ?? []).forEach((id) => {
      if (learningNodeIds.has(id)) set.add(id);
    });
    return set;
  }, [progress?.completedNodeIds, learningNodeIds]);

  const pathComplete = learningPath.length > 0 && completedSet.size >= learningPath.length;
  const currentNode = learningPath[currentIndex];
  const currentNodeComplete = currentNode ? completedSet.has(currentNode.id) : false;
  const progressPercent =
    learningPath.length > 0 ? Math.min((completedSet.size / learningPath.length) * 100, 100) : 0;

  const scrollPaddingBottom = (insets?.bottom ?? 0) + 170;
  const topSpacing = (insets?.top ?? 0) + 12;

  useEffect(() => {
    if (!lessonId) {
      setError('Lesson not found.');
      return;
    }

    let isActive = true;
    const load = async () => {
      try {
        setLoading(true);
        setError(null);
        const [lessonData, progressData] = await Promise.all([
          getLessonById(lessonId),
          user ? getUserProgress(user.uid, lessonId) : Promise.resolve(null),
        ]);

        if (!isActive) return;
        if (!lessonData) {
          setLesson(null);
          setError('Lesson not found.');
          return;
        }

        setLesson(lessonData);
        setProgress(progressData);
      } catch (err) {
        console.error('Failed to load mission', err);
        if (isActive) setError('Unable to load this mission right now.');
      } finally {
        if (isActive) setLoading(false);
      }
    };

    load();
    return () => {
      isActive = false;
    };
  }, [lessonId, user, user?.uid]);

  useEffect(() => {
    setHasPlacedIndex(false);
    setReviewMode(false);
    setCompletionVisible(false);
    setExerciseSnapshots({});
    setNodeMessages({});
    nodePositions.current = {};
  }, [lessonId, startIndexParam]);

  useEffect(() => {
    if (!learningPath.length || hasPlacedIndex) return;

    const clampIndex = (idx: number) => Math.max(0, Math.min(idx, Math.max(learningPath.length - 1, 0)));

    const startParamIndex = typeof targetIndexFromParams === 'number' ? clampIndex(targetIndexFromParams) : undefined;
    const savedIndex =
      typeof progress?.lastNodeIndex === 'number' ? clampIndex(progress.lastNodeIndex) : undefined;
    const firstIncomplete = learningPath.findIndex((node) => !completedSet.has(node.id));
    const fallbackIndex = startParamIndex ?? savedIndex ?? (firstIncomplete >= 0 ? firstIncomplete : 0);

    setCurrentIndex(fallbackIndex);
    setHasPlacedIndex(true);
  }, [learningPath, progress?.lastNodeIndex, completedSet, hasPlacedIndex, targetIndexFromParams]);

  const scrollToNode = useCallback(
    (nodeId: string, extraOffset = 0) => {
      const y = nodePositions.current[nodeId];
      if (typeof y === 'number') {
        const target = Math.max(y - 20 + extraOffset, 0);
        scrollRef.current?.scrollTo({ y: target, animated: true });
      }
    },
    [],
  );

  useEffect(() => {
    const nodeId = learningPath[currentIndex]?.id;
    setDisableScroll(false);
    if (!nodeId) return;
    requestAnimationFrame(() => scrollToNode(nodeId));
  }, [currentIndex, learningPath, scrollToNode]);

  useEffect(() => {
    const atLastStep = currentIndex >= Math.max(learningPath.length - 1, 0);
    if (!atLastStep) {
      setCompletionVisible(false);
    }
  }, [currentIndex, learningPath.length]);

  const updateProgressState = useCallback(
    (patch: Partial<UserProgress>) => {
      if (!lessonId) return;

      setProgress((prev) => {
        const base: UserProgress = prev ?? {
          userId: user?.uid ?? 'local',
          lessonId,
          completed: false,
          xpEarned: 0,
          coinsEarned: 0,
          attempts: 0,
          lastAttemptAt: null,
          solvedExerciseIds: [],
          completedNodeIds: [],
        };

        return {
          ...base,
          ...patch,
          solvedExerciseIds: patch.solvedExerciseIds ?? base.solvedExerciseIds ?? [],
          completedNodeIds: patch.completedNodeIds ?? base.completedNodeIds ?? [],
          lastNodeIndex: patch.lastNodeIndex ?? base.lastNodeIndex,
        };
      });
    },
    [lessonId, user?.uid],
  );

  const persistLastIndex = useCallback(
    (index: number) => {
      if (!lessonId) return;
      updateProgressState({ lastNodeIndex: index });

      if (user) {
        updateUserProgress(user.uid, lessonId, { lastNodeIndex: index }).catch((err) =>
          console.error('Failed to save mission position', err),
        );
      }
    },
    [lessonId, updateProgressState, user],
  );

  const goToIndex = useCallback(
    (idx: number) => {
      if (!learningPath.length) return;
      const clamped = Math.max(0, Math.min(idx, learningPath.length - 1));
      setCurrentIndex(clamped);
      setCompletionVisible(false);
      persistLastIndex(clamped);
    },
    [learningPath.length, persistLastIndex],
  );

  const goToLessonPage = useCallback(() => {
    const targetWorldId = worldId ?? lesson?.worldId;
    if (targetWorldId) setSelectedWorldId(targetWorldId);

    if (lessonId) {
      router.push({
        pathname: '/lesson-detail',
        params: {
          lessonId,
          lessonTitle: lesson?.title,
          worldId: targetWorldId ?? undefined,
          worldTitle: worldTitle ?? undefined,
        },
      });
      return;
    }

    router.push('/(tabs)/worlds');
  }, [worldId, lesson?.worldId, lessonId, lesson?.title, worldTitle, setSelectedWorldId, router]);

  const handleBack = useCallback(() => {
    if (currentIndex > 0) {
      goToIndex(currentIndex - 1);
      return;
    }
    goToLessonPage();
  }, [currentIndex, goToIndex, goToLessonPage]);

  const handleHeaderBack = useCallback(() => {
    goToLessonPage();
  }, [goToLessonPage]);

  const handleTheoryAcknowledge = useCallback(async () => {
    if (!lessonId || !currentNode || currentNode.type !== 'theory') return;
    const totalNodes = learningPath.length;

    const updatedNodes = new Set(completedSet);
    updatedNodes.add(currentNode.id);
    const pathDone = totalNodes > 0 && updatedNodes.size >= totalNodes;

    const patch: Partial<UserProgress> = {
      completedNodeIds: Array.from(updatedNodes),
      lastNodeIndex: currentIndex,
      completed: pathDone || Boolean(progress?.completed),
    };

    if (user) {
      try {
        await updateUserProgress(user.uid, lessonId, patch);
      } catch (err) {
        console.error('Failed to save theory step', err);
      }
    }

    updateProgressState(patch);
    setNodeMessages((prev) => ({
      ...prev,
      [currentNode.id]: 'Transmission received.',
    }));
    if (pathDone) {
      setCompletionVisible(true);
    }
  }, [
    lessonId,
    currentNode,
    learningPath.length,
    currentIndex,
    completedSet,
    user,
    updateProgressState,
    progress?.completed,
  ]);

  const handleExerciseSuccess = useCallback(async (snapshot?: ExerciseSnapshot) => {
    if (!lessonId || !lesson || !currentNode || currentNode.type !== 'exercise') return;
    const exerciseTransmission = currentNode.byteTransmission;

    const base: UserProgress = progress ?? {
      userId: user?.uid ?? 'local',
      lessonId,
      completed: false,
      xpEarned: 0,
      coinsEarned: 0,
      attempts: 0,
      lastAttemptAt: null,
      solvedExerciseIds: [],
      completedNodeIds: [],
    };

    const solved = new Set(base.solvedExerciseIds ?? []);
    const alreadySolved = solved.has(currentNode.exerciseId);
    solved.add(currentNode.exerciseId);

    const nodeSet = new Set(base.completedNodeIds ?? []);
    nodeSet.add(currentNode.id);

    const totalNodes = learningPath.length;
    const exerciseTotal = lesson.exercises?.length ?? 0;
    const exercisesDone = exerciseTotal > 0 ? solved.size >= exerciseTotal : true;
    const pathDone = totalNodes > 0 && nodeSet.size >= totalNodes;

    const patch: Partial<UserProgress> = {
      attempts: (base.attempts ?? 0) + 1,
      lastAttemptAt: new Date(),
      solvedExerciseIds: Array.from(solved),
      completedNodeIds: Array.from(nodeSet),
      completed: exercisesDone,
      lastNodeIndex: pathDone ? totalNodes - 1 : currentIndex,
      xpEarned: base.xpEarned ?? 0,
      coinsEarned: base.coinsEarned ?? 0,
    };

    if (snapshot) {
      setExerciseSnapshots((prev) => ({
        ...prev,
        [currentNode.exerciseId]: snapshot,
      }));
    }

    if (!alreadySolved) {
      patch.xpEarned = (patch.xpEarned ?? 0) + REWARD_XP;
      patch.coinsEarned = (patch.coinsEarned ?? 0) + REWARD_COINS;
    }

    if (!user) {
      Alert.alert('Signed-out mode', 'Progress and rewards save when you are signed in.');
      updateProgressState(patch);
      const unsignedMessage = exerciseTransmission
        ? `${exerciseTransmission}\nSignal stable. Sign in to bank rewards.`
        : 'Signal stable. Sign in to bank rewards.';
      setNodeMessages((prev) => ({
        ...prev,
        [currentNode.id]: unsignedMessage,
      }));
      return;
    }

    try {
      await updateUserProgress(user.uid, lessonId, patch);
      updateProgressState(patch);

      if (!alreadySolved) {
        const profile = await getUserProfile(user.uid);
        await createOrUpdateUserProfile(user.uid, {
          totalXp: (profile?.totalXp ?? 0) + REWARD_XP,
          coins: (profile?.coins ?? 0) + REWARD_COINS,
          lastActiveAt: new Date(),
        });
      }

      let message = alreadySolved
        ? 'Signal stable. Rewards already claimed.'
        : `Signal stable. +${REWARD_XP} XP / +${REWARD_COINS} coins`;

      try {
        await markDailyActivity(user.uid);
        const claim = await attemptDailyChallengeClaim(user.uid, {
          type: 'exercise',
          refId: currentNode.exerciseId,
        });
        if (claim.rewardGranted) {
          message = `${message}\nDaily bonus +${claim.xpAwarded ?? 50} XP / +${claim.coinsAwarded ?? 20} coins`;
        }
      } catch (err) {
        console.error('Failed to update streak/bonus', err);
      }

      if (exerciseTransmission) {
        message = `${exerciseTransmission}\n${message}`;
      }

      setNodeMessages((prev) => ({
        ...prev,
        [currentNode.id]: message,
      }));
    } catch (err) {
      console.error('Error updating mission progress', err);
      Alert.alert('Oops', 'Could not save your progress.');
    }
  }, [
    lessonId,
    lesson,
    currentNode,
    progress,
    user,
    learningPath.length,
    currentIndex,
    updateProgressState,
  ]);

  const handleContinue = useCallback(() => {
    if (!learningPath.length || !currentNode) return;
    if (!currentNodeComplete && !pathComplete) return;

    const atLastStep = currentIndex >= learningPath.length - 1;

    if (pathComplete && atLastStep) {
      if (!completionVisible) {
        setCompletionVisible(true);
        scrollRef.current?.scrollTo({ y: 0, animated: true });
        return;
      }

      if (!reviewMode) {
        const targetWorldId = worldId ?? lesson?.worldId;
        if (targetWorldId) setSelectedWorldId(targetWorldId);
        router.push('/(tabs)/worlds');
      }
      return;
    }

    goToIndex(currentIndex + 1);
  }, [
    learningPath.length,
    currentNode,
    currentNodeComplete,
    pathComplete,
    reviewMode,
    completionVisible,
    worldId,
    lesson?.worldId,
    setSelectedWorldId,
    router,
    goToIndex,
    currentIndex,
  ]);

  const handleRestart = useCallback(() => {
    if (!learningPath.length) return;
    setReviewMode(true);
    setCompletionVisible(false);
    goToIndex(0);
  }, [learningPath.length, goToIndex]);

  const handleNodeLayout = useCallback((id: string, y: number) => {
    nodePositions.current[id] = y;
  }, []);

  const renderExerciseBody = (exercise: Exercise) => {
    const snapshot = exerciseSnapshots[exercise.id];

    const scrollToFeedback = () => {};

    switch (exercise.exerciseType) {
      case 'fill_in_blank':
        return (
          <FillInBlankExercise
            key={exercise.id}
            exercise={exercise}
            showHeader={false}
            initialAnswers={snapshot?.type === 'fill_in_blank' ? snapshot.answers : undefined}
            onSuccess={handleExerciseSuccess}
            onFeedback={scrollToFeedback}
          />
        );
      case 'reorder_blocks':
        return (
          <ReorderBlocksExercise
            key={exercise.id}
            exercise={exercise}
            showHeader={false}
            initialOrder={snapshot?.type === 'reorder_blocks' ? snapshot.order : undefined}
            onSuccess={handleExerciseSuccess}
            onDragStateChange={setDisableScroll}
            onFeedback={scrollToFeedback}
          />
        );
      case 'free_code':
      default:
        return (
          <FreeCodeExercise
            key={exercise.id}
            exercise={exercise}
            showHeader={false}
            initialCode={snapshot?.type === 'free_code' ? snapshot.code : undefined}
            onSuccess={handleExerciseSuccess}
            onFeedback={scrollToFeedback}
          />
        );
    }
  };

  const byteLine = currentNode?.byteLine ?? lesson?.missionIntro ?? lesson?.intelTag;
  const currentMessage = currentNode ? nodeMessages[currentNode.id] : null;
  const stepLabel = learningPath.length ? Math.min(currentIndex + 1, learningPath.length) : 0;
  const canContinue = !!currentNode && (currentNodeComplete || pathComplete);
  const showCompletion = completionVisible && pathComplete && !reviewMode;

  const renderCompletion = () => (
    <View style={styles.completionCard}>
      <View style={styles.completionHeader}>
        <View style={[styles.badge, styles.intelBadge]}>
          <Text style={styles.badgeText}>Mission</Text>
        </View>
        <Text style={styles.nodeMeta}>All steps cleared</Text>
      </View>
      <Text style={styles.completionTitle}>Mission complete</Text>
      <Text style={styles.completionBody}>
        Byte hums softly—everything is stable. Review the steps anytime or head back to your world.
      </Text>
      <Pressable
        onPress={() => {
          const targetWorldId = worldId ?? lesson?.worldId;
          if (targetWorldId) setSelectedWorldId(targetWorldId);
          router.push('/(tabs)/worlds');
        }}
        style={({ pressed }) => [
          styles.primaryButton,
          pressed && { opacity: 0.92, transform: [{ translateY: 1 }] },
        ]}
      >
        <LinearGradient
          colors={[
            withAlpha(colors.accent, theme === 'dark' ? 0.75 : 0.65),
            withAlpha(colors.accentSecondary, theme === 'dark' ? 0.22 : 0.18),
          ]}
          start={{ x: 0.08, y: 0.08 }}
          end={{ x: 0.92, y: 1 }}
          style={styles.primaryButtonFill}
        >
          <Text style={styles.primaryButtonText}>Back to world</Text>
        </LinearGradient>
      </Pressable>

      <Pressable
        onPress={handleRestart}
        style={({ pressed }) => [
          styles.secondaryButton,
          pressed && { opacity: 0.9, transform: [{ translateY: 1 }] },
        ]}
      >
        <Text style={styles.secondaryButtonText}>Review mission</Text>
      </Pressable>
    </View>
  );

  const renderTransmissionNode = (
    node: Extract<LearningNode, { type: 'theory' }>,
    index: number,
    isCurrent: boolean,
    isComplete: boolean,
    isLocked: boolean,
  ) => (
    <View
      key={node.id}
      style={[
        styles.streamCard,
        isCurrent ? styles.currentCard : styles.collapsedCard,
        isLocked && styles.lockedCard,
        isComplete && styles.completeCard,
      ]}
      onLayout={(event) => handleNodeLayout(node.id, event.nativeEvent.layout.y)}
    >
      <View style={styles.streamHeader}>
        <View style={[styles.badge, styles.intelBadge]}>
          <Text style={styles.badgeText}>TRANSMISSION</Text>
        </View>
        <View style={styles.stepMeta}>
          <Text style={styles.stepPill}>
            Step {index + 1}/{learningPath.length || 1}
          </Text>
          {isComplete ? <FontAwesome name="check-circle" size={14} color="#4ADE80" /> : null}
        </View>
      </View>
      <Text style={styles.nodeTitle}>{node.title}</Text>
      <Text style={isCurrent ? styles.nodeBody : styles.collapsedBody} numberOfLines={isCurrent ? undefined : 3}>
        {node.body}
      </Text>
      {isCurrent && node.codeExample ? (
        <View style={styles.codeBlock}>
          <Text style={styles.codeText}>{node.codeExample}</Text>
        </View>
      ) : null}

      {isCurrent ? (
        <Pressable
          onPress={handleTheoryAcknowledge}
          disabled={isComplete}
          accessibilityRole="button"
          style={({ pressed }) => [
            styles.primaryButton,
            pressed && { opacity: 0.9, transform: [{ translateY: 1 }] },
            isComplete && styles.disabledButton,
          ]}
        >
          <LinearGradient
            colors={[
              withAlpha(colors.accent, theme === 'dark' ? 0.85 : 0.75),
              withAlpha(colors.accentSecondary, theme === 'dark' ? 0.24 : 0.2),
            ]}
            start={{ x: 0.1, y: 0.1 }}
            end={{ x: 0.9, y: 1 }}
            style={styles.primaryButtonFill}
          >
            <Text style={styles.primaryButtonText}>{isComplete ? 'Acknowledged' : 'Acknowledge'}</Text>
          </LinearGradient>
        </Pressable>
      ) : (
        <Text style={styles.statusText}>
          {isLocked
            ? 'Locked until you clear the current step.'
            : nodeMessages[node.id] ?? (isComplete ? 'Received.' : 'Earlier signal.')}
        </Text>
      )}
    </View>
  );

  const renderExerciseNode = (
    node: Extract<LearningNode, { type: 'exercise' }>,
    index: number,
    isCurrent: boolean,
    isComplete: boolean,
    isLocked: boolean,
  ) => {
    const exercise = exerciseMap.get(node.exerciseId);

    if (!exercise) {
      return (
        <View
          key={node.id}
          style={[
            styles.streamCard,
            styles.collapsedCard,
            isLocked && styles.lockedCard,
          ]}
        >
          <Text style={styles.nodeTitle}>{node.title}</Text>
          <Text style={styles.statusText}>Exercise data missing.</Text>
        </View>
      );
    }

    return (
      <View
        key={node.id}
        style={[
          styles.streamCard,
          isCurrent ? styles.currentCard : styles.collapsedCard,
          isLocked && styles.lockedCard,
          isComplete && styles.completeCard,
        ]}
        onLayout={(event) => handleNodeLayout(node.id, event.nativeEvent.layout.y)}
      >
        <View style={styles.streamHeader}>
          <View style={[styles.badge, styles.repairBadge]}>
            <Text style={styles.badgeText}>REPAIR</Text>
          </View>
          <View style={styles.stepMeta}>
            <Text style={styles.stepPill}>
              Step {index + 1}/{learningPath.length || 1}
            </Text>
            {isComplete ? <FontAwesome name="check-circle" size={14} color="#4ADE80" /> : null}
          </View>
        </View>
        <Text style={styles.nodeTitle}>{node.title}</Text>
        {exercise?.description ? (
          <Text style={isCurrent ? styles.nodeBody : styles.collapsedBody} numberOfLines={isCurrent ? undefined : 2}>
            {exercise.description}
          </Text>
        ) : null}

        {isCurrent && exercise ? renderExerciseBody(exercise) : null}

        {isLocked ? (
          <Text style={styles.statusText}>Locked until you finish the open transmission.</Text>
        ) : !isCurrent ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => goToIndex(index)}
            style={({ pressed }) => [
              styles.secondaryButton,
              styles.reviewButton,
              pressed && { opacity: 0.9, transform: [{ translateY: 1 }] },
            ]}
          >
            <Text style={styles.secondaryButtonText}>Open step</Text>
          </Pressable>
        ) : null}
      </View>
    );
  };

  const renderStreamNode = (node: LearningNode, index: number) => {
    const isCurrent = index === currentIndex;
    const isComplete = completedSet.has(node.id);
    const isLocked = !pathComplete && index > currentIndex;

    if (node.type === 'theory') {
      return renderTransmissionNode(node, index, isCurrent, isComplete, isLocked);
    }
    return renderExerciseNode(node, index, isCurrent, isComplete, isLocked);
  };

  const continueLabel =
    pathComplete && currentIndex >= Math.max(learningPath.length - 1, 0)
      ? 'Complete mission'
      : 'Continue';
  const showContinueButton = canContinue && !completionVisible;

  if (!lessonId) {
    return (
      <LinearGradient colors={colors.gradient as [string, string, ...string[]]} style={{ flex: 1 }}>
        <SafeAreaView style={styles.safeArea} edges={['top']}>
          <View style={styles.centered}>
            <Text style={styles.errorText}>Lesson not found.</Text>
            <Pressable onPress={() => router.push('/(tabs)/worlds')} style={styles.secondaryButton}>
              <Text style={styles.secondaryButtonText}>Back to worlds</Text>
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
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: scrollPaddingBottom, paddingTop: topSpacing },
          ]}
          showsVerticalScrollIndicator={false}
          scrollEnabled={!disableScroll}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.heroWrap}>
            <View style={styles.heroGlowA} />
            <View style={styles.heroGlowB} />
            <View style={styles.heroGlowC} />
            <View style={styles.starfieldWrap} pointerEvents="none">
              <Starfield width={420} height={160} />
            </View>

            <View style={styles.headerRow}>
              <Pressable
                accessibilityRole="button"
                onPress={handleHeaderBack}
                style={({ pressed }) => [
                  styles.backButton,
                  pressed && { opacity: 0.9, transform: [{ scale: 0.98 }] },
                ]}
              >
                <FontAwesome name="chevron-left" size={18} color="#E5E7EB" />
              </Pressable>

              <View style={styles.headerTextGroup}>
                <Text style={styles.heading} numberOfLines={1}>
                  {lesson?.title ?? 'Mission'}
                </Text>
                <Text style={styles.subheading} numberOfLines={2}>
                  {lesson?.missionTitle ?? 'Guided mission player'}
                </Text>
                {worldTitle ? (
                  <Text style={styles.worldTag} numberOfLines={1}>
                    {worldTitle}
                  </Text>
                ) : null}
              </View>
            </View>

            {lesson?.missionIntro ? (
              <Text style={styles.heroIntro} numberOfLines={3}>
                {lesson.missionIntro}
              </Text>
            ) : null}

            <View style={styles.streamHintRow}>
              <View style={styles.streamPill}>
                <FontAwesome name="list" size={12} color="#C7D2FE" />
                <Text style={styles.streamPillText}>Transmission Stream</Text>
              </View>
              <Text style={styles.streamHintText} numberOfLines={2}>
                Scroll to review collapsed intel and upcoming repairs.
              </Text>
            </View>
          </View>

          {loading ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="large" color="#7C3AED" />
              <Text style={styles.loadingText}>Loading mission…</Text>
            </View>
          ) : error ? (
            <View style={styles.centered}>
              <Text style={styles.errorText}>{error}</Text>
              <Pressable onPress={handleBack} style={styles.secondaryButton}>
                <Text style={styles.secondaryButtonText}>Go back</Text>
              </Pressable>
            </View>
          ) : !lesson ? (
            <View style={styles.centered}>
              <Text style={styles.errorText}>Lesson not found.</Text>
            </View>
          ) : (
            <>
              {showCompletion ? renderCompletion() : null}
              {learningPath.length ? (
                <View style={styles.streamList}>{learningPath.map(renderStreamNode)}</View>
              ) : (
                <View style={styles.centered}>
                  <Text style={styles.errorText}>No mission steps found.</Text>
                </View>
              )}
            </>
          )}
        </ScrollView>

        <View
          style={[
            styles.bottomBar,
            {
              paddingBottom: (insets?.bottom ?? 0) + 14,
            },
          ]}
        >
          <View style={styles.bottomMeta}>
            <Text style={styles.stepLabel}>
              Step {stepLabel} of {learningPath.length || 1}
            </Text>
            <Text style={styles.stepLabel}>{Math.round(progressPercent)}%</Text>
          </View>
          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${progressPercent}%` }]} />
          </View>
          {currentMessage ? (
            <View style={styles.byteRow}>
              <FontAwesome name="check-circle" size={12} color="#34D399" />
              <Text style={styles.successText} numberOfLines={2}>
                {currentMessage}
              </Text>
            </View>
          ) : byteLine ? (
            <View style={styles.byteRow}>
              <FontAwesome name="circle-o" size={12} color="#C7D2FE" />
              <Text style={styles.byteText} numberOfLines={1}>
                {byteLine}
              </Text>
            </View>
          ) : null}

          <View style={[styles.navRow, !showContinueButton && styles.navRowSolo]}>
            <Pressable
              onPress={handleBack}
              style={({ pressed }) => [
                styles.secondaryButton,
                styles.navButton,
                pressed && { opacity: 0.9, transform: [{ translateY: 1 }] },
              ]}
            >
              <Text style={styles.secondaryButtonText}>{currentIndex > 0 ? 'Previous' : 'Lesson'}</Text>
            </Pressable>

            {showContinueButton ? (
              <Pressable
                onPress={handleContinue}
                style={({ pressed }) => [
                  styles.primaryButton,
                  styles.navButton,
                  pressed && { opacity: 0.9, transform: [{ translateY: 1 }] },
                ]}
              >
                <LinearGradient
                  colors={
                    pathComplete && currentIndex >= Math.max(learningPath.length - 1, 0)
                      ? [
                        withAlpha(colors.success, theme === 'dark' ? 0.85 : 0.75),
                        withAlpha(colors.accentSecondary, theme === 'dark' ? 0.32 : 0.24),
                      ]
                      : [
                        withAlpha(colors.accent, theme === 'dark' ? 0.85 : 0.75),
                        withAlpha(colors.accentSecondary, theme === 'dark' ? 0.32 : 0.24),
                      ]
                  }
                  start={{ x: 0.08, y: 0.08 }}
                  end={{ x: 0.92, y: 1 }}
                  style={[styles.primaryButtonFill, styles.navButtonFill]}
                >
                  <Text style={styles.primaryButtonText}>{continueLabel}</Text>
                </LinearGradient>
            </Pressable>
          ) : null}
        </View>
      </View>
      </SafeAreaView>
    </LinearGradient>
  );
}

const createStyles = (colors: ThemeTokens, theme: ThemeName) => StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: 'transparent' },
  scroll: { flex: 1 },
  scrollContent: { flexGrow: 1, paddingHorizontal: 16, gap: 16 },

  heroWrap: {
    borderRadius: 22,
    padding: 14,
    backgroundColor: theme === 'dark' ? withAlpha(colors.card, 0.9) : withAlpha(colors.surface, 0.96),
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
    gap: 10,
  },
  starfieldWrap: {
    position: 'absolute',
    left: -20,
    top: -10,
    right: -20,
    height: 160,
    opacity: 0.9,
  },
  heroGlowA: {
    position: 'absolute',
    width: 240,
    height: 240,
    borderRadius: 120,
    backgroundColor: withAlpha(colors.accent, theme === 'dark' ? 0.2 : 0.16),
    top: -90,
    left: -70,
  },
  heroGlowB: {
    position: 'absolute',
    width: 200,
    height: 200,
    borderRadius: 100,
    backgroundColor: withAlpha(colors.accentSecondary, theme === 'dark' ? 0.16 : 0.12),
    top: 30,
    right: -90,
  },
  heroGlowC: {
    position: 'absolute',
    width: 160,
    height: 160,
    borderRadius: 80,
    backgroundColor: 'rgba(244,114,182,0.12)',
    bottom: -70,
    left: 40,
  },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  backButton: {
    width: 42,
    height: 42,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(148, 163, 184, 0.2)',
    backgroundColor: 'rgba(11,16,33,0.75)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTextGroup: { flex: 1, gap: 4, minWidth: 0 },
  heading: { color: colors.textPrimary, fontSize: 22, fontWeight: '900' },
  subheading: { color: colors.textSecondary, fontSize: 13.5, lineHeight: 18 },
  worldTag: { color: colors.accent, fontSize: 12, fontWeight: '800' },
  heroIntro: { color: colors.textSecondary, fontSize: 13, lineHeight: 19 },
  streamHintRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  streamPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: theme === 'dark' ? withAlpha(colors.card, 0.9) : withAlpha(colors.surface, 0.9),
  },
  streamPillText: { color: colors.accent, fontWeight: '800', fontSize: 12 },
  streamHintText: { color: colors.textSecondary, fontSize: 12, flex: 1 },

  loadingContainer: { marginTop: 32, alignItems: 'center', justifyContent: 'center', gap: 12 },
  loadingText: { color: colors.textPrimary, fontSize: 16 },
  centered: { marginTop: 32, alignItems: 'center', justifyContent: 'center', gap: 12, paddingHorizontal: 16 },
  errorText: { color: colors.danger, fontSize: 15, textAlign: 'center', lineHeight: 20 },

  streamList: { gap: 14 },
  streamCard: {
    backgroundColor: 'rgba(11,16,33,0.85)',
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: 'rgba(148,163,184,0.18)',
    gap: 10,
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 6 },
  },
  currentCard: { opacity: 1 },
  collapsedCard: { opacity: 0.75, paddingVertical: 12 },
  lockedCard: { backgroundColor: 'rgba(15,23,42,0.6)', borderColor: 'rgba(148,163,184,0.12)' },
  completeCard: { borderColor: 'rgba(52,211,153,0.4)' },
  streamHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  badgeText: { color: colors.textPrimary, fontWeight: '900', fontSize: 12, letterSpacing: 0.3 },
  intelBadge: {
    backgroundColor: withAlpha(colors.accent, theme === 'dark' ? 0.18 : 0.14),
    borderColor: withAlpha(colors.accent, 0.5),
  },
  repairBadge: { backgroundColor: 'rgba(52,211,153,0.14)', borderColor: 'rgba(52,211,153,0.5)' },
  stepMeta: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  stepPill: {
    color: colors.textPrimary,
    fontWeight: '800',
    fontSize: 12,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: 'rgba(148,163,184,0.18)',
  },
  nodeMeta: { color: colors.textSecondary, fontSize: 12 },
  nodeTitle: { color: colors.textPrimary, fontSize: 18, fontWeight: '900' },
  nodeBody: { color: colors.textSecondary, fontSize: 14.5, lineHeight: 22 },
  collapsedBody: { color: colors.textSecondary, fontSize: 13.5, lineHeight: 20 },

  codeBlock: {
    backgroundColor: 'rgba(11,17,32,0.9)',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: 'rgba(148,163,184,0.16)',
  },
  codeText: { color: colors.textPrimary, fontSize: 13, lineHeight: 19, fontFamily: 'monospace' },

  statusText: { color: colors.textSecondary, fontSize: 12.5, marginTop: 2 },
  successBox: {
    backgroundColor: 'rgba(16,185,129,0.12)',
    borderColor: 'rgba(16,185,129,0.45)',
    borderWidth: 1,
    padding: 12,
    borderRadius: 12,
  },
  successText: { color: colors.success, fontWeight: '800', fontSize: 13.5 },

  errorBox: {
    backgroundColor: 'rgba(239,68,68,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(239,68,68,0.35)',
    padding: 12,
    borderRadius: 12,
  },

  primaryButton: { borderRadius: 12, overflow: 'hidden' },
  primaryButtonFill: {
    height: 50,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  primaryButtonText: { color: colors.consoleText, fontSize: 15, fontWeight: '900', letterSpacing: 0.2 },
  secondaryButton: {
    height: 48,
    borderRadius: 12,
    backgroundColor: 'rgba(11,16,33,0.65)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(148, 163, 184, 0.2)',
    paddingHorizontal: 14,
  },
  secondaryButtonText: { color: colors.textPrimary, fontWeight: '900' },
  reviewButton: { marginTop: 8 },
  disabledButton: { opacity: 0.7 },

  completionCard: {
    backgroundColor: 'rgba(11,16,33,0.88)',
    borderRadius: 18,
    padding: 18,
    gap: 12,
    borderWidth: 1,
    borderColor: 'rgba(52,211,153,0.35)',
  },
  completionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  completionTitle: { color: colors.textPrimary, fontSize: 18, fontWeight: '900' },
  completionBody: { color: colors.textSecondary, fontSize: 14, lineHeight: 20 },

  bottomBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 16,
    paddingTop: 12,
    backgroundColor: 'rgba(5,8,22,0.92)',
    borderTopWidth: 1,
    borderTopColor: 'rgba(17,24,39,0.8)',
    gap: 10,
  },
  bottomMeta: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  stepLabel: { color: colors.textPrimary, fontWeight: '800', fontSize: 13 },
  progressTrack: {
    height: 8,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.08)',
    overflow: 'hidden',
  },
  progressFill: { height: '100%', borderRadius: 999, backgroundColor: colors.accent },
  byteRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  byteText: { color: colors.accent, fontSize: 12.5, flex: 1 },
  navRow: { flexDirection: 'row', gap: 10 },
  navRowSolo: { justifyContent: 'flex-start' },
  navButton: { flex: 1, height: 52 },
  navButtonFill: { height: '100%' },

  navButtonText: { color: colors.textPrimary, fontWeight: '900' },
});
