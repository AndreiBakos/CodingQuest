import React, { useEffect, useMemo, useRef } from 'react';
import { Animated, StyleSheet, View } from 'react-native';

const STAR_COUNT = 48;

type StarSpec = {
  id: number;
  x: number;
  y: number;
  size: number;
  baseOpacity: number;
  twinkleDelay: number;
};

function StarDot({ star }: { star: StarSpec }) {
  const opacity = useRef(new Animated.Value(star.baseOpacity)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, {
          toValue: Math.max(0.06, star.baseOpacity * 0.35),
          duration: 1400 + star.twinkleDelay,
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: star.baseOpacity,
          duration: 1400 + star.twinkleDelay,
          useNativeDriver: true,
        }),
      ]),
    );

    loop.start();
    return () => loop.stop();
  }, [opacity, star.baseOpacity, star.twinkleDelay]);

  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: 'absolute',
        left: star.x,
        top: star.y,
        width: star.size,
        height: star.size,
        borderRadius: star.size / 2,
        backgroundColor: '#F8FAFC',
        opacity,
      }}
    />
  );
}

export default function Starfield({ width, height }: { width: number; height: number }) {
  const stars = useMemo<StarSpec[]>(() => {
    return Array.from({ length: STAR_COUNT }).map((_, i) => {
      const size = Math.random() * 2.2 + 1;
      return {
        id: i,
        x: Math.random() * width,
        y: Math.random() * height,
        size,
        baseOpacity: Math.random() * 0.6 + 0.25,
        twinkleDelay: Math.random() * 1200,
      };
    });
  }, [width, height]);

  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFillObject, { overflow: 'hidden' }]}>
      {stars.map((star) => (
        <StarDot key={star.id} star={star} />
      ))}
    </View>
  );
}
