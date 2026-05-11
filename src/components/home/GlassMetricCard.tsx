import { FontAwesome } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../../theme/useTheme';
import { withAlpha } from '../../theme/utils';

type GlassMetricCardProps = {
  label: string;
  value: string | number;
  hint?: string;
  icon?: keyof typeof FontAwesome.glyphMap;
  iconColor?: string;
  accentColor?: string;
  onPress?: () => void;
  size?: 'normal' | 'compact' | 'large';
  showProgressBar?: boolean;
  progress?: number;
  children?: React.ReactNode;
};

export default function GlassMetricCard({
  label,
  value,
  hint,
  icon,
  iconColor,
  accentColor,
  onPress,
  size = 'normal',
  showProgressBar,
  progress,
  children,
}: GlassMetricCardProps) {
  const { colors, theme } = useTheme();
  const accent = accentColor ?? colors.accent;
  const tint = iconColor ?? accent;

  const cardBackground = theme === 'dark' 
    ? withAlpha(colors.card, 0.7) 
    : withAlpha(colors.card, 0.92);
  
  const glowOpacity = theme === 'dark' ? 0.15 : 0.08;
  const borderOpacity = theme === 'dark' ? 0.4 : 0.25;

  const Container = onPress ? Pressable : View;
  const containerProps = onPress
    ? {
        onPress,
        style: ({ pressed }: { pressed: boolean }) => [
          styles.card,
          size === 'compact' && styles.cardCompact,
          size === 'large' && styles.cardLarge,
          { 
            backgroundColor: cardBackground,
            borderColor: withAlpha(accent, borderOpacity),
          },
          pressed && styles.cardPressed,
        ],
      }
    : {
        style: [
          styles.card,
          size === 'compact' && styles.cardCompact,
          size === 'large' && styles.cardLarge,
          { 
            backgroundColor: cardBackground,
            borderColor: withAlpha(accent, borderOpacity),
          },
        ],
      };

  return (
    // @ts-ignore
    <Container {...containerProps}>
      {/* Glow effect */}
      <View 
        style={[
          styles.glowEffect, 
          { backgroundColor: withAlpha(accent, glowOpacity) }
        ]} 
        pointerEvents="none" 
      />
      
      {/* Holographic shimmer line */}
      <View style={[styles.shimmerLine, { backgroundColor: withAlpha(accent, 0.2) }]} />

      <View style={styles.header}>
        {icon && (
          <View style={[styles.iconContainer, { 
            backgroundColor: withAlpha(tint, 0.12),
            borderColor: withAlpha(tint, 0.25),
          }]}>
            <FontAwesome name={icon} size={14} color={tint} />
          </View>
        )}
        <Text style={[styles.label, { color: colors.textSecondary }]} numberOfLines={1}>
          {label}
        </Text>
      </View>

      <Text 
        style={[
          styles.value, 
          size === 'compact' && styles.valueCompact,
          size === 'large' && styles.valueLarge,
          { color: colors.textPrimary }
        ]} 
        numberOfLines={1}
      >
        {value}
      </Text>

      {hint && (
        <Text style={[styles.hint, { color: colors.textSecondary }]} numberOfLines={2}>
          {hint}
        </Text>
      )}

      {showProgressBar && typeof progress === 'number' && (
        <View style={styles.progressContainer}>
          <View style={[styles.progressTrack, { backgroundColor: withAlpha(colors.muted, 0.5) }]}>
            <LinearGradient
              colors={[accent, colors.accentSecondary]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={[styles.progressFill, { width: `${Math.min(100, Math.max(0, progress))}%` }]}
            />
          </View>
          <Text style={[styles.progressLabel, { color: accent }]}>
            {Math.round(progress)}%
          </Text>
        </View>
      )}

      {children}
    </Container>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    minWidth: '47%',
    overflow: 'hidden',
    position: 'relative',
    gap: 8,
  },
  cardCompact: {
    padding: 12,
    minWidth: '30%',
  },
  cardLarge: {
    padding: 20,
    minWidth: '100%',
  },
  cardPressed: {
    transform: [{ scale: 0.98 }],
    opacity: 0.9,
  },
  glowEffect: {
    position: 'absolute',
    width: 180,
    height: 180,
    borderRadius: 90,
    top: -80,
    right: -60,
  },
  shimmerLine: {
    position: 'absolute',
    width: 1,
    height: '50%',
    right: 16,
    top: '25%',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  iconContainer: {
    width: 28,
    height: 28,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  label: {
    fontSize: 11.5,
    fontWeight: '700',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
    flex: 1,
  },
  value: {
    fontSize: 22,
    fontWeight: '900',
    letterSpacing: -0.3,
  },
  valueCompact: {
    fontSize: 18,
  },
  valueLarge: {
    fontSize: 28,
  },
  hint: {
    fontSize: 12.5,
    lineHeight: 17,
    marginTop: 2,
  },
  progressContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 4,
  },
  progressTrack: {
    flex: 1,
    height: 8,
    borderRadius: 999,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 999,
  },
  progressLabel: {
    fontSize: 12,
    fontWeight: '800',
  },
});
