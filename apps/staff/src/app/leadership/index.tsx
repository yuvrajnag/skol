import { Ionicons } from '@expo/vector-icons';
import {
  AttendanceCounts,
  BranchAttendanceSummary,
  OrganisationAttendanceSummary,
  formatAttendanceRate,
  formatINR,
  formatSchoolDate,
} from '@schoolchapter/domain';
import {
  AccessDeniedState,
  BottomTabBar,
  COLORS,
  EmptyState,
  ErrorState,
  FONT_SIZES,
  LAYOUT,
  LoadingState,
  PrimaryButton,
  ProfileSheet,
  SPACING,
  Screen,
  SecondaryButton,
  SectionHeader,
  StaffOperationsResponse,
  StatTile,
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
import { Pressable, StyleSheet, Text, View } from 'react-native';

type LeadershipTab = 'overview' | 'money' | 'academics' | 'people';

export default function LeadershipHomeScreen() {
  const router = useRouter();
  const { api, actor, demoDate } = useApp();
  const { language, t, font, interpolate } = useI18n();
  const modApi = useMemo(() => createModulesApi(api), [api]);

  const [tab, setTab] = useState<LeadershipTab>('overview');
  const [orgSummary, setOrgSummary] = useState<OrganisationAttendanceSummary | null>(null);
  const [branchSummary, setBranchSummary] = useState<BranchAttendanceSummary | null>(null);
  const [ops, setOps] = useState<StaffOperationsResponse | null>(null);
  const [isSingleBranch, setIsSingleBranch] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);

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
    await modApi.publishExamMarks(actor, { sectionId, examName, subject });
    setFeedback(`Published ${examName} · ${subject} to families.`);
    await loadData();
  };

  const handleReviewStaffLeave = async (leaveId: string, approve: boolean) => {
    await modApi.reviewStaffLeave(actor, leaveId, approve);
    setFeedback(
      approve
        ? 'Leave approved. Affected periods are now flagged for substitute cover.'
        : 'Leave request declined.',
    );
    await loadData();
  };

  const handleAssignSubstitute = async (periodId: string, substitutePersonId: string) => {
    await modApi.assignSubstitute(actor, { periodId, substitutePersonId });
    setFeedback('Substitute assigned and timetable updated everywhere.');
    await loadData();
  };

  const handlePayslipAction = async (
    payslipId: string,
    action: 'release' | 'mark_paid',
  ) => {
    await modApi.updatePayslip(actor, payslipId, {
      action,
      paymentReference: action === 'mark_paid' ? 'DEMO-NEFT-SETTLED' : undefined,
    });
    setFeedback(action === 'release' ? 'Payslip released privately to employee.' : 'Marked settled.');
    await loadData();
  };

  const pendingAttentionCount =
    (ops?.people.uncoveredPeriods.length ?? 0) +
    (ops?.people.staffLeaves.filter((l) => l.status === 'pending').length ?? 0) +
    (ops?.submittedExamGroups.filter((g) => g.pendingCount > 0).length ?? 0);

  const tabs: TabItem[] = [
    { key: 'overview', label: t.tabs.overview, icon: 'grid-outline', activeIcon: 'grid' },
    { key: 'money', label: t.tabs.money, icon: 'wallet-outline', activeIcon: 'wallet' },
    {
      key: 'academics',
      label: t.tabs.academics,
      icon: 'ribbon-outline',
      activeIcon: 'ribbon',
      badgeCount: ops?.submittedExamGroups.filter((g) => g.pendingCount > 0).length ?? 0,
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

  return (
    <Screen
      title={title}
      subtitle={formatSchoolDate(demoDate, language)}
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

      {/* TAB 1: OVERVIEW (Attendance Hero + Needs Attention + Branch/Section Drill-Down) */}
      {tab === 'overview' && activeCounts ? (
        <>
          <View style={styles.heroBlock}>
            <Text style={[styles.heroNumber, { fontFamily: font('bold') }]}>
              {interpolate(t.leadership.hereBig, {
                here: activeCounts.attending,
                total: activeCounts.enrolled,
              })}
            </Text>
            <Text style={[styles.rateLine, { fontFamily: font('semibold') }]}>
              {activeCounts.markedForRate === 0
                ? `${formatAttendanceRate(null)} · ${t.leadership.noRegistersYet}`
                : interpolate(t.leadership.rateOfMarked, {
                    rate: formatAttendanceRate(activeCounts.ratePercent),
                    marked: activeCounts.markedForRate,
                  })}
            </Text>
            <Text style={[styles.subLine, { fontFamily: font('regular') }]}>
              {interpolate(t.leadership.registersSent, {
                sent: registersSubmitted,
                total: sectionsTotal,
              })}
            </Text>
          </View>

          {pendingAttentionCount > 0 ? (
            <SurfaceCard tone="soft">
              <SectionHeader title="Needs attention" icon="alert-circle-outline" />
              {ops?.people.uncoveredPeriods.length ? (
                <Pressable onPress={() => setTab('people')}>
                  <Text style={[styles.body, { fontFamily: font('semibold'), color: COLORS.orangeAction }]}>
                    • {ops.people.uncoveredPeriods.length} uncovered period(s) need a substitute →
                  </Text>
                </Pressable>
              ) : null}
              {ops?.people.staffLeaves.filter((l) => l.status === 'pending').length ? (
                <Pressable onPress={() => setTab('people')}>
                  <Text style={[styles.body, { fontFamily: font('semibold'), color: COLORS.orangeAction }]}>
                    • {ops.people.staffLeaves.filter((l) => l.status === 'pending').length} staff
                    leave request(s) awaiting approval →
                  </Text>
                </Pressable>
              ) : null}
              {ops?.submittedExamGroups.filter((g) => g.pendingCount > 0).length ? (
                <Pressable onPress={() => setTab('academics')}>
                  <Text style={[styles.body, { fontFamily: font('semibold'), color: COLORS.orangeAction }]}>
                    • {ops.submittedExamGroups.filter((g) => g.pendingCount > 0).length} exam sheet(s)
                    ready to publish →
                  </Text>
                </Pressable>
              ) : null}
            </SurfaceCard>
          ) : null}

          <View style={styles.rowGap}>
            <View style={styles.flex}>
              <SecondaryButton
                label="Calendar & Syllabus"
                icon="calendar-outline"
                onPress={() => router.push('/tools?initialTab=academics')}
              />
            </View>
            <View style={styles.flex}>
              <SecondaryButton
                label="Import, WhatsApp & Settings"
                icon="settings-outline"
                onPress={() => router.push('/tools?initialTab=admin')}
              />
            </View>
          </View>

          <View style={styles.metricsGrid}>
            <StatTile label={t.status.unmarked} value={String(activeCounts.unmarked)} />
            <StatTile label={t.status.absent} value={String(activeCounts.absent)} tone="danger" />
            <StatTile label={t.status.late} value={String(activeCounts.late)} tone="warn" />
            <StatTile label={t.status.approved_leave} value={String(activeCounts.approvedLeave)} />
          </View>

          {orgSummary && !isSingleBranch ? (
            <View style={styles.group}>
              <Text style={[styles.groupHeading, { fontFamily: font('semibold') }]}>
                {t.leadership.branchesHeading}
              </Text>
              {orgSummary.branches.map((branch) => (
                <Pressable
                  key={branch.branchId}
                  accessibilityRole="button"
                  onPress={() => router.push(`/leadership/branch/${branch.branchId}`)}
                  style={({ pressed }) => [styles.drillRow, pressed && styles.rowPressed]}
                >
                  <View style={styles.drillText}>
                    <Text style={[styles.rowTitle, { fontFamily: font('semibold') }]}>
                      {branch.branchName}
                    </Text>
                    <Text style={[styles.rowSub, { fontFamily: font('regular') }]}>
                      {interpolate(t.leadership.hereBig, {
                        here: branch.counts.attending,
                        total: branch.counts.enrolled,
                      })}{' '}
                      · {formatAttendanceRate(branch.counts.ratePercent)}
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={20} color={COLORS.orange} />
                </Pressable>
              ))}
            </View>
          ) : (
            <View style={styles.group}>
              <Text style={[styles.groupHeading, { fontFamily: font('semibold') }]}>
                {t.leadership.sectionsHeading}
              </Text>
              {(branchSummary?.sections ?? singleBranchSections).map((sec) => (
                <Pressable
                  key={sec.sectionId}
                  accessibilityRole="button"
                  onPress={() => router.push(`/leadership/section/${sec.sectionId}`)}
                  style={({ pressed }) => [styles.drillRow, pressed && styles.rowPressed]}
                >
                  <View style={styles.drillText}>
                    <Text style={[styles.rowTitle, { fontFamily: font('semibold') }]}>
                      {interpolate(t.leadership.sectionTitle, { section: sec.sectionName })}
                    </Text>
                    <Text style={[styles.rowSub, { fontFamily: font('regular') }]}>
                      {sec.registerStatus === 'not_submitted'
                        ? t.teacher.notMarkedYet
                        : `${interpolate(t.leadership.hereBig, {
                            here: sec.counts.attending,
                            total: sec.counts.enrolled,
                          })} · ${formatAttendanceRate(sec.counts.ratePercent)}`}
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={20} color={COLORS.orange} />
                </Pressable>
              ))}
            </View>
          )}
        </>
      ) : null}

      {/* TAB 2: MONEY (Fees, Collections, Dues, Expenses) */}
      {tab === 'money' && ops ? (
        <>
          <View style={styles.metricsGrid}>
            <StatTile
              label="Fees collected"
              value={formatINR(ops.finance.totalCollected)}
              tone="good"
            />
            <StatTile
              label="Outstanding due"
              value={formatINR(ops.finance.totalOutstanding)}
              tone="warn"
            />
            <StatTile label="Net billed" value={formatINR(ops.finance.totalBilled)} />
            <StatTile label="Expenses" value={formatINR(ops.finance.totalExpenses)} />
          </View>

          <View style={styles.group}>
            <SectionHeader title="Pending student balances" icon="wallet-outline" />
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
                        {f.branchName} · Class {f.sectionName} · Due {f.dueDate}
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
            <SectionHeader title="Campus expenses" icon="receipt-outline" />
            {ops.finance.expenses.map((exp) => (
              <SurfaceCard key={exp.id}>
                <View style={styles.betweenRow}>
                  <View style={styles.flex}>
                    <Text style={[styles.body, { fontFamily: font('semibold') }]}>
                      {exp.category}
                    </Text>
                    <Text style={[styles.subLine, { fontFamily: font('regular') }]}>
                      {exp.branchName} · {exp.payee} · {exp.date}
                    </Text>
                  </View>
                  <Text style={[styles.body, { fontFamily: font('bold') }]}>
                    {formatINR(exp.amount)}
                  </Text>
                </View>
              </SurfaceCard>
            ))}
          </View>
        </>
      ) : null}

      {/* TAB 3: ACADEMICS & REPORT CARD APPROVALS */}
      {tab === 'academics' && ops ? (
        <View style={styles.group}>
          <SectionHeader
            title="Exam mark sheets & release"
            subtitle="Approve submitted mark sheets to publish report cards to families."
            icon="ribbon-outline"
          />
          {ops.submittedExamGroups.length === 0 ? (
            <EmptyState message="No exam sheets submitted yet." />
          ) : (
            ops.submittedExamGroups.map((g) => (
              <SurfaceCard key={`${g.sectionId}-${g.examName}-${g.subject}`}>
                <View style={styles.betweenRow}>
                  <View style={styles.flex}>
                    <Text style={[styles.rowTitle, { fontFamily: font('semibold') }]}>
                      {g.examName} · {g.subject}
                    </Text>
                    <Text style={[styles.subLine, { fontFamily: font('regular') }]}>
                      {g.branchName} · Class {g.sectionName}
                    </Text>
                  </View>
                  <TagChip
                    label={g.pendingCount > 0 ? `${g.pendingCount} awaiting` : 'Published'}
                    tone={g.pendingCount > 0 ? 'warn' : 'good'}
                  />
                </View>
                {g.pendingCount > 0 ? (
                  <PrimaryButton
                    label="Approve & publish to families"
                    icon="checkmark-circle-outline"
                    onPress={() => void handlePublishMarks(g.sectionId, g.examName, g.subject)}
                  />
                ) : null}
              </SurfaceCard>
            ))
          )}
        </View>
      ) : null}

      {/* TAB 4: PEOPLE, SUBSTITUTES & PAYROLL */}
      {tab === 'people' && ops ? (
        <>
          {/* Staff Leave Approvals */}
          <View style={styles.group}>
            <SectionHeader title="Staff leave requests" icon="calendar-outline" />
            {ops.people.staffLeaves.length === 0 ? (
              <EmptyState message="No staff leave requests right now." />
            ) : (
              ops.people.staffLeaves.map((lv) => (
                <SurfaceCard key={lv.id}>
                  <View style={styles.betweenRow}>
                    <Text style={[styles.rowTitle, { fontFamily: font('semibold') }]}>
                      {lv.employeeName} · {lv.date}
                    </Text>
                    <TagChip
                      label={lv.status}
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
                    {lv.leaveType} leave — {lv.reason}
                  </Text>
                  {lv.status === 'pending' ? (
                    <View style={styles.rowGap}>
                      <View style={styles.flex}>
                        <PrimaryButton
                          label="Approve"
                          onPress={() => void handleReviewStaffLeave(lv.id, true)}
                        />
                      </View>
                      <View style={styles.flex}>
                        <SecondaryButton
                          label="Decline"
                          onPress={() => void handleReviewStaffLeave(lv.id, false)}
                        />
                      </View>
                    </View>
                  ) : null}
                </SurfaceCard>
              ))
            )}
          </View>

          {/* Uncovered Periods -> Substitute Cover */}
          <View style={styles.group}>
            <SectionHeader title="Classes needing substitute cover" icon="swap-horizontal-outline" />
            {ops.people.uncoveredPeriods.length === 0 ? (
              <EmptyState message="All scheduled classes are covered." />
            ) : (
              ops.people.uncoveredPeriods.map((p) => (
                <SurfaceCard key={p.id} tone="soft">
                  <Text style={[styles.rowTitle, { fontFamily: font('semibold') }]}>
                    Class {p.sectionName} · {p.subject} ({p.startTime})
                  </Text>
                  <Text style={[styles.subLine, { fontFamily: font('regular') }]}>
                    Regular teacher: {p.teacherName}
                  </Text>
                  {ops.people.substituteCandidates.map((cand) => (
                    <SecondaryButton
                      key={cand.personId}
                      label={`Assign ${cand.fullName}`}
                      icon="person-add-outline"
                      onPress={() => void handleAssignSubstitute(p.id, cand.personId)}
                    />
                  ))}
                </SurfaceCard>
              ))
            )}
          </View>

          {/* Staff Check-ins Today */}
          <View style={styles.group}>
            <SectionHeader title="Staff attendance today" icon="time-outline" />
            <SurfaceCard>
              {ops.people.staffAttendance.map((sa, idx) => (
                <View
                  key={sa.id}
                  style={[
                    styles.betweenRow,
                    idx < ops.people.staffAttendance.length - 1 && styles.rowBorder,
                    { paddingVertical: SPACING.xs },
                  ]}
                >
                  <View>
                    <Text style={[styles.body, { fontFamily: font('semibold') }]}>
                      {sa.employeeName}
                    </Text>
                    <Text style={[styles.subLine, { fontFamily: font('regular') }]}>
                      In {sa.checkInAt ?? '—'} · Out {sa.checkOutAt ?? 'On campus'}
                    </Text>
                  </View>
                  <TagChip label="Attended" tone="good" />
                </View>
              ))}
            </SurfaceCard>
          </View>

          {/* Monthly Payroll (June 2027) */}
          <View style={styles.group}>
            <SectionHeader
              title="Salary register · June 2027"
              subtitle="Release payslip and external payment settlement are tracked separately."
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
                    label={slip.approvalStatus}
                    tone={slip.approvalStatus === 'released' ? 'good' : 'warn'}
                  />
                  <TagChip
                    label={slip.paymentStatus === 'paid' ? 'Paid' : 'Unpaid'}
                    tone={slip.paymentStatus === 'paid' ? 'good' : 'warn'}
                  />
                </View>
                {slip.approvalStatus !== 'released' ? (
                  <SecondaryButton
                    label="Release payslip"
                    tone="soft"
                    onPress={() => void handlePayslipAction(slip.id, 'release')}
                  />
                ) : null}
                {slip.approvalStatus === 'released' && slip.paymentStatus !== 'paid' ? (
                  <SecondaryButton
                    label="Record external settlement (Paid)"
                    icon="checkmark-circle-outline"
                    onPress={() => void handlePayslipAction(slip.id, 'mark_paid')}
                  />
                ) : null}
              </SurfaceCard>
            ))}
          </View>
        </>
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
});
