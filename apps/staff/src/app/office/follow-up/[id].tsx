import {
  AccessDeniedState,
  COLORS,
  ErrorState,
  FONT_SIZES,
  LAYOUT,
  LoadingState,
  OfficeFollowUpItem,
  PrimaryButton,
  SPACING,
  SaveErrorBanner,
  Screen,
  SecondaryButton,
  formatFollowUpStatusLabel,
  useApp,
  useI18n,
} from '@schoolchapter/ui';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

function makeKey(prefix: string): string {
  return `${prefix}_${Date.now()}`;
}

export default function OfficeFollowUpDetailScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { api, actor, demoDate, triggerRefresh } = useApp();
  const { t, font, interpolate } = useI18n();

  const [item, setItem] = useState<OfficeFollowUpItem | null>(null);
  const [note, setNote] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<{ message: string; retry: () => void } | null>(null);

  useEffect(() => {
    let active = true;
    if (!actor || !id) return;
    void api
      .getOfficeFollowUps(actor, demoDate)
      .then((res) => {
        if (!active) return;
        const found = res.followUps.find((f) => f.id === id) ?? null;
        setItem(found);
        setNote(found?.callOutcome ?? '');
        setError(null);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : t.common.serverUnreachableBody);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [actor, api, demoDate, id, t.common.serverUnreachableBody]);

  if (!actor || actor.activeRole !== 'office') {
    return (
      <Screen onBack={() => router.back()}>
        <AccessDeniedState />
      </Screen>
    );
  }

  const handleSave = async (opts: { take?: boolean; close?: boolean }) => {
    if (!item || saving) return;
    setSaving(true);
    setSaveError(null);
    try {
      await api.updateFollowUp(actor, item.id, {
        assignedToPersonId: opts.take ? actor.personId : item.assignedToPersonId,
        callOutcome: note.trim() || undefined,
        close: opts.close,
        idempotencyKey: makeKey(`fu_${item.id}_${opts.close ? 'close' : 'take'}`),
      });
      triggerRefresh();
      if (opts.close) {
        router.back();
      } else {
        const refreshed = await api.getOfficeFollowUps(actor, demoDate);
        setItem(refreshed.followUps.find((f) => f.id === item.id) ?? item);
      }
    } catch (err) {
      setSaveError({
        message: err instanceof Error ? err.message : t.common.serverUnreachableBody,
        retry: () => void handleSave(opts),
      });
    } finally {
      setSaving(false);
    }
  };

  if (loading && !item) {
    return (
      <Screen title={t.office.detailTitle} onBack={() => router.back()}>
        <LoadingState />
      </Screen>
    );
  }

  if (!item) {
    return (
      <Screen title={t.office.detailTitle} onBack={() => router.back()}>
        <ErrorState message={error ?? t.office.empty} />
      </Screen>
    );
  }

  return (
    <Screen
      title={t.office.detailTitle}
      onBack={() => router.back()}
      footer={
        item.status !== 'closed' ? (
          <PrimaryButton
            label={t.office.markDone}
            icon="checkmark-circle-outline"
            loading={saving}
            onPress={() => void handleSave({ close: true })}
          />
        ) : undefined
      }
    >
      <View style={styles.detailsBox}>
        <DetailRow
          label={t.office.studentLabel}
          value={item.studentName ?? t.office.incompleteRegisterLabel}
          font={font}
        />
        <DetailRow
          label={t.office.classLabel}
          value={interpolate(t.common.classWithSection, { section: item.sectionName })}
          font={font}
        />
        {item.guardianName ? (
          <DetailRow label={t.office.parentLabel} value={item.guardianName} font={font} />
        ) : null}
        <DetailRow
          label={t.office.askedLabel}
          value={formatFollowUpStatusLabel(item.status, t)}
          font={font}
          isLast
        />
      </View>

      {item.assignedToName ? (
        <Text style={[styles.assignedText, { fontFamily: font('medium') }]}>
          {interpolate(t.office.takenBy, { name: item.assignedToName })}
        </Text>
      ) : item.status !== 'closed' ? (
        <SecondaryButton
          label={t.office.takeThis}
          icon="person-add-outline"
          tone="soft"
          disabled={saving}
          onPress={() => void handleSave({ take: true })}
        />
      ) : null}

      <View style={styles.noteGroup}>
        <Text style={[styles.label, { fontFamily: font('semibold') }]}>{t.office.noteLabel}</Text>
        <TextInput
          value={note}
          onChangeText={setNote}
          placeholder={t.office.notePlaceholder}
          placeholderTextColor={COLORS.muted}
          multiline
          editable={item.status !== 'closed'}
          style={[styles.textArea, { fontFamily: font('regular') }]}
        />
      </View>

      {saveError ? (
        <SaveErrorBanner
          message={saveError.message}
          onRetry={saveError.retry}
          onDismiss={() => setSaveError(null)}
        />
      ) : null}
      {error ? <ErrorState message={error} /> : null}
    </Screen>
  );
}

function DetailRow({
  label,
  value,
  font,
  isLast = false,
}: {
  label: string;
  value: string;
  font: (w?: 'regular' | 'medium' | 'semibold' | 'bold') => string;
  isLast?: boolean;
}) {
  return (
    <View style={[styles.row, !isLast && styles.rowBorder]}>
      <Text style={[styles.label, { fontFamily: font('regular') }]}>{label}</Text>
      <Text style={[styles.value, { fontFamily: font('semibold') }]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  detailsBox: {
    borderWidth: 1,
    borderColor: COLORS.line,
    borderRadius: LAYOUT.cardRadius,
    paddingHorizontal: SPACING.md,
    backgroundColor: COLORS.white,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: SPACING.sm,
    paddingVertical: SPACING.sm,
  },
  rowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: COLORS.line,
  },
  label: {
    fontSize: FONT_SIZES.label,
    color: COLORS.muted,
  },
  value: {
    fontSize: FONT_SIZES.body,
    color: COLORS.ink,
    flexShrink: 1,
    textAlign: 'right',
  },
  assignedText: {
    fontSize: FONT_SIZES.body,
    color: COLORS.orangeAction,
  },
  noteGroup: {
    gap: SPACING.xs,
  },
  textArea: {
    minHeight: 110,
    borderWidth: 1,
    borderColor: COLORS.line,
    borderRadius: LAYOUT.cardRadius,
    padding: SPACING.sm,
    fontSize: FONT_SIZES.body,
    color: COLORS.ink,
    textAlignVertical: 'top',
  },
});
