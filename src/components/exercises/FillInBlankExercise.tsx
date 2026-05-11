import React, { useEffect, useMemo, useState } from 'react';
import { FontAwesome } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import ByteAvatar from '../ByteAvatar';
import { useTheme } from '../../theme/useTheme';
import { ThemeName, ThemeTokens } from '../../theme/tokens';
import { withAlpha } from '../../theme/utils';
import {
  Exercise,
  ExerciseSnapshot,
  FillInBlankConfig,
  FillInBlankOption,
  FillInBlankSlot,
} from '../../types/models';

type FillInBlankExerciseProps = {
  exercise: Exercise;
  onSuccess: (snapshot?: ExerciseSnapshot) => Promise<void> | void;
  initialAnswers?: Record<string, string | null>;
  onFeedback?: () => void;
  showHeader?: boolean;
};

const findFirstUnfilledSlot = (
  slots: FillInBlankSlot[],
  answers: Record<string, string | null>,
) => slots.find((slot) => !answers[slot.id]);

const buildInitialAnswers = (
  slots: FillInBlankSlot[],
  initial?: Record<string, string | null>,
) => {
  const filled: Record<string, string | null> = {};
  slots.forEach((slot) => {
    filled[slot.id] = initial?.[slot.id] ?? null;
  });
  return filled;
};

