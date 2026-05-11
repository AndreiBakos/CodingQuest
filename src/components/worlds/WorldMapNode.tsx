import { FontAwesome } from '@expo/vector-icons';
import React, { useEffect, useMemo, useRef } from 'react';
import {
  Animated,
  Easing,
  LayoutChangeEvent,
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from 'react-native';
import { useTheme } from '../../theme/useTheme';
import { withAlpha } from '../../theme/utils';
import { useI18n } from '../../i18n/useI18n';
import { ThemeName, ThemeTokens } from '../../theme/tokens';

export type ProgressRingProps = {
  size?: number;
  strokeWidth?: number;
  percent?: number;
  trackColor?: string;
  progressColor?: string;
  innerBackgroundColor?: string;
  children?: React.ReactNode;
  muteShadows?: boolean;
};

export const ProgressRing: React.FC<ProgressRingProps> = ({
  size = 96,
  strokeWidth = 8,
  percent = 0,
  trackColor,
  progressColor,
  innerBackgroundColor,
  children,
  muteShadows = false,
}) => {
  const { colors, theme } = useTheme();
  const resolvedProgressColor = progressColor ?? colors.accent;
  const resolvedTrackColor =
    trackColor ?? withAlpha(colors.textPrimary, theme === 'dark' ? 0.14 : 0.18);
  const resolvedInnerBackground =
    innerBackgroundColor ??
    (theme === 'dark' ? withAlpha(colors.card, 0.82) : withAlpha(colors.surface, 0.96));
  const clamped = Math.max(0, Math.min(100, percent));
  const animatedPercent = useRef(new Animated.Value(0)).current;
  const haloPulse = useRef(new Animated.Value(0)).current;
  const sweepAnim = useRef(new Animated.Value(0)).current;
  const innerSize = size - strokeWidth * 2;
  const hasProgress = clamped > 0.0001;

  useEffect(() => {
    const anim = Animated.timing(animatedPercent, {
      toValue: clamped,
      duration: 720,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    anim.start();
    return () => anim.stop();
  }, [animatedPercent, clamped]);

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(haloPulse, { toValue: 1, duration: 1400, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(haloPulse, { toValue: 0, duration: 1400, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [haloPulse]);

  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(sweepAnim, { toValue: 1, duration: 2200, easing: Easing.linear, useNativeDriver: true }),
    );
    loop.start();
    return () => loop.stop();
  }, [sweepAnim]);

  const rightRotation = animatedPercent.interpolate({
    inputRange: [0, 50],
    outputRange: ['0deg', '180deg'],
    extrapolate: 'clamp',
  });

  const leftRotation = animatedPercent.interpolate({
    inputRange: [50, 100],
    outputRange: ['0deg', '180deg'],
    extrapolate: 'clamp',
  });

  const leftOpacity = animatedPercent.interpolate({
    inputRange: [48, 50, 100],
    outputRange: [0, 1, 1],
    extrapolate: 'clamp',
  });

  const haloOpacity = haloPulse.interpolate({ inputRange: [0, 1], outputRange: [0.22, 0.55] });
  const haloScale = haloPulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.08] });
  const sweepRotate = sweepAnim.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  const showLeftHalf = clamped > 50;

  return (
    <View style={[ringStyles.ringContainer, { width: size, height: size, borderRadius: size / 2 }]}>
      <Animated.View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFillObject,
          ringStyles.halo,
          {
            borderRadius: size / 2,
            borderColor: withAlpha(resolvedProgressColor, 0.4),
            opacity: !hasProgress || muteShadows ? 0 : haloOpacity,
            transform: [{ scale: muteShadows || !hasProgress ? 1 : haloScale }],
          },
        ]}
      />

      <View
        style={[
          ringStyles.ringTrack,
          {
            borderWidth: strokeWidth,
            borderRadius: size / 2,
            borderColor: resolvedTrackColor,
          },
        ]}
      />

      {/* left half (only when progress > 50 to avoid stray arc) */}
      {showLeftHalf && (
        <Animated.View
          style={[
            ringStyles.halfWrap,
            {
              left: 0,
              width: size / 2,
              height: size,
              opacity: leftOpacity,
            },
          ]}
        >
          <Animated.View
            style={[
              ringStyles.halfCircle,
              {
                width: size,
                height: size,
                borderRadius: size / 2,
                borderWidth: strokeWidth,
                left: 0,
                transform: [{ rotate: leftRotation }],
                borderColor: resolvedProgressColor,
              },
            ]}
          />
        </Animated.View>
      )}

      {/* right half (0..50) */}
      {hasProgress && (
        <Animated.View
          style={[ringStyles.halfWrap, { left: size / 2, width: size / 2, height: size }]}
        >
          <Animated.View
            style={[
              ringStyles.halfCircle,
              {
                width: size,
                height: size,
                borderRadius: size / 2,
                borderWidth: strokeWidth,
                left: -size / 2,
                transform: [{ rotate: rightRotation }],
                borderColor: resolvedProgressColor,
              },
            ]}
          />
        </Animated.View>
      )}

      {hasProgress && (
        <Animated.View
          pointerEvents="none"
          style={[
            ringStyles.sweepContainer,
            {
              width: size,
              height: size,
              transform: [{ rotate: sweepRotate }],
            },
          ]}
        >
          <View
            style={[
              ringStyles.sweepDot,
              {
                backgroundColor: resolvedProgressColor,
                shadowColor: resolvedProgressColor,
                top: 4,
                left: size / 2 - 6,
                shadowOpacity: muteShadows ? 0 : 0.7,
                shadowRadius: muteShadows ? 0 : 6,
              },
            ]}
          />
        </Animated.View>
      )}

      <View
        style={[
          ringStyles.innerCircle,
          {
            width: innerSize,
            height: innerSize,
            borderRadius: innerSize / 2,
            backgroundColor: resolvedInnerBackground,
          },
        ]}
      >
        {children}
      </View>
    </View>
  );
};

