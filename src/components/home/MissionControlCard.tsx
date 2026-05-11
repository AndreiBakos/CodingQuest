import { FontAwesome } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../../theme/useTheme';
import { withAlpha } from '../../theme/utils';

type MissionControlCardProps = {
  currentWorldLabel: string;
  worldSubtitle: string;
  lessonsComplete: number;
  lessonsTotal: number;
  solvedExercises: number;
  totalExercises: number;
  progressPercent: number;
  progressLoading?: boolean;
  nextWorldTitle: string;
  nextWorldLine: string;
  onNavigate?: () => void;
  t: (key: string) => string;
};

export default function MissionControlCard({
  currentWorldLabel,
  worldSubtitle,
  lessonsComplete,
  lessonsTotal,
  solvedExercises,
  totalExercises,
  progressPercent,
  progressLoading,
  nextWorldTitle,
  nextWorldLine,
  onNavigate,
  t,
}: MissionControlCardProps) {
  const { colors, theme } = useTheme();

  const cardBg = theme === 'dark' 
    ? withAlpha(colors.card, 0.75) 
    : withAlpha(colors.card, 0.95);
  const statBg = theme === 'dark'
    ? withAlpha(colors.surface, 0.6)
    : withAlpha(colors.surface, 0.9);
  const safeProgress = Math.min(100, Math.max(0, progressPercent));

  return (
    <View style={[styles.container, { backgroundColor: cardBg, borderColor: colors.border }]}>
      {/* Decorative orbital line */}
      <View style={[styles.orbitalLine, { borderColor: withAlpha(colors.accent, 0.15) }]} />
      <View style={[styles.orbitalDot, { backgroundColor: colors.accent }]} />

      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <View style={styles.sectorBadge}>
            <View style={[styles.sectorDot, { backgroundColor: colors.accentSecondary }]} />
            <Text style={[styles.sectorLabel, { color: colors.textSecondary }]}>
              {t('homeCurrentSector')}
            </Text>
          </View>
          <Text style={[styles.worldTitle, { color: colors.textPrimary }]} numberOfLines={1}>
            {currentWorldLabel}
          </Text>
          <Text style={[styles.worldSubtitle, { color: colors.textSecondary }]} numberOfLines={2}>
            {worldSubtitle}
          </Text>
        </View>
        <View style={styles.percentContainer}>
          <Text style={[styles.percentValue, { color: colors.accent }]}>
            {progressLoading ? '...' : `${safeProgress}%`}
          </Text>
          <Text style={[styles.percentLabel, { color: colors.textSecondary }]}>
            Complete
          </Text>
        </View>
      </View>

      {/* Progress Track */}
      <View style={[styles.progressTrack, { backgroundColor: withAlpha(colors.muted, 0.5) }]}>
        <LinearGradient
          colors={[colors.accentSecondary, colors.accent, '#F472B6']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={[styles.progressFill, { width: `${safeProgress}%` }]}
        />
        <View style={[styles.progressGlow, { 
          left: `${Math.max(0, safeProgress - 3)}%`,
          backgroundColor: withAlpha(colors.accent, 0.4)
        }]} />
      </View>

      {/* Stats Grid */}
      <View style={styles.statsGrid}>
        <View style={[styles.statCard, { backgroundColor: statBg, borderColor: withAlpha(colors.info, 0.2) }]}>
          <FontAwesome name="book" size={12} color={colors.info} />
          <View style={styles.statContent}>
            <Text style={[styles.statValue, { color: colors.textPrimary }]}>
              {lessonsComplete}/{lessonsTotal || 1}
            </Text>
            <Text style={[styles.statLabel, { color: colors.textSecondary }]}>
              {t('lessonsLabel')}
            </Text>
          </View>
        </View>

        <View style={[styles.statCard, { backgroundColor: statBg, borderColor: withAlpha(colors.accent, 0.2) }]}>
          <FontAwesome name="code" size={12} color={colors.accent} />
          <View style={styles.statContent}>
            <Text style={[styles.statValue, { color: colors.textPrimary }]}>
              {solvedExercises}/{totalExercises || 1}
            </Text>
            <Text style={[styles.statLabel, { color: colors.textSecondary }]}>
              {t('exercisesLabel')}
            </Text>
          </View>
        </View>

        <Pressable 
          onPress={onNavigate}
          style={({ pressed }) => [
            styles.statCard, 
            styles.statCardInteractive,
            { backgroundColor: statBg, borderColor: withAlpha(colors.accentSecondary, 0.25) },
            pressed && styles.statCardPressed
          ]}
        >
          <FontAwesome name="rocket" size={12} color={colors.accentSecondary} />
          <View style={styles.statContent}>
            <Text style={[styles.statValue, { color: colors.accentSecondary }]} numberOfLines={1}>
              Next →
            </Text>
            <Text style={[styles.statLabel, { color: colors.textSecondary }]} numberOfLines={1}>
              {nextWorldTitle}
            </Text>
          </View>
        </Pressable>
      </View>

      {/* Next World Card */}
      <View style={[styles.nextWorldCard, { 
        backgroundColor: withAlpha(colors.surface, 0.7),
        borderColor: withAlpha(colors.accentSecondary, 0.2)
      }]}>
        <View style={styles.nextWorldHeader}>
          <View style={[styles.lockIconContainer, { 
            backgroundColor: withAlpha(colors.accentSecondary, 0.15),
            borderColor: withAlpha(colors.accentSecondary, 0.3)
          }]}>
            <FontAwesome name="lock" size={12} color={colors.accentSecondary} />
          </View>
          <View style={styles.nextWorldTitleContainer}>
            <Text style={[styles.nextWorldLabel, { color: colors.textSecondary }]}>
              {t('homeNextLockedWorld')}
            </Text>
            <Text style={[styles.nextWorldTitle, { color: colors.textPrimary }]} numberOfLines={1}>
              {nextWorldTitle}
            </Text>
          </View>
        </View>
        <Text style={[styles.nextWorldLine, { color: colors.textSecondary }]} numberOfLines={2}>
          {nextWorldLine}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderRadius: 22,
    padding: 18,
    borderWidth: 1,
    gap: 16,
    overflow: 'hidden',
    position: 'relative',
  },
  orbitalLine: {
    position: 'absolute',
    width: 200,
    height: 200,
    borderRadius: 100,
    borderWidth: 1,
    top: -120,
    right: -80,
    borderStyle: 'dashed',
  },
  orbitalDot: {
    position: 'absolute',
    width: 6,
    height: 6,
    borderRadius: 3,
    top: 40,
    right: 80,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  headerLeft: {
    flex: 1,
    gap: 6,
  },
  sectorBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  sectorDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  sectorLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  worldTitle: {
    fontSize: 18,
    fontWeight: '900',
    letterSpacing: -0.2,
  },
  worldSubtitle: {
    fontSize: 13,
    lineHeight: 18,
  },
  percentContainer: {
    alignItems: 'flex-end',
    gap: 2,
  },
  percentValue: {
    fontSize: 28,
    fontWeight: '900',
    letterSpacing: -0.5,
  },
  percentLabel: {
    fontSize: 11,
    fontWeight: '600',
    textTransform: 'uppercase',
  },
  progressTrack: {
    height: 10,
    borderRadius: 999,
    overflow: 'hidden',
    position: 'relative',
  },
  progressFill: {
    height: '100%',
    borderRadius: 999,
  },
  progressGlow: {
    position: 'absolute',
    width: 10,
    height: '100%',
    top: 0,
    borderRadius: 999,
  },
  statsGrid: {
    flexDirection: 'row',
    gap: 10,
  },
  statCard: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
  },
  statCardInteractive: {
    // Additional styles for interactive cards
  },
  statCardPressed: {
    transform: [{ scale: 0.98 }],
    opacity: 0.9,
  },
  statContent: {
    flex: 1,
    gap: 2,
  },
  statValue: {
    fontSize: 14,
    fontWeight: '800',
  },
  statLabel: {
    fontSize: 10,
    fontWeight: '600',
    letterSpacing: 0.2,
  },
  nextWorldCard: {
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    gap: 10,
  },
  nextWorldHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  lockIconContainer: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  nextWorldTitleContainer: {
    flex: 1,
    gap: 2,
  },
  nextWorldLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.3,
    textTransform: 'uppercase',
  },
  nextWorldTitle: {
    fontSize: 15,
    fontWeight: '900',
  },
  nextWorldLine: {
    fontSize: 12.5,
    lineHeight: 17,
  },
});
