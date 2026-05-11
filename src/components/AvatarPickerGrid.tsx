import { LinearGradient } from 'expo-linear-gradient';
import React, { useMemo } from 'react';
import { FlatList, Image, Pressable, StyleSheet, View } from 'react-native';
import { AVATAR_KEYS, getAvatarSource } from '../config/avatars';
import { AvatarKey } from '../types/models';
import { useTheme } from '../theme/useTheme';
import { ThemeName, ThemeTokens } from '../theme/tokens';
import { withAlpha } from '../theme/utils';

type AvatarPickerGridProps = {
  selectedKey?: AvatarKey | null;
  onSelect: (key: AvatarKey) => void;
};

const ITEM_GAP = 12;

export default function AvatarPickerGrid({ selectedKey, onSelect }: AvatarPickerGridProps) {
  const { colors, theme } = useTheme();
  const styles = useMemo(() => createStyles(colors, theme), [colors, theme]);

  return (
    <FlatList
      data={AVATAR_KEYS}
      numColumns={2}
      scrollEnabled={false}
      keyExtractor={(item) => item}
      contentContainerStyle={styles.listContent}
      columnWrapperStyle={styles.column}
      renderItem={({ item }) => {
        const isSelected = item === selectedKey;
        const source = getAvatarSource(item);

        return (
          <Pressable
            onPress={() => onSelect(item)}
            style={({ pressed }) => [
              styles.item,
              pressed && styles.itemPressed,
            ]}
          >
            <View style={styles.glowWrap}>
              {isSelected ? <View style={styles.selectionHalo} /> : null}
              <LinearGradient
                colors={
                  isSelected
                    ? [
                      withAlpha(colors.accentSecondary, theme === 'dark' ? 0.26 : 0.2),
                      withAlpha(colors.accent, theme === 'dark' ? 0.28 : 0.24),
                      withAlpha(colors.card, theme === 'dark' ? 0.9 : 0.85),
                    ]
                    : [
                      withAlpha(colors.card, theme === 'dark' ? 0.92 : 0.86),
                      withAlpha(colors.surface, theme === 'dark' ? 0.92 : 0.88),
                      withAlpha(colors.card, theme === 'dark' ? 0.9 : 0.84),
                    ]
                }
                start={{ x: 0.1, y: 0.08 }}
                end={{ x: 0.98, y: 0.95 }}
                style={[
                  styles.frame,
                  isSelected && styles.frameSelected,
                ]}
              >
                <View style={[styles.imageWrap, isSelected && styles.imageWrapSelected]}>
                  {source ? <Image source={source} style={styles.image} /> : null}
                  <View style={[styles.overlay, isSelected && styles.overlaySelected]} />
                </View>
              </LinearGradient>
            </View>
          </Pressable>
        );
      }}
    />
  );
}

const createStyles = (colors: ThemeTokens, theme: ThemeName) =>
  StyleSheet.create({
    listContent: {
      gap: ITEM_GAP,
      paddingHorizontal: 2,
    },
    column: {
      gap: ITEM_GAP,
    },
    item: {
      flex: 1,
    },
    itemPressed: {
      transform: [{ scale: 0.98 }],
    },
    glowWrap: {
      position: 'relative',
    },
    frame: {
      borderRadius: 18,
      padding: 3,
      borderWidth: 1,
      borderColor: colors.border,
      overflow: 'hidden',
      backgroundColor: withAlpha(colors.card, theme === 'dark' ? 0.72 : 0.85),
    },
    frameSelected: {
      borderColor: withAlpha(colors.accent, 0.55),
      shadowColor: colors.accentSecondary,
      shadowOpacity: 0.4,
      shadowRadius: 10,
      shadowOffset: { width: 0, height: 4 },
    },
    imageWrap: {
      borderRadius: 14,
      overflow: 'hidden',
      aspectRatio: 1.1,
      backgroundColor: withAlpha(colors.card, theme === 'dark' ? 0.88 : 0.96),
      borderWidth: 1,
      borderColor: colors.border,
    },
    imageWrapSelected: {
      transform: [{ scale: 1.02 }],
      borderColor: withAlpha(colors.accentSecondary, 0.55),
    },
    image: {
      width: '100%',
      height: '100%',
      resizeMode: 'cover',
    },
    overlay: {
      ...StyleSheet.absoluteFillObject,
      backgroundColor: withAlpha(colors.background, theme === 'dark' ? 0.36 : 0.12),
    },
    overlaySelected: {
      backgroundColor: withAlpha(colors.accentSecondary, theme === 'dark' ? 0.08 : 0.06),
    },
    selectionHalo: {
      position: 'absolute',
      top: -6,
      left: -6,
      right: -6,
      bottom: -6,
      borderRadius: 22,
      borderWidth: 1.5,
      borderColor: withAlpha(colors.accentSecondary, 0.45),
      shadowColor: colors.accent,
      shadowOpacity: 0.5,
      shadowRadius: 12,
      shadowOffset: { width: 0, height: 6 },
    },
  });
