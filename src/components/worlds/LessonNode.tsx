import { FontAwesome } from '@expo/vector-icons';
import React, { useEffect, useMemo, useRef } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { Lesson } from '../../types/models';
import { ProgressRing } from './WorldMapNode';
import { useTheme } from '../../theme/useTheme';
import { withAlpha } from '../../theme/utils';
import { useI18n } from '../../i18n/useI18n';
import { ThemeName, ThemeTokens } from '../../theme/tokens';

type LessonNodeProps = {
  lesson: Lesson;
  percent?: number;
  solved?: number;
  total?: number;
  onPress?: () => void;
  variantIndex?: number;
};

type Variant = {
  icon: React.ComponentProps<typeof FontAwesome>['name'];
  accent: string;
  border: string;
  background: string;
};

const LessonNode: React.FC<LessonNodeProps> = ({
  lesson,
  percent = 0,
  solved = 0,
  total = 0,
  onPress,
  variantIndex = 0,
}) => {
  const { colors, theme } = useTheme();
  const { t } = useI18n();
  const styles = useMemo(() => createStyles(colors, theme), [colors, theme]);
  const variants = useMemo<Variant[]>(
    () => [
      {
        icon: 'rocket',
        accent: colors.accentSecondary,
        border: withAlpha(colors.accentSecondary, theme === 'dark' ? 0.65 : 0.55),
        background: withAlpha(colors.accentSecondary, theme === 'dark' ? 0.16 : 0.18),
      },
      {
        icon: 'code',
        accent: colors.accent,
        border: withAlpha(colors.accent, 0.6),
        background: withAlpha(colors.accent, theme === 'dark' ? 0.16 : 0.18),
      },
      {
        icon: 'flask',
        accent: colors.warning,
        border: withAlpha(colors.warning, 0.55),
        background: withAlpha(colors.warning, theme === 'dark' ? 0.16 : 0.18),
      },
      {
        icon: 'bolt',
        accent: colors.danger,
        border: withAlpha(colors.danger, 0.55),
        background: withAlpha(colors.danger, theme === 'dark' ? 0.16 : 0.18),
      },
      {
        icon: 'terminal',
        accent: colors.info,
        border: withAlpha(colors.info, 0.55),
        background: withAlpha(colors.info, theme === 'dark' ? 0.16 : 0.18),
      },
      {
        icon: 'trophy',
        accent: colors.success,
        border: withAlpha(colors.success, 0.58),
        background: withAlpha(colors.success, theme === 'dark' ? 0.16 : 0.18),
      },
    ],
    [colors, theme],
  );
  const palette = variants[variantIndex % variants.length];
  const pulse = useRef(new Animated.Value(0)).current;
  const missionLine = lesson.missionTitle ?? lesson.missionIntro;
  const progressCopy = t('lessonNodeProgress', {
    percent: Math.round(percent),
    solved,
    total,
  });

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 1500, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0, duration: 1500, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  const pulseScale = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1.12] });
  const pulseOpacity = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.32, 0.82] });

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      android_ripple={{ color: withAlpha(colors.textPrimary, theme === 'dark' ? 0.12 : 0.08), borderless: false }}
      style={({ pressed }) => [
        styles.card,
        { borderColor: palette.border, shadowColor: withAlpha(palette.accent, 0.85) },
        pressed && { opacity: 0.94, transform: [{ translateY: 1 }] },
      ]}
    >
      <View style={styles.row}>
        <ProgressRing
          size={64}
          strokeWidth={6}
          percent={percent}
          progressColor={palette.accent}
          trackColor={withAlpha(colors.textPrimary, theme === 'dark' ? 0.12 : 0.09)}
          innerBackgroundColor={theme === 'dark' ? withAlpha(colors.cardMuted, 0.86) : withAlpha(colors.card, 0.98)}
        >
          <View style={styles.iconWrap}>
            <Animated.View
              pointerEvents="none"
              style={[
                styles.iconPulse,
                {
                  borderColor: palette.border,
                  shadowColor: palette.accent,
                  opacity: pulseOpacity,
                  transform: [{ scale: pulseScale }],
                },
              ]}
            />
            <View
              style={[
                styles.lessonIconCircle,
                { backgroundColor: palette.background, borderColor: palette.border },
              ]}
            >
              <FontAwesome name={palette.icon} size={22} color={palette.accent} />
            </View>
          </View>
        </ProgressRing>

        <View style={styles.meta}>
          <Text style={styles.title}>{lesson.title}</Text>
          {missionLine ? (
            <Text style={styles.missionLine} numberOfLines={2}>
              {missionLine}
            </Text>
          ) : null}
          <Text style={styles.subtitle} numberOfLines={2}>
            {progressCopy}
          </Text>
        </View>

        <FontAwesome name="chevron-right" size={14} color={colors.textSecondary} />
      </View>
    </Pressable>
  );
};

const createStyles = (colors: ThemeTokens, theme: ThemeName) => {
  const cardBackground =
    theme === 'dark' ? withAlpha(colors.surface, 0.92) : withAlpha(colors.card, 0.98);
  const shadowColor = withAlpha(colors.textPrimary, theme === 'dark' ? 0.25 : 0.12);

  return StyleSheet.create({
    card: {
      backgroundColor: cardBackground,
      borderRadius: 16,
      padding: 12,
      borderWidth: 1.2,
      shadowOpacity: theme === 'dark' ? 0.22 : 0.12,
      shadowRadius: 14,
      shadowOffset: { width: 0, height: 10 },
      shadowColor,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
    meta: {
      flex: 1,
      gap: 4,
    },
    title: {
      color: colors.textPrimary,
      fontWeight: '800',
      fontSize: 16,
    },
    missionLine: {
      color: colors.accentSecondary,
      fontSize: 12.5,
      lineHeight: 17,
    },
    subtitle: {
      color: colors.textSecondary,
      fontSize: 13,
    },
    iconWrap: {
      width: 44,
      height: 44,
      alignItems: 'center',
      justifyContent: 'center',
    },
    iconPulse: {
      position: 'absolute',
      width: 52,
      height: 52,
      borderRadius: 26,
      borderWidth: 2,
      shadowOpacity: 0.4,
      shadowRadius: 8,
      shadowOffset: { width: 0, height: 2 },
    },
    lessonIconCircle: {
      width: 44,
      height: 44,
      borderRadius: 22,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1,
    },
  });
};

export default LessonNode;
