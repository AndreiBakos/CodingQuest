import { FontAwesome } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams, usePathname, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import Starfield from '../../src/components/Starfield';
import { BorderVisual, getBorderVisual } from '../../src/config/borderVisuals';
import { getCosmeticGradient } from '../../src/config/cosmeticGradients';
import { getSkinAsset } from '../../src/config/skinAssets';
import { useCosmetics } from '../../src/contexts/CosmeticsContext';
import { useAuth } from '../../src/services/AuthContext';
import { fetchSecretOps, fetchSignalPuzzles } from '../../src/services/operationsService';
import { getUserPuzzleState, getUserSecretOpState } from '../../src/services/userOperationsService';
import { ThemeName, ThemeTokens } from '../../src/theme/tokens';
import { useTheme } from '../../src/theme/useTheme';
import { withAlpha } from '../../src/theme/utils';
import { Cosmetic, CosmeticType, SecretOp, SignalPuzzle, UserPuzzleState } from '../../src/types/models';

const tabs: { key: CosmeticType; label: string }[] = [
  { key: 'badge', label: 'Badges' },
  { key: 'border', label: 'Borders' },
  { key: 'mascotSkin', label: 'Skins' },
  { key: 'consoleTheme', label: 'Console' },
];

const PREVIEW_SIZE = 50;

const BorderPreview = ({ visual, size = PREVIEW_SIZE }: { visual: BorderVisual; size?: number }) => {
  const accentColor = visual.accentColor ?? visual.glowColor;
  const ringStyle = visual.ringStyle === 'dashed' ? 'dashed' : 'solid';
  const glowSize = size;
  const ringSize = size - 6;
  const innerSize = ringSize - 6;
  const lineLength = innerSize * 0.78;
  const lineOffset = (innerSize - lineLength) / 2 + 4;

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <View
        style={{
          position: 'absolute',
          width: glowSize,
          height: glowSize,
          borderRadius: glowSize / 2,
          backgroundColor: withAlpha(visual.glowColor, visual.glowOpacity ?? 0.22),
          opacity: 0.85,
        }}
      />
      <LinearGradient
        colors={visual.gradient}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{
          width: ringSize,
          height: ringSize,
          borderRadius: ringSize / 2,
          padding: 4,
          alignItems: 'center',
          justifyContent: 'center',
          overflow: 'hidden',
          shadowColor: accentColor,
          shadowOpacity: 0.4,
          shadowRadius: 8,
        }}
      >
        <View
          style={{
            width: innerSize,
            height: innerSize,
            borderRadius: innerSize / 2,
            borderWidth: 1.5,
            borderColor: withAlpha(accentColor, 0.7),
            borderStyle: ringStyle,
            backgroundColor: 'rgba(3,7,18,0.6)',
          }}
        />
      </LinearGradient>

      {visual.accent === 'grid' ? (
        <>
          <View
            style={{
              position: 'absolute',
              width: 1,
              height: lineLength,
              backgroundColor: withAlpha(accentColor, 0.3),
              left: lineOffset,
            }}
          />
          <View
            style={{
              position: 'absolute',
              width: 1,
              height: lineLength,
              backgroundColor: withAlpha(accentColor, 0.3),
              right: lineOffset,
            }}
          />
          <View
            style={{
              position: 'absolute',
              height: 1,
              width: lineLength,
              backgroundColor: withAlpha(accentColor, 0.3),
              top: lineOffset,
            }}
          />
          <View
            style={{
              position: 'absolute',
              height: 1,
              width: lineLength,
              backgroundColor: withAlpha(accentColor, 0.3),
              bottom: lineOffset,
            }}
          />
        </>
      ) : null}

      {visual.accent === 'spark' || visual.accent === 'orbit' ? (
        <>
          {[{ top: 6, left: 12 }, { top: 10, right: 8 }, { bottom: 8, left: 10 }, { bottom: 10, right: 12 }].map(
            (pos, idx) => (
              <View
                // eslint-disable-next-line react/no-array-index-key
                key={`spark-${idx}`}
                style={{
                  position: 'absolute',
                  width: visual.accent === 'orbit' ? 6 : 5,
                  height: visual.accent === 'orbit' ? 6 : 5,
                  borderRadius: 10,
                  backgroundColor: withAlpha(accentColor, 0.65),
                  ...pos,
                }}
              />
            ),
          )}
        </>
      ) : null}

      {visual.accent === 'flare' ? (
        <>
          <LinearGradient
            colors={[withAlpha(accentColor, 0), withAlpha(accentColor, 0.45)]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={{
              position: 'absolute',
              width: size + 6,
              height: 10,
              transform: [{ rotate: '-18deg' }],
              borderRadius: 10,
              opacity: 0.6,
            }}
          />
          <LinearGradient
            colors={[withAlpha(accentColor, 0.35), withAlpha(accentColor, 0)]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={{
              position: 'absolute',
              width: size + 6,
              height: 8,
              transform: [{ rotate: '28deg' }],
              borderRadius: 10,
              opacity: 0.5,
            }}
          />
        </>
      ) : null}
    </View>
  );
};

