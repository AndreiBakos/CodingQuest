import { FontAwesome } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../../theme/useTheme';
import { withAlpha } from '../../theme/utils';
import ByteAvatar from '../ByteAvatar';

type HeroSectionProps = {
  greeting: string;
  transmission: string;
  rank: string;
  level: number;
  streak: number;
  levelProgress: number;
  xpToNext: number;
  ctaLabel: string;
  onCtaPress: () => void;
  onBytePress?: () => void;
  byteMood: 'idle' | 'thinking' | 'alert';
  dailyReady: boolean;
  isPrimaryDisabled?: boolean;
  t: (key: string, params?: Record<string, string>) => string;
};

export default function HeroSection({
  greeting,
  transmission,
  rank,
  level,
  streak,
  levelProgress,
  xpToNext,
  ctaLabel,
  onCtaPress,
  onBytePress,
  byteMood,
  dailyReady,
  isPrimaryDisabled,
  t,
}: HeroSectionProps) {
  const { colors, theme } = useTheme();

  const heroGradient =
    theme === 'light'
      ? ['rgba(255,255,255,0.95)', 'rgba(240,238,255,0.9)', 'rgba(247,236,255,0.85)']
      : ['rgba(15,20,45,0.95)', 'rgba(25,15,50,0.9)', 'rgba(10,18,40,0.92)'];

  const pulseGlowColor = withAlpha(colors.accent, 0.25);
  const cyberLineColor = withAlpha(colors.accentSecondary, 0.15);

  return (
    <LinearGradient
      colors={heroGradient}
      start={{ x: 0.02, y: 0 }}
      end={{ x: 0.98, y: 1 }}
      style={[styles.heroCard, { borderColor: withAlpha(colors.border, 0.6) }]}
    >
      {/* Decorative cyber lines */}
      <View style={[styles.cyberLine1, { backgroundColor: cyberLineColor }]} />
      <View style={[styles.cyberLine2, { backgroundColor: cyberLineColor }]} />
      
      {/* Corner accents */}
      <View style={[styles.cornerAccentTL, { borderColor: withAlpha(colors.accent, 0.3) }]} />
      <View style={[styles.cornerAccentBR, { borderColor: withAlpha(colors.accentSecondary, 0.3) }]} />

      <View style={styles.heroContent}>
        <View style={styles.heroLeft}>
          <Text style={[styles.heroGreeting, { color: colors.textPrimary }]}>{greeting}</Text>
          <Text style={[styles.heroTransmission, { color: colors.textSecondary }]} numberOfLines={3}>
            {transmission}
          </Text>

          <View style={styles.statusChips}>
            <View style={[styles.chip, { 
              backgroundColor: withAlpha(colors.info, 0.12),
              borderColor: withAlpha(colors.info, 0.35)
            }]}>
              <FontAwesome name="shield" size={10} color={colors.info} />
              <Text style={[styles.chipValue, { color: colors.info }]}>{rank}</Text>
            </View>

            <View style={[styles.chip, { 
              backgroundColor: withAlpha(colors.accent, 0.12),
              borderColor: withAlpha(colors.accent, 0.35)
            }]}>
              <FontAwesome name="star" size={10} color={colors.accent} />
              <Text style={[styles.chipValue, { color: colors.accent }]}>Lv {level}</Text>
            </View>

            <View style={[styles.chip, { 
              backgroundColor: withAlpha(colors.warning, 0.12),
              borderColor: withAlpha(colors.warning, 0.35)
            }]}>
              <FontAwesome name="fire" size={10} color={colors.warning} />
              <Text style={[styles.chipValue, { color: colors.warning }]}>{streak}d</Text>
            </View>
          </View>
        </View>

        <View style={styles.avatarSection}>
          <View style={[styles.avatarGlowRing, { shadowColor: colors.accent }]}>
            <View style={[styles.avatarOrbitRing, { borderColor: withAlpha(colors.accent, 0.2) }]} />
            <Pressable
              onPress={onBytePress}
              disabled={!dailyReady}
              style={({ pressed }) => [
                styles.avatarContainer,
                { 
                  backgroundColor: withAlpha(colors.surface, 0.85),
                  borderColor: dailyReady ? colors.accentSecondary : withAlpha(colors.border, 0.5)
                },
                pressed && dailyReady && styles.avatarPressed,
              ]}
            >
            <ByteAvatar mood={byteMood} size="lg" floating showBadge={dailyReady} showBorder={false} />
            </Pressable>
          </View>
          <View style={[styles.byteBadge, { 
            backgroundColor: withAlpha(colors.surface, 0.9),
            borderColor: colors.border
          }]}>
            <Text style={[styles.byteLabel, { color: colors.textSecondary }]}>{t('byteOnDeck')}</Text>
          </View>
        </View>
      </View>

      {/* XP Progress Track */}
      <View style={styles.xpSection}>
        <View style={[styles.xpTrack, { backgroundColor: withAlpha(colors.muted, 0.6) }]}>
          <LinearGradient
            colors={[colors.accentSecondary, colors.accent]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={[styles.xpFill, { width: `${Math.round(levelProgress * 100)}%` }]}
          />
          <View style={[styles.xpGlow, { 
            left: `${Math.max(0, Math.round(levelProgress * 100) - 2)}%`,
            backgroundColor: pulseGlowColor 
          }]} />
        </View>
        <View style={styles.xpLabels}>
          <Text style={[styles.xpLabel, { color: colors.textSecondary }]}>
            {Math.round(levelProgress * 100)}% to next level
          </Text>
          <Text style={[styles.xpLabel, { color: colors.accent }]}>
            {xpToNext} XP needed
          </Text>
        </View>
      </View>

      {/* Primary CTA */}
      <Pressable
        onPress={onCtaPress}
        disabled={isPrimaryDisabled}
        style={({ pressed }) => [
          styles.ctaButton,
          isPrimaryDisabled && styles.ctaDisabled,
          pressed && !isPrimaryDisabled && styles.ctaPressed,
        ]}
      >
        <LinearGradient
          colors={['#7C3AED', '#5B21B6']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={styles.ctaBg}
        >
          <Text style={styles.ctaText}>{ctaLabel}</Text>
          <FontAwesome name="chevron-right" size={14} color="#FFFFFF" />
        </LinearGradient>
      </Pressable>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  heroCard: {
    borderRadius: 24,
    padding: 20,
    borderWidth: 1,
    overflow: 'hidden',
    gap: 16,
  },
  cyberLine1: {
    position: 'absolute',
    width: 1,
    height: '60%',
    left: 20,
    top: '20%',
  },
  cyberLine2: {
    position: 'absolute',
    height: 1,
    width: '60%',
    bottom: 20,
    right: '20%',
  },
  cornerAccentTL: {
    position: 'absolute',
    width: 24,
    height: 24,
    borderTopWidth: 2,
    borderLeftWidth: 2,
    top: 8,
    left: 8,
    borderTopLeftRadius: 8,
  },
  cornerAccentBR: {
    position: 'absolute',
    width: 24,
    height: 24,
    borderBottomWidth: 2,
    borderRightWidth: 2,
    bottom: 8,
    right: 8,
    borderBottomRightRadius: 8,
  },
  heroContent: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 16,
  },
  heroLeft: {
    flex: 1,
    gap: 12,
  },
  heroGreeting: {
    fontSize: 26,
    fontWeight: '900',
    letterSpacing: -0.3,
    lineHeight: 32,
  },
  heroTransmission: {
    fontSize: 14,
    lineHeight: 21,
    opacity: 0.9,
  },
  statusChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 4,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
  },
  chipValue: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  avatarSection: {
    alignItems: 'center',
    gap: 10,
  },
  avatarGlowRing: {
    position: 'relative',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.5,
    shadowRadius: 20,
  },
  avatarOrbitRing: {
    position: 'absolute',
    width: 140,
    height: 140,
    borderRadius: 70,
    borderWidth: 1,
    top: -7,
    left: -7,
  },
  avatarContainer: {
    width: 126,
    height: 126,
    borderRadius: 63,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarPressed: {
    transform: [{ scale: 0.97 }],
    opacity: 0.9,
  },
  byteBadge: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  byteLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  xpSection: {
    gap: 8,
  },
  xpTrack: {
    height: 12,
    borderRadius: 999,
    overflow: 'hidden',
    position: 'relative',
  },
  xpFill: {
    height: '100%',
    borderRadius: 999,
  },
  xpGlow: {
    position: 'absolute',
    width: 8,
    height: '100%',
    top: 0,
  },
  xpLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  xpLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  ctaButton: {
    borderRadius: 16,
    overflow: 'hidden',
    marginTop: 4,
  },
  ctaBg: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    gap: 10,
  },
  ctaText: {
    color: '#FFFFFF',
    fontWeight: '900',
    fontSize: 15,
    letterSpacing: 0.3,
  },
  ctaDisabled: {
    opacity: 0.6,
  },
  ctaPressed: {
    transform: [{ scale: 0.99 }],
    opacity: 0.95,
  },
});
