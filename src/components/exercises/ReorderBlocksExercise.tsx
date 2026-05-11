import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FontAwesome } from '@expo/vector-icons';
import {
  Animated,
  LayoutAnimation,
  PanResponder,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  UIManager,
  View,
} from 'react-native';
import ByteAvatar from '../ByteAvatar';
import { useTheme } from '../../theme/useTheme';
import { ThemeName, ThemeTokens } from '../../theme/tokens';
import { withAlpha } from '../../theme/utils';
import { Exercise, ExerciseSnapshot, ReorderBlock, ReorderBlocksConfig } from '../../types/models';

type ReorderBlocksExerciseProps = {
  exercise: Exercise;
  onSuccess: (snapshot?: ExerciseSnapshot) => Promise<void> | void;
  onDragStateChange?: (dragging: boolean) => void;
  onFeedback?: () => void;
  initialOrder?: string[];
  showHeader?: boolean;
};

const shuffleBlocks = <T,>(array: T[]): T[] => {
  const cloned = [...array];
  for (let i = cloned.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [cloned[i], cloned[j]] = [cloned[j], cloned[i]];
  }
  return cloned;
};

export default function ReorderBlocksExercise({
  exercise,
  onSuccess,
  onDragStateChange,
  onFeedback,
  initialOrder,
  showHeader = true,
}: ReorderBlocksExerciseProps) {
  if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
    UIManager.setLayoutAnimationEnabledExperimental(true);
  }

  const { colors, theme } = useTheme();
  const config = exercise.reorderBlocksConfig as ReorderBlocksConfig;
  const correctOrder = config.blocks.map((block) => block.id);
  const buildInitialBlocks = useCallback(
    (order?: string[]) => {
      if (order && order.length) {
        const orderSet = new Set(order);
        const ordered = order
          .map((id) => config.blocks.find((b) => b.id === id))
          .filter((b): b is ReorderBlock => Boolean(b));
        const missing = config.blocks.filter((b) => !orderSet.has(b.id));
        const combined = [...ordered, ...missing];
        if (combined.length === config.blocks.length) return combined;
      }
      return shuffleBlocks(config.blocks);
    },
    [config.blocks],
  );

  const [blocks, setBlocks] = useState(() => buildInitialBlocks(initialOrder));
  const [feedback, setFeedback] = useState<string | null>(null);
  const [showHints, setShowHints] = useState(false);
  const [showIncorrect, setShowIncorrect] = useState(false);
  const [incorrectIds, setIncorrectIds] = useState<string[]>([]);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const draggingIdRef = useRef<string | null>(null);
  const styles = useMemo(() => createStyles(colors, theme), [colors, theme]);

  const dragStartIndexRef = useRef<number>(0);
  const dragCurrentIndexRef = useRef<number>(0);
  const dragItemHeightRef = useRef<number>(60);
  const blocksRef = useRef(blocks);
  const respondersRef = useRef<Record<string, ReturnType<typeof PanResponder.create>>>({});
  const scaleRefs = useRef<Record<string, Animated.Value>>({});
  const hasDependencies = useMemo(
    () => config.blocks.some((block) => (block.defines?.length ?? 0) > 0 || (block.uses?.length ?? 0) > 0),
    [config.blocks],
  );
  const groupMap = useMemo(() => {
    const map: Record<string, string> = {};
    config.blocks.forEach((block) => {
      if (block.commutativeGroup) {
        map[block.id] = block.commutativeGroup;
      }
    });
    return map;
  }, [config.blocks]);

  useEffect(() => {
    blocksRef.current = blocks;
  }, [blocks]);

  const setDragging = (id: string | null) => {
    draggingIdRef.current = id;
    setDraggingId(id);
    if (onDragStateChange) {
      onDragStateChange(Boolean(id));
    }
  };

  const reorderToIndex = (blockId: string, newIndex: number) => {
    LayoutAnimation.configureNext(
      LayoutAnimation.create(100, LayoutAnimation.Types.easeInEaseOut, LayoutAnimation.Properties.scaleXY),
    );
    setBlocks((prev) => {
      const currentIndex = prev.findIndex((b) => b.id === blockId);
      if (currentIndex === -1 || newIndex === currentIndex) return prev;
      const updated = [...prev];
      const [item] = updated.splice(currentIndex, 1);
      updated.splice(newIndex, 0, item);
      dragCurrentIndexRef.current = newIndex;
      return updated;
    });
  };

  const getResponder = (blockId: string) => {
    if (!respondersRef.current[blockId]) {
      respondersRef.current[blockId] = PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onStartShouldSetPanResponderCapture: () => true,
        onMoveShouldSetPanResponder: (_, gestureState) => Math.abs(gestureState.dy) > 1,
        onMoveShouldSetPanResponderCapture: () => true,
        onPanResponderGrant: () => {
          setShowIncorrect(false);
          setFeedback(null);
          setDragging(blockId);
          Animated.timing(getScale(blockId), {
            toValue: 1.05,
            duration: 70,
            useNativeDriver: true,
          }).start();
          const currentList = blocksRef.current;
          dragStartIndexRef.current = currentList.findIndex((b) => b.id === blockId);
          dragCurrentIndexRef.current = dragStartIndexRef.current;
          setIncorrectIds([]);
        },
        onPanResponderMove: (_, gestureState) => {
          if (draggingIdRef.current !== blockId) return;
          const height = dragItemHeightRef.current || 60;
          const steps = Math.round(gestureState.dy / height);
          const targetIndex = Math.min(
            blocksRef.current.length - 1,
            Math.max(0, dragStartIndexRef.current + steps),
          );
          if (targetIndex !== dragCurrentIndexRef.current) {
            reorderToIndex(blockId, targetIndex);
          }
        },
        onPanResponderRelease: () => {
          setDragging(null);
          Animated.timing(getScale(blockId), {
            toValue: 1,
            duration: 70,
            useNativeDriver: true,
          }).start();
        },
        onPanResponderTerminate: () => {
          setDragging(null);
          Animated.timing(getScale(blockId), {
            toValue: 1,
            duration: 70,
            useNativeDriver: true,
          }).start();
        },
      });
    }
    return respondersRef.current[blockId];
  };

  const getScale = (blockId: string) => {
    if (!scaleRefs.current[blockId]) {
      scaleRefs.current[blockId] = new Animated.Value(1);
    }
    return scaleRefs.current[blockId];
  };

  const formatDependencyList = (items: string[]) => {
    if (items.length === 1) return `"${items[0]}"`;
    if (items.length === 2) return `"${items[0]}" and "${items[1]}"`;
    const allButLast = items.slice(0, -1).map((item) => `"${item}"`).join(', ');
    return `${allButLast}, and "${items[items.length - 1]}"`;
  };

  const validateDependencyOrder = (orderedBlocks: ReorderBlock[]) => {
    const defined = new Set<string>();
    const invalid: string[] = [];
    const reasons: string[] = [];

    orderedBlocks.forEach((block) => {
      const uses = block.uses ?? [];
      const missing = uses.filter((dep) => !defined.has(dep));
      if (missing.length > 0) {
        invalid.push(block.id);
        reasons.push(`Place "${block.text}" after ${formatDependencyList(missing)} so it can use those values.`);
      }
      (block.defines ?? []).forEach((dep) => defined.add(dep));
    });

    return {
      ok: invalid.length === 0,
      invalidIds: invalid,
      reason: reasons[0],
    };
  };

  const validateOrderWithGroups = (orderedBlocks: ReorderBlock[]) => {
    const invalid = new Set<string>();
    const idSet = new Set(orderedBlocks.map((block) => block.id));
    const missing = correctOrder.filter((id) => !idSet.has(id));

    if (missing.length > 0) {
      missing.forEach((id) => invalid.add(id));
      return {
        ok: false,
        invalidIds: Array.from(invalid),
        reason: 'All blocks need to be placed once. Double-check missing lines.',
      };
    }

    const positionMap = new Map<string, number>();
    orderedBlocks.forEach((block, idx) => positionMap.set(block.id, idx));

    for (let i = 0; i < correctOrder.length; i += 1) {
      for (let j = i + 1; j < correctOrder.length; j += 1) {
        const a = correctOrder[i];
        const b = correctOrder[j];
        const groupA = groupMap[a];
        const groupB = groupMap[b];
        if (groupA && groupA === groupB) continue;

        const posA = positionMap.get(a);
        const posB = positionMap.get(b);
        if (typeof posA === 'number' && typeof posB === 'number' && posA > posB) {
          invalid.add(a);
          invalid.add(b);
        }
      }
    }

    return {
      ok: invalid.size === 0,
      invalidIds: Array.from(invalid),
      reason:
        invalid.size === 0
          ? undefined
          : 'Keep setup before actions and returns after calculations; setup items in the same group can swap.',
    };
  };

  const handleCheck = () => {
    const currentOrder = blocks.map((block) => block.id);
    let matches = false;
    let invalidIds: string[] = [];
    let reason: string | undefined;

    if (hasDependencies) {
      const dependencyResult = validateDependencyOrder(blocks);
      matches = dependencyResult.ok;
      invalidIds = dependencyResult.invalidIds;
      reason = dependencyResult.reason;
    } else {
      const orderResult = validateOrderWithGroups(blocks);
      matches = orderResult.ok;
      invalidIds = orderResult.invalidIds;
      reason = orderResult.reason;
    }

    if (matches) {
      setIncorrectIds([]);
      setShowIncorrect(false);
      setFeedback('Perfect order! You rebuilt the code.');
      onSuccess({ type: 'reorder_blocks', order: currentOrder });
    } else {
      setIncorrectIds(invalidIds);
      setShowIncorrect(true);
      setFeedback(reason ?? 'Not quite right yet, try rearranging the lines.');
    }
  };

  const wrongIndexes = useMemo(() => {
    return blocks.reduce<number[]>((acc, block, idx) => {
      if (incorrectIds.includes(block.id)) acc.push(idx);
      return acc;
    }, []);
  }, [blocks, incorrectIds]);

  useEffect(() => {
    if (!feedback) return;
    const t = setTimeout(() => onFeedback?.(), 20);
    return () => clearTimeout(t);
  }, [feedback, onFeedback]);

  useEffect(() => {
    if (!initialOrder || initialOrder.length === 0) return;
    setBlocks(buildInitialBlocks(initialOrder));
  }, [buildInitialBlocks, initialOrder]);

  return (
    <View style={styles.container}>
      <View style={styles.card}>
        {showHeader ? (
          <View style={styles.cardHeader}>
            <Text style={styles.title}>{exercise.title}</Text>
            <Text style={styles.description}>{exercise.description}</Text>
          </View>
        ) : null}

        {exercise.hints && exercise.hints.length > 0 && (
          <View style={styles.hintsSection}>
            <Pressable
              onPress={() => setShowHints((prev) => !prev)}
              style={({ pressed }) => [
                styles.hintsToggle,
                pressed && { opacity: 0.8, transform: [{ scale: 0.98 }] },
              ]}
            >
              <Text style={styles.hintsToggleText}>
                {showHints ? 'Hide hints' : 'Show hints'}
              </Text>
            </Pressable>
            {showHints && (
              <View style={styles.hintsList}>
                {exercise.hints.map((hint, idx) => (
                  <View key={idx} style={styles.hintRow}>
                    <ByteAvatar mood="thinking" size="sm" showBadge floating={false} />
                    <Text style={styles.hintText}>{hint}</Text>
                  </View>
                ))}
              </View>
            )}
          </View>
        )}

        <View style={styles.blocksContainer}>
          {blocks.map((block, index) => {
            const isIncorrect = showIncorrect && wrongIndexes.includes(index);
            const isDragging = draggingId === block.id;
            const responder = getResponder(block.id);
            return (
              <Animated.View
                key={block.id}
                {...responder.panHandlers}
                onLayout={(e) => {
                  const { height } = e.nativeEvent.layout;
                  dragItemHeightRef.current = height;
                }}
                style={[
                  styles.blockRow,
                  isIncorrect && styles.blockRowIncorrect,
                  isDragging && styles.blockRowDragging,
                  { transform: [{ scale: getScale(block.id) }] },
                ]}
              >
                <View style={styles.blockTextWrap}>
                  <Text style={styles.blockText}>{block.text}</Text>
                </View>
                <View style={styles.dragHint}>
                  <FontAwesome name="bars" size={16} color="#C4B5FD" />
                  <Text style={styles.dragHintText}>Hold & drag</Text>
                </View>
              </Animated.View>
            );
          })}
        </View>

        <Pressable
          accessibilityRole="button"
          onPress={handleCheck}
          style={({ pressed }) => [
            styles.primaryButton,
            pressed && { opacity: 0.9, transform: [{ translateY: 1 }] },
          ]}
        >
          <Text style={styles.primaryButtonText}>Check order</Text>
        </Pressable>

        {feedback && (
          <View
            style={[styles.feedbackBox, feedback.includes('Perfect') ? styles.successBox : styles.errorBox]}
          >
            <Text style={styles.feedbackText}>{feedback}</Text>
          </View>
        )}
      </View>
    </View>
  );
}

