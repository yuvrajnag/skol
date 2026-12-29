import {
  LAKEVIEW_IDS,
  SchoolDate,
  addDaysToSchoolDate,
  formatINR,
  formatSchoolDate,
  formatShortSchoolDate,
} from '@schoolchapter/domain';
import {
  AccessDeniedState,
  BottomSheet,
  BottomTabBar,
  COLORS,
  DatePickerField,
  ErrorState,
  FONT_SIZES,
  FormField,
  LAYOUT,
  LoadingState,
  PrimaryButton,
  SPACING,
  SaveErrorBanner,
  Screen,
  SecondaryButton,
  SectionHeader,
  SegmentedTabs,
  StaffExtendedResponse,
  StatTile,
  SurfaceCard,
  TabItem,
  TagChip,
  createAdminApi,
  createExtendedApi,
  encodeTextToBase64,
  formatCalendarCategoryLabel,
  formatDeliveryStatusLabel,
  formatImportRowStatusLabel,
  formatPayrollStageLabel,
  formatSyllabusStatusLabel,
  formatWhatsAppTemplateLabel,
  triggerSuccessHaptic,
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
  const { language, t, font, interpolate } = useI18n();
  const extApi = useMemo(() => createExtendedApi(api), [api]);
  const adminApi = useMemo(() => createAdminApi(api), [api]);

  const [tab, setTab] = useState<ToolsTab>(
    initialTab === 'import' || initialTab === 'staff' || initialTab === 'admin'
      ? initialTab
      : 'academics',
  );
  const [data, setData] = useState<StaffExtendedResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<{ message: string; retry: () => void } | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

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
  const [commitErrors, setCommitErrors] = useState<
    { rowNumber: number; admissionId: string; fullName: string; issue: string }[]
  >([]);

  // Calendar event creation sheet
  const [eventSheetOpen, setEventSheetOpen] = useState(false);
  const [evDateOverride, setEvDate] = useState<SchoolDate | null>(null);
  const [evTitle, setEvTitle] = useState('');
  const [evCategory, setEvCategory] = useState<
    'event' | 'holiday' | 'exam' | 'working_saturday' | 'assembly'
  >('event');
  const [evLocation, setEvLocation] = useState('');
  const [evRequiresRsvp, setEvRequiresRsvp] = useState(false);
  const [evRequiresConsent, setEvRequiresConsent] = useState(false);

  // File / note / photo upload sheet
  const [uploadSheetOpen, setUploadSheetOpen] = useState(false);
  const [upKind, setUpKind] = useState<'note' | 'pdf' | 'photo'>('note');
  const [upSubject, setUpSubject] = useState('Science');
  const [upChapter, setUpChapter] = useState('Chapter 4');
  const [upTitle, setUpTitle] = useState('');
  const [upSummary, setUpSummary] = useState('');
  const [upFileName, setUpFileName] = useState('class-note.txt');
  const [upContent, setUpContent] = useState('');

  // Year rollover confirmation sheet
  const [rolloverOpen, setRolloverOpen] = useState(false);
  const [nextYearLabel, setNextYearLabel] = useState('2028-29');

  const evDate = evDateOverride ?? addDaysToSchoolDate(demoDate, 3);

  const load = useCallback(async () => {
    if (!actor) return;
    try {
      const res = await extApi.getStaffExtended(actor, demoDate);
      setData(res);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.common.serverUnreachableBody);
    } finally {
      setLoading(false);
    }
  }, [actor, demoDate, extApi, t.common.serverUnreachableBody]);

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
    setSaveError(null);
    try {
      await extApi.updateSyllabusChapter(actor, chapterId, { status: next });
      setFeedback(
        interpolate(t.tools.syllabusUpdatedFeedback, {
          status: formatSyllabusStatusLabel(next, t),
        }),
      );
      await load();
    } catch (err) {
      setSaveError({
        message: err instanceof Error ? err.message : t.common.serverUnreachableBody,
        retry: () => void handleCycleChapter(chapterId, current),
      });
    }
  };

  const handleToggleExamPortion = async (chapterId: string, included: boolean) => {
    setSaveError(null);
    try {
      await extApi.updateSyllabusChapter(actor, chapterId, { includedInNextExam: !included });
      setFeedback(!included ? t.tools.ut2AddedFeedback : t.tools.ut2RemovedFeedback);
      await load();
    } catch (err) {
      setSaveError({
        message: err instanceof Error ? err.message : t.common.serverUnreachableBody,
        retry: () => void handleToggleExamPortion(chapterId, included),
      });
    }
  };

  const handlePreviewImport = async () => {
    setSaveError(null);
    try {
      const res = await extApi.previewCsvImport(actor, csvInput);
      setImportPreview(res);
      setCommitErrors([]);
      setFeedback(t.tools.previewReadyFeedback);
    } catch (err) {
      setSaveError({
        message: err instanceof Error ? err.message : t.common.serverUnreachableBody,
        retry: () => void handlePreviewImport(),
      });
    }
  };

  const handleCommitImport = async () => {
    if (saving) return;
    setSaving(true);
    setSaveError(null);
    try {
      const res = await adminApi.commitCsvImport(csvInput);
      setCommitErrors(res.errors);
      triggerSuccessHaptic();
      setFeedback(
        interpolate(t.partD.importCommittedFeedback, {
          imported: res.importedCount,
          updated: res.updatedCount,
          skipped: res.skippedCount,
          errors: res.errors.length,
        }),
      );
      await load();
    } catch (err) {
      setSaveError({
        message: err instanceof Error ? err.message : t.common.serverUnreachableBody,
        retry: () => void handleCommitImport(),
      });
    } finally {
      setSaving(false);
    }
  };

  const handleCreateCalendarEvent = async () => {
    if (evTitle.trim().length < 2 || saving) return;
    setSaving(true);
    setSaveError(null);
    try {
      await extApi.addCalendarEvent(actor, {
        date: evDate,
        title: evTitle.trim(),
        category: evCategory,
        location: evLocation.trim() || undefined,
        requiresRsvp: evRequiresRsvp,
        requiresConsent: evRequiresConsent,
      });
      setEventSheetOpen(false);
      setEvTitle('');
      setEvLocation('');
      setEvRequiresRsvp(false);
      setEvRequiresConsent(false);
      triggerSuccessHaptic();
      setFeedback(t.partD.eventCreatedFeedback);
      await load();
    } catch (err) {
      setSaveError({
        message: err instanceof Error ? err.message : t.common.serverUnreachableBody,
        retry: () => void handleCreateCalendarEvent(),
      });
    } finally {
      setSaving(false);
    }
  };

  const handleUploadFile = async () => {
    if (upTitle.trim().length < 2 || upSummary.trim().length < 2 || saving) return;
    setSaving(true);
    setSaveError(null);
    try {
      const fileName = upFileName.trim() || (upKind === 'photo' ? 'class-photo.png' : 'note.txt');
      const mimeType =
        upKind === 'photo' ? 'image/png' : upKind === 'pdf' ? 'application/pdf' : 'text/plain';
      const contentBase64 =
        upKind === 'photo'
          ? 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII='
          : encodeTextToBase64(upContent.trim() || upSummary.trim());
      const res = await adminApi.uploadFile({
        sectionId: LAKEVIEW_IDS.secMadhapur7A,
        subject: upSubject.trim() || 'General',
        chapterTitle: upChapter.trim() || upTitle.trim(),
        title: upTitle.trim(),
        summary: upSummary.trim(),
        kind: upKind,
        fileName,
        mimeType,
        contentBase64,
      });
      setUploadSheetOpen(false);
      setUpTitle('');
      setUpSummary('');
      setUpContent('');
      triggerSuccessHaptic();
      setFeedback(interpolate(t.partD.fileUploadedFeedback, { name: res.fileName }));
      await load();
    } catch (err) {
      setSaveError({
        message: err instanceof Error ? err.message : t.common.serverUnreachableBody,
        retry: () => void handleUploadFile(),
      });
    } finally {
      setSaving(false);
    }
  };

  const handleAdvancePayroll = async (
    nextStage: 'validated' | 'approved' | 'released' | 'settled',
  ) => {
    setSaveError(null);
    try {
      await extApi.advancePayrollClose(actor, nextStage);
      setFeedback(
        interpolate(t.tools.payrollMovedFeedback, {
          stage: formatPayrollStageLabel(nextStage, t),
        }),
      );
      await load();
    } catch (err) {
      setSaveError({
        message: err instanceof Error ? err.message : t.common.serverUnreachableBody,
        retry: () => void handleAdvancePayroll(nextStage),
      });
    }
  };

  const handleSimulateWhatsApp = async () => {
    setSaveError(null);
    try {
      const res = await extApi.simulateWhatsAppReminders(actor);
      setFeedback(
        interpolate(t.tools.waSimulatedFeedback, {
          delivered: res.delivered,
          suppressed: res.suppressed,
          cost: res.totalCostInr.toFixed(3),
        }),
      );
      await load();
    } catch (err) {
      setSaveError({
        message: err instanceof Error ? err.message : t.common.serverUnreachableBody,
        retry: () => void handleSimulateWhatsApp(),
      });
    }
  };

  const handleToggleSetting = async (patch: {
    requireSeparatePayrollApprover?: boolean;
    allowStudentFeeSummary?: boolean;
  }) => {
    setSaveError(null);
    try {
      await extApi.updateSettings(actor, patch);
      await load();
    } catch (err) {
      setSaveError({
        message: err instanceof Error ? err.message : t.common.serverUnreachableBody,
        retry: () => void handleToggleSetting(patch),
      });
    }
  };

  const handleExecuteRollover = async () => {
    if (nextYearLabel.trim().length < 4 || saving) return;
    setSaving(true);
    setSaveError(null);
    try {
      const res = await adminApi.executeYearRollover(nextYearLabel.trim());
      setRolloverOpen(false);
      triggerSuccessHaptic();
      setFeedback(
        interpolate(t.task4.rolloverExecutedFeedback, {
          count: res.promotedCount,
          year: res.newAcademicYearLabel,
        }),
      );
      await load();
    } catch (err) {
      setSaveError({
        message: err instanceof Error ? err.message : t.common.serverUnreachableBody,
        retry: () => void handleExecuteRollover(),
      });
    } finally {
      setSaving(false);
    }
  };

  // Preserve the role's EXACT bottom navigation bar (never swap bottom bars!)
  const roleBaseRoute =
    actor.activeRole === 'teacher'
      ? '/teacher'
      : actor.activeRole === 'office'
        ? '/office'
        : '/leadership';

  const roleTabs: TabItem[] =
    actor.activeRole === 'teacher'
      ? [
          { key: 'today', label: t.tabs.today, icon: 'today-outline', activeIcon: 'today' },
          { key: 'classes', label: t.tabs.classes, icon: 'book-outline', activeIcon: 'book' },
          {
            key: 'exams',
            label: t.tabs.exams,
            icon: 'document-text-outline',
            activeIcon: 'document-text',
          },
          { key: 'mywork', label: t.tabs.myWork, icon: 'briefcase-outline', activeIcon: 'briefcase' },
        ]
      : actor.activeRole === 'office'
        ? [
            { key: 'tocall', label: t.tabs.toCall, icon: 'call-outline', activeIcon: 'call' },
            { key: 'fees', label: t.tabs.fees, icon: 'wallet-outline', activeIcon: 'wallet' },
            { key: 'students', label: t.tabs.students, icon: 'people-outline', activeIcon: 'people' },
            {
              key: 'notices',
              label: t.tabs.notices,
              icon: 'megaphone-outline',
              activeIcon: 'megaphone',
            },
          ]
        : [
            { key: 'overview', label: t.tabs.overview, icon: 'grid-outline', activeIcon: 'grid' },
            { key: 'money', label: t.tabs.money, icon: 'wallet-outline', activeIcon: 'wallet' },
            {
              key: 'academics',
              label: t.tabs.academics,
              icon: 'ribbon-outline',
              activeIcon: 'ribbon',
            },
            { key: 'people', label: t.tabs.people, icon: 'people-outline', activeIcon: 'people' },
          ];

  const sectionItems: { key: ToolsTab; label: string }[] = [
    { key: 'academics', label: t.tools.tabAcademics },
    { key: 'import', label: t.tools.tabImport },
    { key: 'staff', label: t.tools.tabStaff },
    { key: 'admin', label: t.tools.tabAdmin },
  ];

  return (
    <Screen
      title={
        tab === 'academics'
          ? t.tools.academicsTitle
          : tab === 'import'
            ? t.tools.importTitle
            : tab === 'staff'
              ? t.tools.staffTitle
              : t.tools.adminTitle
      }
      onBack={() => router.back()}
      refreshing={loading}
      onRefresh={() => void load()}
      bottomTabs={
        <BottomTabBar
          tabs={roleTabs}
          activeKey={roleTabs[0]?.key ?? 'today'}
          onSelect={(k) => router.replace(`${roleBaseRoute}?tab=${k}`)}
        />
      }
    >
      <SegmentedTabs items={sectionItems} activeKey={tab} onSelect={setTab} />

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

      {loading && !data ? <LoadingState /> : null}
      {error && !data ? <ErrorState message={error} onRetry={() => void load()} /> : null}

      {/* SECTION 1: SCHOOL CALENDAR, SYLLABUS TRACKER & STUDY LIBRARY */}
      {data && tab === 'academics' ? (
        <>
          <View style={styles.rowGap}>
            <View style={styles.flex}>
              <PrimaryButton
                label={t.partD.addCalendarEventBtn}
                icon="calendar-outline"
                onPress={() => setEventSheetOpen(true)}
              />
            </View>
            <View style={styles.flex}>
              <SecondaryButton
                label={t.partD.uploadResourceBtn}
                icon="cloud-upload-outline"
                tone="soft"
                onPress={() => setUploadSheetOpen(true)}
              />
            </View>
          </View>

          <View style={styles.group}>
            <SectionHeader
              title={t.hub.calendarTitle}
              subtitle={interpolate(t.tools.nextWorkingDaySub, {
                date: formatSchoolDate(data.nextWorkingDate, language),
              })}
              icon="calendar-outline"
            />
            {data.calendarEvents.map((ev) => (
              <SurfaceCard key={ev.id}>
                <View style={styles.between}>
                  <TagChip label={formatCalendarCategoryLabel(ev.category, t)} tone="orange" />
                  <Text style={[styles.accentText, { fontFamily: font('semibold') }]}>
                    {formatShortSchoolDate(ev.date, language)}
                  </Text>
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
              title={t.hub.chaptersPortionsHeading}
              subtitle={t.tools.syllabusStaffSub}
              icon="list-outline"
            />
            {data.syllabusChapters.map((ch) => (
              <SurfaceCard key={ch.id}>
                <View style={styles.between}>
                  <TagChip label={ch.subject} tone="orange" />
                  <TagChip
                    label={formatSyllabusStatusLabel(ch.status, t)}
                    tone={ch.status === 'covered' ? 'good' : 'warn'}
                  />
                </View>
                <Text style={[styles.heading, { fontFamily: font('semibold') }]}>
                  {interpolate(t.hub.chapterItemTitle, {
                    num: ch.chapterNumber,
                    title: ch.title,
                  })}
                </Text>
                <View style={styles.rowGap}>
                  <View style={styles.flex}>
                    <SecondaryButton
                      label={t.tools.advanceStatus}
                      onPress={() => void handleCycleChapter(ch.id, ch.status)}
                    />
                  </View>
                  <View style={styles.flex}>
                    <SecondaryButton
                      label={ch.includedInNextExam ? t.tools.inUt2Check : t.tools.addToUt2}
                      selected={ch.includedInNextExam}
                      onPress={() => void handleToggleExamPortion(ch.id, ch.includedInNextExam)}
                    />
                  </View>
                </View>
              </SurfaceCard>
            ))}
          </View>

          <View style={styles.group}>
            <SectionHeader title={t.tools.studyLibraryHeading} icon="folder-outline" />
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

      {/* SECTION 2: BULK CSV IMPORT & 10-STEP SCHOOL SETUP */}
      {data && tab === 'import' ? (
        <>
          <SurfaceCard>
            <SectionHeader
              title={t.tools.csvImportHeading}
              subtitle={t.tools.csvImportSub}
              icon="cloud-upload-outline"
            />
            <FormField
              label={t.tools.pasteCsvLabel}
              value={csvInput}
              onChangeText={setCsvInput}
              multiline
            />
            <View style={styles.rowGap}>
              <View style={styles.flex}>
                <SecondaryButton
                  label={t.tools.runImportPreview}
                  icon="search-outline"
                  tone="soft"
                  onPress={() => void handlePreviewImport()}
                />
              </View>
              <View style={styles.flex}>
                <PrimaryButton
                  label={t.partD.importCommitBtn}
                  icon="checkmark-done-outline"
                  loading={saving}
                  onPress={() => void handleCommitImport()}
                />
              </View>
            </View>
          </SurfaceCard>

          {actor.activeRole !== 'teacher' ? (
            <SecondaryButton
              label={t.partD.openSetupBtn}
              icon="construct-outline"
              tone="soft"
              onPress={() => router.push('/setup')}
            />
          ) : null}

          {commitErrors.length > 0 ? (
            <SurfaceCard tone="soft">
              <SectionHeader title={t.partD.importErrorsHeading} icon="alert-circle-outline" />
              {commitErrors.map((ce) => (
                <View key={`${ce.rowNumber}-${ce.admissionId}`} style={styles.rowBorder}>
                  <Text style={[styles.body, { fontFamily: font('semibold') }]}>
                    {`#${ce.rowNumber} · ${ce.admissionId || '—'} · ${ce.fullName}`}
                  </Text>
                  <Text style={[styles.muted, { fontFamily: font('regular') }]}>{ce.issue}</Text>
                </View>
              ))}
            </SurfaceCard>
          ) : null}

          {importPreview ? (
            <SurfaceCard tone="soft">
              <SectionHeader title={t.tools.previewSummary} icon="checkmark-done-outline" />
              <Text style={[styles.body, { fontFamily: font('semibold') }]}>
                {interpolate(t.tools.previewCountsLine, {
                  n: importPreview.counts.new ?? 0,
                  c: importPreview.counts.changed ?? 0,
                  u: importPreview.counts.unchanged ?? 0,
                  r: importPreview.counts.needs_review ?? 0,
                  x: importPreview.counts.rejected ?? 0,
                })}
              </Text>
              {importPreview.rows.map((r) => (
                <View key={`${r.rowNumber}-${r.admissionId}`} style={styles.rowBorder}>
                  <View style={styles.between}>
                    <Text style={[styles.body, { fontFamily: font('semibold'), flex: 1 }]}>
                      {`${r.admissionId || '—'} · ${r.fullName}`}
                    </Text>
                    <TagChip
                      label={formatImportRowStatusLabel(r.status, t)}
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
              title={t.tools.onboardingHeading}
              subtitle={interpolate(t.tools.onboardingSub, {
                done: data.settings.onboardingStepCompleted,
                code: data.settings.schoolCode,
              })}
              icon="school-outline"
            />
            <Text style={[styles.body, { fontFamily: font('regular') }]}>
              {interpolate(t.tools.onboardingBody, {
                year: data.settings.academicYearLabel,
              })}
            </Text>
          </SurfaceCard>
        </>
      ) : null}

      {/* SECTION 3: STAFF DIRECTORY & PAYROLL CLOSE */}
      {data && tab === 'staff' ? (
        <>
          <View style={styles.group}>
            <SectionHeader title={t.tools.staffDirectoryHeading} icon="people-outline" />
            {data.staffDirectory.map((s) => (
              <SurfaceCard key={s.personId}>
                <View style={styles.between}>
                  <Text style={[styles.heading, { fontFamily: font('semibold'), flex: 1 }]}>
                    {s.fullName}
                  </Text>
                  <TagChip label={s.department} tone="orange" />
                </View>
                <Text style={[styles.body, { fontFamily: font('regular') }]}>
                  {`${s.designation} · ${s.staffCode}`}
                </Text>
                <Text style={[styles.muted, { fontFamily: font('regular') }]}>
                  {interpolate(t.tools.shiftJoinedLine, {
                    shift: s.shiftLabel,
                    date: formatShortSchoolDate(s.joiningDate, language),
                  })}
                </Text>
                {isLeader ? (
                  <SecondaryButton
                    label={t.task4.viewEmployeeBtn}
                    icon="person-circle-outline"
                    tone="soft"
                    onPress={() => router.push(`/leadership/employee/${s.personId}`)}
                  />
                ) : null}
              </SurfaceCard>
            ))}
          </View>

          <SurfaceCard tone="soft">
            <SectionHeader
              title={interpolate(t.tools.payrollCloseHeading, {
                period: data.payrollClose.periodLabel,
              })}
              subtitle={t.tools.payrollCloseSub}
              icon="cash-outline"
            />
            <TagChip
              label={interpolate(t.tools.currentStageLabel, {
                stage: formatPayrollStageLabel(data.payrollClose.stage, t),
              })}
              tone="orange"
            />
            {isLeader ? (
              <View style={styles.rowGap}>
                <View style={styles.flex}>
                  <SecondaryButton
                    label={t.tools.approveRunBtn}
                    onPress={() => void handleAdvancePayroll('approved')}
                  />
                </View>
                <View style={styles.flex}>
                  <SecondaryButton
                    label={t.tools.releaseSlipsBtn}
                    onPress={() => void handleAdvancePayroll('released')}
                  />
                </View>
              </View>
            ) : null}
          </SurfaceCard>
        </>
      ) : null}

      {/* SECTION 4: WHATSAPP WALLET, REPORTS, ROLLOVER & SETTINGS */}
      {data && tab === 'admin' ? (
        <>
          <SurfaceCard>
            <SectionHeader
              title={t.tools.whatsappHeading}
              subtitle={t.tools.whatsappSub}
              icon="logo-whatsapp"
            />
            <View style={styles.rowGap}>
              <StatTile
                label={t.tools.creditBalance}
                value={`₹${data.whatsappWallet.creditBalanceInr.toFixed(2)}`}
                tone="good"
              />
              <StatTile
                label={t.tools.spentThisMonth}
                value={`₹${data.whatsappWallet.spentThisMonthInr.toFixed(2)}`}
                hint={interpolate(t.tools.capWithAmount, {
                  amount: data.whatsappWallet.monthlyCapInr,
                })}
              />
            </View>
            <Text style={[styles.muted, { fontFamily: font('regular') }]}>
              {interpolate(t.tools.optedInOutLine, {
                inCount: data.whatsappWallet.optedInGuardians,
                outCount: data.whatsappWallet.optedOutGuardians,
              })}
            </Text>
            <SecondaryButton
              label={t.tools.simulateFeeRemindersBtn}
              tone="soft"
              onPress={() => void handleSimulateWhatsApp()}
            />
            {data.whatsappLogs.slice(0, 4).map((log) => (
              <View key={log.id} style={styles.rowBorder}>
                <Text style={[styles.body, { fontFamily: font('medium') }]}>
                  {`${log.studentName} (${log.guardianName}) · ${formatWhatsAppTemplateLabel(log.templateType, t)}`}
                </Text>
                <Text style={[styles.muted, { fontFamily: font('regular') }]}>
                  {`${formatDeliveryStatusLabel(log.deliveryStatus, t)} · ₹${log.costInr.toFixed(3)}`}
                </Text>
              </View>
            ))}
          </SurfaceCard>

          <SurfaceCard>
            <SectionHeader
              title={t.tools.rolloverHeading}
              subtitle={`${data.rolloverPreview.currentYear} → ${data.rolloverPreview.nextYear}`}
              icon="refresh-circle-outline"
            />
            <Text style={[styles.body, { fontFamily: font('regular') }]}>
              {interpolate(t.tools.rolloverBody, {
                students: data.rolloverPreview.activeStudentsToPromote,
                marks: data.rolloverPreview.openUnpublishedMarks,
                fees: data.rolloverPreview.outstandingFeeAccounts,
              })}
            </Text>
            {isLeader ? (
              <SecondaryButton
                label={t.task4.executeRolloverBtn}
                icon="refresh-circle-outline"
                tone="soft"
                onPress={() => {
                  setNextYearLabel(data.rolloverPreview.nextYear);
                  setRolloverOpen(true);
                }}
              />
            ) : null}
          </SurfaceCard>

          <SurfaceCard>
            <SectionHeader
              title={t.tools.subscriptionHeading}
              subtitle={data.settings.planTierLabel}
              icon="card-outline"
            />
            <Text style={[styles.body, { fontFamily: font('semibold') }]}>
              {interpolate(t.tools.subscriptionLine, {
                count: data.settings.activeStudentSnapshotCount,
                amount: formatINR(data.settings.monthlyPlanInr),
              })}
            </Text>
            <Text style={[styles.muted, { fontFamily: font('regular') }]}>
              {interpolate(t.tools.storageRenewalLine, {
                used: data.settings.storageUsedMb,
                quota: data.settings.storageQuotaMb,
                date: formatShortSchoolDate(data.settings.renewalDate, language),
              })}
            </Text>
          </SurfaceCard>

          {isLeader ? (
            <SurfaceCard>
              <SectionHeader title={t.tools.policySettingsHeading} icon="settings-outline" />
              <View style={styles.between}>
                <Text style={[styles.body, { fontFamily: font('regular'), flex: 1 }]}>
                  {t.tools.requireSeparateApprover}
                </Text>
                <Switch
                  value={data.settings.requireSeparatePayrollApprover}
                  onValueChange={(val) =>
                    void handleToggleSetting({ requireSeparatePayrollApprover: val })
                  }
                />
              </View>
              <View style={styles.between}>
                <Text style={[styles.body, { fontFamily: font('regular'), flex: 1 }]}>
                  {t.tools.allowStudentFeeSummary}
                </Text>
                <Switch
                  value={data.settings.allowStudentFeeSummary}
                  onValueChange={(val) =>
                    void handleToggleSetting({ allowStudentFeeSummary: val })
                  }
                />
              </View>
            </SurfaceCard>
          ) : null}

          <SurfaceCard>
            <SectionHeader title={t.tools.csvExportHeading} icon="download-outline" />
            <Text style={[styles.mono, { fontFamily: font('regular') }]}>
              {data.csvReportPreview}
            </Text>
          </SurfaceCard>
        </>
      ) : null}

      {/* Create Calendar Event Sheet */}
      <BottomSheet
        visible={eventSheetOpen}
        title={t.partD.addCalendarEventTitle}
        onClose={() => setEventSheetOpen(false)}
      >
        <DatePickerField
          label={t.partD.eventDateLabel}
          value={evDate}
          baseDate={demoDate}
          onChange={setEvDate}
        />
        <FormField
          label={t.partD.eventTitleLabel}
          value={evTitle}
          onChangeText={setEvTitle}
        />
        <Text style={[styles.muted, { fontFamily: font('semibold') }]}>
          {t.partD.eventCategoryLabel}
        </Text>
        <View style={styles.wrapRow}>
          {(['event', 'holiday', 'exam', 'working_saturday', 'assembly'] as const).map((cat) => (
            <SecondaryButton
              key={cat}
              label={formatCalendarCategoryLabel(cat, t)}
              selected={evCategory === cat}
              onPress={() => setEvCategory(cat)}
            />
          ))}
        </View>
        <FormField
          label={t.partD.eventLocationLabel}
          value={evLocation}
          onChangeText={setEvLocation}
        />
        <View style={styles.between}>
          <Text style={[styles.body, { fontFamily: font('regular'), flex: 1 }]}>
            {t.partD.requireRsvpLabel}
          </Text>
          <Switch value={evRequiresRsvp} onValueChange={setEvRequiresRsvp} />
        </View>
        <View style={styles.between}>
          <Text style={[styles.body, { fontFamily: font('regular'), flex: 1 }]}>
            {t.partD.requireConsentLabel}
          </Text>
          <Switch value={evRequiresConsent} onValueChange={setEvRequiresConsent} />
        </View>
        <PrimaryButton
          label={t.partD.saveEventBtn}
          loading={saving}
          onPress={() => void handleCreateCalendarEvent()}
        />
      </BottomSheet>

      {/* Upload Note / PDF / Photo Sheet */}
      <BottomSheet
        visible={uploadSheetOpen}
        title={t.partD.uploadResourceTitle}
        onClose={() => setUploadSheetOpen(false)}
      >
        <View style={styles.rowGap}>
          {(
            [
              { key: 'note', label: t.partD.fileKindNote },
              { key: 'pdf', label: t.partD.fileKindPdf },
              { key: 'photo', label: t.partD.fileKindPhoto },
            ] as const
          ).map((k) => (
            <View key={k.key} style={styles.flex}>
              <SecondaryButton
                label={k.label}
                selected={upKind === k.key}
                onPress={() => {
                  setUpKind(k.key);
                  setUpFileName(
                    k.key === 'photo'
                      ? 'class-photo.png'
                      : k.key === 'pdf'
                        ? 'worksheet.pdf'
                        : 'class-note.txt',
                  );
                }}
              />
            </View>
          ))}
        </View>
        <FormField
          label={t.partD.subjectLabel}
          value={upSubject}
          onChangeText={setUpSubject}
        />
        <FormField
          label={t.partD.chapterTitleLabel}
          value={upChapter}
          onChangeText={setUpChapter}
        />
        <FormField
          label={t.office.titleLabel}
          value={upTitle}
          onChangeText={setUpTitle}
        />
        <FormField
          label={t.partD.summaryLabel}
          value={upSummary}
          onChangeText={setUpSummary}
        />
        <FormField
          label={t.partD.fileNameLabel}
          value={upFileName}
          onChangeText={setUpFileName}
        />
        <FormField
          label={t.partD.contentTextLabel}
          value={upContent}
          onChangeText={setUpContent}
          multiline
        />
        <PrimaryButton
          label={t.partD.uploadSaveBtn}
          loading={saving}
          onPress={() => void handleUploadFile()}
        />
      </BottomSheet>

      {/* Confirm Academic-Year Rollover Sheet */}
      <BottomSheet
        visible={rolloverOpen}
        title={t.task4.confirmRolloverTitle}
        onClose={() => setRolloverOpen(false)}
      >
        <Text style={[styles.body, { fontFamily: font('regular') }]}>
          {t.task4.confirmRolloverBody}
        </Text>
        <FormField
          label={t.task4.nextYearLabel}
          value={nextYearLabel}
          onChangeText={setNextYearLabel}
        />
        <PrimaryButton
          label={t.task4.executeRolloverBtn}
          loading={saving}
          disabled={nextYearLabel.trim().length < 4}
          onPress={() => void handleExecuteRollover()}
        />
      </BottomSheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  group: { gap: LAYOUT.insideGap },
  rowGap: { flexDirection: 'row', gap: SPACING.xs },
  wrapRow: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.xs },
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
