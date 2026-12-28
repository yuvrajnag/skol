import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  Animated,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useI18n } from '../i18n';
import { COLORS, FONT_SIZES, LAYOUT, SPACING } from '../tokens';

type IconName = React.ComponentProps<typeof Ionicons>['name'];

function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((val) => {
        if (active) setReduced(val);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);
  return reduced;
}

export function PrimaryButton({
  label,
  onPress,
  icon,
  disabled = false,
  loading = false,
  testID,
}: {
  label: string;
  onPress: () => void;
  icon?: IconName;
  disabled?: boolean;
  loading?: boolean;
  testID?: string;
}) {
  const { font } = useI18n();
  const reducedMotion = useReducedMotion();
  const scale = useRef(new Animated.Value(1)).current;

  const animateTo = (toValue: number) => {
    if (reducedMotion) return;
    Animated.timing(scale, {
      toValue,
      duration: 90,
      useNativeDriver: true,
    }).start();
  };

  return (
    <Animated.View style={{ transform: [{ scale }] }}>
      <Pressable
        testID={testID}
        accessibilityRole="button"
        accessibilityState={{ disabled: disabled || loading }}
        disabled={disabled || loading}
        onPressIn={() => animateTo(0.985)}
        onPressOut={() => animateTo(1)}
        onPress={onPress}
        style={({ pressed }) => [
          styles.primary,
          (disabled || loading) && styles.primaryDisabled,
          pressed && !disabled && !loading && styles.primaryPressed,
        ]}
      >
        {loading ? (
          <ActivityIndicator color={COLORS.white} />
        ) : (
          <View style={styles.row}>
            {icon ? <Ionicons name={icon} size={20} color={COLORS.white} /> : null}
            <Text style={[styles.primaryText, { fontFamily: font('semibold') }]}>{label}</Text>
          </View>
        )}
      </Pressable>
    </Animated.View>
  );
}

export function SecondaryButton({
  label,
  onPress,
  icon,
  tone = 'neutral',
  selected = false,
  disabled = false,
  testID,
}: {
  label: string;
  onPress: () => void;
  icon?: IconName;
  tone?: 'neutral' | 'soft';
  selected?: boolean;
  disabled?: boolean;
  testID?: string;
}) {
  const { font } = useI18n();
  const isHighlighted = selected || tone === 'soft';

  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityState={{ selected, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.secondary,
        isHighlighted && styles.secondarySoft,
        pressed && !disabled && styles.secondaryPressed,
        disabled && styles.disabledOpacity,
      ]}
    >
      <View style={styles.row}>
        {icon ? (
          <Ionicons
            name={icon}
            size={20}
            color={isHighlighted ? COLORS.orangeAction : COLORS.ink}
          />
        ) : null}
        <Text
          style={[
            styles.secondaryText,
            { fontFamily: font('semibold') },
            isHighlighted && styles.secondarySoftText,
          ]}
        >
          {label}
        </Text>
      </View>
    </Pressable>
  );
}

export function QuietButton({
  label,
  onPress,
  icon,
  tone = 'muted',
  testID,
}: {
  label: string;
  onPress: () => void;
  icon?: IconName;
  tone?: 'muted' | 'accent';
  testID?: string;
}) {
  const { font } = useI18n();
  const color = tone === 'accent' ? COLORS.orangeAction : COLORS.muted;

  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.quiet, pressed && styles.quietPressed]}
    >
      <View style={styles.row}>
        {icon ? <Ionicons name={icon} size={18} color={color} /> : null}
        <Text style={[styles.quietText, { fontFamily: font('medium'), color }]}>{label}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.xs,
    flexShrink: 1,
  },
  primary: {
    minHeight: LAYOUT.mainButtonHeight,
    width: '100%',
    borderRadius: LAYOUT.cardRadius,
    backgroundColor: COLORS.orangeAction,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryPressed: {
    opacity: 0.9,
  },
  primaryDisabled: {
    opacity: 0.45,
  },
  primaryText: {
    fontSize: FONT_SIZES.body,
    color: COLORS.white,
    textAlign: 'center',
  },
  secondary: {
    minHeight: LAYOUT.minTouchTarget,
    borderRadius: LAYOUT.cardRadius,
    borderWidth: 1,
    borderColor: COLORS.line,
    backgroundColor: COLORS.white,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondarySoft: {
    backgroundColor: COLORS.orangeSoft,
    borderColor: COLORS.orange,
  },
  secondaryPressed: {
    backgroundColor: COLORS.orangeSoft,
  },
  secondaryText: {
    fontSize: FONT_SIZES.body,
    color: COLORS.ink,
    textAlign: 'center',
  },
  secondarySoftText: {
    color: COLORS.orangeAction,
  },
  quiet: {
    minHeight: LAYOUT.minTouchTarget,
    paddingHorizontal: SPACING.sm,
    paddingVertical: SPACING.xs,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quietPressed: {
    opacity: 0.65,
  },
  quietText: {
    fontSize: FONT_SIZES.body,
    textAlign: 'center',
  },
  disabledOpacity: {
    opacity: 0.45,
  },
});