const createStyles = (colors: ThemeTokens, theme: ThemeName) =>
  StyleSheet.create({
    container: {
      gap: 16,
    },
    card: {
      backgroundColor: theme === 'dark' ? withAlpha(colors.surface, 0.82) : withAlpha(colors.surface, 0.96),
      borderRadius: 16,
      padding: 16,
      borderWidth: 1,
      borderColor: colors.border,
      gap: 16,
    },
    cardHeader: {
      gap: 6,
    },
    title: {
      color: colors.textPrimary,
      fontSize: 20,
      fontWeight: '800',
    },
    description: {
      color: colors.textSecondary,
      fontSize: 14,
      lineHeight: 20,
    },
    hintsSection: {
      gap: 8,
    },
    hintsToggle: {
      alignSelf: 'flex-start',
      paddingHorizontal: 14,
      paddingVertical: 10,
      borderRadius: 12,
      backgroundColor: theme === 'dark' ? withAlpha(colors.card, 0.92) : withAlpha(colors.surface, 0.92),
      borderWidth: 1,
      borderColor: colors.border,
    },
    hintsToggleText: {
      color: colors.accent,
      fontWeight: '700',
    },
    hintsList: {
      backgroundColor: theme === 'dark' ? withAlpha(colors.card, 0.94) : withAlpha(colors.surface, 0.95),
      borderRadius: 12,
      padding: 12,
      gap: 6,
      borderWidth: 1,
      borderColor: colors.border,
    },
    hintRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 10,
      marginBottom: 6,
    },
    hintText: {
      flex: 1,
      color: colors.textPrimary,
      fontSize: 14,
      lineHeight: 20,
    },
    blocksContainer: {
      gap: 10,
    },
    blockRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      backgroundColor: theme === 'dark' ? withAlpha(colors.card, 0.9) : withAlpha(colors.surface, 0.94),
      borderRadius: 12,
      padding: 12,
      borderWidth: 1,
      borderColor: colors.border,
    },
    blockRowIncorrect: {
      borderColor: colors.danger,
    },
    blockRowDragging: {
      borderColor: colors.accent,
      shadowColor: colors.accent,
      shadowOpacity: 0.35,
      shadowRadius: 8,
      shadowOffset: { width: 0, height: 6 },
    },
    blockTextWrap: {
      flex: 1,
    },
    blockText: {
      color: colors.textPrimary,
      fontSize: 14,
      fontFamily: 'monospace',
    },
    dragHint: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 10,
      backgroundColor: theme === 'dark' ? withAlpha(colors.card, 0.9) : withAlpha(colors.surface, 0.94),
      borderWidth: 1,
      borderColor: colors.border,
    },
    dragHintText: {
      color: colors.accent,
      fontSize: 12,
      fontWeight: '700',
    },
    primaryButton: {
      height: 52,
      borderRadius: 14,
      backgroundColor: colors.accent,
      alignItems: 'center',
      justifyContent: 'center',
      shadowColor: colors.accent,
      shadowOpacity: 0.35,
      shadowRadius: 12,
      shadowOffset: { width: 0, height: 8 },
    },
    primaryButtonText: {
      color: colors.consoleText,
      fontSize: 16,
      fontWeight: '800',
      letterSpacing: 0.2,
    },
    feedbackBox: {
      marginTop: 8,
      borderRadius: 12,
      padding: 12,
      borderWidth: 1,
      borderColor: colors.border,
    },
    successBox: {
      backgroundColor: withAlpha(colors.success, theme === 'dark' ? 0.14 : 0.12),
      borderColor: colors.success,
    },
    errorBox: {
      backgroundColor: withAlpha(colors.danger, theme === 'dark' ? 0.14 : 0.12),
      borderColor: colors.danger,
    },
    feedbackText: {
      color: colors.textPrimary,
      fontWeight: '700',
    },
  });
