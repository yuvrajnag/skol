import { Ionicons } from '@expo/vector-icons';
import { AttendanceStatus, formatINR, formatSchoolDate } from '@schoolchapter/domain';
import {
  AccessDeniedState,
  BottomSheet,
  BottomTabBar,
  COLORS,
  EmptyState,
  ErrorState,
  FONT_SIZES,
  FormField,
  LAYOUT,
  LoadingState,
  OfficeFollowUpItem,
  PrimaryButton,
  ProfileSheet,
  SPACING,
  Screen,
  SecondaryButton,
  SectionHeader,
  StaffOperationsResponse,
  StatTile,
  StatusPill,
  SurfaceCard,
  TabItem,
  TagChip,
  createModulesApi,
  useApp,
  useAutoRefresh,
  useI18n,
} from '@schoolchapter/ui';
import { useRouter } from 'expo-router';
import React, { useCallback, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

type OfficeTab = 'tocall' | 'fees' | 'students' | 'notices';

export default function OfficeHomeScreen() {
  const router = useRouter();
  const { api, actor, demoDate } = useApp();
  const { language, t, font, interpolate } = useI18n();
  const modApi = useMemo(() => createModulesApi(api), [api]);

  const [tab, setTab] = useState<OfficeTab>('tocall');
  const [branchName, setBranchName] = useState('');
  const [items, setItems] = useState<OfficeFollowUpItem[]>([]);
  const [ops, setOps] = useState<StaffOperationsResponse | null>(null);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);

  // Collect fee payment sheet
  const [payFeeId, setPayFeeId] = useState<string | null>(null);
  const [payAmount, setPayAmount] = useState('1500');
  const [payMode, setPayMode] = useState<'upi' | 'cash' | 'bank'>('upi');
  const [payRef, setPayRef] = useState('UPI-OFFICE-DEMO');
  const [saving, setSaving] = useState(false);

  // Post announcement sheet
  const [annOpen, setAnnOpen] = useState(false);
  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');

  const loadData = useCallback(async () => {
    if (!actor) return;
    try {
      const res = await api.getOfficeFollowUps(actor, demoDate);
      setBranchName(res.branchName);
      setItems(res.followUps);
      try {
        const opsRes = await modApi.getStaffOperations(actor, demoDate);
        setOps(opsRes);
      } catch {
        // Keep follow-up queue usable in isolated tests.
      }
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.common.serverUnreachableBody);
    } finally {
      setLoading(false);
    }
  }, [actor, api, demoDate, modApi, t.common.serverUnreachableBody]);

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

  const handleCollectPayment = async () => {
    if (!payFeeId || saving) return;
    const amt = Number(payAmount);
    if (!amt || amt <= 0) return;
    setSaving(true);
    try {
      await modApi.recordFeePayment(actor, {
        feeLedgerItemId: payFeeId,
        amount: amt,
        mode: payMode,
        reference: payRef.trim() || undefined,
      });
      setPayFeeId(null);
      setFeedback(`Payment of ${formatINR(amt)} recorded and receipt issued.`);
      await loadData();
    } finally {
      setSaving(false);
    }
  };

  const handlePublishAnnouncement = async () => {
    if (!annTitle.trim() || !annBody.trim() || saving) return;
    setSaving(true);
    try {
      await modApi.publishAnnouncement(actor, {
        kind: 'circular',
        title: annTitle.trim(),
        body: annBody.trim(),
      });
      setAnnOpen(false);
      setAnnTitle('');
      setAnnBody('');
      setFeedback('Announcement published to families.');
      await loadData();
    } finally {
      setSaving(false);
    }
  };

  const handleReviewStudentLeave = async (id: string, approve: boolean) => {
    await modApi.reviewStudentLeave(actor, id, approve);
    setFeedback(approve ? 'Student leave approved.' : 'Student leave declined.');
    await loadData();
  };

  const filteredStudents = (ops?.students ?? []).filter((s) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      s.fullName.toLowerCase().includes(q) ||
      s.admissionId.toLowerCase().includes(q) ||
      s.sectionName.toLowerCase().includes(q)
    );
  });

  const tabs: TabItem[] = [
    {
      key: 'tocall',
      label: t.tabs.toCall,
      icon: 'call-outline',
      activeIcon: 'call',
      badgeCount: openItems.length,
    },
    { key: 'fees', label: t.tabs.fees, icon: 'wallet-outline', activeIcon: 'wallet' },
    { key: 'students', label: t.tabs.students, icon: 'people-outline', activeIcon: 'people' },
    { key: 'notices', label: t.tabs.notices, icon: 'megaphone-outline', activeIcon: 'megaphone' },
  ];

  return (
    <Screen
      title={
        tab === 'tocall'
          ? t.office.title
          : tab === 'fees'
            ? t.tabs.fees
            : tab === 'students'
              ? t.tabs.students
              : t.tabs.notices
      }
      subtitle={`${branchName ? `${branchName} · ` : ''}${formatSchoolDate(demoDate, language)}`}
      onOpenProfile={() => setProfileOpen(true)}
      refreshing={loading}
      onRefresh={() => void loadData()}
      bottomTabs={
        <BottomTabBar
          tabs={tabs}
          activeKey={tab}
          onSelect={(k) => setTab(k as OfficeTab)}
        />
      }
    >
      {feedback ? (
        <SurfaceCard tone="soft">
          <Text style={[styles.body, { fontFamily: font('semibold'), color: COLORS.orangeAction }]}>
            {feedback}
          </Text>
        </SurfaceCard>
      ) : null}

      {loading && items.length === 0 ? <LoadingState /> : null}
      {error && items.length === 0 ? (
        <ErrorState message={error} onRetry={() => void loadData()} />
      ) : null}

      {/* TAB 1: TO CALL & STUDENT LEAVE */}
      {tab === 'tocall' ? (
        <>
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

          {ops && ops.studentLeaves.filter((l) => l.status === 'pending').length > 0 ? (
            <View style={styles.group}>
              <SectionHeader title="Pending student leave requests" icon="calendar-outline" />
              {ops.studentLeaves
                .filter((l) => l.status === 'pending')
                .map((lr) => (
                  <SurfaceCard key={lr.id}>
                    <Text style={[styles.heading, { fontFamily: font('semibold') }]}>
                      {lr.studentName} · Class {lr.sectionName}
                    </Text>
                    <Text style={[styles.body, { fontFamily: font('regular') }]}>
                      {lr.fromDate} — {lr.reason}
                    </Text>
                    <View style={styles.rowGap}>
                      <View style={styles.flex}>
                        <SecondaryButton
                          label="Approve"
                          tone="soft"
                          onPress={() => void handleReviewStudentLeave(lr.id, true)}
                        />
                      </View>
                      <View style={styles.flex}>
                        <SecondaryButton
                          label="Decline"
                          onPress={() => void handleReviewStudentLeave(lr.id, false)}
                        />
                      </View>
                    </View>
                  </SurfaceCard>
                ))}
            </View>
          ) : null}

          {closedItems.length > 0 ? (
            <View style={styles.group}>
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
                      {item.studentName ?? t.office.incompleteRegisterLabel} · Class{' '}
                      {item.sectionName}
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
        </>
      ) : null}

      {/* TAB 2: FEES COLLECTION & RECEIPTS */}
      {tab === 'fees' && ops ? (
        <>
          <View style={styles.rowGap}>
            <StatTile
              label="Collected"
              value={formatINR(ops.finance.totalCollected)}
              tone="good"
            />
            <StatTile
              label="Outstanding"
              value={formatINR(ops.finance.totalOutstanding)}
              tone="warn"
            />
          </View>

          <View style={styles.group}>
            <SectionHeader title="Student fee accounts" icon="wallet-outline" />
            {ops.finance.feeItems.map((f) => (
              <SurfaceCard key={f.id}>
                <View style={styles.betweenRow}>
                  <View style={styles.flex}>
                    <Text style={[styles.heading, { fontFamily: font('semibold') }]}>
                      {f.studentName}
                    </Text>
                    <Text style={[styles.mutedSmall, { fontFamily: font('regular') }]}>
                      ID {f.admissionId} · Class {f.sectionName} · {f.feeHead}
                    </Text>
                  </View>
                  <Text style={[styles.amount, { fontFamily: font('bold') }]}>
                    {formatINR(f.balance)}
                  </Text>
                </View>

                {f.disputedReference ? (
                  <TagChip
                    label={`Parent reported paid · Ref ${f.disputedReference}`}
                    icon="alert-circle"
                    tone="warn"
                  />
                ) : null}

                {f.balance > 0 ? (
                  <SecondaryButton
                    label={`Record payment (${formatINR(f.balance)} due)`}
                    icon="receipt-outline"
                    tone="soft"
                    onPress={() => {
                      setPayFeeId(f.id);
                      setPayAmount(String(f.balance));
                    }}
                  />
                ) : (
                  <TagChip label="Paid in full" icon="checkmark-circle" tone="good" />
                )}
              </SurfaceCard>
            ))}
          </View>
        </>
      ) : null}

      {/* TAB 3: STUDENT DIRECTORY */}
      {tab === 'students' && ops ? (
        <>
          <SecondaryButton
            label="Bulk CSV Student Import & Calendar"
            icon="cloud-upload-outline"
            tone="soft"
            onPress={() => router.push('/tools?initialTab=import')}
          />
          <View style={styles.searchWrap}>
            <Ionicons name="search" size={18} color={COLORS.muted} />
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder="Search student name, ID (00071), class"
              placeholderTextColor={COLORS.muted}
              style={[styles.searchInput, { fontFamily: font('regular') }]}
            />
          </View>

          <View style={styles.group}>
            {filteredStudents.map((st) => (
              <Pressable
                key={st.studentId}
                onPress={() => router.push(`/leadership/student/${st.studentId}`)}
                style={styles.rowCard}
              >
                <View style={styles.rowText}>
                  <Text style={[styles.heading, { fontFamily: font('semibold') }]}>
                    {st.fullName}
                  </Text>
                  <Text style={[styles.mutedSmall, { fontFamily: font('regular') }]}>
                    ID {st.admissionId} · Class {st.sectionName} · Roll {st.rollNumber}
                  </Text>
                  {st.feeBalance > 0 ? (
                    <Text style={[styles.outcomeNote, { fontFamily: font('medium') }]}>
                      Fee due: {formatINR(st.feeBalance)}
                    </Text>
                  ) : null}
                </View>
                <StatusPill status={st.status as AttendanceStatus} />
              </Pressable>
            ))}
          </View>
        </>
      ) : null}

      {/* TAB 4: ANNOUNCEMENTS */}
      {tab === 'notices' && ops ? (
        <>
          <PrimaryButton
            label="Post announcement"
            icon="megaphone-outline"
            onPress={() => setAnnOpen(true)}
          />
          <View style={styles.group}>
            {ops.announcements.map((a) => (
              <SurfaceCard key={a.id}>
                <TagChip
                  label={a.kind === 'event' ? `Event · ${a.rsvpCount} RSVP` : 'Circular'}
                  tone={a.kind === 'event' ? 'orange' : 'info'}
                />
                <Text style={[styles.heading, { fontFamily: font('semibold') }]}>{a.title}</Text>
                <Text style={[styles.body, { fontFamily: font('regular') }]}>{a.body}</Text>
              </SurfaceCard>
            ))}
          </View>
        </>
      ) : null}

      {/* Record Fee Payment Sheet */}
      <BottomSheet
        visible={Boolean(payFeeId)}
        title="Record fee payment"
        onClose={() => setPayFeeId(null)}
      >
        <FormField
          label="Amount (₹)"
          value={payAmount}
          onChangeText={setPayAmount}
          keyboardType="numeric"
        />
        <View style={styles.rowGap}>
          {(['upi', 'cash', 'bank'] as const).map((m) => (
            <View key={m} style={styles.flex}>
              <SecondaryButton
                label={m.toUpperCase()}
                selected={payMode === m}
                onPress={() => setPayMode(m)}
              />
            </View>
          ))}
        </View>
        <FormField label="Reference (optional)" value={payRef} onChangeText={setPayRef} />
        <PrimaryButton
          label="Save & issue receipt"
          loading={saving}
          onPress={() => void handleCollectPayment()}
        />
      </BottomSheet>

      {/* Post Announcement Sheet */}
      <BottomSheet
        visible={annOpen}
        title="Post school circular"
        onClose={() => setAnnOpen(false)}
      >
        <FormField label="Title" value={annTitle} onChangeText={setAnnTitle} />
        <FormField label="Message" value={annBody} onChangeText={setAnnBody} multiline />
        <PrimaryButton
          label="Send to branch families"
          loading={saving}
          onPress={() => void handlePublishAnnouncement()}
        />
      </BottomSheet>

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
  flex: { flex: 1 },
  rowGap: { flexDirection: 'row', gap: LAYOUT.insideGap },
  betweenRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  list: { gap: LAYOUT.insideGap },
  group: { gap: LAYOUT.insideGap },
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
  rowPressed: { backgroundColor: COLORS.orangeSoft, borderColor: COLORS.orange },
  rowText: { flex: 1, gap: SPACING.tiny },
  childName: { fontSize: FONT_SIZES.heading, color: COLORS.ink },
  heading: { fontSize: FONT_SIZES.heading, color: COLORS.ink },
  body: { fontSize: FONT_SIZES.body, lineHeight: 24, color: COLORS.ink },
  meta: { fontSize: FONT_SIZES.body, color: COLORS.muted },
  mutedSmall: { fontSize: FONT_SIZES.label, color: COLORS.muted },
  asked: { fontSize: FONT_SIZES.body, color: COLORS.orangeAction },
  outcomeNote: { fontSize: FONT_SIZES.label, color: COLORS.status.late.text },
  amount: { fontSize: FONT_SIZES.heading, color: COLORS.orangeAction },
  groupLabel: { fontSize: FONT_SIZES.label, color: COLORS.muted },
  closedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    paddingVertical: SPACING.sm,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.line,
  },
  closedName: { fontSize: FONT_SIZES.body, color: COLORS.muted },
  searchWrap: {
    minHeight: LAYOUT.minTouchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    paddingHorizontal: SPACING.sm,
    borderRadius: LAYOUT.cardRadius,
    borderWidth: 1,
    borderColor: COLORS.line,
    backgroundColor: COLORS.white,
  },
  searchInput: { flex: 1, fontSize: FONT_SIZES.body, color: COLORS.ink },
});
