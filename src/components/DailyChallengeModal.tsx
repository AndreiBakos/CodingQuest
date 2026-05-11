import { FontAwesome } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useMemo } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useI18n } from '../i18n/useI18n';
import { DailyChallenge } from '../services/dailyChallengeService';
import { ThemeName, ThemeTokens } from '../theme/tokens';
import { useTheme } from '../theme/useTheme';
import { withAlpha } from '../theme/utils';
import ByteAvatar from './ByteAvatar';
import Starfield from './Starfield';

type Props = {
  visible: boolean;
  challenge: DailyChallenge | null;
  onClose: () => void;
  onStart: (challenge: DailyChallenge) => void;
  alreadyClaimed?: boolean;
  isGuest?: boolean;
  mode?: 'prompt' | 'celebrate';
};

const XP_REWARD = 50;
const COIN_REWARD = 20;

export default function DailyChallengeModal({
  visible,
  challenge,
  onClose,
  onStart,
  alreadyClaimed = false,
  isGuest = false,
  mode = 'prompt',
}: Props) {
  const { colors, theme } = useTheme();
  const { t, translateContent } = useI18n();
  const styles = useMemo(() => createStyles(colors, theme), [colors, theme]);
  const isCelebrate = mode === 'celebrate';
  const canStart = Boolean(challenge);
  const resolvedChallenge = useMemo(
    () =>
      challenge
        ? {
            ...challenge,
            title: translateContent(challenge.title),
            description: translateContent(challenge.description),
            missionIntro: translateContent(challenge.missionIntro),
            chapterTitle: translateContent(challenge.chapterTitle),
            missionTitle: translateContent(challenge.missionTitle),
          }
        : null,
    [challenge, translateContent],
  );
  const displayChallenge = resolvedChallenge ?? challenge;
  const primaryLabel = isCelebrate || alreadyClaimed ? t('dailyReplayMission') : t('dailyStartMission');
  const headerTitle = isCelebrate ? t('dailyModalCompleteTitle') : t('dailyModalPromptTitle');
  const headerLine = isCelebrate
    ? t('dailyModalCompleteLine')
    : t('dailyModalPromptLine');
  const typeLabels = useMemo(
    () => ({
      quest: t('dailyTypeQuest'),
      exercise: t('dailyTypeExercise'),
      lesson: t('dailyTypeLesson'),
    }),
    [t],
  );
  const gradientColors: readonly [string, string, string] = useMemo(
    () =>
      theme === 'dark'
        ? ['#030610', '#0A0F1F', '#050B18'] as const
        : [withAlpha(colors.accent, 0.15), withAlpha(colors.accentSecondary, 0.12), withAlpha(colors.surface, 0.98)] as const,
    [colors.accent, colors.accentSecondary, colors.surface, theme],
  );

  return (
    <Modal animationType="fade" transparent visible={visible} onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <SafeAreaView style={styles.safeArea}>
          <View style={styles.card}>
            {/* Galaxy Background */}
            <LinearGradient
              colors={gradientColors}
              start={{ x: 0.1, y: 0 }}
              end={{ x: 0.9, y: 1 }}
              style={styles.cardBg}
            />
            
            {/* Starfield effect */}
            <View style={styles.starfieldContainer} pointerEvents="none">
              <Starfield width={400} height={500} />
            </View>

            {/* Nebula glow effects */}
            <View style={[styles.nebulaGlow, { backgroundColor: withAlpha(colors.accent, 0.15) }]} />
            <View style={[styles.nebulaGlowB, { backgroundColor: withAlpha(colors.accentSecondary, 0.12) }]} />

            {/* Decorative cyber lines */}
            <View style={[styles.cyberLine1, { backgroundColor: withAlpha(colors.accent, 0.15) }]} />
            <View style={[styles.cyberLine2, { backgroundColor: withAlpha(colors.accentSecondary, 0.15) }]} />

            {/* Corner accents */}
            <View style={[styles.cornerAccentTL, { borderColor: withAlpha(colors.accent, 0.4) }]} />
            <View style={[styles.cornerAccentBR, { borderColor: withAlpha(colors.accentSecondary, 0.4) }]} />

            {/* Header with Avatar */}
            <View style={styles.headerRow}>
              <View style={[styles.avatarGlow, { shadowColor: colors.accent }]}>
                <View style={[styles.avatarRing, { borderColor: withAlpha(colors.accent, 0.3) }]}>
                  <ByteAvatar mood={isCelebrate ? 'idle' : 'alert'} size="md" showBadge floating={false} />
                </View>
              </View>
              <View style={styles.headerCopy}>
                <View style={[styles.headerBadge, { 
                  backgroundColor: withAlpha(colors.accent, 0.15),
                  borderColor: withAlpha(colors.accent, 0.3)
                }]}>
                  <View style={[styles.headerDot, { backgroundColor: isCelebrate ? colors.success : colors.warning }]} />
                  <Text style={[styles.headerBadgeText, { color: colors.textSecondary }]}>
                    {isCelebrate ? 'MISSION COMPLETE' : 'INCOMING SIGNAL'}
                  </Text>
                </View>
                <Text style={styles.title}>{headerTitle}</Text>
                <Text style={styles.subtitle} numberOfLines={2}>{headerLine}</Text>
              </View>
              <Pressable 
                onPress={onClose} 
                hitSlop={12} 
                style={({ pressed }) => [
                  styles.closeButton, 
                  { backgroundColor: withAlpha(colors.textPrimary, 0.08) },
                  pressed && { opacity: 0.7 }
                ]}
              >
                <FontAwesome name="close" size={14} color={colors.textSecondary} />
              </Pressable>
            </View>

            {/* Mission Brief Card */}
            <View style={styles.challengeBlock}>
              <View style={[styles.challengeGlow, { backgroundColor: withAlpha(colors.accent, 0.08) }]} />
              
              <View style={styles.challengeLabelRow}>
                <View style={styles.labelWithIcon}>
                  <FontAwesome name="rocket" size={11} color={colors.accent} />
                  <Text style={styles.challengeLabel}>{t('dailyMissionBrief')}</Text>
                </View>
                {displayChallenge ? (
                  <View style={[styles.typePill, { 
                    backgroundColor: withAlpha(colors.accentSecondary, 0.15),
                    borderColor: withAlpha(colors.accentSecondary, 0.3)
                  }]}>
                    <FontAwesome 
                      name={displayChallenge.type === 'quest' ? 'map' : displayChallenge.type === 'exercise' ? 'code' : 'book'} 
                      size={10} 
                      color={colors.accentSecondary} 
                    />
                    <Text style={[styles.typePillText, { color: colors.accentSecondary }]}>
                      {typeLabels[displayChallenge.type]}
                    </Text>
                  </View>
                ) : null}
              </View>

              {displayChallenge?.chapterTitle ? (
                <View style={[styles.sectorBadge, { 
                  backgroundColor: withAlpha(colors.info, 0.1),
                  borderColor: withAlpha(colors.info, 0.25)
                }]}>
                  <FontAwesome name="map-marker" size={10} color={colors.info} />
                  <Text style={[styles.sectorText, { color: colors.info }]}>
                    {displayChallenge.chapterTitle}
                  </Text>
                </View>
              ) : null}

              <Text style={styles.challengeTitle} numberOfLines={2}>
                {displayChallenge?.title ?? t('dailyNoMission')}
              </Text>

              {displayChallenge?.missionIntro ? (
                <Text style={styles.challengeStory} numberOfLines={2}>
                  {displayChallenge.missionIntro}
                </Text>
              ) : null}

              <Text style={styles.challengeDescription} numberOfLines={3}>
                {displayChallenge?.description ?? t('dailyNoMissionDescription')}
              </Text>

              {/* Rewards Row */}
              <View style={styles.rewardRow}>
                <View style={[styles.rewardPill, { 
                  backgroundColor: withAlpha(colors.warning, 0.12),
                  borderColor: withAlpha(colors.warning, 0.3)
                }]}>
                  <FontAwesome name="star" size={12} color={colors.warning} />
                  <Text style={[styles.rewardText, { color: colors.warning }]}>
                    +{XP_REWARD} XP
                  </Text>
                </View>
                <View style={[styles.rewardPill, { 
                  backgroundColor: withAlpha(colors.info, 0.12),
                  borderColor: withAlpha(colors.info, 0.3)
                }]}>
                  <FontAwesome name="circle" size={10} color={colors.info} />
                  <Text style={[styles.rewardText, { color: colors.info }]}>
                    +{COIN_REWARD} Coins
                  </Text>
                </View>
                {alreadyClaimed && (
                  <View style={[styles.rewardPill, styles.claimedPill, {
                    backgroundColor: withAlpha(colors.success, 0.12),
                    borderColor: withAlpha(colors.success, 0.35)
                  }]}>
                    <FontAwesome name="check" size={11} color={colors.success} />
                    <Text style={[styles.rewardText, { color: colors.success }]}>{t('dailyBonusClaimed')}</Text>
                  </View>
                )}
              </View>
            </View>

            {isGuest && (
              <View style={[styles.guestNoteBox, { 
                backgroundColor: withAlpha(colors.warning, 0.1),
                borderColor: withAlpha(colors.warning, 0.3)
              }]}>
                <FontAwesome name="info-circle" size={14} color={colors.warning} />
                <Text style={styles.guestNote}>{t('dailyGuestNote')}</Text>
              </View>
            )}

            {/* Action Buttons */}
            <View style={styles.actionsRow}>
              <Pressable
                onPress={onClose}
                style={({ pressed }) => [
                  styles.secondaryButton, 
                  { 
                    backgroundColor: withAlpha(colors.textPrimary, 0.06),
                    borderColor: withAlpha(colors.border, 0.5)
                  },
                  pressed && styles.secondaryPressed
                ]}
              >
                <Text style={styles.secondaryText}>{t('dailyLater')}</Text>
              </Pressable>
              <Pressable
                disabled={!canStart}
                onPress={() => (challenge ? onStart(challenge) : undefined)}
                style={({ pressed }) => [
                  styles.primaryButton,
                  pressed && styles.primaryPressed,
                  !canStart && styles.disabledButton,
                ]}
              >
                <LinearGradient
                  colors={['#7C3AED', '#5B21B6']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.primaryBg}
                >
                  <Text style={styles.primaryText}>{primaryLabel}</Text>
                  <FontAwesome name="chevron-right" size={12} color="#FFFFFF" />
                </LinearGradient>
              </Pressable>
            </View>
          </View>
        </SafeAreaView>
      </View>
    </Modal>
  );
}

