import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useI18n } from '../i18n';
import { COLORS, FONT_SIZES, LAYOUT, SHADOWS, SPACING } from '../tokens';

type IconName = React.ComponentProps<typeof Ionicons>['name'];

/**
 * Clean surface container:
 * - 'white' (plain): calm divider-separated surface without heavy surrounding box borders
 * - 'soft': warm #FFF3EA tinted area
 * - 'raised': elevated white card with soft shadow, reserved ONLY for the thing to act on
 */
export function SurfaceCard({
  tone = 'white',
  children,
}: {
  tone?: 'white' | 'soft' | 'raised';
  children: React.ReactNode;
}) {
  return (
    <View
      style={[
        styles.card,
        tone === 'soft' && styles.cardSoft,
        tone === 'raised' && styles.cardRaised,
      ]}
    >
      {children}
    </View>
  );
}

/**
 * Elevated action card with soft shadow — use ONLY for the single item needing action on a screen.
 */
export function ActionCard({ children }: { children: React.ReactNode }) {
  return <View style={[styles.card, styles.cardRaised]}>{children}</View>;
}

/**
 * Plain hairline-divided list row (no surrounding box border).
 */
export function DividerRow({
  icon,
  title,
  subtitle,
  rightText,
  onPress,
  isLast = false,
}: {
  icon?: IconName;
  title: string;
  subtitle?: string;
  rightText?: string;
  onPress?: () => void;
  isLast?: boolean;
}) {
  const { font } = useI18n();
  const content = (
    <View style={[styles.divRow, !isLast && styles.divRowBorder]}>
      {icon ? (
        <View style={styles.divIcon}>
          <Ionicons name={icon} size={20} color={COLORS.orange} />
        </View>
      ) : null}
      <View style={styles.divText}>
        <Text style={[styles.divTitle, { fontFamily: font('semibold') }]}>{title}</Text>
        {subtitle ? (
          <Text style={[styles.divSub, { fontFamily: font('regular') }]}>{subtitle}</Text>
        ) : null}
      </View>
      {rightText ? (
        <Text style={[styles.divRight, { fontFamily: font('bold') }]}>{rightText}</Text>
      ) : null}
      {onPress ? <Ionicons name="chevron-forward" size={18} color={COLORS.muted} /> : null}
    </View>
  );

  if (!onPress) return content;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [pressed && styles.divPressed]}
    >
      {content}
    </Pressable>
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
        <Text style={[styles.sectionTitle, { fontFamily: font('bold') }]}>{title}</Text>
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
  secureTextEntry = false,
  autoCapitalize = 'sentences',
}: {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  multiline?: boolean;
  keyboardType?: 'default' | 'numeric' | 'phone-pad';
  secureTextEntry?: boolean;
  autoCapitalize?: 'none' | 'sentences' | 'words' | 'characters';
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
        secureTextEntry={secureTextEntry}
        autoCapitalize={autoCapitalize}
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
    paddingVertical: SPACING.md,
    paddingHorizontal: SPACING.md,
    borderRadius: LAYOUT.cardRadius,
    backgroundColor: COLORS.white,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.line,
    gap: LAYOUT.insideGap,
  },
  cardSoft: {
    backgroundColor: COLORS.orangeSoft,
    borderBottomWidth: 0,
  },
  cardRaised: {
    backgroundColor: COLORS.white,
    borderBottomWidth: 0,
    ...SHADOWS.raised,
  },
  divRow: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    paddingVertical: SPACING.sm,
  },
  divRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: COLORS.line,
  },
  divPressed: {
    backgroundColor: COLORS.orangeSoft,
    borderRadius: LAYOUT.cardRadius,
  },
  divIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: COLORS.orangeSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  divText: {
    flex: 1,
    gap: 2,
  },
  divTitle: {
    fontSize: FONT_SIZES.body,
    color: COLORS.ink,
  },
  divSub: {
    fontSize: FONT_SIZES.label,
    color: COLORS.muted,
  },
  divRight: {
    fontSize: FONT_SIZES.body,
    color: COLORS.orangeAction,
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
    backgroundColor: COLORS.orangeSoft,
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
