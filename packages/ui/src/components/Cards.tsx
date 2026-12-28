import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { useI18n } from '../i18n';
import { COLORS, FONT_SIZES, LAYOUT, SPACING } from '../tokens';

type IconName = React.ComponentProps<typeof Ionicons>['name'];

export function SurfaceCard({
  tone = 'white',
  children,
}: {
  tone?: 'white' | 'soft';
  children: React.ReactNode;
}) {
  return (
    <View style={[styles.card, tone === 'soft' && styles.cardSoft]}>
      {children}
    </View>
  );
}

export function SectionHeader({
  title,
  subtitle,
  icon,
}: {
  title: string;
  subtitle?: string;
  icon?: IconName;
}) {
  const { font } = useI18n();
  return (
    <View style={styles.sectionHeader}>
      <View style={styles.sectionTitleRow}>
        {icon ? <Ionicons name={icon} size={20} color={COLORS.orange} /> : null}
        <Text style={[styles.sectionTitle, { fontFamily: font('semibold') }]}>{title}</Text>
      </View>
      {subtitle ? (
        <Text style={[styles.sectionSub, { fontFamily: font('regular') }]}>{subtitle}</Text>
      ) : null}
    </View>
  );
}

export function StatTile({
  label,
  value,
  hint,
  tone = 'neutral',
}: {
  label: string;
  value: string;
  hint?: string;
  tone?: 'neutral' | 'good' | 'warn' | 'danger' | 'accent';
}) {
  const { font } = useI18n();
  const valueColor =
    tone === 'good'
      ? COLORS.status.present.text
      : tone === 'warn'
        ? COLORS.status.late.text
        : tone === 'danger'
          ? COLORS.status.absent.text
          : tone === 'accent'
            ? COLORS.orangeAction
            : COLORS.ink;

  return (
    <View style={styles.statTile}>
      <Text style={[styles.statLabel, { fontFamily: font('medium') }]}>{label}</Text>
      <Text style={[styles.statValue, { fontFamily: font('bold'), color: valueColor }]}>
        {value}
      </Text>
      {hint ? <Text style={[styles.statHint, { fontFamily: font('regular') }]}>{hint}</Text> : null}
    </View>
  );
}

export function TagChip({
  label,
  icon,
  tone = 'neutral',
}: {
  label: string;
  icon?: IconName;
  tone?: 'neutral' | 'good' | 'warn' | 'danger' | 'info' | 'orange';
}) {
  const { font } = useI18n();
  const palette = {
    neutral: { text: COLORS.muted, bg: COLORS.status.unmarked.bg },
    good: COLORS.status.present,
    warn: COLORS.status.late,
    danger: COLORS.status.absent,
    info: COLORS.status.leave,
    orange: { text: COLORS.orangeAction, bg: COLORS.orangeSoft },
  }[tone];

  return (
    <View style={[styles.tag, { backgroundColor: palette.bg }]}>
      {icon ? <Ionicons name={icon} size={14} color={palette.text} /> : null}
      <Text style={[styles.tagText, { fontFamily: font('semibold'), color: palette.text }]}>
        {label}
      </Text>
    </View>
  );
}

export function FormField({
  label,
  value,
  onChangeText,
  placeholder,
  multiline = false,
  keyboardType = 'default',
}: {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  multiline?: boolean;
  keyboardType?: 'default' | 'numeric';
}) {
  const { font } = useI18n();
  return (
    <View style={styles.fieldWrap}>
      <Text style={[styles.fieldLabel, { fontFamily: font('semibold') }]}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={COLORS.muted}
        multiline={multiline}
        keyboardType={keyboardType}
        style={[
          styles.input,
          multiline && styles.inputMulti,
          { fontFamily: font('regular') },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: LAYOUT.screenPadding,
    borderRadius: LAYOUT.cardRadius,
    borderWidth: 1,
    borderColor: COLORS.line,
    backgroundColor: COLORS.white,
    gap: LAYOUT.insideGap,
  },
  cardSoft: {
    backgroundColor: COLORS.orangeSoft,
    borderColor: COLORS.orangeSoft,
  },
  sectionHeader: {
    gap: SPACING.tiny,
  },
  sectionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
  },
  sectionTitle: {
    fontSize: FONT_SIZES.heading,
    color: COLORS.ink,
    flex: 1,
  },
  sectionSub: {
    fontSize: FONT_SIZES.label,
    color: COLORS.muted,
  },
  statTile: {
    flex: 1,
    minWidth: '45%',
    padding: SPACING.md,
    borderRadius: LAYOUT.cardRadius,
    borderWidth: 1,
    borderColor: COLORS.line,
    backgroundColor: COLORS.white,
    gap: SPACING.tiny,
  },
  statLabel: {
    fontSize: FONT_SIZES.label,
    color: COLORS.muted,
  },
  statValue: {
    fontSize: FONT_SIZES.title,
  },
  statHint: {
    fontSize: FONT_SIZES.label,
    color: COLORS.muted,
  },
  tag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.tiny,
    paddingHorizontal: SPACING.sm,
    paddingVertical: SPACING.tiny,
    borderRadius: LAYOUT.cardRadius,
    alignSelf: 'flex-start',
  },
  tagText: {
    fontSize: FONT_SIZES.label,
  },
  fieldWrap: {
    gap: SPACING.xs,
  },
  fieldLabel: {
    fontSize: FONT_SIZES.label,
    color: COLORS.muted,
  },
  input: {
    minHeight: LAYOUT.minTouchTarget,
    borderWidth: 1,
    borderColor: COLORS.line,
    borderRadius: LAYOUT.cardRadius,
    paddingHorizontal: SPACING.sm,
    paddingVertical: SPACING.xs,
    fontSize: FONT_SIZES.body,
    color: COLORS.ink,
    backgroundColor: COLORS.white,
  },
  inputMulti: {
    minHeight: 88,
    textAlignVertical: 'top',
  },
});
