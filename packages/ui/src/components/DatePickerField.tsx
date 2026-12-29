import { Ionicons } from '@expo/vector-icons';
import {
  SchoolDate,
  addDaysToSchoolDate,
  formatShortSchoolDate,
} from '@schoolchapter/domain';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useI18n } from '../i18n';
import { COLORS, FONT_SIZES, LAYOUT, SPACING } from '../tokens';

/**
 * Accessible cross-platform date picker with quick chips (Today / Tomorrow / +2 / +3)
 * and Prev/Next day steppers, displaying localized short dates ("15 Jul" / "15 జూలై").
 */
export function DatePickerField({
  label,
  value,
  baseDate,
  onChange,
}: {
  label: string;
  value: SchoolDate;
  baseDate: SchoolDate;
  onChange: (next: SchoolDate) => void;
}) {
  const { language, t, font } = useI18n();

  const quickDates: Array<{ date: SchoolDate; label: string }> = [
    { date: baseDate, label: t.common.today },
    { date: addDaysToSchoolDate(baseDate, 1), label: t.common.tomorrow },
    {
      date: addDaysToSchoolDate(baseDate, 2),
      label: formatShortSchoolDate(addDaysToSchoolDate(baseDate, 2), language),
    },
    {
      date: addDaysToSchoolDate(baseDate, 3),
      label: formatShortSchoolDate(addDaysToSchoolDate(baseDate, 3), language),
    },
  ];

  return (
    <View style={styles.wrap}>
      <Text style={[styles.label, { fontFamily: font('semibold') }]}>{label}</Text>
      <View style={styles.stepper}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t.common.previousDay}
          onPress={() => onChange(addDaysToSchoolDate(value, -1))}
          style={styles.stepBtn}
        >
          <Ionicons name="chevron-back" size={20} color={COLORS.ink} />
        </Pressable>
        <View style={styles.valueWrap}>
          <Ionicons name="calendar-outline" size={18} color={COLORS.orange} />
          <Text style={[styles.valueText, { fontFamily: font('semibold') }]}>
            {formatShortSchoolDate(value, language)}
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t.common.nextDay}
          onPress={() => onChange(addDaysToSchoolDate(value, 1))}
          style={styles.stepBtn}
        >
          <Ionicons name="chevron-forward" size={20} color={COLORS.ink} />
        </Pressable>
      </View>

      <View style={styles.chipRow}>
        {quickDates.map((item) => {
          const active = item.date === value;
          return (
            <Pressable
              key={item.date}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              onPress={() => onChange(item.date)}
              style={[styles.chip, active && styles.chipActive]}
            >
              <Text
                style={[
                  styles.chipText,
                  {
                    fontFamily: font(active ? 'semibold' : 'medium'),
                    color: active ? COLORS.orangeAction : COLORS.muted,
                  },
                ]}
              >
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/**
 * Inline save-failure banner with a clear message and one-tap Try again button.
 */
export function SaveErrorBanner({
  message,
  onRetry,
  onDismiss,
}: {
  message: string;
  onRetry?: () => void;
  onDismiss?: () => void;
}) {
  const { t, font } = useI18n();
  return (
    <View style={styles.errorBox} accessibilityRole="alert">
      <View style={styles.errorHeader}>
        <Ionicons name="alert-circle" size={20} color={COLORS.status.absent.text} />
        <Text style={[styles.errorTitle, { fontFamily: font('semibold') }]}>
          {t.common.saveFailedTitle}
        </Text>
      </View>
      <Text style={[styles.errorBody, { fontFamily: font('regular') }]}>{message}</Text>
      <View style={styles.errorActions}>
        {onRetry ? (
          <Pressable accessibilityRole="button" onPress={onRetry} style={styles.retryBtn}>
            <Text style={[styles.retryText, { fontFamily: font('semibold') }]}>
              {t.common.retry}
            </Text>
          </Pressable>
        ) : null}
        {onDismiss ? (
          <Pressable accessibilityRole="button" onPress={onDismiss} style={styles.dismissBtn}>
            <Text style={[styles.dismissText, { fontFamily: font('medium') }]}>
              {t.common.close}
            </Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

/**
 * Horizontal segmented strip for sub-sections inside a secondary page
 * so the role's primary BottomTabBar never swaps!
 */
export function SegmentedTabs<K extends string>({
  items,
  activeKey,
  onSelect,
}: {
  items: Array<{ key: K; label: string }>;
  activeKey: K;
  onSelect: (key: K) => void;
}) {
  const { font } = useI18n();
  return (
    <View style={styles.segRow}>
      {items.map((item) => {
        const active = item.key === activeKey;
        return (
          <Pressable
            key={item.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            onPress={() => onSelect(item.key)}
            style={[styles.segBtn, active && styles.segBtnActive]}
          >
            <Text
              numberOfLines={1}
              style={[
                styles.segLabel,
                {
                  fontFamily: font(active ? 'semibold' : 'medium'),
                  color: active ? COLORS.orangeAction : COLORS.muted,
                },
              ]}
            >
              {item.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: SPACING.xs },
  label: { fontSize: FONT_SIZES.label, color: COLORS.muted },
  stepper: {
    minHeight: LAYOUT.minTouchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: COLORS.line,
    borderRadius: LAYOUT.cardRadius,
    backgroundColor: COLORS.white,
    paddingHorizontal: SPACING.xs,
  },
  stepBtn: {
    width: LAYOUT.minTouchTarget,
    height: LAYOUT.minTouchTarget,
    alignItems: 'center',
    justifyContent: 'center',
  },
  valueWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
  },
  valueText: { fontSize: FONT_SIZES.body, color: COLORS.ink },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.xs },
  chip: {
    minHeight: 38,
    paddingHorizontal: SPACING.sm,
    borderRadius: LAYOUT.cardRadius,
    borderWidth: 1,
    borderColor: COLORS.line,
    backgroundColor: COLORS.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipActive: {
    backgroundColor: COLORS.orangeSoft,
    borderColor: COLORS.orange,
  },
  chipText: { fontSize: FONT_SIZES.label },
  errorBox: {
    padding: SPACING.md,
    borderRadius: LAYOUT.cardRadius,
    backgroundColor: COLORS.status.absent.bg,
    gap: SPACING.xs,
  },
  errorHeader: { flexDirection: 'row', alignItems: 'center', gap: SPACING.xs },
  errorTitle: { fontSize: FONT_SIZES.body, color: COLORS.status.absent.text },
  errorBody: { fontSize: FONT_SIZES.label, lineHeight: 20, color: COLORS.ink },
  errorActions: { flexDirection: 'row', gap: SPACING.sm, paddingTop: SPACING.tiny },
  retryBtn: {
    minHeight: LAYOUT.minTouchTarget,
    paddingHorizontal: SPACING.md,
    borderRadius: LAYOUT.cardRadius,
    backgroundColor: COLORS.orangeAction,
    alignItems: 'center',
    justifyContent: 'center',
  },
  retryText: { fontSize: FONT_SIZES.label, color: COLORS.white },
  dismissBtn: {
    minHeight: LAYOUT.minTouchTarget,
    paddingHorizontal: SPACING.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dismissText: { fontSize: FONT_SIZES.label, color: COLORS.muted },
  segRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.xs,
  },
  segBtn: {
    minHeight: LAYOUT.minTouchTarget,
    paddingHorizontal: SPACING.sm,
    borderRadius: LAYOUT.cardRadius,
    backgroundColor: COLORS.status.unmarked.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segBtnActive: {
    backgroundColor: COLORS.orangeSoft,
  },
  segLabel: { fontSize: FONT_SIZES.label },
});
