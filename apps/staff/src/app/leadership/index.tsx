import { Ionicons } from '@expo/vector-icons';
import {
  AttendanceCounts,
  BranchAttendanceSummary,
  OrganisationAttendanceSummary,
  formatAttendanceRate,
  formatINR,
  formatSchoolDate,
  formatShortSchoolDate,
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
  SaveErrorBanner,
  Screen,
  SecondaryButton,
  SectionHeader,
  StaffOperationsResponse,
  StatTile,
  SurfaceCard,
  TabItem,
  TagChip,
  createModulesApi,
  formatLeaveStatusLabel,
  formatLeaveTypeLabel,
  formatPayslipApprovalLabel,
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

      {/* TAB 1: OVERVIEW */}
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
            </SurfaceCard>
          ) : null}

          <View style={styles.rowGap}>
            <View style={styles.flex}>
              <SecondaryButton
                label={t.leadership.calendarSyllabusBtn}
                icon="calendar-outline"
                onPress={() => router.push('/tools?initialTab=academics')}
              />
            </View>
            <View style={styles.flex}>
              <SecondaryButton
                label={t.leadership.importWhatsappSettingsBtn}
                icon="settings-outline"
                onPress={() => router.push('/tools?initialTab=admin')}
              />
            </View>
          </View>

          <View style={styles.metricsGrid}>
            <StatTile label={t.status.unmarked} value={String(activeCounts.unmarked)} />
            <StatTile label={t.status.absent} value={String(activeCounts.absent)} tone="danger" />
            <StatTile label={t.status.late} value={String(activeCounts.late)} tone="warn" />
            <StatTile
              label={t.status.approved_leave}
              value={String(activeCounts.approvedLeave)}
            />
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
                      {`${interpolate(t.leadership.hereBig, {
                        here: branch.counts.attending,
                        total: branch.counts.enrolled,
                      })} · ${formatAttendanceRate(branch.counts.ratePercent)}`}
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
                <View
                  key={sa.id}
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
                </View>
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
});
