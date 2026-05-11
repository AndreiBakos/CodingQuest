import { FontAwesome } from '@expo/vector-icons';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useTheme } from '../../theme/useTheme';

type StatPillProps = {
  label: string;
  value: string | number;
  icon: keyof typeof FontAwesome.glyphMap;
  color?: string;
  onPress?: () => void;
};

const StatPill: React.FC<StatPillProps> = ({ label, value, icon, color, onPress }) => {
  const { colors } = useTheme();
  const tint = color ?? colors.accent;

  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => [
        styles.container,
        {
          backgroundColor: colors.surface,
          borderColor: `${tint}33`,
          borderRadius: 16,
        },
        pressed && styles.pressed,
      ]}
    >
      <View
        style={[
          styles.iconBadge,
          {
            backgroundColor: `${tint}18`,
            borderColor: `${tint}32`,
          },
        ]}
      >
        <FontAwesome name={icon} size={14} color={tint} />
      </View>
      <View style={styles.textBlock}>
        <Text style={[styles.label, { color: colors.textSecondary }]} numberOfLines={1}>
          {label}
        </Text>
        <Text style={[styles.value, { color: colors.textPrimary }]} numberOfLines={1}>
          {value}
        </Text>
      </View>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: 1,
    minWidth: 0,
    minHeight: 64,
  },
  pressed: {
    transform: [{ translateY: 1 }],
    opacity: 0.95,
  },
  iconBadge: {
    width: 34,
    height: 34,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  textBlock: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  label: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.3,
    flexShrink: 1,
  },
  value: {
    fontSize: 17,
    fontWeight: '900',
    flexShrink: 1,
  },
});

export default StatPill;
