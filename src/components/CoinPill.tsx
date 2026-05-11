import { FontAwesome5 } from '@expo/vector-icons';
import { usePathname, useRouter } from 'expo-router';
import React from 'react';
import { Pressable, StyleSheet, Text, ViewStyle } from 'react-native';
import { useTheme } from '../theme/useTheme';

type CoinPillProps = {
  coins: number;
  style?: ViewStyle;
  onPress?: () => void;
};

export default function CoinPill({ coins, style, onPress }: CoinPillProps) {
  const { theme } = useTheme();
  const router = useRouter();
  const pathname = usePathname();
  const isDark = theme === 'dark';
  const handlePress = () => {
    if (onPress) {
      onPress();
      return;
    }
    const origin = pathname || '/(tabs)';
    router.push({ pathname: '/operations', params: { from: origin } });
  };
  
  return (
    <Pressable
      onPress={handlePress}
      hitSlop={8}
      style={({ pressed }) => [
        styles.container,
        {
          backgroundColor: isDark ? 'rgba(251, 191, 36, 0.14)' : 'rgba(251, 191, 36, 0.2)',
          borderColor: isDark ? 'rgba(251, 191, 36, 0.35)' : 'rgba(180, 83, 9, 0.4)',
          opacity: pressed ? 0.85 : 1,
        },
        style,
      ]}
    >
      <FontAwesome5 name="coins" size={14} color={isDark ? '#FBBF24' : '#B45309'} />
      <Text style={[styles.text, { color: isDark ? '#FBBF24' : '#92400E' }]}>{coins}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
  },
  text: {
    fontWeight: '800',
    fontSize: 14,
  },
});
