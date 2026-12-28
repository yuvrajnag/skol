import { Ionicons } from '@expo/vector-icons';
import { AttendanceStatus } from '@schoolchapter/domain';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useI18n } from '../i18n';
import { COLORS, FONT_SIZES, LAYOUT, SPACING } from '../tokens';

type IconName = React.ComponentProps<typeof Ionicons>['name'];

const STATUS_META: Record<
  AttendanceStatus,
  { icon: IconName; text: string; bg: string }
> = {
  present: {
    icon: 'checkmark-circle',
    text: COLORS.status.present.text,
    bg: COLORS.status.present.bg,
  },
  late: {
    icon: 'time',
    text: COLORS.status.late.text,
    bg: COLORS.status.late.bg,
  },
  absent: {
    icon: 'close-circle',
    text: COLORS.status.absent.text,
    bg: COLORS.status.absent.bg,
  },
  approved_leave: {
    icon: 'calendar',
    text: COLORS.status.leave.text,
    bg: COLORS.status.leave.bg,
  },
  unmarked: {
    icon: 'ellipse-outline',
    text: COLORS.status.unmarked.text,
    bg: COLORS.status.unmarked.bg,
  },
};

export function getStatusIcon(status: AttendanceStatus): IconName {
  return STATUS_META[status].icon;
}

export function getStatusColors(status: AttendanceStatus) {
  return {
    text: STATUS_META[status].text,
    bg: STATUS_META[status].bg,
  };
}

/**
 * Attendance status pill. Never uses colour alone: always displays both an icon and a word.
 */
export function StatusPill({
  status,
  size = 'normal',
}: {
  status: AttendanceStatus;
  size?: 'normal' | 'large';
}) {
  const { t, font } = useI18n();
  const meta = STATUS_META[status];
  const label = t.status[status];

  return (
    <View
      style={[
        styles.pill,
        { backgroundColor: meta.bg },
        size === 'large' && styles.pillLarge,
      ]}
    >
      <Ionicons name={meta.icon} size={size === 'large' ? 20 : 16} color={meta.text} />
      <Text
        style={[
          styles.label,
          {
            color: meta.text,
            fontFamily: font('semibold'),
            fontSize: size === 'large' ? FONT_SIZES.body : FONT_SIZES.label,
          },
        ]}
      >
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.tiny,
    paddingHorizontal: SPACING.sm,
    paddingVertical: SPACING.xs,
    borderRadius: LAYOUT.cardRadius,
    alignSelf: 'flex-start',
  },
  pillLarge: {
    gap: SPACING.xs,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
  },
  label: {
    flexShrink: 1,
  },
});