type WorldMapNodeProps = {
  title: string;
  percent?: number;
  onPress?: () => void;
  isSelected?: boolean;
  onLayout?: (event: LayoutChangeEvent) => void;
  accentColor?: string;
  subtitle?: string | null;
  style?: StyleProp<ViewStyle>;
  compact?: boolean;
  flat?: boolean;
  ringSizeOverride?: number;
  strokeWidthOverride?: number;
};

const WorldMapNode: React.FC<WorldMapNodeProps> = ({
  title,
  percent = 0,
  onPress,
  isSelected = false,
  onLayout,
  accentColor,
  subtitle,
  style,
  compact = false,
  flat = false,
  ringSizeOverride,
  strokeWidthOverride,
}) => {
  const { colors, theme } = useTheme();
  const { t } = useI18n();
  const paletteAccent = accentColor ?? colors.accent;
  const styles = useMemo(() => createStyles(colors, theme), [colors, theme]);
  const subtitleText =
    subtitle === undefined ? t('worldNodeSubtitle', { percent: Math.round(percent) }) : subtitle;
  const ringSize = ringSizeOverride ?? (compact ? 92 : 110);
  const ringStroke = strokeWidthOverride ?? (compact ? 8 : 10);
  const iconCircleSize = Math.max(52, ringSize - 22);
  const iconSize = Math.max(22, Math.round(iconCircleSize * 0.45));
  const wrapperPadding = compact ? 10 : 12;
  const titleSize = compact ? 16 : 18;
  const subtitleSize = compact ? 11.5 : 12;
  const ringTrackColor = withAlpha(colors.textPrimary, theme === 'dark' ? 0.16 : 0.1);
  const ringInnerBackground = theme === 'dark' ? withAlpha(colors.card, 0.82) : withAlpha(colors.surface, 0.96);

  return (
    <Pressable
      onPress={onPress}
      onLayout={onLayout}
      style={({ pressed }) => [
        styles.nodeWrapper,
        compact && styles.nodeWrapperCompact,
        flat && styles.nodeWrapperFlat,
        { borderColor: withAlpha(paletteAccent, 0.22) },
        { padding: wrapperPadding },
        isSelected && {
          borderColor: withAlpha(paletteAccent, 0.6),
          backgroundColor: withAlpha(paletteAccent, theme === 'dark' ? 0.12 : 0.14),
        },
        pressed && { opacity: 0.92, transform: [{ scale: 0.99 }] },
        style,
      ]}
      android_ripple={{ color: withAlpha(colors.textPrimary, theme === 'dark' ? 0.18 : 0.12) }}
    >
      <ProgressRing
        percent={percent}
        progressColor={paletteAccent}
        trackColor={ringTrackColor}
        size={ringSize}
        strokeWidth={ringStroke}
        innerBackgroundColor={ringInnerBackground}
        muteShadows={compact || flat}
      >
        <View
          style={[
            styles.iconCircle,
            {
              width: iconCircleSize,
              height: iconCircleSize,
              borderRadius: iconCircleSize / 2,
              borderColor: withAlpha(paletteAccent, 0.45),
            },
          ]}
        >
          <FontAwesome name="globe" size={iconSize} color={colors.textPrimary} />
        </View>
      </ProgressRing>

      <View style={styles.nodeLabelWrap}>
        <Text style={[styles.nodeTitle, { fontSize: titleSize }]} numberOfLines={1}>
          {title}
        </Text>
        {subtitleText ? (
          <Text style={[styles.nodeSubtext, { fontSize: subtitleSize }]} numberOfLines={1}>
            {subtitleText}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
};

const ringStyles = StyleSheet.create({
  ringContainer: { justifyContent: 'center', alignItems: 'center', overflow: 'hidden' },
  ringTrack: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  halfWrap: { position: 'absolute', overflow: 'hidden', top: 0 },
  halfCircle: {
    position: 'absolute',
    top: 0,
    borderRightColor: 'transparent',
    borderTopColor: 'transparent',
  },
  innerCircle: { justifyContent: 'center', alignItems: 'center', overflow: 'hidden' },
  halo: {
    borderWidth: 1.2,
    shadowOpacity: 0,
    shadowRadius: 0,
    shadowOffset: { width: 0, height: 0 },
  },
  sweepContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    justifyContent: 'center',
    alignItems: 'center',
  },
  sweepDot: {
    position: 'absolute',
    width: 12,
    height: 4,
    borderRadius: 999,
    shadowOpacity: 0.7,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 0 },
    opacity: 0.85,
  },
});

const createStyles = (colors: ThemeTokens, theme: ThemeName) => {
  const cardBackground = theme === 'dark' ? withAlpha(colors.surface, 0.82) : withAlpha(colors.card, 0.94);
  const flatBackground = theme === 'dark' ? withAlpha(colors.surface, 0.72) : withAlpha(colors.card, 0.9);
  const shadowColor = withAlpha(colors.textPrimary, theme === 'dark' ? 0.35 : 0.18);

  return StyleSheet.create({
    nodeWrapper: {
      alignItems: 'center',
      gap: 10,
      padding: 12,
      borderRadius: 18,
      backgroundColor: cardBackground,
      borderWidth: 1,
      shadowColor,
      shadowOpacity: theme === 'dark' ? 0.25 : 0.18,
      shadowRadius: 18,
      shadowOffset: { width: 0, height: 10 },
    },
    nodeWrapperCompact: {
      shadowOpacity: 0,
      shadowRadius: 0,
      shadowOffset: { width: 0, height: 0 },
      elevation: 0,
    },
    nodeWrapperFlat: {
      shadowOpacity: 0,
      shadowRadius: 0,
      shadowOffset: { width: 0, height: 0 },
      elevation: 0,
      backgroundColor: flatBackground,
    },
    iconCircle: {
      width: 82,
      height: 82,
      borderRadius: 41,
      backgroundColor: theme === 'dark' ? withAlpha(colors.cardMuted, 0.78) : withAlpha(colors.surface, 0.96),
      justifyContent: 'center',
      alignItems: 'center',
      borderWidth: 1,
    },
    nodeLabelWrap: { alignItems: 'center', gap: 2 },
    nodeTitle: { color: colors.textPrimary, fontSize: 18, fontWeight: '800' },
    nodeSubtext: { color: colors.textSecondary, fontSize: 12 },
  });
};

export default WorldMapNode;
