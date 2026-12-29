import { Ionicons } from '@expo/vector-icons';
import {
  AttendanceStatus,
  LAKEVIEW_IDS,
  SchoolDate,
  addDaysToSchoolDate,
  formatINR,
  formatSchoolDate,
  formatShortSchoolDate,
} from '@schoolchapter/domain';
import {
  AccessDeniedState,
  ActionCard,
  BookmarkHeader,
  BottomSheet,
  BottomTabBar,
  COLORS,
  DatePickerField,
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
  SaveErrorBanner,
  Screen,
  SecondaryButton,
  SectionHeader,
  StaffOperationsResponse,
  StatTile,
  StatusPill,
  SurfaceCard,
  TabItem,
  TagChip,
  createAdminApi,
  createModulesApi,
  formatPaymentModeLabel,
  triggerSuccessHaptic,
  useApp,
  useAutoRefresh,
  useI18n,
} from '@schoolchapter/ui';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

type OfficeTab = 'tocall' | 'fees' | 'students' | 'notices';

export default function OfficeHomeScreen() {
  const router = useRouter();
  const { tab: tabParam } = useLocalSearchParams<{ tab?: string }>();
  const { api, actor, demoDate } = useApp();
  const { language, t, font, interpolate } = useI18n();
  const modApi = useMemo(() => createModulesApi(api), [api]);
  const adminApi = useMemo(() => createAdminApi(api), [api]);

  const [tab, setTab] = useState<OfficeTab>(
    tabParam === 'fees' || tabParam === 'students' || tabParam === 'notices'
      ? tabParam
      : 'tocall',
  );
  const [branchName, setBranchName] = useState('');
  const [items, setItems] = useState<OfficeFollowUpItem[]>([]);
  const [ops, setOps] = useState<StaffOperationsResponse | null>(null);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<{ message: string; retry: () => void } | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);

  // Collect fee payment sheet
  const [payFeeId, setPayFeeId] = useState<string | null>(null);
  const [payAmount, setPayAmount] = useState('1500');
  const [payMode, setPayMode] = useState<'upi' | 'cash' | 'bank'>('upi');
  const [payRef, setPayRef] = useState('');
  const [saving, setSaving] = useState(false);

  // Post announcement sheet
  const [annOpen, setAnnOpen] = useState(false);
  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');

  // Create fee structure / discount sheet
  const [feeOpen, setFeeOpen] = useState(false);
  const [feeHead, setFeeHead] = useState('');
  const [feeTerm, setFeeTerm] = useState('Term 2');
  const [feeAmount, setFeeAmount] = useState('2500');
  const [feeDiscount, setFeeDiscount] = useState('0');
  const [feeDueDateOverride, setFeeDueDate] = useState<SchoolDate | null>(null);
  const feeDueDate = feeDueDateOverride ?? addDaysToSchoolDate(demoDate, 14);

  // Record campus expense sheet
  const [expOpen, setExpOpen] = useState(false);
  const [expCategory, setExpCategory] = useState('');
  const [expPayee, setExpPayee] = useState('');
  const [expAmount, setExpAmount] = useState('');

  // Reverse fee receipt sheet
  const [revReceiptId, setRevReceiptId] = useState<string | null>(null);
  const [revReason, setRevReason] = useState('');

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
    setSaveError(null);
    try {
      await modApi.recordFeePayment(actor, {
        feeLedgerItemId: payFeeId,
        amount: amt,
        mode: payMode,
        reference: payRef.trim() || undefined,
      });
      setPayFeeId(null);
      setPayRef('');
      triggerSuccessHaptic();
      setFeedback(interpolate(t.office.paymentRecordedFeedback, { amount: formatINR(amt) }));
      await loadData();
    } catch (err) {
      setSaveError({
        message: err instanceof Error ? err.message : t.common.serverUnreachableBody,
        retry: () => void handleCollectPayment(),
      });
    } finally {
      setSaving(false);
    }
  };

  const handlePublishAnnouncement = async () => {
    if (!annTitle.trim() || !annBody.trim() || saving) return;
    setSaving(true);
    setSaveError(null);
    try {
      await modApi.publishAnnouncement(actor, {
        kind: 'circular',
        title: annTitle.trim(),
        body: annBody.trim(),
      });
      setAnnOpen(false);
      setAnnTitle('');
      setAnnBody('');
      triggerSuccessHaptic();
      setFeedback(t.office.announcementPublishedFeedback);
      await loadData();
    } catch (err) {
      setSaveError({
        message: err instanceof Error ? err.message : t.common.serverUnreachableBody,
        retry: () => void handlePublishAnnouncement(),
      });
    } finally {
      setSaving(false);
    }
  };

  const handleReviewStudentLeave = async (id: string, approve: boolean) => {
    setSaveError(null);
    try {
      await modApi.reviewStudentLeave(actor, id, approve);
      triggerSuccessHaptic();
      setFeedback(approve ? t.office.studentLeaveApproved : t.office.studentLeaveDeclined);
      await loadData();
    } catch (err) {
      setSaveError({
        message: err instanceof Error ? err.message : t.common.serverUnreachableBody,
        retry: () => void handleReviewStudentLeave(id, approve),
      });
    }
  };

  const handleCreateFee = async () => {
    const amt = Number(feeAmount);
    if (feeHead.trim().length < 2 || !amt || amt <= 0 || saving) return;
    setSaving(true);
    setSaveError(null);
    try {
      const res = await adminApi.createFeeStructure({
        sectionId: LAKEVIEW_IDS.secMadhapur7A,
        feeHead: feeHead.trim(),
        termLabel: feeTerm.trim() || 'Term 2',
        billedAmount: amt,
        concessionAmount: Math.max(0, Number(feeDiscount) || 0),
        dueDate: feeDueDate,
      });
      setFeeOpen(false);
      setFeeHead('');
      setFeeDiscount('0');
      triggerSuccessHaptic();
      setFeedback(interpolate(t.partD.feeCreatedFeedback, { count: res.createdCount }));
      await loadData();
    } catch (err) {
      setSaveError({
        message: err instanceof Error ? err.message : t.common.serverUnreachableBody,
        retry: () => void handleCreateFee(),
      });
    } finally {
      setSaving(false);
    }
  };

  const handleRecordExpense = async () => {
    const amt = Number(expAmount);
    if (expCategory.trim().length < 2 || expPayee.trim().length < 2 || !amt || amt <= 0 || saving) {
      return;
    }
    setSaving(true);
    setSaveError(null);
    try {
      await modApi.recordExpense(actor, demoDate, {
        branchId: actor.activeBranchId ?? LAKEVIEW_IDS.branchMadhapur,
        category: expCategory.trim(),
        payee: expPayee.trim(),
        amount: amt,
      });
      setExpOpen(false);
      setExpCategory('');
      setExpPayee('');
      setExpAmount('');
      triggerSuccessHaptic();
      setFeedback(t.task4.expenseSavedFeedback);
      await loadData();
    } catch (err) {
      setSaveError({
        message: err instanceof Error ? err.message : t.common.serverUnreachableBody,
        retry: () => void handleRecordExpense(),
      });
    } finally {
      setSaving(false);
    }
  };

  const handleReverseReceipt = async () => {
    if (!revReceiptId || revReason.trim().length < 3 || saving) return;
    setSaving(true);
    setSaveError(null);
    try {
      await adminApi.reverseFeeReceipt(revReceiptId, revReason.trim());
      setRevReceiptId(null);
      setRevReason('');
      triggerSuccessHaptic();
      setFeedback(t.task4.receiptReversedFeedback);
      await loadData();
    } catch (err) {
      setSaveError({
        message: err instanceof Error ? err.message : t.common.serverUnreachableBody,
        retry: () => void handleReverseReceipt(),
      });
    } finally {
      setSaving(false);
    }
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

  const subtitleText = `${branchName ? `${branchName} · ` : ''}${formatSchoolDate(
    demoDate,
    language,
  )}`;

  const heroHeader =
    tab === 'tocall' ? (
      <BookmarkHeader
        eyebrow={t.office.title}
        subtitle={subtitleText}
        heroText={
          openItems.length > 0
            ? interpolate(t.office.waitingCountHero, { count: openItems.length })
            : t.office.allCaughtUpHero
        }
        onOpenProfile={() => setProfileOpen(true)}
      />
    ) : undefined;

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
      subtitle={subtitleText}
      heroHeader={heroHeader}
      onOpenProfile={() => setProfileOpen(true)}
      refreshing={loading}
      onRefresh={() => void loadData()}
      bottomTabs={
        <BottomTabBar tabs={tabs} activeKey={tab} onSelect={(k) => setTab(k as OfficeTab)} />
      }
    >
      {saveError ? (
        <SaveErrorBanner
          message={saveError.message}
          onRetry={saveError.retry}
          onDismiss={() => setSaveError(null)}
        />
      ) : null}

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
            <EmptyState message={t.office.empty} kind="phone" />
          ) : null}

          {openItems.length > 0 ? (
            <View style={styles.list}>
              {openItems.map((item, idx) => {
                const rowContent = (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => router.push(`/office/follow-up/${item.id}`)}
                    style={({ pressed }) => [
                      idx === 0 ? styles.firstCallInner : styles.rowCard,
                      pressed && styles.rowPressed,
                    ]}
                  >
                    <View style={styles.rowText}>
                      <Text style={[styles.childName, { fontFamily: font('semibold') }]}>
                        {item.studentName ?? t.office.incompleteRegisterLabel}
                      </Text>
                      <Text style={[styles.meta, { fontFamily: font('regular') }]}>
                        {interpolate(t.common.classWithSection, { section: item.sectionName })}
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
                );

                return idx === 0 ? (
                  <ActionCard key={item.id}>{rowContent}</ActionCard>
                ) : (
                  <View key={item.id}>{rowContent}</View>
                );
              })}
            </View>
          ) : null}

          {ops && ops.studentLeaves.filter((l) => l.status === 'pending').length > 0 ? (
            <View style={styles.group}>
              <SectionHeader title={t.office.pendingLeavesHeading} icon="calendar-outline" />
              {ops.studentLeaves
                .filter((l) => l.status === 'pending')
                .map((lr) => (
                  <SurfaceCard key={lr.id}>
                    <Text style={[styles.heading, { fontFamily: font('semibold') }]}>
                      {`${lr.studentName} · ${interpolate(t.common.classWithSection, {
                        section: lr.sectionName,
                      })}`}
                    </Text>
                    <Text style={[styles.body, { fontFamily: font('regular') }]}>
                      {`${formatShortSchoolDate(lr.fromDate, language)} — ${lr.reason}`}
                    </Text>
                    <View style={styles.rowGap}>
                      <View style={styles.flex}>
                        <SecondaryButton
                          label={t.common.approve}
                          tone="soft"
                          onPress={() => void handleReviewStudentLeave(lr.id, true)}
                        />
                      </View>
                      <View style={styles.flex}>
                        <SecondaryButton
                          label={t.common.decline}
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
                      {`${item.studentName ?? t.office.incompleteRegisterLabel} · ${interpolate(
                        t.common.classWithSection,
                        { section: item.sectionName },
                      )}`}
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

      {/* TAB 2: FEES */}
      {tab === 'fees' && ops ? (
        <>
          <View style={styles.rowGap}>
            <StatTile
              label={t.office.collectedLabel}
              value={formatINR(ops.finance.totalCollected)}
              tone="good"
            />
            <StatTile
              label={t.office.outstandingLabel}
              value={formatINR(ops.finance.totalOutstanding)}
              tone="warn"
            />
          </View>

          <View style={styles.rowGap}>
            <View style={styles.flex}>
              <PrimaryButton
                label={t.partD.createFeeBtn}
                icon="add-circle-outline"
                onPress={() => setFeeOpen(true)}
              />
            </View>
            <View style={styles.flex}>
              <SecondaryButton
                label={t.task4.recordExpenseBtn}
                icon="receipt-outline"
                tone="soft"
                onPress={() => setExpOpen(true)}
              />
            </View>
          </View>

          <View style={styles.group}>
            <SectionHeader title={t.office.studentFeeAccounts} icon="wallet-outline" />
            {ops.finance.feeItems.map((f) => (
              <SurfaceCard key={f.id}>
                <View style={styles.betweenRow}>
                  <View style={styles.flex}>
                    <Text style={[styles.heading, { fontFamily: font('semibold') }]}>
                      {f.studentName}
                    </Text>
                    <Text style={[styles.mutedSmall, { fontFamily: font('regular') }]}>
                      {`${interpolate(t.common.idWithValue, { id: f.admissionId })} · ${interpolate(
                        t.common.classWithSection,
                        { section: f.sectionName },
                      )} · ${f.feeHead}`}
                    </Text>
                  </View>
                  <Text style={[styles.amount, { fontFamily: font('bold') }]}>
                    {formatINR(f.balance)}
                  </Text>
                </View>

                {f.disputedReference ? (
                  <TagChip
                    label={interpolate(t.office.parentReportedPaid, { ref: f.disputedReference })}
                    icon="alert-circle"
                    tone="warn"
                  />
                ) : null}

                {f.balance > 0 ? (
                  <SecondaryButton
                    label={interpolate(t.office.recordPaymentWithDue, {
                      amount: formatINR(f.balance),
                    })}
                    icon="receipt-outline"
                    tone="soft"
                    onPress={() => {
                      setPayFeeId(f.id);
                      setPayAmount(String(f.balance));
                    }}
                  />
                ) : (
                  <TagChip label={t.office.paidInFull} icon="checkmark-circle" tone="good" />
                )}
              </SurfaceCard>
            ))}
          </View>

          {ops.finance.receipts.length > 0 ? (
            <View style={styles.group}>
              <SectionHeader title={t.family.receiptsHeading} icon="receipt-outline" />
              {ops.finance.receipts.map((r) => (
                <SurfaceCard key={r.id}>
                  <View style={styles.betweenRow}>
                    <View style={styles.flex}>
                      <Text style={[styles.heading, { fontFamily: font('semibold') }]}>
                        {r.receiptNumber}
                      </Text>
                      <Text style={[styles.mutedSmall, { fontFamily: font('regular') }]}>
                        {`${formatPaymentModeLabel(r.mode, t)} · ${formatINR(r.amount)}`}
                      </Text>
                    </View>
                    {r.reversedAt ? (
                      <TagChip label={t.task4.reversedTag} tone="danger" />
                    ) : (
                      <SecondaryButton
                        label={t.task4.reverseReceiptBtn}
                        onPress={() => setRevReceiptId(r.id)}
                      />
                    )}
                  </View>
                  {r.reversalReason ? (
                    <Text style={[styles.mutedSmall, { fontFamily: font('regular') }]}>
                      {r.reversalReason}
                    </Text>
                  ) : null}
                </SurfaceCard>
              ))}
            </View>
          ) : null}
        </>
      ) : null}

      {/* TAB 3: STUDENT DIRECTORY */}
      {tab === 'students' && ops ? (
        <>
          <PrimaryButton
            label={t.partD.openSetupBtn}
            icon="construct-outline"
            onPress={() => router.push('/setup')}
          />
          <SecondaryButton
            label={t.office.bulkImportBtn}
            icon="cloud-upload-outline"
            tone="soft"
            onPress={() => router.push('/tools?initialTab=import')}
          />
          <View style={styles.searchWrap}>
            <Ionicons name="search" size={18} color={COLORS.muted} />
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder={t.office.searchStudentsPlaceholder}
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
                    {`${interpolate(t.common.idWithValue, { id: st.admissionId })} · ${interpolate(
                      t.common.classWithSection,
                      { section: st.sectionName },
                    )} · ${interpolate(t.common.rollWithValue, { roll: st.rollNumber })}`}
                  </Text>
                  {st.feeBalance > 0 ? (
                    <Text style={[styles.outcomeNote, { fontFamily: font('medium') }]}>
                      {interpolate(t.office.feeDueWithAmount, {
                        amount: formatINR(st.feeBalance),
                      })}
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
            label={t.office.postAnnouncementBtn}
            icon="megaphone-outline"
            onPress={() => setAnnOpen(true)}
          />
          <View style={styles.group}>
            {ops.announcements.map((a) => (
              <SurfaceCard key={a.id}>
                <TagChip
                  label={
                    a.kind === 'event'
                      ? interpolate(t.office.eventWithRsvp, { count: a.rsvpCount })
                      : t.family.circularTag
                  }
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
        title={t.office.recordFeePaymentTitle}
        onClose={() => setPayFeeId(null)}
      >
        <FormField
          label={t.office.amountInrLabel}
          value={payAmount}
          onChangeText={setPayAmount}
          keyboardType="numeric"
        />
        <View style={styles.rowGap}>
          {(['upi', 'cash', 'bank'] as const).map((m) => (
            <View key={m} style={styles.flex}>
              <SecondaryButton
                label={formatPaymentModeLabel(m, t)}
                selected={payMode === m}
                onPress={() => setPayMode(m)}
              />
            </View>
          ))}
        </View>
        <FormField
          label={t.office.referenceOptionalLabel}
          value={payRef}
          onChangeText={setPayRef}
        />
        <PrimaryButton
          label={t.office.saveIssueReceiptBtn}
          loading={saving}
          onPress={() => void handleCollectPayment()}
        />
      </BottomSheet>

      {/* Post Announcement Sheet */}
      <BottomSheet
        visible={annOpen}
        title={t.office.postCircularTitle}
        onClose={() => setAnnOpen(false)}
      >
        <FormField label={t.office.titleLabel} value={annTitle} onChangeText={setAnnTitle} />
        <FormField
          label={t.office.messageLabel}
          value={annBody}
          onChangeText={setAnnBody}
          multiline
        />
        <PrimaryButton
          label={t.office.sendToBranchFamilies}
          loading={saving}
          onPress={() => void handlePublishAnnouncement()}
        />
      </BottomSheet>

      {/* Create Fee Structure / Discount Sheet */}
      <BottomSheet
        visible={feeOpen}
        title={t.partD.createFeeTitle}
        onClose={() => setFeeOpen(false)}
      >
        <FormField label={t.partD.feeHeadLabel} value={feeHead} onChangeText={setFeeHead} />
        <FormField label={t.partD.termLabel} value={feeTerm} onChangeText={setFeeTerm} />
        <View style={styles.rowGap}>
          <View style={styles.flex}>
            <FormField
              label={t.partD.billedAmountLabel}
              value={feeAmount}
              onChangeText={setFeeAmount}
              keyboardType="numeric"
            />
          </View>
          <View style={styles.flex}>
            <FormField
              label={t.partD.discountAmountLabel}
              value={feeDiscount}
              onChangeText={setFeeDiscount}
              keyboardType="numeric"
            />
          </View>
        </View>
        <DatePickerField
          label={t.partD.dueDateLabel}
          value={feeDueDate}
          baseDate={demoDate}
          onChange={setFeeDueDate}
        />
        <PrimaryButton
          label={t.partD.createFeeBtn}
          loading={saving}
          onPress={() => void handleCreateFee()}
        />
      </BottomSheet>

      {/* Record Campus Expense Sheet */}
      <BottomSheet
        visible={expOpen}
        title={t.task4.recordExpenseTitle}
        onClose={() => setExpOpen(false)}
      >
        <FormField
          label={t.task4.expenseCategoryLabel}
          value={expCategory}
          onChangeText={setExpCategory}
        />
        <FormField
          label={t.task4.expensePayeeLabel}
          value={expPayee}
          onChangeText={setExpPayee}
        />
        <FormField
          label={t.office.amountInrLabel}
          value={expAmount}
          onChangeText={setExpAmount}
          keyboardType="numeric"
        />
        <PrimaryButton
          label={t.task4.recordExpenseBtn}
          loading={saving}
          onPress={() => void handleRecordExpense()}
        />
      </BottomSheet>

      {/* Reverse Fee Receipt Sheet */}
      <BottomSheet
        visible={Boolean(revReceiptId)}
        title={t.task4.reverseReceiptTitle}
        onClose={() => setRevReceiptId(null)}
      >
        <FormField
          label={t.task4.reversalReasonLabel}
          value={revReason}
          onChangeText={setRevReason}
          multiline
        />
        <PrimaryButton
          label={t.task4.reverseReceiptBtn}
          loading={saving}
          disabled={revReason.trim().length < 3}
          onPress={() => void handleReverseReceipt()}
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
    paddingVertical: SPACING.sm,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.line,
    backgroundColor: COLORS.white,
  },
  firstCallInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  rowPressed: { backgroundColor: COLORS.orangeSoft, borderRadius: LAYOUT.cardRadius },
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
