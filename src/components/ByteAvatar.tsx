import { FontAwesome } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, Image, StyleSheet, Text, View } from 'react-native';

import { getBorderVisual } from '../config/borderVisuals';
import { getSkinAsset } from '../config/skinAssets';
import { useCosmetics } from '../contexts/CosmeticsContext';
import { Cosmetic } from '../types/models';
import { useTheme } from '../theme/useTheme';
import { withAlpha } from '../theme/utils';

const BYTE_IMAGE = require('../../assets/byte/byte.png');

type Mood = 'idle' | 'thinking' | 'success' | 'alert';

type MoodMeta = {
  glowColor: string;
  glowOpacity: number;
  glowSpread: number;
  tint?: string;
  badgeSymbol?: string;
  badgeIcon?: keyof typeof FontAwesome.glyphMap;
  badgeBg?: string;
  badgeBorder?: string;
  badgeColor?: string;
};

const SIZE_MAP: Record<'sm' | 'md' | 'lg', number> = {
  sm: 42,
  md: 58,
  lg: 98,
};

const MOOD_META: Record<Mood, MoodMeta> = {
  idle: {
    glowColor: '#8B5CF6',
    glowOpacity: 0.38,
    glowSpread: 28,
  },
  thinking: {
    glowColor: '#22D3EE',
    glowOpacity: 0.45,
    glowSpread: 32,
    tint: 'rgba(59,130,246,0.15)',
    badgeSymbol: '?',
    badgeBg: 'rgba(15,23,42,0.9)',
    badgeBorder: 'rgba(59,130,246,0.6)',
    badgeColor: '#E0F2FE',
  },
  success: {
    glowColor: '#34D399',
    glowOpacity: 0.6,
    glowSpread: 36,
    tint: 'rgba(16,185,129,0.18)',
    badgeSymbol: '✓',
    badgeBg: 'rgba(16,185,129,0.9)',
    badgeBorder: 'rgba(16,185,129,0.5)',
    badgeColor: '#ECFDF5',
  },
  alert: {
    glowColor: '#F97316',
    glowOpacity: 0.55,
    glowSpread: 34,
    tint: 'rgba(249,115,22,0.24)',
    badgeIcon: 'exclamation',
    badgeBg: '#F97316',
    badgeBorder: 'rgba(251,146,60,0.6)',
    badgeColor: '#FFFFFF',
  },
};

type Props = {
  mood: Mood;
  size: keyof typeof SIZE_MAP;
  floating?: boolean;
  showBadge?: boolean;
  skinId?: string | null;
  skin?: Cosmetic | null;
  showBorder?: boolean;
};