export default function FillInBlankExercise({
  exercise,
  onSuccess,
  initialAnswers,
  onFeedback,
  showHeader = true,
}: FillInBlankExerciseProps) {
  const { colors, theme } = useTheme();
  const styles = useMemo(() => createStyles(colors, theme), [colors, theme]);
  const config = exercise.fillInBlankConfig as FillInBlankConfig;
  const [answers, setAnswers] = useState<Record<string, string | null>>(() =>
    buildInitialAnswers(config.slots, initialAnswers),
  );
  const [selectedSlot, setSelectedSlot] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [showHints, setShowHints] = useState(false);

  const codeWithPlaceholders = useMemo(() => {
    return config.codeTemplateLines.map((line) => {
      const parts = line.split(/(\{\{.*?\}\})/g);
      return parts.map((part, index) => {
        const match = part.match(/\{\{(.*?)\}\}/);
        if (match) {
          return { type: 'slot', value: match[1], key: `${line}-${index}` } as const;
        }
        return { type: 'text', value: part, key: `${line}-${index}` } as const;
      });
    });
  }, [config.codeTemplateLines]);

  const handleBlankPress = (slotId: string) => {
    setMessage(null);
    const currentValue = answers[slotId];
    if (currentValue) {
      setAnswers((prev) => ({ ...prev, [slotId]: null }));
      return;
    }
    setSelectedSlot(slotId);
  };

  const assignOptionToSlot = (optionId: string) => {
    const targetSlot = selectedSlot
      ? config.slots.find((s) => s.id === selectedSlot)
      : findFirstUnfilledSlot(config.slots, answers);

    if (!targetSlot) return;

    setAnswers((prev) => ({ ...prev, [targetSlot.id]: optionId }));
    setSelectedSlot(null);
  };

  const handleCheck = () => {
    const unfilled = config.slots.filter((slot) => !answers[slot.id]);
    if (unfilled.length > 0) {
      setMessage('Fill all blanks before checking your answer.');
      return;
    }

    const incorrect: FillInBlankSlot[] = [];
    config.slots.forEach((slot) => {
      const accepted = new Set<string>([
        slot.correctOptionId,
        ...(slot.acceptableOptionIds ?? []),
      ]);
      if (!accepted.has(answers[slot.id] ?? '')) {
        incorrect.push(slot);
      }
    });

    if (incorrect.length === 0) {
      setMessage('Nice! Your snippet is perfect.');
      onSuccess({ type: 'fill_in_blank', answers });
    } else {
      const indices = incorrect
        .map((slot) => config.slots.findIndex((s) => s.id === slot.id))
        .filter((idx) => idx >= 0)
        .map((idx) => idx + 1);
      const which = indices.join(', ');
      setMessage(
        `Not yet! Fix blank${indices.length > 1 ? 's' : ''} ${which}.`,
      );
    }
  };

  const renderSlot = (slotId: string, index: number) => {
    const value = answers[slotId];
    const isSelected = selectedSlot === slotId;
    const displayLabel = value
      ? config.options.find((opt) => opt.id === value)?.label
      : config.slots.find((slot) => slot.id === slotId)?.placeholder || '___';

    return (
      <Pressable
        key={`${slotId}-${index}`}
        onPress={() => handleBlankPress(slotId)}
        style={({ pressed }) => [
          styles.blankChip,
          value ? styles.filledBlank : styles.emptyBlank,
          isSelected && styles.activeBlank,
          pressed && { opacity: 0.85, transform: [{ scale: 0.98 }] },
        ]}
      >
        <Text style={styles.blankText}>{displayLabel}</Text>
      </Pressable>
    );
  };

  useEffect(() => {
    if (!message) return;
    const t = setTimeout(() => onFeedback?.(), 20);
    return () => clearTimeout(t);
  }, [message, onFeedback]);

  useEffect(() => {
    setAnswers(buildInitialAnswers(config.slots, initialAnswers));
  }, [config.slots, initialAnswers]);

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

        <View style={styles.codeCard}>
          <Text style={styles.label}>Complete the code</Text>
          <View style={styles.codeBlock}>
            {codeWithPlaceholders.map((parts, lineIndex) => (
              <View key={`line-${lineIndex}`} style={styles.codeLine}>
                {parts.map((part, idx) => {
                  if (part.type === 'text') {
                    return (
                      <Text key={part.key} style={styles.codeText}>
                        {part.value}
                      </Text>
                    );
                  }
                  return renderSlot(part.value, idx);
                })}
              </View>
            ))}
          </View>
        </View>

        <View style={styles.optionsHeader}>
          <Text style={styles.label}>Tap an option to fill a blank</Text>
          <View style={styles.optionLegend}>
            <FontAwesome name="hand-pointer-o" size={14} color="#C4B5FD" />
            <Text style={styles.legendText}>Tap blanks again to clear</Text>
          </View>
        </View>
        <View style={styles.optionsWrap}>
          {config.options.map((option: FillInBlankOption) => (
            <Pressable
              key={option.id}
              onPress={() => assignOptionToSlot(option.id)}
              style={({ pressed }) => [
                styles.optionChip,
                pressed && { opacity: 0.85, transform: [{ scale: 0.98 }] },
              ]}
            >
              <Text style={styles.optionText}>{option.label}</Text>
            </Pressable>
          ))}
        </View>

        <Pressable
          accessibilityRole="button"
          onPress={handleCheck}
          style={({ pressed }) => [
            styles.primaryButton,
            pressed && { opacity: 0.9, transform: [{ translateY: 1 }] },
          ]}
        >
          <Text style={styles.primaryButtonText}>Check answer</Text>
        </Pressable>

        {message && (
          <View
            style={[styles.feedbackBox, message.includes('Nice') ? styles.successBox : styles.errorBox]}
          >
            <Text style={styles.feedbackText}>{message}</Text>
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
    codeCard: {
      gap: 10,
    },
    label: {
      color: colors.accent,
      fontWeight: '700',
      fontSize: 14,
    },
    codeBlock: {
      backgroundColor: theme === 'dark' ? withAlpha(colors.card, 0.94) : withAlpha(colors.surface, 0.96),
      borderRadius: 12,
      padding: 12,
      borderWidth: 1,
      borderColor: colors.border,
      gap: 10,
    },
    codeLine: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      gap: 6,
    },
    codeText: {
      color: colors.textPrimary,
      fontSize: 14,
      fontFamily: 'monospace',
    },
    blankChip: {
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 10,
      borderWidth: 1,
    },
    emptyBlank: {
      backgroundColor: theme === 'dark' ? withAlpha(colors.card, 0.9) : withAlpha(colors.surface, 0.92),
      borderColor: colors.border,
    },
    filledBlank: {
      backgroundColor: withAlpha(colors.accent, theme === 'dark' ? 0.25 : 0.18),
      borderColor: colors.accent,
    },
    activeBlank: {
      shadowColor: colors.accent,
      shadowOpacity: 0.35,
      shadowRadius: 8,
      shadowOffset: { width: 0, height: 6 },
    },
    blankText: {
      color: colors.textPrimary,
      fontWeight: '700',
      fontSize: 14,
    },
    optionsHeader: {
      gap: 6,
    },
    optionLegend: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    legendText: {
      color: colors.textSecondary,
      fontSize: 12,
    },
    optionsWrap: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 10,
    },
    optionChip: {
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 12,
      backgroundColor: theme === 'dark' ? withAlpha(colors.card, 0.9) : withAlpha(colors.surface, 0.94),
      borderWidth: 1,
      borderColor: colors.border,
    },
    optionText: {
      color: colors.textPrimary,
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