const previewForCosmetic = (cosmetic?: Cosmetic) => {
  if (!cosmetic) return null;

  if (cosmetic.type === 'border') {
    const visual = getBorderVisual(cosmetic.id, cosmetic.metadata);
    if (visual) {
      return <BorderPreview visual={visual} size={PREVIEW_SIZE} />;
    }
  }

  if (cosmetic.type === 'mascotSkin') {
    const asset = getSkinAsset(cosmetic.id);
    if (asset) {
      return (
        <Image
          source={asset}
          style={{
            width: '100%',
            height: '100%',
            borderRadius: PREVIEW_SIZE / 2,
            resizeMode: 'cover',
          }}
        />
      );
    }
  }

  if (cosmetic.preview.kind === 'emoji') {
    return <Text style={{ fontSize: 28 }}>{cosmetic.preview.value}</Text>;
  }

  if (cosmetic.preview.kind === 'icon') {
    return <FontAwesome name={cosmetic.preview.value as any} size={24} color="#e5e7eb" />;
  }

  if (cosmetic.preview.kind === 'gradient') {
    const gradientColors = getCosmeticGradient(cosmetic.preview.value);
    return (
      <LinearGradient
        colors={gradientColors}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{ width: PREVIEW_SIZE, height: PREVIEW_SIZE, borderRadius: PREVIEW_SIZE / 2 }}
      />
    );
  }

  return <Text style={{ fontSize: 22 }}>{cosmetic.preview.value}</Text>;
};

const equippedKey = (type: CosmeticType) => {
  if (type === 'badge') return 'badgeId';
  if (type === 'border') return 'borderId';
  if (type === 'mascotSkin') return 'mascotSkinId';
  return 'consoleThemeId';
};

