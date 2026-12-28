import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useRef } from 'react';
import { AccessibilityInfo, Animated, StyleSheet } from 'react-native';
import { COLORS } from '../tokens';

/**
 * Small, soft confirmation tick displayed after an action completes.
 * Respects the phone's reduced motion setting.
 */
export function SentTick() {
  const scale = useRef(new Animated.Value(0.85)).current;
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((reduced) => {
        if (!active) return;
        if (reduced) {
          scale.setValue(1);
          opacity.setValue(1);
          return;
        }
        Animated.parallel([
          Animated.timing(opacity, { toValue: 1, duration: 180, useNativeDriver: true }),
          Animated.spring(scale, {
            toValue: 1,
            friction: 7,
            tension: 120,
            useNativeDriver: true,
          }),
        ]).start();
      })
      .catch(() => {
        scale.setValue(1);
        opacity.setValue(1);
      });
    return () => {
      active = false;
    };
  }, [opacity, scale]);

  return (
    <Animated.View style={[styles.circle, { opacity, transform: [{ scale }] }]}>
      <Ionicons name="checkmark" size={32} color={COLORS.status.present.text} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  circle: {
    width: 55,
    height: 55,
    borderRadius: 55,
    backgroundColor: COLORS.status.present.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