export default function ByteAvatar({
  mood,
  size,
  floating = false,
  showBadge = true,
  skin,
  skinId,
  showBorder = true,
}: Props) {
  const { equipped, getCosmeticById } = useCosmetics();
  const { colors, theme } = useTheme();
  const equippedBorderCosmetic = useMemo(
    () => (equipped?.borderId ? getCosmeticById(equipped.borderId) : undefined),
    [equipped?.borderId, getCosmeticById],
  );
  const borderVisual = useMemo(
    () => (showBorder ? getBorderVisual(equipped?.borderId ?? null, equippedBorderCosmetic?.metadata) : undefined),
    [equipped?.borderId, equippedBorderCosmetic?.metadata, showBorder],
  );
  const shouldRenderBorder = Boolean(showBorder && borderVisual);
  const moodMeta = useMemo(() => {
    const accent = colors.accent;
    const accentSecondary = colors.accentSecondary;

    return {
      ...MOOD_META,
      idle: {
        ...MOOD_META.idle,
        glowColor: accent,
      },
      thinking: {
        ...MOOD_META.thinking,
        glowColor: accentSecondary,
        badgeBorder: withAlpha(accentSecondary, theme === 'dark' ? 0.65 : 0.5),
        badgeBg: withAlpha(accentSecondary, theme === 'dark' ? 0.7 : 0.55),
      },
    };
  }, [colors.accent, colors.accentSecondary, theme]);
  const config = moodMeta[mood];
  const floatAnim = useRef(new Animated.Value(0)).current;
  const borderPulse = useRef(new Animated.Value(0)).current;
  const borderAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!floating) {
      floatAnim.setValue(0);
      return;
    }

    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(floatAnim, {
          toValue: 1,
          duration: 2600,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(floatAnim, {
          toValue: 0,
          duration: 2600,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ]),
    );

    loop.start();
    return () => loop.stop();
  }, [floating, floatAnim]);

  useEffect(() => {
    if (!borderVisual?.pulse) {
      borderPulse.stopAnimation?.();
      borderPulse.setValue(0);
      return;
    }

    borderPulse.setValue(0);
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(borderPulse, {
          toValue: 1,
          duration: borderVisual.pulse.duration ?? 2400,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(borderPulse, {
          toValue: 0,
          duration: 500,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ]),
    );

    loop.start();
    return () => loop.stop();
  }, [borderPulse, borderVisual?.pulse]);

  useEffect(() => {
    if (!borderVisual?.animation) {
      borderAnim.stopAnimation?.();
      borderAnim.setValue(0);
      return;
    }

    borderAnim.setValue(0);
    const loop = Animated.loop(
      Animated.timing(borderAnim, {
        toValue: 1,
        duration: borderVisual.animation.duration ?? 3600,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [borderAnim, borderVisual?.animation]);

  const translateY = floatAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, -6],
  });

  const glowSize = SIZE_MAP[size] + config.glowSpread;
  const containerStyle = [
    styles.container,
    {
      width: glowSize,
      height: glowSize,
    },
  ];

  const contentSize = SIZE_MAP[size];
  const ringPadding = shouldRenderBorder
    ? borderVisual?.accent === 'meteor' || borderVisual?.accent === 'solar'
      ? 10
      : 18
    : 0;
  const ringSize = contentSize + ringPadding;
  const pulseScale = borderVisual?.pulse
    ? borderPulse.interpolate({
        inputRange: [0, 1],
        outputRange: [borderVisual.pulse.scaleFrom ?? 1, borderVisual.pulse.scaleTo ?? 1.2],
      })
    : undefined;
  const pulseOpacity = borderVisual?.pulse
    ? borderPulse.interpolate({
        inputRange: [0, 1],
        outputRange: [borderVisual.pulse.opacityFrom ?? 0.18, borderVisual.pulse.opacityTo ?? 0.05],
      })
    : undefined;
  const borderAnimStyle = useMemo(() => {
    if (!borderVisual?.animation) return undefined;
    const amplitude = borderVisual.animation.amplitude ?? 0.1;
    if (borderVisual.animation.type === 'spin') {
      return {
        transform: [
          {
            rotate: borderAnim.interpolate({
              inputRange: [0, 1],
              outputRange: ['0deg', '360deg'],
            }),
          },
        ],
      };
    }
    if (borderVisual.animation.type === 'tilt') {
      return {
        transform: [
          {
            rotate: borderAnim.interpolate({
              inputRange: [0, 0.5, 1],
              outputRange: [`-${borderVisual.animation.amplitude ?? 4}deg`, `${borderVisual.animation.amplitude ?? 4}deg`, `-${borderVisual.animation.amplitude ?? 4}deg`],
            }),
          },
        ],
      };
    }
    if (borderVisual.animation.type === 'ripple') {
      return {
        transform: [
          {
            scale: borderAnim.interpolate({
              inputRange: [0, 0.5, 1],
              outputRange: [1, 1 + amplitude, 1],
            }),
          },
        ],
        opacity: borderAnim.interpolate({
          inputRange: [0, 0.5, 1],
          outputRange: [0.9, 1, 0.9],
        }),
      };
    }
    return {
      transform: [
        {
          scale: borderAnim.interpolate({
            inputRange: [0, 0.5, 1],
            outputRange: [1, 1 + amplitude, 1],
          }),
        },
      ],
    };
  }, [borderAnim, borderVisual?.animation]);
  const effectiveSkinId = skin?.id ?? skinId ?? equipped?.mascotSkinId ?? undefined;
  const resolvedSkin = useMemo(() => {
    if (skin) return skin;
    if (effectiveSkinId) return getCosmeticById(effectiveSkinId);
    return undefined;
  }, [skin, effectiveSkinId, getCosmeticById]);
  const skinAsset = useMemo(
    () => getSkinAsset(resolvedSkin?.id ?? effectiveSkinId ?? null),
    [resolvedSkin?.id, effectiveSkinId],
  );
  const skinEmojiSize = Math.round(contentSize * 0.55);
  const starSpecs = useMemo(
    () => [
      { top: contentSize * 0.18, left: contentSize * 0.2, size: Math.max(2, contentSize * 0.06), opacity: 0.38 },
      { top: contentSize * 0.46, left: contentSize * 0.7, size: Math.max(2, contentSize * 0.05), opacity: 0.32 },
      { top: contentSize * 0.68, left: contentSize * 0.32, size: Math.max(2, contentSize * 0.07), opacity: 0.45 },
      { top: contentSize * 0.28, left: contentSize * 0.54, size: Math.max(2, contentSize * 0.05), opacity: 0.3 },
    ],
    [contentSize],
  );

  return (
    <Animated.View
      style={containerStyle}
      pointerEvents="none"
    >
      <Animated.View
        style={[
          styles.glow,
          {
            width: glowSize,
            height: glowSize,
            borderRadius: glowSize / 2,
            backgroundColor: config.glowColor,
            opacity: config.glowOpacity,
          },
        ]}
        pointerEvents="none"
      />
      {shouldRenderBorder ? (
        <>
          <View
            pointerEvents="none"
            style={[
              styles.borderGlow,
              {
                width: glowSize,
                height: glowSize,
                borderRadius: glowSize / 2,
                backgroundColor: withAlpha(borderVisual.glowColor, borderVisual.glowOpacity ?? 0.24),
              },
            ]}
          />
          {pulseScale ? (
            <Animated.View
              pointerEvents="none"
              style={[
                styles.borderPulse,
                {
                  width: ringSize + 12,
                  height: ringSize + 12,
                  borderRadius: (ringSize + 12) / 2,
                  backgroundColor: withAlpha(
                    borderVisual.pulse?.color ?? borderVisual.glowColor,
                    borderVisual.pulse?.opacityFrom ?? 0.18,
                  ),
                  opacity: pulseOpacity ?? (borderVisual.glowOpacity ?? 0.22),
                  transform: [{ scale: pulseScale }],
                },
              ]}
            />
          ) : null}
          <Animated.View
            pointerEvents="none"
            style={[
              styles.borderRing,
              { width: ringSize, height: ringSize, borderRadius: ringSize / 2 },
              borderAnimStyle,
            ]}
          >
            {borderVisual.accent !== 'meteor' ? (
              <>
                <LinearGradient
                  colors={borderVisual.gradient}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={[StyleSheet.absoluteFillObject, { borderRadius: ringSize / 2 }]}
                />
                <View
                  style={[
                    styles.borderInner,
                    {
                      borderColor: withAlpha(borderVisual.accentColor ?? borderVisual.glowColor, 0.7),
                      borderStyle: borderVisual.ringStyle === 'dashed' ? 'dashed' : 'solid',
                      borderWidth: 1.5,
                      margin: 3,
                    },
                  ]}
                />
              </>
            ) : null}

            {borderVisual.accent === 'grid' ? (
              <>
                <View
                  style={[
                    styles.accentLine,
                    {
                      height: ringSize - 14,
                      left: ringSize * 0.3,
                      backgroundColor: withAlpha(borderVisual.accentColor ?? borderVisual.glowColor, 0.28),
                    },
                  ]}
                />
                <View
                  style={[
                    styles.accentLine,
                    {
                      height: ringSize - 14,
                      right: ringSize * 0.3,
                      backgroundColor: withAlpha(borderVisual.accentColor ?? borderVisual.glowColor, 0.28),
                    },
                  ]}
                />
                <View
                  style={[
                    styles.accentLineHorizontal,
                    {
                      width: ringSize - 14,
                      top: ringSize * 0.3,
                      backgroundColor: withAlpha(borderVisual.accentColor ?? borderVisual.glowColor, 0.28),
                    },
                  ]}
                />
                <View
                  style={[
                    styles.accentLineHorizontal,
                    {
                      width: ringSize - 14,
                      bottom: ringSize * 0.3,
                      backgroundColor: withAlpha(borderVisual.accentColor ?? borderVisual.glowColor, 0.28),
                    },
                  ]}
                />
              </>
            ) : null}

            {borderVisual.accent === 'spark' || borderVisual.accent === 'circuit' ? (
              <>
                {[{ top: 10, left: 12 }, { top: 12, right: 10 }, { bottom: 12, left: 12 }, { bottom: 12, right: 10 }].map(
                  (pos, idx) => (
                    <View
                      // eslint-disable-next-line react/no-array-index-key
                      key={`spark-${idx}`}
                      style={[
                        styles.accentDot,
                        {
                          backgroundColor: withAlpha(borderVisual.accentColor ?? borderVisual.glowColor, 0.7),
                          ...pos,
                        },
                      ]}
                    />
                  ),
                )}
              </>
            ) : null}

            {borderVisual.accent === 'flare' ? (
              <>
                <LinearGradient
                  colors={[
                    withAlpha(borderVisual.accentColor ?? borderVisual.glowColor, 0),
                    withAlpha(borderVisual.accentColor ?? borderVisual.glowColor, 0.45),
                  ]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={[
                    styles.accentBeam,
                    {
                      transform: [{ rotate: '-18deg' }],
                    },
                  ]}
                />
                <LinearGradient
                  colors={[
                    withAlpha(borderVisual.accentColor ?? borderVisual.glowColor, 0.35),
                    withAlpha(borderVisual.accentColor ?? borderVisual.glowColor, 0),
                  ]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={[
                    styles.accentBeam,
                    {
                      height: 7,
                      transform: [{ rotate: '28deg' }],
                    },
                  ]}
                />
              </>
            ) : null}

            {borderVisual.accent === 'orbit' ? (
              <View
                style={[
                  styles.accentOrbit,
                  {
                    width: ringSize - 8,
                    height: ringSize - 8,
                    borderRadius: (ringSize - 8) / 2,
                    borderColor: withAlpha(borderVisual.accentColor ?? borderVisual.glowColor, 0.6),
                  },
                ]}
              />
            ) : null}

            {(borderVisual.accent === 'meteor' || borderVisual.accent === 'solar') &&
              (() => {
                const count = borderVisual.accent === 'solar' ? 16 : 22;
                const baseRadius = (ringSize - (borderVisual.accent === 'solar' ? 6 : 10)) / 2;
                const palette =
                  borderVisual.accent === 'solar'
                    ? ['#FFB347', '#FFA94D', '#FBBF24', '#FFD166']
                    : ['#FF7A3D', '#FF9F45', '#FFB347', '#FF6B6B'];
                const dots = Array.from({ length: count }).map((_, idx) => {
                  const angle = (idx / count) * Math.PI * 2;
                  const size =
                    borderVisual.accent === 'solar'
                      ? idx % 3 === 0
                        ? 5.8
                        : 4.6
                      : idx % 4 === 0
                      ? 5.3
                      : 4.4;
                  const radiusJitter =
                    borderVisual.accent === 'solar'
                      ? ((idx % 4) - 1.5) * 1.1
                      : ((idx % 4) - 1.5) * 1.3;
                  const radius = baseRadius + radiusJitter;
                  const centerX = radius * Math.cos(angle) + ringSize / 2;
                  const centerY = radius * Math.sin(angle) + ringSize / 2;
                  const tailLength = size * (borderVisual.accent === 'solar' ? 1.15 : 1.35);
                  const angleDeg = (angle * 180) / Math.PI;
                  const opacity =
                    borderVisual.accent === 'solar'
                      ? 0.64 + (size - 4.6) * 0.11
                      : 0.68 + (size - 4.4) * 0.12;
                  const color = palette[idx % palette.length];
                  return {
                    left: centerX - size / 2,
                    top: centerY - size / 2,
                    size,
                    opacity,
                    color,
                    tailLength,
                    angleDeg,
                  };
                });
                return dots.map((pos, idx) => (
                  <View
                    // eslint-disable-next-line react/no-array-index-key
                    key={`meteor-${idx}`}
                    style={[
                      styles.accentMeteor,
                      {
                        width: pos.size,
                        height: pos.size,
                        ...pos,
                      },
                    ]}
                  >
                    <LinearGradient
                      colors={[withAlpha(pos.color, 0.82), withAlpha(pos.color, 0)]}
                      start={{ x: 0, y: 0.5 }}
                      end={{ x: 1, y: 0.5 }}
                      style={[
                        styles.meteorTail,
                        {
                          width: pos.tailLength,
                          height: pos.size * 0.36,
                          transform: [
                            { translateX: -pos.tailLength * 0.6 },
                            { rotate: `${pos.angleDeg}deg` },
                          ],
                        },
                      ]}
                    />
                    <View
                      style={[
                        styles.meteorCore,
                        {
                          width: pos.size * 0.78,
                          height: pos.size * 0.78,
                          borderRadius: (pos.size * 0.78) / 2,
                          backgroundColor: withAlpha(pos.color, 0.98),
                          opacity: pos.opacity,
                        },
                      ]}
                    />
                  </View>
                ));
              })()}
          </Animated.View>
        </>
      ) : null}

      <Animated.View
        style={[
          styles.content,
          {
            width: contentSize,
            height: contentSize,
            borderRadius: contentSize / 2,
            transform: [
              ...(floating ? [{ translateY }] : []),
            ],
          },
        ]}
      >
        <View style={styles.backgroundLayer} pointerEvents="none">
          <LinearGradient
            colors={['rgba(5,8,24,0.9)', 'rgba(6,16,41,0.85)', 'rgba(5,8,24,0.95)']}
            start={{ x: 0.15, y: 0 }}
            end={{ x: 0.85, y: 1 }}
            style={[styles.bgGradient, { borderRadius: contentSize / 2 }]}
          />
          <View style={styles.starContainer}>
            {starSpecs.map((star, idx) => (
              <View
                key={idx}
                style={[
                  styles.star,
                  {
                    top: star.top,
                    left: star.left,
                    width: star.size,
                    height: star.size,
                    borderRadius: star.size / 2,
                    opacity: star.opacity,
                  },
                ]}
              />
            ))}
          </View>
          <View style={[styles.vignette, { borderRadius: contentSize / 2 }]} />
        </View>
        {skinAsset ? (
          <Image source={skinAsset} style={[styles.image, { width: contentSize, height: contentSize, borderRadius: contentSize / 2 }]} />
        ) : resolvedSkin?.preview.kind === 'emoji' ? (
          <View
            style={[
              styles.skinEmojiContainer,
              { width: contentSize, height: contentSize, borderRadius: contentSize / 2 },
            ]}
          >
            <Text style={[styles.skinEmoji, { fontSize: skinEmojiSize }]}>{resolvedSkin.preview.value}</Text>
          </View>
        ) : resolvedSkin?.preview.kind === 'icon' ? (
          <View
            style={[
              styles.skinEmojiContainer,
              { width: contentSize, height: contentSize, borderRadius: contentSize / 2 },
            ]}
          >
            <FontAwesome name={resolvedSkin.preview.value as any} size={skinEmojiSize * 0.65} color="#e5e7eb" />
          </View>
        ) : (
          <Image source={BYTE_IMAGE} style={[styles.image, { width: contentSize, height: contentSize, borderRadius: contentSize / 2 }]} />
        )}
        {config.tint ? <View style={[styles.tint, { backgroundColor: config.tint }]} /> : null}
      </Animated.View>

      {showBadge && (config.badgeSymbol || config.badgeIcon) ? (
        <View style={[styles.badge, { backgroundColor: config.badgeBg ?? '#0F172A', borderColor: config.badgeBorder ?? 'rgba(255,255,255,0.1)' }]}>
          {config.badgeIcon ? (
            <FontAwesome name={config.badgeIcon} size={12} color={config.badgeColor ?? '#F8FAFC'} />
          ) : (
            <Text style={[styles.badgeText, { color: config.badgeColor ?? '#F8FAFC' }]}>{config.badgeSymbol}</Text>
          )}
        </View>
      ) : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },
  glow: {
    position: 'absolute',
  },
  borderGlow: {
    position: 'absolute',
    opacity: 0.9,
  },
  borderPulse: {
    position: 'absolute',
  },
  borderRing: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    backgroundColor: 'transparent',
  },
  borderInner: {
    ...StyleSheet.absoluteFillObject,
    margin: 3,
    borderWidth: 1.5,
    borderRadius: 999,
  },
  accentLine: {
    position: 'absolute',
    width: 1,
    borderRadius: 999,
  },
  accentLineHorizontal: {
    position: 'absolute',
    height: 1,
    borderRadius: 999,
  },
  accentDot: {
    position: 'absolute',
    width: 6,
    height: 6,
    borderRadius: 4,
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
  },
  accentBeam: {
    position: 'absolute',
    width: '120%',
    height: 8,
    borderRadius: 12,
    opacity: 0.55,
  },
  accentOrbit: {
    position: 'absolute',
    borderWidth: 1,
    borderStyle: 'dashed',
    opacity: 0.85,
  },
  accentMeteor: {
    position: 'absolute',
    opacity: 0.9,
  },
  content: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#050816',
    overflow: 'hidden',
  },
  backgroundLayer: {
    ...StyleSheet.absoluteFillObject,
    overflow: 'hidden',
  },
  bgGradient: {
    ...StyleSheet.absoluteFillObject,
  },
  starContainer: {
    ...StyleSheet.absoluteFillObject,
  },
  star: {
    position: 'absolute',
    backgroundColor: '#E0F2FE',
  },
  vignette: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(2,6,23,0.5)',
  },
  image: {
    resizeMode: 'cover',
  },
  skinEmojiContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#050816',
  },
  skinEmoji: {
    textAlign: 'center',
  },
  tint: {
    ...StyleSheet.absoluteFillObject,
    opacity: 0.32,
    pointerEvents: 'none',
  },
  badge: {
    position: 'absolute',
    right: 4,
    top: -1,
    minWidth: 26,
    height: 26,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
  },
  badgeText: {
    fontSize: 14,
    fontWeight: '900',
  },
});