export default function InventoryScreen() {
  const { user } = useAuth();
  const { colors, theme } = useTheme();
  const { ownedCosmeticIds, equipped, refreshCosmetics, equipCosmeticId, unequipType, catalog } = useCosmetics();
  const styles = useMemo(() => createStyles(colors, theme), [colors, theme]);
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const pathname = usePathname();
  const { from } = useLocalSearchParams<{ from?: string | string[] }>();
  const resolvedFrom = useMemo(() => (Array.isArray(from) ? from[0] : from) ?? null, [from]);
  const handleBack = useCallback(() => {
    if (resolvedFrom) {
      router.replace(resolvedFrom);
      return;
    }
    if (router.canGoBack?.()) {
      router.back();
      return;
    }
    router.replace('/(tabs)/profile');
  }, [resolvedFrom, router]);

  const [activeTab, setActiveTab] = useState<CosmeticType>('badge');
  const [opsLoading, setOpsLoading] = useState(false);
  const [unlockedOps, setUnlockedOps] = useState<{ op: SecretOp; unlockedAt?: Date | null; unlockedVia?: 'coins' | 'puzzle' }[]>([]);
  const [storedPuzzles, setStoredPuzzles] = useState<{ puzzle: SignalPuzzle; state: UserPuzzleState }[]>([]);
  const orbitAnim = useRef(new Animated.Value(0)).current;

  const ownedSet = useMemo(() => new Set(ownedCosmeticIds), [ownedCosmeticIds]);
  const equippedId =
    activeTab === 'opsLocker'
      ? null
      : (equipped[equippedKey(activeTab) as keyof typeof equipped] as string | null);

  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(orbitAnim, { toValue: 1, duration: 2600, useNativeDriver: true }),
        Animated.timing(orbitAnim, { toValue: 0, duration: 2600, useNativeDriver: true }),
      ]),
    ).start();
  }, [orbitAnim]);

  const haloScale = orbitAnim.interpolate({ inputRange: [0, 1], outputRange: [0.95, 1.05] });
  const haloOpacity = orbitAnim.interpolate({ inputRange: [0, 1], outputRange: [0.2, 0.5] });

  const loadOpsLocker = useCallback(async () => {
    if (!user?.uid) {
      setUnlockedOps([]);
      setStoredPuzzles([]);
      return;
    }
    setOpsLoading(true);
    try {
      const [ops, puzzles] = await Promise.all([fetchSecretOps(), fetchSignalPuzzles()]);
      const unlocked = await Promise.all(
        ops.map(async (op) => {
          const state = await getUserSecretOpState(user.uid!, op.id);
          if (!state) return null;
          return { op, unlockedAt: state.unlockedAt, unlockedVia: state.unlockedVia };
        }),
      );
      const puzzleEntries = await Promise.all(
        puzzles.map(async (puzzle) => {
          const state = await getUserPuzzleState(user.uid!, puzzle.id);
          if (state && (state.solved || (state.attempts ?? 0) > 0)) {
            return { puzzle, state };
          }
          return null;
        }),
      );
      setUnlockedOps(
        unlocked.filter(Boolean) as { op: SecretOp; unlockedAt?: Date | null; unlockedVia?: 'coins' | 'puzzle' }[],
      );
      setStoredPuzzles(puzzleEntries.filter(Boolean) as { puzzle: SignalPuzzle; state: UserPuzzleState }[]);
    } catch (error) {
      console.error('Failed to load ops locker', error);
    } finally {
      setOpsLoading(false);
    }
  }, [user?.uid]);

  useFocusEffect(
    useCallback(() => {
      void refreshCosmetics();
      void loadOpsLocker();
    }, [loadOpsLocker, refreshCosmetics]),
  );

  const ownedCosmetics = useMemo(
    () => catalog.filter((item) => item.type === activeTab && ownedSet.has(item.id)),
    [activeTab, ownedSet, catalog],
  );

  const handleEquip = async (cosmeticId: string) => {
    await equipCosmeticId(cosmeticId);
  };

  const handleUnequip = async () => {
    await unequipType(activeTab);
  };

  return (
    <SafeAreaView style={[styles.safeArea, { paddingTop: insets.top }]}>
      <LinearGradient colors={['#050816', '#090f24', '#050b18']} style={StyleSheet.absoluteFill} />
      <Starfield />
      <View style={styles.headerRow}>
        <Pressable
          onPress={handleBack}
          hitSlop={8}
          style={({ pressed }) => [
            styles.headerBackButton,
            pressed && styles.headerBackButtonPressed,
          ]}
        >
          <FontAwesome name="chevron-left" size={16} color={colors.textPrimary} />
          <Text style={styles.headerBackText}>Back</Text>
        </Pressable>
        <View style={styles.headerText}>
          <Text style={styles.title}>Inventory</Text>
          <Text style={styles.subtitle}>Equip your look across the galaxy.</Text>
        </View>
      </View>

      <View style={styles.tabRow}>
        {tabs.map((tab) => {
          const active = tab.key === activeTab;
          return (
            <Pressable
              key={tab.key}
              onPress={() => setActiveTab(tab.key)}
              style={[styles.tabChip, active && styles.tabChipActive]}
            >
              <Text style={[styles.tabChipText, active && styles.tabChipTextActive]}>{tab.label}</Text>
            </Pressable>
          );
        })}
      </View>

      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: (insets.bottom ?? 0) + 32 }]}
        showsVerticalScrollIndicator={false}
      >
        {ownedCosmetics.length === 0 && (
          <View style={styles.emptyState}>
            <Text style={styles.emptyTitle}>Not owned yet</Text>
            <Text style={styles.emptySubtitle}>Earn or purchase items in the Operations Hub.</Text>
            <Pressable
              style={[styles.secondaryButton, styles.backToOperationsButton]}
              onPress={() =>
                router.push({
                  pathname: '/operations',
                  params: { from: pathname || '/inventory' },
                })
              }
            >
              <Text style={styles.secondaryButtonText}>Back to Operations</Text>
            </Pressable>
          </View>
        )}

        {ownedCosmetics.map((cosmetic) => {
          const equipped = equippedId === cosmetic.id;
          return (
            <View key={cosmetic.id} style={styles.itemCard}>
              <View style={styles.preview}>{previewForCosmetic(cosmetic)}</View>
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={styles.itemName}>{cosmetic.name}</Text>
                <Text style={styles.itemMeta}>{cosmetic.description}</Text>
                <Text style={styles.itemMeta}>Rarity: {cosmetic.rarity}</Text>
              </View>
              <View style={styles.actionColumn}>
                {equipped ? (
                  <Pressable style={styles.secondaryButton} onPress={handleUnequip}>
                    <Text style={styles.secondaryButtonText}>Unequip</Text>
                  </Pressable>
                ) : (
                  <Pressable style={styles.primaryButton} onPress={() => handleEquip(cosmetic.id)}>
                    <Text style={styles.primaryButtonText}>Equip</Text>
                  </Pressable>
                )}
              </View>
            </View>
          );
        })}
      </ScrollView>
    </SafeAreaView>
  );
}

