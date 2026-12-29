import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { useI18n } from '../i18n';
import { COLORS, FONT_SIZES, SPACING } from '../tokens';

/**
 * Clean circular SVG attendance ring used in Principal & Owner hero.
 */
export function AttendanceRing({
  ratePercent,
  size = 96,
  strokeWidth = 9,
  onDark = true,
  label,
}: {
  ratePercent: number | null;
  size?: number;
  strokeWidth?: number;
  onDark?: boolean;
  label: string;
}) {
  const { font } = useI18n();
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = ratePercent === null ? 0 : Math.max(0, Math.min(100, ratePercent));
  const strokeDashoffset = circumference * (1 - clamped / 100);

  return (
    <View style={[styles.ringWrap, { width: size, height: size }]}>
      <Svg width={size} height={size}>
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={onDark ? 'rgba(255,255,255,0.22)' : COLORS.line}
          strokeWidth={strokeWidth}
          fill="none"
        />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={onDark ? COLORS.white : COLORS.orange}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={`${circumference} ${circumference}`}
          strokeDashoffset={strokeDashoffset}
          rotation="-90"
          origin={`${size / 2}, ${size / 2}`}
          fill="none"
        />
      </Svg>
      <View style={styles.ringCenter} pointerEvents="none">
        <Text
          style={[
            styles.ringLabel,
            {
              fontFamily: font('bold'),
              color: onDark ? COLORS.white : COLORS.ink,
            },
          ]}
        >
          {label}
        </Text>
      </View>
    </View>
  );
}

/**
 * Minimal horizontal attendance bar for each class or branch (no box border).
 */
export function ProgressBarLine({
  percent,
  fillColor = COLORS.orange,
}: {
  percent: number | null;
  fillColor?: string;
}) {
  const widthPct = percent === null ? 0 : Math.max(4, Math.min(100, percent));
  return (
    <View style={styles.barTrack}>
      {percent !== null ? (
        <View style={[styles.barFill, { width: `${widthPct}%`, backgroundColor: fillColor }]} />
      ) : null}
    </View>
  );
}

/**
 * Money collected vs money due visual bar for Principal & Owner overview.
 */
export function MoneyComparisonBar({
  collected,
  outstanding,
  collectedLabel,
  dueLabel,
  collectedValue,
  dueValue,
}: {
  collected: number;
  outstanding: number;
  collectedLabel: string;
  dueLabel: string;
  collectedValue: string;
  dueValue: string;
}) {
  const { font } = useI18n();
  const total = Math.max(1, collected + outstanding);
  const collectedPct = Math.round((collected / total) * 100);

  return (
    <View style={styles.moneyWrap}>
      <View style={styles.moneyRow}>
        <View style={styles.moneyCol}>
          <Text style={[styles.moneyLabel, { fontFamily: font('medium') }]}>{collectedLabel}</Text>
          <Text
            style={[
              styles.moneyVal,
              { fontFamily: font('bold'), color: COLORS.status.present.text },
            ]}
          >
            {collectedValue}
          </Text>
        </View>
        <View style={[styles.moneyCol, styles.moneyRight]}>
          <Text style={[styles.moneyLabel, { fontFamily: font('medium') }]}>{dueLabel}</Text>
          <Text
            style={[
              styles.moneyVal,
              { fontFamily: font('bold'), color: COLORS.orangeAction },
            ]}
          >
            {dueValue}
          </Text>
        </View>
      </View>

      <View style={styles.moneyTrack}>
        <View
          style={[
            styles.moneyCollectedBar,
            { width: `${Math.max(0, Math.min(100, collectedPct))}%` },
          ]}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  ringWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  ringCenter: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringLabel: {
    fontSize: FONT_SIZES.body,
  },
  barTrack: {
    height: 8,
    width: '100%',
    borderRadius: 8,
    backgroundColor: COLORS.orangeSoft,
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: 8,
  },
  moneyWrap: {
    gap: SPACING.xs,
  },
  moneyRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  moneyCol: {
    flex: 1,
    gap: 2,
  },
  moneyRight: {
    alignItems: 'flex-end',
  },
  moneyLabel: {
    fontSize: FONT_SIZES.label,
    color: COLORS.muted,
  },
  moneyVal: {
    fontSize: FONT_SIZES.heading,
  },
  moneyTrack: {
    height: 10,
    width: '100%',
    borderRadius: 10,
    backgroundColor: COLORS.orangeSoft,
    overflow: 'hidden',
  },
  moneyCollectedBar: {
    height: '100%',
    borderRadius: 10,
    backgroundColor: COLORS.status.present.text,
  },
});