const createStyles = (colors: ThemeTokens, theme: ThemeName) => {
  const cardBackground = theme === 'dark' 
    ? 'rgba(8, 12, 28, 0.98)' 
    : withAlpha(colors.surface, 0.98);
  const challengeBackground = theme === 'dark' 
    ? 'rgba(15, 20, 45, 0.85)' 
    : withAlpha(colors.card, 0.96);
  const backdropColor = theme === 'dark' 
    ? 'rgba(0, 0, 0, 0.75)' 
    : withAlpha(colors.background, 0.6);

  return StyleSheet.create({
    backdrop: {
      flex: 1,
      backgroundColor: backdropColor,
      justifyContent: 'center',
      paddingHorizontal: 16,
    },
    safeArea: { flex: 1, justifyContent: 'center' },
    card: {
      backgroundColor: cardBackground,
      borderRadius: 24,
      padding: 20,
      borderWidth: 1,
      borderColor: withAlpha(colors.border, 0.5),
      overflow: 'hidden',
      gap: 16,
    },
    cardBg: {
      ...StyleSheet.absoluteFillObject,
    },
    starfieldContainer: {
      ...StyleSheet.absoluteFillObject,
      opacity: 0.6,
    },
    nebulaGlow: {
      position: 'absolute',
      width: 200,
      height: 200,
      borderRadius: 100,
      top: -60,
      right: -40,
      opacity: 0.7,
    },
    nebulaGlowB: {
      position: 'absolute',
      width: 180,
      height: 180,
      borderRadius: 90,
      bottom: -50,
      left: -30,
      opacity: 0.5,
    },
    cyberLine1: {
      position: 'absolute',
      width: 1,
      height: '50%',
      left: 16,
      top: '25%',
    },
    cyberLine2: {
      position: 'absolute',
      height: 1,
      width: '40%',
      bottom: 16,
      right: '30%',
    },
    cornerAccentTL: {
      position: 'absolute',
      width: 20,
      height: 20,
      borderTopWidth: 2,
      borderLeftWidth: 2,
      borderTopLeftRadius: 8,
      top: 12,
      left: 12,
    },
    cornerAccentBR: {
      position: 'absolute',
      width: 20,
      height: 20,
      borderBottomWidth: 2,
      borderRightWidth: 2,
      borderBottomRightRadius: 8,
      bottom: 12,
      right: 12,
    },
    headerRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 12,
      zIndex: 1,
    },
    avatarGlow: {
      shadowOffset: { width: 0, height: 0 },
      shadowOpacity: 0.5,
      shadowRadius: 12,
      elevation: 8,
    },
    avatarRing: {
      padding: 3,
      borderRadius: 999,
      borderWidth: 2,
    },
    headerCopy: { 
      flex: 1, 
      gap: 6,
    },
    headerBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      alignSelf: 'flex-start',
      gap: 6,
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: 999,
      borderWidth: 1,
    },
    headerDot: {
      width: 6,
      height: 6,
      borderRadius: 3,
    },
    headerBadgeText: {
      fontSize: 10,
      fontWeight: '700',
      letterSpacing: 0.8,
    },
    title: { 
      color: colors.textPrimary, 
      fontSize: 20, 
      fontWeight: '900',
      letterSpacing: -0.3,
    },
    subtitle: { 
      color: colors.textSecondary, 
      fontSize: 13, 
      lineHeight: 18,
    },
    closeButton: { 
      padding: 8,
      borderRadius: 999,
    },
    challengeBlock: {
      backgroundColor: challengeBackground,
      borderRadius: 18,
      padding: 16,
      borderWidth: 1,
      borderColor: withAlpha(colors.border, 0.4),
      gap: 10,
      position: 'relative',
      overflow: 'hidden',
      zIndex: 1,
    },
    challengeGlow: {
      position: 'absolute',
      width: 150,
      height: 150,
      borderRadius: 75,
      top: -50,
      right: -30,
    },
    challengeLabelRow: { 
      flexDirection: 'row', 
      justifyContent: 'space-between', 
      alignItems: 'center',
    },
    labelWithIcon: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    challengeLabel: { 
      color: colors.accent, 
      fontWeight: '800', 
      fontSize: 11, 
      letterSpacing: 0.8,
      textTransform: 'uppercase',
    },
    sectorBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      alignSelf: 'flex-start',
      gap: 6,
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: 999,
      borderWidth: 1,
    },
    sectorText: {
      fontSize: 11,
      fontWeight: '700',
    },
    challengeTitle: { 
      color: colors.textPrimary, 
      fontSize: 18, 
      fontWeight: '900',
      letterSpacing: -0.2,
    },
    challengeStory: { 
      color: colors.textSecondary, 
      fontSize: 13, 
      lineHeight: 18,
      fontStyle: 'italic',
    },
    challengeDescription: { 
      color: colors.textSecondary, 
      fontSize: 13.5, 
      lineHeight: 19,
    },
    typePill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: 999,
      borderWidth: 1,
    },
    typePillText: { 
      fontWeight: '700', 
      fontSize: 11,
      letterSpacing: 0.3,
    },
    rewardRow: { 
      flexDirection: 'row', 
      gap: 8, 
      flexWrap: 'wrap',
      marginTop: 4,
    },
    rewardPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 12,
      paddingVertical: 7,
      borderRadius: 999,
      borderWidth: 1,
    },
    rewardText: { 
      fontWeight: '800', 
      fontSize: 12,
      letterSpacing: 0.2,
    },
    claimedPill: {},
    claimedText: {},
    guestNoteBox: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      padding: 12,
      borderRadius: 12,
      borderWidth: 1,
      zIndex: 1,
    },
    guestNote: { 
      flex: 1,
      color: colors.warning, 
      fontSize: 12.5, 
      fontWeight: '600',
      lineHeight: 17,
    },
    actionsRow: { 
      flexDirection: 'row', 
      gap: 12,
      zIndex: 1,
    },
    secondaryButton: {
      flex: 1,
      height: 52,
      borderRadius: 14,
      borderWidth: 1,
      alignItems: 'center',
      justifyContent: 'center',
    },
    secondaryPressed: { 
      opacity: 0.85, 
      transform: [{ scale: 0.98 }],
    },
    secondaryText: { 
      color: colors.textPrimary, 
      fontWeight: '800', 
      fontSize: 14,
      letterSpacing: 0.2,
    },
    primaryButton: { 
      flex: 1.2, 
      height: 52, 
      borderRadius: 14, 
      overflow: 'hidden',
    },
    primaryBg: { 
      flex: 1, 
      flexDirection: 'row',
      alignItems: 'center', 
      justifyContent: 'center',
      gap: 8,
    },
    primaryText: { 
      color: '#FFFFFF', 
      fontWeight: '900', 
      fontSize: 14,
      letterSpacing: 0.3,
    },
    primaryPressed: { 
      opacity: 0.9,
      transform: [{ scale: 0.98 }],
    },
    disabledButton: { opacity: 0.5 },
  });
};
