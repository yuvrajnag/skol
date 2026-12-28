import { Ionicons } from '@expo/vector-icons';
import { formatSchoolDate } from '@schoolchapter/domain';
import {
  AccessDeniedState,
  COLORS,
  EmptyState,
  ErrorState,
  FONT_SIZES,
  LAYOUT,
  LoadingState,
  OfficeFollowUpItem,
  ProfileSheet,
  SPACING,
  Screen,
  useApp,
  useAutoRefresh,
  useI18n,
} from '@schoolchapter/ui';
import { useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

export default function OfficeHomeScreen() {
  const router = useRouter();
  const { api, actor, demoDate } = useApp();
  const { language, t, font, interpolate } = useI18n();

  const [branchName, setBranchName] = useState('');
  const [items, setItems] = useState<OfficeFollowUpItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);

  const loadData = useCallback(async () => {
    if (!actor) return;
    try {
      const res = await api.getOfficeFollowUps(actor, demoDate);
      setBranchName(res.branchName);
      setItems(res.followUps);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.common.serverUnreachableBody);
    } finally {
      setLoading(false);
    }
  }, [actor, api, demoDate, t.common.serverUnreachableBody]);

  useAutoRefresh(loadData, Boolean(actor), 5000);

  if (!actor || actor.activeRole !== 'office') {
    return (
      <Screen onBack={() => router.replace('/')}>
        <AccessDeniedState />
      </Screen>
    );
  }

  const openItems = items.filter((i) => i.status !== 'closed');
  const closedItems = items.filter((i) => i.status === 'closed');

  const describeItem = (item: OfficeFollowUpItem) => {
    if (item.reason === 'incomplete_register') return t.office.incompleteRegisterLabel;
    if (item.status === 'callback_requested') return t.office.reasonCallback;
    if (item.status === 'error_reported') return t.office.reasonError;
    if (item.status === 'acknowledged') return t.office.reasonAcknowledged;
    if (item.status === 'assigned' && item.assignedToName) {
      return interpolate(t.office.reasonAssigned, { name: item.assignedToName });
    }
    if (item.status === 'closed') return t.office.reasonClosed;
    return t.office.reasonAwaiting;
  };

  return (
    <Screen
      title={t.office.title}
      subtitle={`${branchName ? `${branchName} · ` : ''}${formatSchoolDate(demoDate, language)}`}
      onOpenProfile={() => setProfileOpen(true)}
      refreshing={loading}
      onRefresh={() => void loadData()}
    >
      {loading && items.length === 0 ? <LoadingState /> : null}
      {error && items.length === 0 ? (
        <ErrorState message={error} onRetry={() => void loadData()} />
      ) : null}
      {!loading && !error && openItems.length === 0 ? (
        <EmptyState message={t.office.empty} />
      ) : null}

      {openItems.length > 0 ? (
        <View style={styles.list}>
          {openItems.map((item) => (
            <Pressable
              key={item.id}
              accessibilityRole="button"
              onPress={() => router.push(`/office/follow-up/${item.id}`)}
              style={({ pressed }) => [styles.rowCard, pressed && styles.rowPressed]}
            >
              <View style={styles.rowText}>
                <Text style={[styles.childName, { fontFamily: font('semibold') }]}>
                  {item.studentName ?? t.office.incompleteRegisterLabel}
                </Text>
                <Text style={[styles.meta, { fontFamily: font('regular') }]}>
                  Class {item.sectionName}
                  {item.guardianName ? ` · ${item.guardianName}` : ''}
                </Text>
                <Text style={[styles.asked, { fontFamily: font('medium') }]}>
                  {describeItem(item)}
                </Text>
                {item.callOutcome ? (
                  <Text style={[styles.outcomeNote, { fontFamily: font('regular') }]}>
                    {item.callOutcome}
                  </Text>
                ) : null}
              </View>
              <Ionicons name="chevron-forward" size={20} color={COLORS.orange} />
            </Pressable>
          ))}
        </View>
      ) : null}

      {closedItems.length > 0 ? (
        <View style={styles.closedGroup}>
          <Text style={[styles.groupLabel, { fontFamily: font('semibold') }]}>
            {t.office.reasonClosed}
          </Text>
          {closedItems.map((item) => (
            <Pressable
              key={item.id}
              accessibilityRole="button"
              onPress={() => router.push(`/office/follow-up/${item.id}`)}
              style={styles.closedRow}
            >
              <View style={styles.rowText}>
                <Text style={[styles.closedName, { fontFamily: font('medium') }]}>
                  {item.studentName ?? t.office.incompleteRegisterLabel} · Class {item.sectionName}
                </Text>
                {item.callOutcome ? (
                  <Text style={[styles.meta, { fontFamily: font('regular') }]}>
                    {item.callOutcome}
                  </Text>
                ) : null}
              </View>
              <Ionicons name="checkmark-circle" size={20} color={COLORS.status.present.text} />
            </Pressable>
          ))}
        </View>
      ) : null}

      <ProfileSheet
        visible={profileOpen}
        onClose={() => setProfileOpen(false)}
        onSignedOut={() => router.replace('/')}
        onOpenPreview={__DEV__ ? () => router.push('/preview') : undefined}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: LAYOUT.insideGap,
  },
  rowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    padding: SPACING.md,
    borderRadius: LAYOUT.cardRadius,
    borderWidth: 1,
    borderColor: COLORS.line,
    backgroundColor: COLORS.white,
  },
  rowPressed: {
    backgroundColor: COLORS.orangeSoft,
    borderColor: COLORS.orange,
  },
  rowText: {
    flex: 1,
    gap: SPACING.tiny,
  },
  childName: {
    fontSize: FONT_SIZES.heading,
    color: COLORS.ink,
  },
  meta: {
    fontSize: FONT_SIZES.body,
    color: COLORS.muted,
  },
  asked: {
    fontSize: FONT_SIZES.body,
    color: COLORS.orangeAction,
  },
  outcomeNote: {
    fontSize: FONT_SIZES.label,
    color: COLORS.status.late.text,
  },
  closedGroup: {
    gap: LAYOUT.insideGap,
  },
  groupLabel: {
    fontSize: FONT_SIZES.label,
    color: COLORS.muted,
  },
  closedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    paddingVertical: SPACING.sm,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.line,
  },
  closedName: {
    fontSize: FONT_SIZES.body,
    color: COLORS.muted,
  },
});
