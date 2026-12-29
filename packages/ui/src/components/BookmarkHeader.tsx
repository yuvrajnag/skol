import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import { useI18n } from '../i18n';
import { COLORS, FONT_SIZES, LAYOUT, SPACING } from '../tokens';

/**
 * Signature SchoolChapter home-screen bookmark header.
 * Deep orange gradient (#C2410C -> #9A3412) with white text and an SVG bookmark-notched lower edge.
 * Use ONLY on home screens.
 */
export function BookmarkHeader({
  eyebrow,
  subtitle,
  heroText,
  onOpenProfile,
  rightSlot,
  children,
}: {
  eyebrow: string;
  subtitle?: string;
  heroText?: string;
  onOpenProfile?: () => void;
  rightSlot?: React.ReactNode;
  children?: React.ReactNode;
}) {
  const { font, t } = useI18n();

  return (
    <View style={styles.container}>
      {/* Background SVG gradient rectangle + bookmark notch at the lower edge */}
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <Svg width="100%" height="100%" viewBox="0 0 390 240" preserveAspectRatio="none">
          <Defs>
            <LinearGradient id="bookmarkGrad" x1="0" y1="0" x2="0.85" y2="1">
              <Stop offset="0%" stopColor={COLORS.orangeHeaderStart} />
              <Stop offset="100%" stopColor={COLORS.orangeHeaderEnd} />
            </LinearGradient>
          </Defs>
          <Path
            d="M 0 0 L 390 0 L 390 240 L 195 212 L 0 240 Z"
            fill="url(#bookmarkGrad)"
          />
        </Svg>
      </View>

      <View style={styles.inner}>
        <View style={styles.topRow}>
          <View style={styles.identity}>
            <Text style={[styles.eyebrow, { fontFamily: font('semibold') }]} numberOfLines={1}>
              {eyebrow}
            </Text>
            {subtitle ? (
              <Text style={[styles.subtitle, { fontFamily: font('regular') }]} numberOfLines={2}>
                {subtitle}
              </Text>
            ) : null}
          </View>

          {rightSlot}

          {onOpenProfile ? (
            <Pressable
              testID="profile-button"
              accessibilityRole="button"
              accessibilityLabel={t.common.profile}
              onPress={onOpenProfile}
              style={({ pressed }) => [styles.profilePill, pressed && styles.profilePillPressed]}
            >
              <Ionicons name="person-circle-outline" size={20} color={COLORS.white} />
              <Text style={[styles.profileLabel, { fontFamily: font('semibold') }]}>
                {t.common.profile}
              </Text>
            </Pressable>
          ) : null}
        </View>

        {heroText ? (
          <Text style={[styles.hero, { fontFamily: font('bold') }]}>{heroText}</Text>
        ) : null}

        {children}
      </View>
    </View>
  );
}

/**
 * Small original SVG bookmark emblem for Sign-In screens (uses #C2410C->#9A3412 + #FF6A00 accent line).
 */
export function BookmarkLogoMark({ size = 55 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 56 56">
      <Defs>
        <LinearGradient id="markGrad" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0%" stopColor={COLORS.orangeHeaderStart} />
          <Stop offset="100%" stopColor={COLORS.orangeHeaderEnd} />
        </LinearGradient>
      </Defs>
      <Path
        d="M 10 6 C 10 3.8 11.8 2 14 2 L 42 2 C 44.2 2 46 3.8 46 6 L 46 52 L 28 41.5 L 10 52 Z"
        fill="url(#markGrad)"
      />
      <Path
        d="M 19 16 L 37 16 M 19 23 L 33 23"
        stroke={COLORS.white}
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      <Path
        d="M 19 30 L 26 30"
        stroke={COLORS.orange}
        strokeWidth="2.8"
        strokeLinecap="round"
      />
    </Svg>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    position: 'relative',
    paddingBottom: SPACING.lg,
    backgroundColor: COLORS.white,
  },
  inner: {
    paddingHorizontal: LAYOUT.screenPadding,
    paddingTop: SPACING.md,
    paddingBottom: SPACING.md,
    gap: SPACING.sm,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  identity: {
    flex: 1,
    gap: 2,
  },
  eyebrow: {
    fontSize: FONT_SIZES.body,
    color: 'rgba(255, 255, 255, 0.92)',
  },
  subtitle: {
    fontSize: FONT_SIZES.label,
    color: 'rgba(255, 255, 255, 0.78)',
  },
  profilePill: {
    minHeight: LAYOUT.minTouchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.tiny,
    paddingHorizontal: SPACING.sm,
    borderRadius: LAYOUT.cardRadius,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
  },
  profilePillPressed: {
    backgroundColor: 'rgba(255, 255, 255, 0.28)',
  },
  profileLabel: {
    fontSize: FONT_SIZES.label,
    color: COLORS.white,
  },
  hero: {
    fontSize: FONT_SIZES.title,
    lineHeight: 34,
    color: COLORS.white,
  },
});
