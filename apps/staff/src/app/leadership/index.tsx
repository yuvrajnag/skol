import { Ionicons } from '@expo/vector-icons';
import {
  AttendanceCounts,
  BranchAttendanceSummary,
  LAKEVIEW_IDS,
  OrganisationAttendanceSummary,
  SchoolDate,
  addDaysToSchoolDate,
  formatAttendanceRate,
  formatINR,
  formatSchoolDate,
  formatShortSchoolDate,
} from '@schoolchapter/domain';
import {
  AccessDeniedState,
  ActionCard,
  AttendanceRing,
  BookmarkHeader,
  BottomSheet,
  BottomTabBar,
  COLORS,
  DatePickerField,
  DividerRow,
  EmptyState,
  ErrorState,
  FONT_SIZES,
  FormField,
  LAYOUT,
  LoadingState,
  MoneyComparisonBar,
  PrimaryButton,
  ProfileSheet,
  ProgressBarLine,
  SPACING,
  SaveErrorBanner,
  Screen,
  SecondaryButton,
  SectionHeader,
  StaffOperationsResponse,
  StatTile,
  SurfaceCard,
  TabItem,
  TagChip,
  createAdminApi,
  createModulesApi,
  formatLeaveStatusLabel,
  formatLeaveTypeLabel,
  formatPaymentModeLabel,
  formatPayslipApprovalLabel,
  triggerSuccessHaptic,
  useApp,
  useAutoRefresh,
  useI18n,
} from '@schoolchapter/ui';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

type LeadershipTab = 'overview' | 'money' | 'academics' | 'people';

