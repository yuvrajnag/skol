import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useI18n } from '../i18n';
import { COLORS, FONT_SIZES, LAYOUT, SPACING } from '../tokens';
import { SecondaryButton } from './Buttons';
import { EmptyIllustration, EmptyIllustrationKind } from './EmptyIllustration';

export function LoadingState({ label }: { label?: string }) {
  const { font, t } = useI18n();
  return (
    <View style={styles.centerBox}>
      <ActivityIndicator size="large" color={COLORS.orangeAction} />
      <Text style={[styles.mutedText, { fontFamily: font('regular') }]}>
        {label ?? t.common.loading}
      </Text>
    </View>
  );
}

export function EmptyState({
  message,
  kind = 'book',
}: {
  message: string;
  kind?: EmptyIllustrationKind;
}) {
  const { font } = useI18n();
  return (
    <View style={styles.emptyWrap}>
      <EmptyIllustration kind={kind} />
      <Text style={[styles.emptyText, { fontFamily: font('regular') }]}>{message}</Text>
    </View>
  );
}

export function AccessDeniedState({ message }: { message?: string }) {
  const { font, t } = useI18n();
  return (
    <View style={[styles.card, { backgroundColor: COLORS.status.absent.bg }]}>
      <Ionicons name="lock-closed" size={26} color={COLORS.status.absent.text} />
      <Text
        style={[
          styles.heading,
          { fontFamily: font('semibold'), color: COLORS.status.absent.text },
        ]}
      >
        {t.common.accessDeniedTitle}
      </Text>
      <Text style={[styles.bodyText, { fontFamily: font('regular') }]}>
        {message ?? t.common.accessDeniedBody}
      </Text>
    </View>
  );
}

export function ErrorState({
  title,
  message,
  onRetry,
}: {
  title?: string;
  message?: string;
  onRetry?: () => void;
}) {
  const { font, t } = useI18n();
  return (
    <View style={[styles.card, { backgroundColor: COLORS.orangeSoft }]}>
      <Ionicons name="cloud-offline-outline" size={26} color={COLORS.orangeAction} />
      <Text style={[styles.heading, { fontFamily: font('semibold'), color: COLORS.ink }]}>
        {title ?? t.common.serverUnreachableTitle}
      </Text>
      <Text style={[styles.bodyText, { fontFamily: font('regular') }]}>
        {message ?? t.common.serverUnreachableBody}
      </Text>
      {onRetry ? <SecondaryButton label={t.common.retry} onPress={onRetry} /> : null}
    </View>
  );
}

export function NotSentBanner({ onRetry }: { onRetry?: () => void }) {
  const { font, t } = useI18n();
  return (
    <View style={styles.banner}>
      <View style={styles.bannerRow}>
        <Ionicons name="time" size={20} color={COLORS.status.late.text} />
        <View style={styles.bannerTextWrap}>
          <Text
            style={[
              styles.bannerTitle,
              { fontFamily: font('semibold'), color: COLORS.status.late.text },
            ]}
          >
            {t.common.notSentYet}
          </Text>
          <Text style={[styles.bannerBody, { fontFamily: font('regular') }]}>
            {t.common.notSentYetBody}
          </Text>
        </View>
      </View>
      {onRetry ? <SecondaryButton label={t.common.sendNow} onPress={onRetry} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  centerBox: {
    paddingVertical: SPACING.lg,
    alignItems: 'center',
    gap: SPACING.sm,
  },
  emptyWrap: {
    paddingVertical: SPACING.md,
    paddingHorizontal: SPACING.sm,
    alignItems: 'center',
    gap: SPACING.sm,
  },
  emptyText: {
    fontSize: FONT_SIZES.body,
    lineHeight: 24,
    color: COLORS.muted,
    textAlign: 'center',
  },
  card: {
    padding: LAYOUT.screenPadding,
    borderRadius: LAYOUT.cardRadius,
    backgroundColor: COLORS.orangeSoft,
    gap: LAYOUT.insideGap,
  },
  heading: {
    fontSize: FONT_SIZES.heading,
    color: COLORS.ink,
  },
  bodyText: {
    fontSize: FONT_SIZES.body,
    lineHeight: 24,
    color: COLORS.ink,
  },
  mutedText: {
    fontSize: FONT_SIZES.body,
    color: COLORS.muted,
  },
  banner: {
    marginHorizontal: LAYOUT.screenPadding,
    marginTop: SPACING.sm,
    padding: SPACING.sm,
    borderRadius: LAYOUT.cardRadius,
    backgroundColor: COLORS.status.late.bg,
    gap: SPACING.sm,
  },
  bannerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.xs,
  },
  bannerTextWrap: {
    flex: 1,
    gap: SPACING.tiny,
  },
  bannerTitle: {
    fontSize: FONT_SIZES.body,
  },
  bannerBody: {
    fontSize: FONT_SIZES.label,
    color: COLORS.ink,
  },
});