const createStyles = (colors: ThemeTokens, theme: ThemeName) => {
  const cardBg = withAlpha('#0b1220', theme === 'dark' ? 0.7 : 0.9);
  return StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: '#050816',
    },
    headerRow: {
      paddingHorizontal: 16,
      paddingTop: 16,
      paddingBottom: 10,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
    headerText: {
      flex: 1,
    },
    headerBackButton: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: withAlpha(colors.cardMuted ?? '#0b1220', 0.6),
    },
    headerBackButtonPressed: {
      opacity: 0.8,
      transform: [{ scale: 0.98 }],
    },
    headerBackText: {
      color: colors.textPrimary,
      fontWeight: '700',
    },
    backToOperationsButton: {
      paddingHorizontal: 20,
      paddingVertical: 12,
    },
    title: {
      color: '#f1f5f9',
      fontSize: 24,
      fontWeight: '800',
    },
    subtitle: {
      color: withAlpha('#e2e8f0', 0.7),
      fontSize: 14,
    },
    tabRow: {
      flexDirection: 'row',
      gap: 8,
      paddingHorizontal: 16,
      paddingBottom: 12,
    },
    tabChip: {
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: withAlpha('#e2e8f0', 0.2),
      backgroundColor: withAlpha('#0b1220', 0.6),
    },
    tabChipActive: {
      backgroundColor: withAlpha(colors.accent, 0.16),
      borderColor: colors.accent,
    },
    tabChipText: {
      color: '#e2e8f0',
      fontWeight: '700',
    },
    tabChipTextActive: {
      color: colors.accent,
    },
    content: {
      paddingHorizontal: 16,
      gap: 12,
    },
    itemCard: {
      flexDirection: 'row',
      gap: 12,
      backgroundColor: cardBg,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: withAlpha('#e2e8f0', 0.1),
      padding: 12,
      alignItems: 'center',
    },
    preview: {
      width: PREVIEW_SIZE,
      height: PREVIEW_SIZE,
      borderRadius: PREVIEW_SIZE / 2,
      backgroundColor: withAlpha('#111827', 0.7),
      alignItems: 'center',
      justifyContent: 'center',
      overflow: 'hidden',
    },
    itemName: {
      color: '#f8fafc',
      fontWeight: '700',
      fontSize: 15,
    },
    itemMeta: {
      color: withAlpha('#e5e7eb', 0.7),
      fontSize: 12,
    },
    actionColumn: {
      gap: 6,
      width: 110,
    },
    primaryButton: {
      backgroundColor: colors.accent,
      paddingVertical: 10,
      borderRadius: 12,
      alignItems: 'center',
    },
    primaryButtonText: {
      color: '#fff',
      fontWeight: '700',
    },
    secondaryButton: {
      borderWidth: 1,
      borderColor: withAlpha('#e2e8f0', 0.3),
      paddingVertical: 10,
      borderRadius: 12,
      alignItems: 'center',
      backgroundColor: withAlpha('#0b1220', 0.8),
    },
    secondaryButtonText: {
      color: '#e2e8f0',
      fontWeight: '700',
    },
    disabledButton: {
      opacity: 0.7,
    },
    emptyState: {
      padding: 18,
      borderRadius: 16,
      backgroundColor: cardBg,
      borderWidth: 1,
      borderColor: withAlpha('#e2e8f0', 0.1),
      gap: 8,
      alignItems: 'flex-start',
    },
    emptyTitle: {
      color: '#f1f5f9',
      fontWeight: '800',
      fontSize: 16,
    },
    emptySubtitle: {
      color: withAlpha('#e2e8f0', 0.7),
    },
    opsSection: {
      marginTop: 16,
    },
    opsLockerCard: {
      borderRadius: 18,
      padding: 18,
      overflow: 'hidden',
      borderWidth: 1,
      borderColor: withAlpha(colors.accent, 0.25),
      backgroundColor: withAlpha('#0b1226', 0.85),
      gap: 18,
    },
    opsGlow: {
      position: 'absolute',
      width: 300,
      height: 300,
      borderRadius: 200,
      backgroundColor: withAlpha(colors.accent, 0.1),
      top: -140,
      right: -120,
    },
    opsScanline: {
      position: 'absolute',
      width: '70%',
      height: '90%',
      top: 10,
      left: '15%',
      backgroundColor: withAlpha(colors.info, 0.05),
      transform: [{ rotate: '-6deg' }],
      shadowColor: colors.info,
      shadowOpacity: 0.16,
      shadowRadius: 18,
      shadowOffset: { width: 0, height: 0 },
      opacity: 0.35,
    },
    opsHeaderRow: {
      flexDirection: 'column',
      alignItems: 'flex-start',
      gap: 14,
    },
    opsSectionTitle: {
      color: '#f8fafc',
      fontSize: 18,
      fontWeight: '800',
    },
    opsSectionSubtitle: {
      color: withAlpha('#e2e8f0', 0.75),
      fontSize: 14,
      lineHeight: 20,
    },
    opsBadgeRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    opsHeaderContent: {
      width: '100%',
      gap: 10,
    },
    opsBadgeText: {
      color: colors.accent,
      fontWeight: '800',
      fontSize: 12,
      letterSpacing: 0.5,
      textTransform: 'uppercase',
    },
    opsSignalDot: {
      width: 8,
      height: 8,
      borderRadius: 99,
      backgroundColor: colors.success,
    },
    opsSignalLive: {
      color: colors.success,
      fontWeight: '700',
      fontSize: 12,
      letterSpacing: 0.3,
    },
    opsNote: {
      color: withAlpha('#e2e8f0', 0.7),
      fontSize: 13,
    },
    opsNoteSpacer: {
      marginTop: 4,
    },
    opsChipRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
      marginTop: 6,
    },
    opsChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 999,
      backgroundColor: withAlpha(colors.accent, 0.1),
      borderWidth: 1,
      borderColor: withAlpha(colors.accent, 0.24),
    },
    opsChipAlt: {
      backgroundColor: withAlpha(colors.info, 0.1),
      borderColor: withAlpha(colors.info, 0.24),
    },
    opsChipText: {
      color: '#e2e8f0',
      fontWeight: '700',
      fontSize: 12,
      letterSpacing: 0.2,
    },
    opsChipTextAlt: {
      color: colors.info,
    },
    opsBadgeCard: {
      borderWidth: 1,
      borderColor: withAlpha(colors.accent, 0.35),
      borderRadius: 14,
      paddingHorizontal: 12,
      paddingVertical: 10,
      backgroundColor: withAlpha(colors.accent, 0.08),
      minWidth: 120,
      alignItems: 'flex-start',
      gap: 4,
      flexShrink: 1,
      alignSelf: 'flex-start',
      maxWidth: '100%',
    },
    opsBadgeLabel: {
      color: withAlpha('#e2e8f0', 0.75),
      fontSize: 12,
      fontWeight: '700',
    },
    opsBadgeValue: {
      color: '#f8fafc',
      fontWeight: '800',
      fontSize: 14,
    },
    opsBadgeHint: {
      color: withAlpha('#e2e8f0', 0.7),
      fontSize: 12,
    },
    opsStatsRow: {
      flexDirection: 'row',
      gap: 14,
    },
    opsStatCard: {
      flex: 1,
      borderWidth: 1,
      borderColor: withAlpha(colors.border, 0.5),
      borderRadius: 14,
      padding: 12,
      backgroundColor: withAlpha('#0f172a', 0.7),
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      shadowColor: '#000',
      shadowOpacity: theme === 'dark' ? 0.3 : 0.16,
      shadowRadius: 10,
      shadowOffset: { width: 0, height: 6 },
    },
    opsDivider: {
      height: 1,
      backgroundColor: withAlpha(colors.border, 0.6),
      marginHorizontal: 2,
      marginVertical: 4,
      borderRadius: 999,
    },
    opsStatIcon: {
      width: 34,
      height: 34,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: withAlpha(colors.accent, 0.15),
      borderWidth: 1,
      borderColor: withAlpha(colors.accent, 0.35),
    },
    opsStatIconAlt: {
      backgroundColor: withAlpha(colors.info, 0.15),
      borderColor: withAlpha(colors.info, 0.35),
    },
    opsStatLabel: {
      color: withAlpha('#e2e8f0', 0.7),
      fontSize: 12,
    },
    opsStatValue: {
      color: '#f8fafc',
      fontWeight: '800',
      fontSize: 15,
    },
    opsGroupGrid: {
      gap: 16,
    },
    opsGroup: {
      gap: 12,
      backgroundColor: withAlpha('#0d1327', 0.7),
      borderRadius: 14,
      borderWidth: 1,
      borderColor: withAlpha('#e2e8f0', 0.08),
      padding: 14,
    },
    opsGroupHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
    opsGroupBadge: {
      width: 32,
      height: 32,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1,
    },
    opsGroupBadgeOps: {
      backgroundColor: withAlpha(colors.accent, 0.14),
      borderColor: withAlpha(colors.accent, 0.35),
    },
    opsGroupBadgePuzzle: {
      backgroundColor: withAlpha(colors.info, 0.16),
      borderColor: withAlpha(colors.info, 0.35),
    },
    opsGroupTitle: {
      color: '#e2e8f0',
      fontWeight: '800',
      fontSize: 15,
    },
    opsGroupDescription: {
      color: withAlpha('#e2e8f0', 0.72),
      fontSize: 12.5,
      lineHeight: 18,
    },
    opsGroupDivider: {
      height: 1,
      backgroundColor: withAlpha(colors.border, 0.6),
      marginTop: 4,
      marginBottom: 8,
      borderRadius: 999,
    },
    opsEmptyCard: {
      borderWidth: 1,
      borderColor: withAlpha(colors.border, 0.6),
      borderRadius: 12,
      padding: 14,
      backgroundColor: withAlpha('#0f172a', 0.7),
      gap: 4,
    },
    opsEmptyTitle: {
      color: '#f8fafc',
      fontWeight: '800',
      fontSize: 14,
    },
    opsEmpty: {
      color: withAlpha('#e2e8f0', 0.75),
      fontSize: 13,
    },
    opsCard: {
      flexDirection: 'column',
      gap: 10,
      backgroundColor: withAlpha('#0c1428', 0.9),
      borderRadius: 14,
      borderWidth: 1,
      borderColor: withAlpha(colors.accent, 0.18),
      padding: 14,
      alignItems: 'stretch',
      overflow: 'hidden',
    },
    opsCardAccent: {
      ...StyleSheet.absoluteFillObject,
      opacity: 0.4,
    },
    opsCardBody: {
      gap: 10,
      width: '100%',
    },
    opsCardHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 10,
    },
    opsCardTitle: {
      color: '#f8fafc',
      fontWeight: '800',
      fontSize: 15,
      letterSpacing: 0.1,
    },
    opsCardSubtitle: {
      color: withAlpha('#e2e8f0', 0.78),
      fontSize: 13,
      lineHeight: 20,
    },
    opsMetaRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 10,
      flexWrap: 'wrap',
    },
    opsTag: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 12,
      paddingVertical: 7,
      borderRadius: 999,
      backgroundColor: withAlpha(colors.accent, 0.12),
      borderWidth: 1,
      borderColor: withAlpha(colors.accent, 0.3),
    },
    opsTagAlt: {
      backgroundColor: withAlpha(colors.info, 0.12),
      borderColor: withAlpha(colors.info, 0.3),
    },
    opsTagText: {
      color: colors.accent,
      fontWeight: '700',
      fontSize: 12,
    },
    opsMeta: {
      color: withAlpha('#e5e7eb', 0.7),
      fontSize: 12,
    },
    opsActionButton: {
      marginTop: 4,
      alignSelf: 'stretch',
      width: '100%',
    },
  });
};
