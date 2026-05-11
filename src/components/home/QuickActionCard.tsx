import { FontAwesome } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../../theme/useTheme';
import { withAlpha } from '../../theme/utils';

type QuickActionCardProps = {
  title: string;
  subtitle: string;
  icon: keyof typeof FontAwesome.glyphMap;
  iconColor?: string;
  accentColor?: string;
  onPress: () => void;
  variant?: 'default' | 'highlight' | 'subtle';
};

export default function QuickActionCard({
  title,
  subtitle,
  icon,
  iconColor,
  accentColor,
  onPress,
  variant = 'default',
}: QuickActionCardProps) {
  const { colors, theme } = useTheme();
  const accent = accentColor ?? colors.accent;
  const tint = iconColor ?? accent;

  const getCardBackground = () => {
    if (variant === 'highlight') {
      return theme === 'dark' 
        ? withAlpha(accent, 0.12)
        : withAlpha(accent, 0.08);
    }
    if (variant === 'subtle') {
      return theme === 'dark'
        ? withAlpha(colors.surface, 0.5)
        : withAlpha(colors.surface, 0.8);
    }
    return theme === 'dark'
      ? withAlpha(colors.card, 0.7)
      : withAlpha(colors.card, 0.95);
  };

  const getBorderColor = () => {
    if (variant === 'highlight') {
      return withAlpha(accent, 0.35);
    }
    return colors.border;
  };

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        { backgroundColor: getCardBackground(), borderColor: getBorderColor() },
        pressed && styles.cardPressed,
      ]}
    >
      {/* Gradient overlay for highlight variant */}
      {variant === 'highlight' && (
        <LinearGradient
          colors={[withAlpha(accent, 0.15), 'transparent']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={StyleSheet.absoluteFillObject}
        />
      )}

      {/* Glow effect */}
      <View 
        style={[styles.glowEffect, { backgroundColor: withAlpha(tint, 0.12) }]} 
        pointerEvents="none" 
      />

      <View style={[styles.iconContainer, { 
        backgroundColor: withAlpha(tint, 0.15),
        borderColor: withAlpha(tint, 0.3)
      }]}>
        <FontAwesome name={icon} size={18} color={tint} />
      </View>

      <View style={styles.textContainer}>
        <Text style={[styles.title, { color: colors.textPrimary }]} numberOfLines={1}>
          {title}
        </Text>
        <Text style={[styles.subtitle, { color: colors.textSecondary }]} numberOfLines={2}>
          {subtitle}
        </Text>
      </View>

      <View style={[styles.chevronContainer, { backgroundColor: withAlpha(colors.textPrimary, 0.05) }]}>
        <FontAwesome name="chevron-right" size={12} color={colors.textSecondary} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    borderRadius: 18,
    borderWidth: 1,
    gap: 14,
    overflow: 'hidden',
    position: 'relative',
  },
  cardPressed: {
    transform: [{ scale: 0.99 }],
    opacity: 0.9,
  },
  glowEffect: {
    position: 'absolute',
    width: 140,
    height: 140,
    borderRadius: 70,
    top: -60,
    left: -40,
  },
  iconContainer: {
    width: 46,
    height: 46,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  textContainer: {
    flex: 1,
    gap: 4,
  },
  title: {
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: -0.1,
  },
  subtitle: {
    fontSize: 12.5,
    lineHeight: 17,
  },
  chevronContainer: {
    width: 28,
    height: 28,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