export default function LeadershipHomeScreen() {
  const router = useRouter();
  const { tab: tabParam } = useLocalSearchParams<{ tab?: string }>();
  const { api, actor, demoDate } = useApp();
  const { language, t, font, interpolate } = useI18n();
  const modApi = useMemo(() => createModulesApi(api), [api]);
  const adminApi = useMemo(() => createAdminApi(api), [api]);

  const [tab, setTab] = useState<LeadershipTab>(
    tabParam === 'money' || tabParam === 'academics' || tabParam === 'people'
      ? tabParam
      : 'overview',
  );
  const [orgSummary, setOrgSummary] = useState<OrganisationAttendanceSummary | null>(null);
  const [branchSummary, setBranchSummary] = useState<BranchAttendanceSummary | null>(null);
  const [ops, setOps] = useState<StaffOperationsResponse | null>(null);
  const [isSingleBranch, setIsSingleBranch] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<{ message: string; retry: () => void } | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  // Create exam sheet
  const [examOpen, setExamOpen] = useState(false);
  const [exName, setExName] = useState('Unit Test 2');
  const [exSubject, setExSubject] = useState('');
  const [exMaxMarks, setExMaxMarks] = useState('50');
  const [exDateOverride, setExDate] = useState<SchoolDate | null>(null);
  const exDate = exDateOverride ?? addDaysToSchoolDate(demoDate, 7);

  // Create fee / discount sheet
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
      if (actor.activeRole === 'owner') {
        const res = await api.getLeadershipOverview(actor, demoDate);
        setOrgSummary(res.summary);
        setIsSingleBranch(res.isSingleBranch);
        setBranchSummary(null);
      } else if (actor.activeRole === 'principal' && actor.activeBranchId) {
        const res = await api.getLeadershipBranch(actor, actor.activeBranchId, demoDate);
        setBranchSummary(res.summary);
        setIsSingleBranch(res.isSingleBranch);
        setOrgSummary(null);
      }
      try {
        const opsRes = await modApi.getStaffOperations(actor, demoDate);
        setOps(opsRes);
      } catch {
        // Keep attendance dashboard functional in isolated tests.
      }
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.common.serverUnreachableBody);
    } finally {
      setLoading(false);
    }
  }, [actor, api, demoDate, modApi, t.common.serverUnreachableBody]);

  useAutoRefresh(loadData, Boolean(actor), 5000);

  if (!actor || (actor.activeRole !== 'owner' && actor.activeRole !== 'principal')) {
    return (
      <Screen onBack={() => router.replace('/')}>
        <AccessDeniedState />
      </Screen>
    );
  }

  const activeCounts: AttendanceCounts | null =
    orgSummary?.counts ?? branchSummary?.counts ?? null;
  const registersSubmitted =
    orgSummary?.registersSubmitted ?? branchSummary?.registersSubmitted ?? 0;
  const sectionsTotal = orgSummary?.sectionsTotal ?? branchSummary?.sectionsTotal ?? 0;

  const title = orgSummary
    ? orgSummary.organisationName
    : branchSummary
      ? branchSummary.branchName
      : t.leadership.overviewTitle;

  const singleBranchSections =
    orgSummary && isSingleBranch ? orgSummary.branches[0]?.sections ?? [] : [];

  const handlePublishMarks = async (sectionId: string, examName: string, subject: string) => {
    setSaveError(null);
    try {
      await modApi.publishExamMarks(actor, { sectionId, examName, subject });
      triggerSuccessHaptic();
      setFeedback(
        interpolate(t.leadership.publishedMarksFeedback, { exam: examName, subject }),
      );
      await loadData();
    } catch (err) {
      setSaveError({
        message: err instanceof Error ? err.message : t.common.serverUnreachableBody,
        retry: () => void handlePublishMarks(sectionId, examName, subject),
      });
    }
  };

  const handleReviewStaffLeave = async (leaveId: string, approve: boolean) => {
    setSaveError(null);
    try {
      await modApi.reviewStaffLeave(actor, leaveId, approve);
      triggerSuccessHaptic();
      setFeedback(
        approve ? t.leadership.leaveApprovedFeedback : t.leadership.leaveDeclinedFeedback,
      );
      await loadData();
    } catch (err) {
      setSaveError({
        message: err instanceof Error ? err.message : t.common.serverUnreachableBody,
        retry: () => void handleReviewStaffLeave(leaveId, approve),
      });
    }
  };

  const handleAssignSubstitute = async (periodId: string, substitutePersonId: string) => {
    setSaveError(null);
    try {
      await modApi.assignSubstitute(actor, { periodId, substitutePersonId });
      triggerSuccessHaptic();
      setFeedback(t.leadership.substituteAssignedFeedback);
      await loadData();
    } catch (err) {
      setSaveError({
        message: err instanceof Error ? err.message : t.common.serverUnreachableBody,
        retry: () => void handleAssignSubstitute(periodId, substitutePersonId),
      });
    }
  };

  const handlePayslipAction = async (payslipId: string, action: 'release' | 'mark_paid') => {
    setSaveError(null);
    try {
      await modApi.updatePayslip(actor, payslipId, {
        action,
        paymentReference: action === 'mark_paid' ? 'NEFT-SETTLED' : undefined,
      });
      triggerSuccessHaptic();
      setFeedback(
        action === 'release'
          ? t.leadership.payslipReleasedFeedback
          : t.leadership.payslipSettledFeedback,
      );
      await loadData();
    } catch (err) {
      setSaveError({
        message: err instanceof Error ? err.message : t.common.serverUnreachableBody,
        retry: () => void handlePayslipAction(payslipId, action),
      });
    }
  };

  const handleCreateExam = async () => {
    const maxM = Number(exMaxMarks);
    if (exName.trim().length < 2 || exSubject.trim().length < 2 || !maxM || saving) return;
    setSaving(true);
    setSaveError(null);
    try {
      await adminApi.createExamSheet({
        sectionId: LAKEVIEW_IDS.secMadhapur7A,
        examName: exName.trim(),
        subject: exSubject.trim(),
        maxMarks: maxM,
        examDate: exDate,
      });
      setExamOpen(false);
      setExSubject('');
      triggerSuccessHaptic();
      setFeedback(t.partD.examCreatedFeedback);
      await loadData();
    } catch (err) {
      setSaveError({
        message: err instanceof Error ? err.message : t.common.serverUnreachableBody,
        retry: () => void handleCreateExam(),
      });
    } finally {
      setSaving(false);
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

  const pendingExamSheetsCount =
    ops?.submittedExamGroups.filter((g) => g.pendingCount > 0).length ?? 0;
  const pendingAttentionCount =
    (ops?.people.uncoveredPeriods.length ?? 0) +
    (ops?.people.staffLeaves.filter((l) => l.status === 'pending').length ?? 0) +
    pendingExamSheetsCount;

  const tabs: TabItem[] = [
    { key: 'overview', label: t.tabs.overview, icon: 'grid-outline', activeIcon: 'grid' },
    { key: 'money', label: t.tabs.money, icon: 'wallet-outline', activeIcon: 'wallet' },
    {
      key: 'academics',
      label: t.tabs.academics,
      icon: 'ribbon-outline',
      activeIcon: 'ribbon',
      badgeCount: pendingExamSheetsCount,
    },
    {
      key: 'people',
      label: t.tabs.people,
      icon: 'people-outline',
      activeIcon: 'people',
      badgeCount:
        (ops?.people.uncoveredPeriods.length ?? 0) +
        (ops?.people.staffLeaves.filter((l) => l.status === 'pending').length ?? 0),
    },
  ];

  const heroHeader =
    tab === 'overview' ? (
      <BookmarkHeader
        eyebrow={title}
        subtitle={formatSchoolDate(demoDate, language)}
        onOpenProfile={() => setProfileOpen(true)}
      >
        {activeCounts ? (
          <View style={styles.heroRingRow}>
            <AttendanceRing
              ratePercent={activeCounts.ratePercent}
              label={formatAttendanceRate(activeCounts.ratePercent)}
              size={92}
              onDark
            />
            <View style={styles.heroRingStats}>
              <Text style={[styles.heroRingBig, { fontFamily: font('bold') }]}>
                {interpolate(t.leadership.hereBig, {
                  here: activeCounts.attending,
                  total: activeCounts.enrolled,
                })}
              </Text>
              <Text style={[styles.heroRingSub, { fontFamily: font('medium') }]}>
                {activeCounts.markedForRate === 0
                  ? `${formatAttendanceRate(null)} · ${t.leadership.noRegistersYet}`
                  : interpolate(t.leadership.rateOfMarked, {
                      rate: formatAttendanceRate(activeCounts.ratePercent),
                      marked: activeCounts.markedForRate,
                    })}
              </Text>
              <Text style={[styles.heroRingMeta, { fontFamily: font('regular') }]}>
                {interpolate(t.leadership.registersSent, {
                  sent: registersSubmitted,
                  total: sectionsTotal,
                })}
              </Text>
            </View>
          </View>
        ) : null}
      </BookmarkHeader>
    ) : undefined;

  return (
    <Screen
      title={title}
      subtitle={formatSchoolDate(demoDate, language)}
      heroHeader={heroHeader}
      onOpenProfile={() => setProfileOpen(true)}
      refreshing={loading}
      onRefresh={() => void loadData()}
      bottomTabs={
        <BottomTabBar
          tabs={tabs}
          activeKey={tab}
          onSelect={(k) => setTab(k as LeadershipTab)}
        />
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

      {loading && !activeCounts ? <LoadingState /> : null}
      {error && !activeCounts ? (
        <ErrorState message={error} onRetry={() => void loadData()} />
      ) : null}

      {/* TAB 1: OVERVIEW — Bookmark ring hero above, raised Needs Attention card, bar per class/branch, money collected vs due, More */}
      {tab === 'overview' && activeCounts ? (
        <>
          {pendingAttentionCount > 0 ? (
            <ActionCard>
              <SectionHeader title={t.leadership.needsAttention} icon="alert-circle-outline" />
              {ops?.people.uncoveredPeriods.length ? (
                <Pressable onPress={() => setTab('people')}>
                  <Text
                    style={[
                      styles.body,
                      { fontFamily: font('semibold'), color: COLORS.orangeAction },
                    ]}
                  >
                    {interpolate(t.leadership.uncoveredAttention, {
                      count: ops.people.uncoveredPeriods.length,
                    })}
                  </Text>
                </Pressable>
              ) : null}
              {ops?.people.staffLeaves.filter((l) => l.status === 'pending').length ? (
                <Pressable onPress={() => setTab('people')}>
                  <Text
                    style={[
                      styles.body,
                      { fontFamily: font('semibold'), color: COLORS.orangeAction },
                    ]}
                  >
                    {interpolate(t.leadership.staffLeavesAttention, {
                      count: ops.people.staffLeaves.filter((l) => l.status === 'pending').length,
                    })}
                  </Text>
                </Pressable>
              ) : null}
              {pendingExamSheetsCount > 0 ? (
                <Pressable onPress={() => setTab('academics')}>
                  <Text
                    style={[
                      styles.body,
                      { fontFamily: font('semibold'), color: COLORS.orangeAction },
                    ]}
                  >
                    {interpolate(t.leadership.examSheetsAttention, {
                      count: pendingExamSheetsCount,
                    })}
                  </Text>
                </Pressable>
              ) : null}
            </ActionCard>
          ) : null}

          {orgSummary && !isSingleBranch ? (
            <View style={styles.group}>
              <SectionHeader title={t.leadership.branchesHeading} />
              {orgSummary.branches.map((branch, idx) => (
                <Pressable
                  key={branch.branchId}
                  accessibilityRole="button"
                  onPress={() => router.push(`/leadership/branch/${branch.branchId}`)}
                  style={({ pressed }) => [
                    styles.barRow,
                    idx < orgSummary.branches.length - 1 && styles.rowBorder,
                    pressed && styles.rowPressed,
                  ]}
                >
                  <View style={styles.betweenRow}>
                    <Text style={[styles.rowTitle, { fontFamily: font('semibold') }]}>
                      {branch.branchName}
                    </Text>
                    <View style={styles.barRightMeta}>
                      <Text style={[styles.rowSub, { fontFamily: font('semibold') }]}>
                        {`${interpolate(t.leadership.hereBig, {
                          here: branch.counts.attending,
                          total: branch.counts.enrolled,
                        })} · ${formatAttendanceRate(branch.counts.ratePercent)}`}
                      </Text>
                      <Ionicons name="chevron-forward" size={18} color={COLORS.muted} />
                    </View>
                  </View>
                  <ProgressBarLine percent={branch.counts.ratePercent} />
                </Pressable>
              ))}
            </View>
          ) : (
            <View style={styles.group}>
              <SectionHeader title={t.leadership.sectionsHeading} />
              {(branchSummary?.sections ?? singleBranchSections).map((sec, idx, arr) => (
                <Pressable
                  key={sec.sectionId}
                  accessibilityRole="button"
                  onPress={() => router.push(`/leadership/section/${sec.sectionId}`)}
                  style={({ pressed }) => [
                    styles.barRow,
                    idx < arr.length - 1 && styles.rowBorder,
                    pressed && styles.rowPressed,
                  ]}
                >
                  <View style={styles.betweenRow}>
                    <Text style={[styles.rowTitle, { fontFamily: font('semibold') }]}>
                      {interpolate(t.leadership.sectionTitle, { section: sec.sectionName })}
                    </Text>
                    <View style={styles.barRightMeta}>
                      <Text style={[styles.rowSub, { fontFamily: font('semibold') }]}>
                        {sec.registerStatus === 'not_submitted'
                          ? t.teacher.notMarkedYet
                          : `${interpolate(t.leadership.hereBig, {
                              here: sec.counts.attending,
                              total: sec.counts.enrolled,
                            })} · ${formatAttendanceRate(sec.counts.ratePercent)}`}
                      </Text>
                      <Ionicons name="chevron-forward" size={18} color={COLORS.muted} />
                    </View>
                  </View>
                  <ProgressBarLine
                    percent={sec.registerStatus === 'not_submitted' ? null : sec.counts.ratePercent}
                  />
                </Pressable>
              ))}
            </View>
          )}

          {/* Money collected against money due */}
          {ops ? (
            <View style={styles.group}>
              <SectionHeader title={t.leadership.moneyOverviewHeading} icon="wallet-outline" />
              <Pressable onPress={() => setTab('money')}>
                <MoneyComparisonBar
                  collected={ops.finance.totalCollected}
                  outstanding={ops.finance.totalOutstanding}
                  collectedLabel={t.leadership.feesCollected}
                  dueLabel={t.leadership.outstandingDue}
                  collectedValue={formatINR(ops.finance.totalCollected)}
                  dueValue={formatINR(ops.finance.totalOutstanding)}
                />
              </Pressable>
            </View>
          ) : null}

          <View style={styles.metricsGrid}>
            <StatTile label={t.status.unmarked} value={String(activeCounts.unmarked)} />
            <StatTile label={t.status.absent} value={String(activeCounts.absent)} tone="danger" />
            <StatTile label={t.status.late} value={String(activeCounts.late)} tone="warn" />
            <StatTile
              label={t.status.approved_leave}
              value={String(activeCounts.approvedLeave)}
            />
          </View>

          <View style={styles.group}>
            <SectionHeader title={t.common.moreHeading} />
            <View>
              <DividerRow
                icon="construct-outline"
                title={t.partD.openSetupBtn}
                onPress={() => router.push('/setup')}
              />
              <DividerRow
                icon="calendar-outline"
                title={t.leadership.calendarSyllabusBtn}
                onPress={() => router.push('/tools?initialTab=academics')}
              />
              <DividerRow
                icon="settings-outline"
                title={t.leadership.importWhatsappSettingsBtn}
                onPress={() => router.push('/tools?initialTab=admin')}
                isLast
              />
            </View>
          </View>
        </>
      ) : null}

      {/* TAB 2: MONEY */}
      {tab === 'money' && ops ? (
        <>
          <View style={styles.metricsGrid}>
            <StatTile
              label={t.leadership.feesCollected}
              value={formatINR(ops.finance.totalCollected)}
              tone="good"
            />
            <StatTile
              label={t.leadership.outstandingDue}
              value={formatINR(ops.finance.totalOutstanding)}
              tone="warn"
            />
            <StatTile
              label={t.leadership.netBilled}
              value={formatINR(ops.finance.totalBilled)}
            />
            <StatTile
              label={t.leadership.expensesLabel}
              value={formatINR(ops.finance.totalExpenses)}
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
            <SectionHeader title={t.leadership.pendingStudentBalances} icon="wallet-outline" />
            {ops.finance.feeItems
              .filter((f) => f.balance > 0)
              .map((f) => (
                <SurfaceCard key={f.id}>
                  <View style={styles.betweenRow}>
                    <View style={styles.flex}>
                      <Text style={[styles.rowTitle, { fontFamily: font('semibold') }]}>
                        {f.studentName}
                      </Text>
                      <Text style={[styles.subLine, { fontFamily: font('regular') }]}>
                        {`${f.branchName} · ${interpolate(t.common.classWithSection, {
                          section: f.sectionName,
                        })} · ${interpolate(t.common.dueWithDate, {
                          date: formatShortSchoolDate(f.dueDate, language),
                        })}`}
                      </Text>
                    </View>
                    <Text style={[styles.rateLine, { fontFamily: font('bold') }]}>
                      {formatINR(f.balance)}
                    </Text>
                  </View>
                </SurfaceCard>
              ))}
          </View>

          <View style={styles.group}>
            <SectionHeader title={t.leadership.campusExpenses} icon="receipt-outline" />
            {ops.finance.expenses.map((exp) => (
              <SurfaceCard key={exp.id}>
                <View style={styles.betweenRow}>
                  <View style={styles.flex}>
                    <Text style={[styles.body, { fontFamily: font('semibold') }]}>
                      {exp.category}
                    </Text>
                    <Text style={[styles.subLine, { fontFamily: font('regular') }]}>
                      {`${exp.branchName} · ${exp.payee} · ${formatShortSchoolDate(exp.date, language)}`}
                    </Text>
                  </View>
                  <Text style={[styles.body, { fontFamily: font('bold') }]}>
                    {formatINR(exp.amount)}
                  </Text>
                </View>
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
                      <Text style={[styles.rowTitle, { fontFamily: font('semibold') }]}>
                        {r.receiptNumber}
                      </Text>
                      <Text style={[styles.subLine, { fontFamily: font('regular') }]}>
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
                    <Text style={[styles.subLine, { fontFamily: font('regular') }]}>
                      {r.reversalReason}
                    </Text>
                  ) : null}
                </SurfaceCard>
              ))}
            </View>
          ) : null}
        </>
      ) : null}

      {/* TAB 3: ACADEMICS & REPORT CARD APPROVALS (Blocks half-entered sheets & shows missing students) */}
      {tab === 'academics' && ops ? (
        <View style={styles.group}>
          <SectionHeader
            title={t.leadership.examMarkSheetsHeading}
            subtitle={t.leadership.examMarkSheetsSub}
            icon="ribbon-outline"
          />
          <PrimaryButton
            label={t.partD.createExamBtn}
            icon="add-circle-outline"
            onPress={() => setExamOpen(true)}
          />
          {ops.submittedExamGroups.length === 0 ? (
            <EmptyState message={t.leadership.noExamSheetsSubmitted} />
          ) : (
            ops.submittedExamGroups.map((g) => {
              const missing = g.missingStudents ?? [];
              const enrolledCount = g.enrolledCount ?? g.pendingCount + g.publishedCount;
              const enteredCount = g.enteredCount ?? g.pendingCount + g.publishedCount;
              const isIncomplete = missing.length > 0;
              const isPublished = g.pendingCount === 0 && !isIncomplete && g.publishedCount > 0;

              return (
                <SurfaceCard key={`${g.sectionId}-${g.examName}-${g.subject}`}>
                  <View style={styles.betweenRow}>
                    <View style={styles.flex}>
                      <Text style={[styles.rowTitle, { fontFamily: font('semibold') }]}>
                        {`${g.examName} · ${g.subject}`}
                      </Text>
                      <Text style={[styles.subLine, { fontFamily: font('regular') }]}>
                        {`${g.branchName} · ${interpolate(t.common.classWithSection, {
                          section: g.sectionName,
                        })}`}
                      </Text>
                    </View>
                    <TagChip
                      label={
                        isPublished
                          ? t.labels.markPublished
                          : isIncomplete
                            ? interpolate(t.leadership.incompleteSheetTag, {
                                entered: enteredCount,
                                total: enrolledCount,
                              })
                            : interpolate(t.leadership.awaitingPublishTag, {
                                count: g.pendingCount,
                              })
                      }
                      tone={isPublished ? 'good' : isIncomplete ? 'danger' : 'warn'}
                    />
                  </View>

                  <Text style={[styles.subLine, { fontFamily: font('medium') }]}>
                    {interpolate(t.leadership.examProgressCount, {
                      entered: enteredCount,
                      total: enrolledCount,
                    })}
                  </Text>

                  {isIncomplete ? (
                    <View style={styles.missingBox}>
                      <Text style={[styles.missingText, { fontFamily: font('medium') }]}>
                        {interpolate(t.leadership.missingStudentsLabel, {
                          names: missing.join(', '),
                        })}
                      </Text>
                    </View>
                  ) : null}

                  {g.pendingCount > 0 ? (
                    <PrimaryButton
                      label={t.leadership.approvePublishBtn}
                      icon="checkmark-circle-outline"
                      disabled={isIncomplete}
                      onPress={() => void handlePublishMarks(g.sectionId, g.examName, g.subject)}
                    />
                  ) : null}
                </SurfaceCard>
              );
            })
          )}
        </View>
      ) : null}

      {/* TAB 4: PEOPLE, SUBSTITUTES & PAYROLL */}
      {tab === 'people' && ops ? (
        <>
          <View style={styles.group}>
            <SectionHeader title={t.leadership.staffLeaveRequests} icon="calendar-outline" />
            {ops.people.staffLeaves.length === 0 ? (
              <EmptyState message={t.leadership.noStaffLeaves} />
            ) : (
              ops.people.staffLeaves.map((lv) => (
                <SurfaceCard key={lv.id}>
                  <View style={styles.betweenRow}>
                    <Text style={[styles.rowTitle, { fontFamily: font('semibold'), flex: 1 }]}>
                      {`${lv.employeeName} · ${formatShortSchoolDate(lv.date, language)}`}
                    </Text>
                    <TagChip
                      label={formatLeaveStatusLabel(lv.status, t)}
                      tone={
                        lv.status === 'approved'
                          ? 'good'
                          : lv.status === 'declined'
                            ? 'danger'
                            : 'warn'
                      }
                    />
                  </View>
                  <Text style={[styles.body, { fontFamily: font('regular') }]}>
                    {`${formatLeaveTypeLabel(lv.leaveType, t)} — ${lv.reason}`}
                  </Text>
                  {lv.status === 'pending' ? (
                    <View style={styles.rowGap}>
                      <View style={styles.flex}>
                        <PrimaryButton
                          label={t.common.approve}
                          onPress={() => void handleReviewStaffLeave(lv.id, true)}
                        />
                      </View>
                      <View style={styles.flex}>
                        <SecondaryButton
                          label={t.common.decline}
                          onPress={() => void handleReviewStaffLeave(lv.id, false)}
                        />
                      </View>
                    </View>
                  ) : null}
                </SurfaceCard>
              ))
            )}
          </View>

          <View style={styles.group}>
            <SectionHeader
              title={t.leadership.uncoveredPeriodsHeading}
              icon="swap-horizontal-outline"
            />
            {ops.people.uncoveredPeriods.length === 0 ? (
              <EmptyState message={t.leadership.allClassesCovered} />
            ) : (
              ops.people.uncoveredPeriods.map((p) => (
                <SurfaceCard key={p.id} tone="soft">
                  <Text style={[styles.rowTitle, { fontFamily: font('semibold') }]}>
                    {`${interpolate(t.common.classWithSection, { section: p.sectionName })} · ${p.subject} (${p.startTime})`}
                  </Text>
                  <Text style={[styles.subLine, { fontFamily: font('regular') }]}>
                    {interpolate(t.leadership.regularTeacher, { name: p.teacherName })}
                  </Text>
                  {ops.people.substituteCandidates.map((cand) => (
                    <SecondaryButton
                      key={cand.personId}
                      label={interpolate(t.leadership.assignCandidateBtn, {
                        name: cand.fullName,
                      })}
                      icon="person-add-outline"
                      onPress={() => void handleAssignSubstitute(p.id, cand.personId)}
                    />
                  ))}
                </SurfaceCard>
              ))
            )}
          </View>

          <View style={styles.group}>
            <SectionHeader title={t.leadership.staffAttendanceToday} icon="time-outline" />
            <SurfaceCard>
              {ops.people.staffAttendance.map((sa, idx) => (
                <Pressable
                  key={sa.id}
                  onPress={() => router.push(`/leadership/employee/${sa.personId}`)}
                  style={[
                    styles.betweenRow,
                    idx < ops.people.staffAttendance.length - 1 && styles.rowBorder,
                    { paddingVertical: SPACING.xs },
                  ]}
                >
                  <View style={styles.flex}>
                    <Text style={[styles.body, { fontFamily: font('semibold') }]}>
                      {sa.employeeName}
                    </Text>
                    <Text style={[styles.subLine, { fontFamily: font('regular') }]}>
                      {interpolate(t.leadership.inOutLine, {
                        inTime: sa.checkInAt ?? '—',
                        outTime: sa.checkOutAt ?? t.common.onCampus,
                      })}
                    </Text>
                  </View>
                  <TagChip label={t.common.attended} tone="good" />
                </Pressable>
              ))}
            </SurfaceCard>
          </View>

          <View style={styles.group}>
            <SectionHeader
              title={t.leadership.salaryRegisterHeading}
              subtitle={t.leadership.salaryRegisterSub}
              icon="cash-outline"
            />
            {ops.people.payslips.map((slip) => (
              <SurfaceCard key={slip.id}>
                <View style={styles.betweenRow}>
                  <View style={styles.flex}>
                    <Text style={[styles.rowTitle, { fontFamily: font('semibold') }]}>
                      {slip.employeeName}
                    </Text>
                    <Text style={[styles.subLine, { fontFamily: font('regular') }]}>
                      {slip.designation}
                    </Text>
                  </View>
                  <Text style={[styles.rateLine, { fontFamily: font('bold') }]}>
                    {formatINR(slip.netPay)}
                  </Text>
                </View>
                <View style={styles.rowGap}>
                  <TagChip
                    label={formatPayslipApprovalLabel(slip.approvalStatus, t)}
                    tone={slip.approvalStatus === 'released' ? 'good' : 'warn'}
                  />
                  <TagChip
                    label={
                      slip.paymentStatus === 'paid'
                        ? t.labels.payslipPaid
                        : t.labels.payslipUnpaid
                    }
                    tone={slip.paymentStatus === 'paid' ? 'good' : 'warn'}
                  />
                </View>
                {slip.approvalStatus !== 'released' ? (
                  <SecondaryButton
                    label={t.leadership.releasePayslipBtn}
                    tone="soft"
                    onPress={() => void handlePayslipAction(slip.id, 'release')}
                  />
                ) : null}
                {slip.approvalStatus === 'released' && slip.paymentStatus !== 'paid' ? (
                  <SecondaryButton
                    label={t.leadership.recordSettlementBtn}
                    icon="checkmark-circle-outline"
                    onPress={() => void handlePayslipAction(slip.id, 'mark_paid')}
                  />
                ) : null}
              </SurfaceCard>
            ))}
          </View>
        </>
      ) : null}

      {/* Create Exam Sheet */}
      <BottomSheet
        visible={examOpen}
        title={t.partD.createExamTitle}
        onClose={() => setExamOpen(false)}
      >
        <FormField label={t.partD.examNameLabel} value={exName} onChangeText={setExName} />
        <FormField label={t.partD.subjectLabel} value={exSubject} onChangeText={setExSubject} />
        <FormField
          label={t.partD.maxMarksLabel}
          value={exMaxMarks}
          onChangeText={setExMaxMarks}
          keyboardType="numeric"
        />
        <DatePickerField
          label={t.partD.examDateLabel}
          value={exDate}
          baseDate={demoDate}
          onChange={setExDate}
        />
        <PrimaryButton
          label={t.partD.createExamBtn}
          loading={saving}
          onPress={() => void handleCreateExam()}
        />
      </BottomSheet>

      {/* Create Fee / Discount Sheet */}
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
  heroBlock: { gap: SPACING.xs },
  heroNumber: { fontSize: FONT_SIZES.hero, color: COLORS.ink },
  rateLine: { fontSize: FONT_SIZES.heading, color: COLORS.orangeAction },
  subLine: { fontSize: FONT_SIZES.label, color: COLORS.muted },
  body: { fontSize: FONT_SIZES.body, lineHeight: 24, color: COLORS.ink },
  metricsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: LAYOUT.insideGap },
  group: { gap: LAYOUT.insideGap },
  groupHeading: { fontSize: FONT_SIZES.heading, color: COLORS.ink },
  drillRow: {
    minHeight: 68,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    borderRadius: LAYOUT.cardRadius,
    borderWidth: 1,
    borderColor: COLORS.line,
    backgroundColor: COLORS.white,
  },
  rowPressed: { backgroundColor: COLORS.orangeSoft, borderColor: COLORS.orange },
  drillText: { flex: 1, gap: SPACING.tiny },
  rowTitle: { fontSize: FONT_SIZES.heading, color: COLORS.ink },
  rowSub: { fontSize: FONT_SIZES.body, color: COLORS.muted },
  rowBorder: { borderBottomWidth: 1, borderBottomColor: COLORS.line },
  missingBox: {
    padding: SPACING.sm,
    borderRadius: LAYOUT.cardRadius,
    backgroundColor: COLORS.status.absent.bg,
  },
  missingText: {
    fontSize: FONT_SIZES.label,
    lineHeight: 20,
    color: COLORS.status.absent.text,
  },
  heroRingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    paddingTop: SPACING.xs,
  },
  heroRingStats: {
    flex: 1,
    gap: 4,
  },
  heroRingBig: {
    fontSize: FONT_SIZES.title,
    color: COLORS.white,
  },
  heroRingSub: {
    fontSize: FONT_SIZES.body,
    color: 'rgba(255,255,255,0.92)',
  },
  heroRingMeta: {
    fontSize: FONT_SIZES.label,
    color: 'rgba(255,255,255,0.78)',
  },
  barRow: {
    paddingVertical: SPACING.sm,
    gap: SPACING.xs,
  },
  barRightMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.tiny,
  },
});
