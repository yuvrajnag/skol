import { formatINR } from '@schoolchapter/domain';
import {
  AccessDeniedState,
  BottomTabBar,
  COLORS,
  ErrorState,
  FONT_SIZES,
  FormField,
  LAYOUT,
  LoadingState,
  PrimaryButton,
  SPACING,
  Screen,
  SecondaryButton,
  SectionHeader,
  StaffExtendedResponse,
  StatTile,
  SurfaceCard,
  TabItem,
  TagChip,
  createExtendedApi,
  useApp,
  useAutoRefresh,
  useI18n,
} from '@schoolchapter/ui';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useMemo, useState } from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';

type ToolsTab = 'academics' | 'import' | 'staff' | 'admin';

const SAMPLE_CSV = [
  'Admission ID,Name,Grade,Section,Roll,Guardian,Language',
  '00071,Diya Rao,7,A,02,S. Rao,Telugu',
  '00095,Rithvik Naidu,7,A,07,P. Naidu,Telugu',
  '00096,Anvitha Sharma,7,A,08,,English',
  ',Missing Admission ID,7,A,09,Parent,English',
].join('\n');

export default function StaffToolsHubScreen() {
  const router = useRouter();
  const { initialTab } = useLocalSearchParams<{ initialTab?: string }>();
  const { api, actor, demoDate } = useApp();
  const { font } = useI18n();
  const extApi = useMemo(() => createExtendedApi(api), [api]);

  const [tab, setTab] = useState<ToolsTab>(
    initialTab === 'import' || initialTab === 'staff' || initialTab === 'admin'
      ? initialTab
      : 'academics',
  );
  const [data, setData] = useState<StaffExtendedResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Import CSV preview state
  const [csvInput, setCsvInput] = useState(SAMPLE_CSV);
  const [importPreview, setImportPreview] = useState<{
    rows: {
      rowNumber: number;
      admissionId: string;
      fullName: string;
      status: string;
      issue?: string;
    }[];
    counts: Record<string, number>;
  } | null>(null);

  const load = useCallback(async () => {
    if (!actor) return;
    try {
      const res = await extApi.getStaffExtended(actor, demoDate);
      setData(res);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load operations hub');
    } finally {
      setLoading(false);
    }
  }, [actor, demoDate, extApi]);

  useAutoRefresh(load, Boolean(actor), 10000);

  if (!actor || actor.activeContext !== 'staff') {
    return (
      <Screen onBack={() => router.back()}>
        <AccessDeniedState />
      </Screen>
    );
  }

  const isLeader = actor.activeRole === 'principal' || actor.activeRole === 'owner';

  const handleCycleChapter = async (
    chapterId: string,
    current: 'planned' | 'in_progress' | 'covered' | 'needs_revision',
  ) => {
    const order: ('planned' | 'in_progress' | 'covered' | 'needs_revision')[] = [
      'planned',
      'in_progress',
      'covered',
      'needs_revision',
    ];
    const next = order[(order.indexOf(current) + 1) % order.length]!;
    await extApi.updateSyllabusChapter(actor, chapterId, { status: next });
    setFeedback(`Syllabus chapter moved to ${next.replace('_', ' ')}.`);
    await load();
  };

  const handleToggleExamPortion = async (chapterId: string, included: boolean) => {
    await extApi.updateSyllabusChapter(actor, chapterId, { includedInNextExam: !included });
    setFeedback(!included ? 'Added to Unit Test 2 portion.' : 'Removed from Unit Test 2 portion.');
    await load();
  };

  const handlePreviewImport = async () => {
    try {
      const res = await extApi.previewCsvImport(actor, csvInput);
      setImportPreview(res);
      setFeedback('CSV preview ready — leading zeros preserved & duplicates checked.');
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Import preview failed');
    }
  };

  const handleAdvancePayroll = async (
    nextStage: 'validated' | 'approved' | 'released' | 'settled',
  ) => {
    try {
      await extApi.advancePayrollClose(actor, nextStage);
      setFeedback(`Payroll stage moved to ${nextStage}.`);
      await load();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Could not advance payroll');
    }
  };

  const handleSimulateWhatsApp = async () => {
    try {
      const res = await extApi.simulateWhatsAppReminders(actor);
      setFeedback(
        `Simulated ${res.delivered} delivered, ${res.suppressed} suppressed · ₹${res.totalCostInr.toFixed(3)} deducted from demo wallet.`,
      );
      await load();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Simulation failed');
    }
  };

  const tabs: TabItem[] = [
    { key: 'academics', label: 'Calendar', icon: 'calendar-outline', activeIcon: 'calendar' },
    { key: 'import', label: 'Import', icon: 'cloud-upload-outline', activeIcon: 'cloud-upload' },
    { key: 'staff', label: 'Staff', icon: 'people-outline', activeIcon: 'people' },
    { key: 'admin', label: 'Admin', icon: 'settings-outline', activeIcon: 'settings' },
  ];

  return (
    <Screen
      title={
        tab === 'academics'
          ? 'Calendar & Syllabus'
          : tab === 'import'
            ? 'Import & Setup'
            : tab === 'staff'
              ? 'Staff & Payroll Close'
              : 'WhatsApp, Reports & Settings'
      }
      onBack={() => router.back()}
      refreshing={loading}
      onRefresh={() => void load()}
      bottomTabs={
        <BottomTabBar tabs={tabs} activeKey={tab} onSelect={(k) => setTab(k as ToolsTab)} />
      }
    >
      {feedback ? (
        <SurfaceCard tone="soft">
          <Text style={[styles.body, { fontFamily: font('semibold'), color: COLORS.orangeAction }]}>
            {feedback}
          </Text>
        </SurfaceCard>
      ) : null}

      {loading && !data ? <LoadingState /> : null}
      {error && !data ? <ErrorState message={error} onRetry={() => void load()} /> : null}

      {/* TAB 1: SCHOOL CALENDAR, SYLLABUS TRACKER & STUDY LIBRARY */}
      {data && tab === 'academics' ? (
        <>
          <View style={styles.group}>
            <SectionHeader
              title="School Calendar"
              subtitle={`Next working school day: ${data.nextWorkingDate}`}
              icon="calendar-outline"
            />
            {data.calendarEvents.map((ev) => (
              <SurfaceCard key={ev.id}>
                <View style={styles.between}>
                  <TagChip label={ev.category.replace('_', ' ')} tone="orange" />
                  <Text style={[styles.accentText, { fontFamily: font('semibold') }]}>{ev.date}</Text>
                </View>
                <Text style={[styles.heading, { fontFamily: font('semibold') }]}>{ev.title}</Text>
                {ev.location ? (
                  <Text style={[styles.muted, { fontFamily: font('regular') }]}>{ev.location}</Text>
                ) : null}
              </SurfaceCard>
            ))}
          </View>

          <View style={styles.group}>
            <SectionHeader
              title="Syllabus & exam portions"
              subtitle="Tap status to advance; exam portion is always an explicit choice."
              icon="list-outline"
            />
            {data.syllabusChapters.map((ch) => (
              <SurfaceCard key={ch.id}>
                <View style={styles.between}>
                  <TagChip label={ch.subject} tone="orange" />
                  <TagChip
                    label={ch.status.replace('_', ' ')}
                    tone={ch.status === 'covered' ? 'good' : 'warn'}
                  />
                </View>
                <Text style={[styles.heading, { fontFamily: font('semibold') }]}>
                  Ch {ch.chapterNumber} · {ch.title}
                </Text>
                <View style={styles.rowGap}>
                  <View style={styles.flex}>
                    <SecondaryButton
                      label="Advance status"
                      onPress={() => void handleCycleChapter(ch.id, ch.status)}
                    />
                  </View>
                  <View style={styles.flex}>
                    <SecondaryButton
                      label={ch.includedInNextExam ? 'In UT2 ✓' : 'Add to UT2'}
                      selected={ch.includedInNextExam}
                      onPress={() => void handleToggleExamPortion(ch.id, ch.includedInNextExam)}
                    />
                  </View>
                </View>
              </SurfaceCard>
            ))}
          </View>

          <View style={styles.group}>
            <SectionHeader title="Digital study library" icon="folder-outline" />
            {data.studyResources.map((r) => (
              <SurfaceCard key={r.id}>
                <View style={styles.between}>
                  <TagChip label={r.subject} tone="orange" />
                  <TagChip label={r.fileSizeLabel} tone="neutral" />
                </View>
                <Text style={[styles.heading, { fontFamily: font('semibold') }]}>{r.title}</Text>
                <Text style={[styles.body, { fontFamily: font('regular') }]}>{r.summary}</Text>
              </SurfaceCard>
            ))}
          </View>
        </>
      ) : null}

      {/* TAB 2: BULK CSV STUDENT IMPORT & 10-STEP SCHOOL SETUP */}
      {data && tab === 'import' ? (
        <>
          <SurfaceCard>
            <SectionHeader
              title="Bulk student CSV import preview"
              subtitle="Preserves leading zeros (00071), blocks Excel formulas, detects unchanged repeats."
              icon="cloud-upload-outline"
            />
            <FormField
              label="Paste CSV rows"
              value={csvInput}
              onChangeText={setCsvInput}
              multiline
            />
            <PrimaryButton
              label="Run import preview"
              icon="search-outline"
              onPress={() => void handlePreviewImport()}
            />
          </SurfaceCard>

          {importPreview ? (
            <SurfaceCard tone="soft">
              <SectionHeader title="Preview summary" icon="checkmark-done-outline" />
              <Text style={[styles.body, { fontFamily: font('semibold') }]}>
                New: {importPreview.counts.new} · Changed: {importPreview.counts.changed} ·
                Unchanged: {importPreview.counts.unchanged} · Needs review:{' '}
                {importPreview.counts.needs_review} · Rejected: {importPreview.counts.rejected}
              </Text>
              {importPreview.rows.map((r) => (
                <View key={`${r.rowNumber}-${r.admissionId}`} style={styles.rowBorder}>
                  <View style={styles.between}>
                    <Text style={[styles.body, { fontFamily: font('semibold') }]}>
                      {r.admissionId || '—'} · {r.fullName}
                    </Text>
                    <TagChip
                      label={r.status.replace('_', ' ')}
                      tone={
                        r.status === 'new'
                          ? 'good'
                          : r.status === 'rejected'
                            ? 'danger'
                            : 'warn'
                      }
                    />
                  </View>
                  {r.issue ? (
                    <Text style={[styles.muted, { fontFamily: font('regular') }]}>{r.issue}</Text>
                  ) : null}
                </View>
              ))}
            </SurfaceCard>
          ) : null}

          <SurfaceCard>
            <SectionHeader
              title="10-step school onboarding checklist"
              subtitle={`Completed ${data.settings.onboardingStepCompleted} of 10 steps · Code ${data.settings.schoolCode}`}
              icon="school-outline"
            />
            <Text style={[styles.body, { fontFamily: font('regular') }]}>
              1. Identify school · 2. Verify authority · 3. Academic year ({data.settings.academicYearLabel}) · 4. Classes & sections · 5. Invite staff · 6. Load students · 7. Timetable · 8. Policies · 9. Family channels · 10. Practice register & activate.
            </Text>
          </SurfaceCard>
        </>
      ) : null}

      {/* TAB 3: STAFF DIRECTORY (INCLUDING NON-TEACHING) & 8-STAGE PAYROLL CLOSE */}
      {data && tab === 'staff' ? (
        <>
          <View style={styles.group}>
            <SectionHeader
              title="Staff directory (Teaching & Non-teaching)"
              icon="people-outline"
            />
            {data.staffDirectory.map((s) => (
              <SurfaceCard key={s.personId}>
                <View style={styles.between}>
                  <Text style={[styles.heading, { fontFamily: font('semibold') }]}>
                    {s.fullName}
                  </Text>
                  <TagChip label={s.department} tone="orange" />
                </View>
                <Text style={[styles.body, { fontFamily: font('regular') }]}>
                  {s.designation} · {s.staffCode}
                </Text>
                <Text style={[styles.muted, { fontFamily: font('regular') }]}>
                  Shift: {s.shiftLabel} · Joined {s.joiningDate}
                </Text>
              </SurfaceCard>
            ))}
          </View>

          <SurfaceCard tone="soft">
            <SectionHeader
              title={`Monthly Payroll Close · ${data.payrollClose.periodLabel}`}
              subtitle="Preparer cannot approve their own salary run (independent review enforced)."
              icon="cash-outline"
            />
            <TagChip label={`Current stage: ${data.payrollClose.stage}`} tone="orange" />
            {isLeader ? (
              <View style={styles.rowGap}>
                <View style={styles.flex}>
                  <SecondaryButton
                    label="Approve run"
                    onPress={() => void handleAdvancePayroll('approved')}
                  />
                </View>
                <View style={styles.flex}>
                  <SecondaryButton
                    label="Release slips"
                    onPress={() => void handleAdvancePayroll('released')}
                  />
                </View>
              </View>
            ) : null}
          </SurfaceCard>
        </>
      ) : null}

      {/* TAB 4: WHATSAPP WALLET, CSV REPORTS, YEAR ROLLOVER, SETTINGS & SUBSCRIPTION */}
      {data && tab === 'admin' ? (
        <>
          <SurfaceCard>
            <SectionHeader
              title="WhatsApp Credit Wallet (Demo simulator)"
              subtitle="Sends nothing externally. Tracks prepaid balance, opt-outs & ₹0.115/msg cost."
              icon="logo-whatsapp"
            />
            <View style={styles.rowGap}>
              <StatTile
                label="Credit balance"
                value={`₹${data.whatsappWallet.creditBalanceInr.toFixed(2)}`}
                tone="good"
              />
              <StatTile
                label="Spent this month"
                value={`₹${data.whatsappWallet.spentThisMonthInr.toFixed(2)}`}
                hint={`Cap ₹${data.whatsappWallet.monthlyCapInr}`}
              />
            </View>
            <Text style={[styles.muted, { fontFamily: font('regular') }]}>
              Opted in: {data.whatsappWallet.optedInGuardians} · Opted out:{' '}
              {data.whatsappWallet.optedOutGuardians}
            </Text>
            <SecondaryButton
              label="Preview & simulate fee reminders"
              tone="soft"
              onPress={() => void handleSimulateWhatsApp()}
            />
            {data.whatsappLogs.slice(0, 4).map((log) => (
              <View key={log.id} style={styles.rowBorder}>
                <Text style={[styles.body, { fontFamily: font('medium') }]}>
                  {log.studentName} ({log.guardianName}) · {log.templateType.replace('_', ' ')}
                </Text>
                <Text style={[styles.muted, { fontFamily: font('regular') }]}>
                  {log.deliveryStatus.replace(/_/g, ' ')} · ₹{log.costInr.toFixed(3)}
                </Text>
              </View>
            ))}
          </SurfaceCard>

          <SurfaceCard>
            <SectionHeader
              title="Academic-year rollover preview"
              subtitle={`${data.rolloverPreview.currentYear} → ${data.rolloverPreview.nextYear}`}
              icon="refresh-circle-outline"
            />
            <Text style={[styles.body, { fontFamily: font('regular') }]}>
              Active students to promote: {data.rolloverPreview.activeStudentsToPromote}
              {'\n'}Unpublished mark entries to resolve: {data.rolloverPreview.openUnpublishedMarks}
              {'\n'}Fee accounts to carry forward: {data.rolloverPreview.outstandingFeeAccounts}
            </Text>
          </SurfaceCard>

          <SurfaceCard>
            <SectionHeader
              title="School subscription & storage"
              subtitle={data.settings.planTierLabel}
              icon="card-outline"
            />
            <Text style={[styles.body, { fontFamily: font('semibold') }]}>
              Active student snapshot: {data.settings.activeStudentSnapshotCount} · Monthly base:{' '}
              {formatINR(data.settings.monthlyPlanInr)}
            </Text>
            <Text style={[styles.muted, { fontFamily: font('regular') }]}>
              Storage used: {data.settings.storageUsedMb} MB of {data.settings.storageQuotaMb} MB ·
              Renewal: {data.settings.renewalDate}
            </Text>
          </SurfaceCard>

          {isLeader ? (
            <SurfaceCard>
              <SectionHeader title="School policy settings" icon="settings-outline" />
              <View style={styles.between}>
                <Text style={[styles.body, { fontFamily: font('regular'), flex: 1 }]}>
                  Require independent payroll approver
                </Text>
                <Switch
                  value={data.settings.requireSeparatePayrollApprover}
                  onValueChange={(val) => {
                    void extApi
                      .updateSettings(actor, { requireSeparatePayrollApprover: val })
                      .then(() => load());
                  }}
                />
              </View>
              <View style={styles.between}>
                <Text style={[styles.body, { fontFamily: font('regular'), flex: 1 }]}>
                  Show optional fee summary to students
                </Text>
                <Switch
                  value={data.settings.allowStudentFeeSummary}
                  onValueChange={(val) => {
                    void extApi
                      .updateSettings(actor, { allowStudentFeeSummary: val })
                      .then(() => load());
                  }}
                />
              </View>
            </SurfaceCard>
          ) : null}

          <SurfaceCard>
            <SectionHeader title="CSV export preview (scoped to your role)" icon="download-outline" />
            <Text style={[styles.mono, { fontFamily: font('regular') }]}>
              {data.csvReportPreview}
            </Text>
          </SurfaceCard>
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  group: { gap: LAYOUT.insideGap },
  rowGap: { flexDirection: 'row', gap: SPACING.xs },
  between: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  heading: { fontSize: FONT_SIZES.heading, color: COLORS.ink },
  body: { fontSize: FONT_SIZES.body, lineHeight: 24, color: COLORS.ink },
  muted: { fontSize: FONT_SIZES.label, color: COLORS.muted },
  accentText: { fontSize: FONT_SIZES.label, color: COLORS.orangeAction },
  rowBorder: {
    paddingTop: SPACING.xs,
    borderTopWidth: 1,
    borderTopColor: COLORS.line,
    gap: 2,
  },
  mono: {
    fontSize: 12,
    lineHeight: 18,
    color: COLORS.muted,
  },
});
