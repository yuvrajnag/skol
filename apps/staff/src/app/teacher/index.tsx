import {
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
  DividerRow,
  EmptyState,
  ErrorState,
  FONT_SIZES,
  FormField,
  LAYOUT,
  LoadingState,
  NotSentBanner,
  PendingRegisterSubmission,
  PrimaryButton,
  ProfileSheet,
  QuietButton,
  SPACING,
  SaveErrorBanner,
  Screen,
  SecondaryButton,
  SectionHeader,
  SegmentedTabs,
  StatTile,
  StatusPill,
  SurfaceCard,
  TabItem,
  TagChip,
  TeacherSectionItem,
  TeacherWorkspaceResponse,
  WeekTimetableResponse,
  clearLocalDraft,
  clearPendingSubmission,
  createAdminApi,
  createExtendedApi,
  createModulesApi,
  formatLeaveStatusLabel,
  formatLeaveTypeLabel,
  formatMarkOutcomeLabel,
  formatMarkStatusLabel,
  loadLocalDraft,
  loadPendingSubmission,
  triggerSuccessHaptic,
  useApp,
  useAutoRefresh,
  useI18n,
} from '@schoolchapter/ui';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

type TeacherTab = 'today' | 'classes' | 'exams' | 'mywork';

export default function TeacherHomeScreen() {
  const router = useRouter();
  const { tab: tabParam } = useLocalSearchParams<{ tab?: string }>();
  const { api, actor, session, demoDate, triggerRefresh } = useApp();
  const { language, t, font, interpolate } = useI18n();
  const modApi = useMemo(() => createModulesApi(api), [api]);
  const adminApi = useMemo(() => createAdminApi(api), [api]);
  const extApi = useMemo(() => createExtendedApi(api), [api]);

  const [tab, setTab] = useState<TeacherTab>(
    tabParam === 'classes' || tabParam === 'exams' || tabParam === 'mywork'
      ? tabParam
      : 'today',
  );
  const [sections, setSections] = useState<TeacherSectionItem[]>([]);
  const [workspace, setWorkspace] = useState<TeacherWorkspaceResponse | null>(null);
  const [weekTimetable, setWeekTimetable] = useState<WeekTimetableResponse | null>(null);
  const [ttMode, setTtMode] = useState<'today' | 'week'>('today');
  const [selectedDayIdx, setSelectedDayIdx] = useState(0);
  const [draftMap, setDraftMap] = useState<Record<string, boolean>>({});
  const [pendingMap, setPendingMap] = useState<Record<string, PendingRegisterSubmission>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<{ message: string; retry: () => void } | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);

  // Post Lesson bottom sheet
  const [lessonSheetOpen, setLessonSheetOpen] = useState(false);
  const [subject, setSubject] = useState('Mathematics');
  const [chapter, setChapter] = useState('Chapter 2 · Fractions');
  const [topic, setTopic] = useState('Fractions · Unlike denominators');
  const [classwork, setClasswork] = useState('Solved LCM examples on the board.');
  const [homeworkTitle, setHomeworkTitle] = useState('Page 42, questions 1–5');
  const [homeworkDueDateOverride, setHomeworkDueDate] = useState<SchoolDate | null>(null);
  const [materials, setMaterials] = useState('Mathematics textbook, Geometry box');
  const [saving, setSaving] = useState(false);

  // Real exam sheet selector (no hardcoded single exam!)
  const [selectedExamId, setSelectedExamId] = useState<string | null>(null);

  // Mark entry bottom sheet
  const [markStudent, setMarkStudent] = useState<{
    studentId: string;
    fullName: string;
    sectionId: string;
  } | null>(null);
  const [markScore, setMarkScore] = useState('18');
  const [markRemark, setMarkRemark] = useState('');

  // Staff leave bottom sheet with real date picker & leave type
  const [leaveSheetOpen, setLeaveSheetOpen] = useState(false);
  const [leaveDateOverride, setLeaveDate] = useState<SchoolDate | null>(null);
  const [leaveType, setLeaveType] = useState<'paid' | 'casual' | 'unpaid'>('paid');
  const [leaveReason, setLeaveReason] = useState('');

  const defaultTomorrow = addDaysToSchoolDate(demoDate, 1);
  const homeworkDueDate = homeworkDueDateOverride ?? defaultTomorrow;
  const leaveDate = leaveDateOverride ?? defaultTomorrow;

  const loadData = useCallback(async () => {
    if (!actor) return;
    try {
      const res = await api.getTeacherSections(actor, demoDate);
      setSections(res.sections);

      const drafts: Record<string, boolean> = {};
      const pending: Record<string, PendingRegisterSubmission> = {};
      for (const sec of res.sections) {
        const d = await loadLocalDraft(sec.sectionId, demoDate);
        if (d) drafts[sec.sectionId] = true;
        const p = await loadPendingSubmission(sec.sectionId, demoDate);
        if (p) pending[sec.sectionId] = p;
      }
      setDraftMap(drafts);
      setPendingMap(pending);

      try {
        const ws = await modApi.getTeacherWorkspace(actor, demoDate);
        setWorkspace(ws);
        try {
          const wk = await adminApi.getWeekTimetable();
          setWeekTimetable(wk);
        } catch {
          // Optional week view when mocked
        }
      } catch {
        // Keep attendance functional even if extended workspace endpoint is mocked.
      }
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.common.serverUnreachableBody);
    } finally {
      setLoading(false);
    }
  }, [actor, adminApi, api, demoDate, modApi, t.common.serverUnreachableBody]);

  useAutoRefresh(loadData, Boolean(actor), 5000);

  if (!actor || actor.activeRole !== 'teacher') {
    return (
      <Screen onBack={() => router.replace('/')}>
        <AccessDeniedState />
      </Screen>
    );
  }

  const primarySection = sections[0];
  const primaryPending = primarySection ? pendingMap[primarySection.sectionId] : undefined;
  const examSheets = workspace?.examSheets ?? [];
  const activeExamSheet =
    examSheets.find((s) => s.id === selectedExamId) ?? examSheets[0] ?? null;

  const handleRetryPending = async (sub: PendingRegisterSubmission) => {
    setSaveError(null);
    try {
      await api.submitRegister(actor, sub.sectionId, {
        date: sub.date,
        statusesByStudentId: sub.statusesByStudentId,
        idempotencyKey: sub.idempotencyKey,
      });
      await clearPendingSubmission(sub.sectionId, sub.date);
      await clearLocalDraft(sub.sectionId, sub.date);
      triggerRefresh();
    } catch (err) {
      setSaveError({
        message: err instanceof Error ? err.message : t.common.notSentYetBody,
        retry: () => void handleRetryPending(sub),
      });
    }
  };

  const handlePublishLesson = async () => {
    if (!primarySection || saving || !topic.trim()) return;
    setSaving(true);
    setSaveError(null);
    try {
      await modApi.publishLesson(actor, demoDate, {
        sectionId: primarySection.sectionId,
        subject: subject.trim(),
        chapter: chapter.trim(),
        topic: topic.trim(),
        classwork: classwork.trim(),
        homeworkTitle: homeworkTitle.trim() || undefined,
        homeworkDueDate: homeworkTitle.trim() ? homeworkDueDate : undefined,
        materialsForTomorrow: materials
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
      });
      setLessonSheetOpen(false);
      triggerSuccessHaptic();
      setFeedback(t.teacher.lessonPublishedFeedback);
      await loadData();
    } catch (err) {
      setSaveError({
        message: err instanceof Error ? err.message : t.common.serverUnreachableBody,
        retry: () => void handlePublishLesson(),
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSaveMark = async (outcome: 'scored' | 'absent') => {
    if (!markStudent || !activeExamSheet || saving) return;
    setSaving(true);
    setSaveError(null);
    try {
      const numeric = Number(markScore);
      await modApi.upsertExamMark(actor, {
        sectionId: markStudent.sectionId,
        examName: activeExamSheet.examName,
        subject: activeExamSheet.subject,
        studentId: markStudent.studentId,
        maxMarks: activeExamSheet.maxMarks,
        marksObtained: outcome === 'scored' ? numeric : undefined,
        outcome,
        remark: markRemark.trim() || undefined,
        submitForApproval: true,
      });
      setMarkStudent(null);
      setMarkRemark('');
      triggerSuccessHaptic();
      setFeedback(t.teacher.markSavedFeedback);
      await loadData();
    } catch (err) {
      setSaveError({
        message: err instanceof Error ? err.message : t.common.serverUnreachableBody,
        retry: () => void handleSaveMark(outcome),
      });
    } finally {
      setSaving(false);
    }
  };

  const handlePunch = async (action: 'check_in' | 'check_out') => {
    setSaveError(null);
    try {
      const res = await modApi.recordStaffPunch(actor, demoDate, { action });
      triggerSuccessHaptic();
      const stamped =
        action === 'check_in' ? res.record.checkInAt ?? '' : res.record.checkOutAt ?? '';
      setFeedback(
        action === 'check_in'
          ? interpolate(t.teacher.checkedInFeedback, { time: stamped })
          : interpolate(t.teacher.checkedOutFeedback, { time: stamped }),
      );
      await loadData();
    } catch (err) {
      setSaveError({
        message: err instanceof Error ? err.message : t.common.serverUnreachableBody,
        retry: () => void handlePunch(action),
      });
    }
  };

  const handleSubmitLeave = async () => {
    if (leaveReason.trim().length < 3 || saving) return;
    setSaving(true);
    setSaveError(null);
    try {
      await modApi.submitStaffLeave(actor, {
        leaveType,
        date: leaveDate,
        reason: leaveReason.trim(),
      });
      setLeaveSheetOpen(false);
      setLeaveReason('');
      triggerSuccessHaptic();
      setFeedback(
        interpolate(t.teacher.leaveSentFeedback, {
          date: formatShortSchoolDate(leaveDate, language),
        }),
      );
      await loadData();
    } catch (err) {
      setSaveError({
        message: err instanceof Error ? err.message : t.common.serverUnreachableBody,
        retry: () => void handleSubmitLeave(),
      });
    } finally {
      setSaving(false);
    }
  };

  const handleReviewHomework = async (
    lessonPostId: string,
    studentId: string,
    submissionText: string,
    status: 'verified' | 'returned',
  ) => {
    if (saving) return;
    setSaving(true);
    setSaveError(null);
    try {
      await extApi.submitHomeworkWork(actor, {
        lessonPostId,
        studentId,
        submissionText,
        status,
      });
      triggerSuccessHaptic();
      setFeedback(
        status === 'verified'
          ? t.task4.submissionVerifiedFeedback
          : t.task4.submissionReturnedFeedback,
      );
      await loadData();
    } catch (err) {
      setSaveError({
        message: err instanceof Error ? err.message : t.common.serverUnreachableBody,
        retry: () => void handleReviewHomework(lessonPostId, studentId, submissionText, status),
      });
    } finally {
      setSaving(false);
    }
  };

  const tabs: TabItem[] = [
    { key: 'today', label: t.tabs.today, icon: 'today-outline', activeIcon: 'today' },
    { key: 'classes', label: t.tabs.classes, icon: 'book-outline', activeIcon: 'book' },
    { key: 'exams', label: t.tabs.exams, icon: 'document-text-outline', activeIcon: 'document-text' },
    { key: 'mywork', label: t.tabs.myWork, icon: 'briefcase-outline', activeIcon: 'briefcase' },
  ];

  const activeExamStudents = activeExamSheet
    ? (workspace?.students ?? []).filter((s) => s.sectionId === activeExamSheet.sectionId)
    : [];

  const primaryHeroHeadline = primarySection
    ? primarySection.registerStatus === 'submitted'
      ? primarySection.counts.absent === 0
        ? t.teacher.sentZeroAbsent
        : interpolate(t.teacher.sentStatus, { absent: primarySection.counts.absent })
      : primarySection.registerStatus === 'incomplete'
        ? interpolate(t.teacher.incompleteStatus, {
            marked: primarySection.counts.enrolled - primarySection.counts.unmarked,
            total: primarySection.counts.enrolled,
          })
        : interpolate(t.teacher.registerTitle, { section: primarySection.sectionName })
    : t.teacher.todayTitle;

  const heroHeader =
    tab === 'today' ? (
      <BookmarkHeader
        eyebrow={session?.fullName ?? t.teacher.todayTitle}
        subtitle={formatSchoolDate(demoDate, language)}
        heroText={primaryHeroHeadline}
        onOpenProfile={() => setProfileOpen(true)}
      />
    ) : undefined;

  return (
    <Screen
      title={
        tab === 'today'
          ? t.teacher.todayTitle
          : tab === 'classes'
            ? t.tabs.classes
            : tab === 'exams'
              ? t.tabs.exams
              : t.tabs.myWork
      }
      subtitle={formatSchoolDate(demoDate, language)}
      heroHeader={heroHeader}
      onOpenProfile={() => setProfileOpen(true)}
      refreshing={loading}
      onRefresh={() => void loadData()}
      offlineBanner={
        primaryPending ? (
          <NotSentBanner onRetry={() => void handleRetryPending(primaryPending)} />
        ) : undefined
      }
      bottomTabs={
        <BottomTabBar tabs={tabs} activeKey={tab} onSelect={(k) => setTab(k as TeacherTab)} />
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

      {loading && sections.length === 0 ? <LoadingState /> : null}
      {error && sections.length === 0 ? (
        <ErrorState message={error} onRetry={() => void loadData()} />
      ) : null}

      {/* TAB 1: TODAY */}
      {tab === 'today' ? (
        <>
          {sections.map((sec) => {
            const hasDraft = draftMap[sec.sectionId];
            const pendingSub = pendingMap[sec.sectionId];
            const markedCount = sec.counts.enrolled - sec.counts.unmarked;

            return (
              <ActionCard key={sec.sectionId}>
                <View style={styles.betweenRow}>
                  <View style={styles.flex}>
                    <Text style={[styles.sectionTitle, { fontFamily: font('bold') }]}>
                      {interpolate(t.teacher.registerTitle, { section: sec.sectionName })}
                    </Text>
                    <Text style={[styles.mutedText, { fontFamily: font('regular') }]}>
                      {!sec.isSingleBranch ? `${sec.branchName} · ` : ''}
                      {interpolate(t.teacher.enrolledCount, { count: sec.counts.enrolled })}
                    </Text>
                  </View>
                  <StatusPill
                    status={
                      sec.registerStatus === 'not_submitted'
                        ? 'unmarked'
                        : sec.registerStatus === 'incomplete'
                          ? 'late'
                          : sec.counts.absent > 0
                            ? 'absent'
                            : 'present'
                    }
                  />
                </View>

                <Text style={[styles.body, { fontFamily: font('medium') }]}>
                  {pendingSub
                    ? t.common.notSentYet
                    : sec.registerStatus === 'not_submitted'
                      ? hasDraft
                        ? t.teacher.draftSaved
                        : t.teacher.notMarkedYet
                      : sec.registerStatus === 'incomplete'
                        ? interpolate(t.teacher.incompleteStatus, {
                            marked: markedCount,
                            total: sec.counts.enrolled,
                          })
                        : sec.counts.absent === 0
                          ? t.teacher.sentZeroAbsent
                          : interpolate(t.teacher.sentStatus, { absent: sec.counts.absent })}
                </Text>

                {sec.registerStatus === 'submitted' ? (
                  <PrimaryButton
                    label={t.teacher.fixMistake}
                    icon="create-outline"
                    onPress={() => router.push(`/teacher/register/${sec.sectionId}/fix`)}
                  />
                ) : (
                  <PrimaryButton
                    label={
                      sec.registerStatus === 'incomplete'
                        ? t.teacher.continueAttendance
                        : t.teacher.takeAttendance
                    }
                    icon="clipboard-outline"
                    onPress={() => router.push(`/teacher/register/${sec.sectionId}`)}
                  />
                )}
              </ActionCard>
            );
          })}

          {primarySection ? (
            <View>
              <DividerRow
                icon="create-outline"
                title={t.teacher.postLessonBtn}
                onPress={() => setLessonSheetOpen(true)}
              />
              <DividerRow
                icon="calendar-outline"
                title={t.teacher.calendarSyllabusBtn}
                onPress={() => router.push('/tools?initialTab=academics')}
                isLast
              />
            </View>
          ) : null}

          {workspace && workspace.timetable.length > 0 ? (
            <View style={styles.group}>
              <SectionHeader title={t.teacher.todayTimetable} icon="time-outline" />
              <SegmentedTabs
                items={[
                  { key: 'today', label: t.partD.todayViewLabel },
                  { key: 'week', label: t.partD.weekViewLabel },
                ]}
                activeKey={ttMode}
                onSelect={(k) => setTtMode(k as 'today' | 'week')}
              />
              {ttMode === 'week' && weekTimetable ? (
                <>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                    <View style={styles.rowGap}>
                      {weekTimetable.week.map((d, idx) => (
                        <SecondaryButton
                          key={d.day}
                          label={d.day}
                          selected={selectedDayIdx === idx}
                          onPress={() => setSelectedDayIdx(idx)}
                        />
                      ))}
                    </View>
                  </ScrollView>
                  <SurfaceCard>
                    {(weekTimetable.week[selectedDayIdx]?.periods ?? [])
                      .filter((p) => !p.isBreak)
                      .map((p, idx, arr) => (
                        <View
                          key={`${selectedDayIdx}-${p.id}`}
                          style={[styles.ttRow, idx < arr.length - 1 && styles.rowBorder]}
                        >
                          <Text style={[styles.ttTime, { fontFamily: font('semibold') }]}>
                            {p.startTime}
                          </Text>
                          <View style={styles.flex}>
                            <Text style={[styles.body, { fontFamily: font('semibold') }]}>
                              {`${p.subject} · ${interpolate(t.common.classWithSection, {
                                section: p.sectionName,
                              })}`}
                            </Text>
                            <Text style={[styles.mutedSmall, { fontFamily: font('regular') }]}>
                              {p.room ?? ''}
                            </Text>
                          </View>
                        </View>
                      ))}
                  </SurfaceCard>
                </>
              ) : (
                <SurfaceCard>
                  {workspace.timetable
                    .filter((p) => !p.isBreak)
                    .slice(0, 5)
                    .map((p, idx, arr) => (
                      <View
                        key={p.id}
                        style={[styles.ttRow, idx < arr.length - 1 && styles.rowBorder]}
                      >
                        <Text style={[styles.ttTime, { fontFamily: font('semibold') }]}>
                          {p.startTime}
                        </Text>
                        <View style={styles.flex}>
                          <Text style={[styles.body, { fontFamily: font('semibold') }]}>
                            {`${p.subject} · ${interpolate(t.common.classWithSection, {
                              section: p.sectionName,
                            })}`}
                          </Text>
                          <Text style={[styles.mutedSmall, { fontFamily: font('regular') }]}>
                            {p.substituteName
                              ? interpolate(t.teacher.coveredBy, { name: p.substituteName })
                              : p.needsCover
                                ? t.teacher.needsSubstituteCover
                                : p.room ?? ''}
                          </Text>
                        </View>
                      </View>
                    ))}
                </SurfaceCard>
              )}
            </View>
          ) : null}
        </>
      ) : null}

      {/* TAB 2: CLASSES & LESSON DIARY */}
      {tab === 'classes' ? (
        <>
          <PrimaryButton
            label={t.teacher.postLessonOnce}
            icon="add-circle-outline"
            onPress={() => setLessonSheetOpen(true)}
          />
          <View style={styles.group}>
            <SectionHeader
              title={t.teacher.publishedLessons}
              subtitle={t.teacher.publishedLessonsSub}
              icon="book-outline"
            />
            {!workspace || workspace.lessons.length === 0 ? (
              <EmptyState message={t.teacher.noLessonsYet} />
            ) : (
              workspace.lessons.map((l) => (
                <SurfaceCard key={l.id}>
                  <View style={styles.betweenRow}>
                    <TagChip
                      label={`${l.subject} · ${interpolate(t.common.classWithSection, {
                        section: l.sectionName,
                      })}`}
                      tone="orange"
                    />
                  </View>
                  <Text style={[styles.heading, { fontFamily: font('semibold') }]}>{l.topic}</Text>
                  <Text style={[styles.mutedSmall, { fontFamily: font('medium') }]}>
                    {l.chapter}
                  </Text>
                  <Text style={[styles.body, { fontFamily: font('regular') }]}>{l.classwork}</Text>
                  {l.homeworkTitle ? (
                    <Text style={[styles.hwLine, { fontFamily: font('semibold') }]}>
                      {interpolate(t.teacher.homeworkWithTitle, { title: l.homeworkTitle })}
                      {l.homeworkDueDate
                        ? ` · ${interpolate(t.common.dueWithDate, {
                            date: formatShortSchoolDate(l.homeworkDueDate, language),
                          })}`
                        : ''}
                    </Text>
                  ) : null}
                  {l.materialsForTomorrow.length > 0 ? (
                    <Text style={[styles.mutedSmall, { fontFamily: font('regular') }]}>
                      {interpolate(t.teacher.packMyBagWithItems, {
                        items: l.materialsForTomorrow.join(', '),
                      })}
                    </Text>
                  ) : null}
                </SurfaceCard>
              ))
            )}
          </View>

          {workspace?.homeworkSubmissions && workspace.homeworkSubmissions.length > 0 ? (
            <View style={styles.group}>
              <SectionHeader title={t.task4.submissionsHeading} icon="document-attach-outline" />
              {workspace.homeworkSubmissions.map((sub) => (
                <SurfaceCard key={sub.id}>
                  <View style={styles.betweenRow}>
                    <Text style={[styles.heading, { fontFamily: font('semibold'), flex: 1 }]}>
                      {`${sub.studentName} · ${sub.lessonTopic}`}
                    </Text>
                    <TagChip
                      label={sub.status}
                      tone={
                        sub.status === 'verified'
                          ? 'good'
                          : sub.status === 'returned'
                            ? 'danger'
                            : 'warn'
                      }
                    />
                  </View>
                  <Text style={[styles.body, { fontFamily: font('regular') }]}>
                    {sub.submissionText}
                  </Text>
                  {sub.attachmentLabel ? (
                    <Text style={[styles.mutedSmall, { fontFamily: font('regular') }]}>
                      {sub.attachmentLabel}
                    </Text>
                  ) : null}
                  {sub.status !== 'verified' ? (
                    <View style={styles.rowGap}>
                      <View style={styles.flex}>
                        <SecondaryButton
                          label={t.task4.verifyBtn}
                          tone="soft"
                          onPress={() =>
                            void handleReviewHomework(
                              sub.lessonPostId,
                              sub.studentId,
                              sub.submissionText,
                              'verified',
                            )
                          }
                        />
                      </View>
                      <View style={styles.flex}>
                        <SecondaryButton
                          label={t.task4.returnBtn}
                          onPress={() =>
                            void handleReviewHomework(
                              sub.lessonPostId,
                              sub.studentId,
                              sub.submissionText,
                              'returned',
                            )
                          }
                        />
                      </View>
                    </View>
                  ) : null}
                </SurfaceCard>
              ))}
            </View>
          ) : null}
        </>
      ) : null}

      {/* TAB 3: EXAMS & MARK ENTRY (Real list of exam sheets) */}
      {tab === 'exams' ? (
        <View style={styles.group}>
          {examSheets.length > 0 ? (
            <>
              <Text style={[styles.mutedSmall, { fontFamily: font('semibold') }]}>
                {t.teacher.chooseExamSheet}
              </Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.examChipRow}
              >
                {examSheets.map((sheet) => {
                  const selected = activeExamSheet?.id === sheet.id;
                  return (
                    <Pressable
                      key={sheet.id}
                      accessibilityRole="button"
                      accessibilityState={{ selected }}
                      onPress={() => setSelectedExamId(sheet.id)}
                      style={[styles.examChip, selected && styles.examChipActive]}
                    >
                      <Text
                        style={[
                          styles.examChipText,
                          {
                            fontFamily: font(selected ? 'semibold' : 'medium'),
                            color: selected ? COLORS.orangeAction : COLORS.muted,
                          },
                        ]}
                      >
                        {`${sheet.examName} · ${sheet.subject}`}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </>
          ) : null}

          {activeExamSheet ? (
            <>
              <SectionHeader
                title={interpolate(t.teacher.examSheetHeading, {
                  exam: activeExamSheet.examName,
                  subject: activeExamSheet.subject,
                  max: activeExamSheet.maxMarks,
                })}
                subtitle={t.teacher.examSheetSub}
                icon="document-text-outline"
              />
              {activeExamStudents.length === 0 ? (
                <EmptyState message={t.teacher.noAssignedStudents} />
              ) : (
                activeExamStudents.map((st) => {
                  const existing = workspace?.examMarks.find(
                    (m) =>
                      m.studentId === st.studentId &&
                      m.examName === activeExamSheet.examName &&
                      m.subject === activeExamSheet.subject,
                  );
                  return (
                    <SurfaceCard key={st.studentId}>
                      <View style={styles.betweenRow}>
                        <View style={styles.flex}>
                          <Text style={[styles.body, { fontFamily: font('semibold') }]}>
                            {`${st.rollNumber} · ${st.fullName}`}
                          </Text>
                          <Text style={[styles.mutedSmall, { fontFamily: font('regular') }]}>
                            {existing
                              ? existing.outcome === 'scored'
                                ? `${existing.marksObtained}/${existing.maxMarks} · ${formatMarkStatusLabel(existing.status, t)}`
                                : `${formatMarkOutcomeLabel(existing.outcome, t)} · ${formatMarkStatusLabel(existing.status, t)}`
                              : t.teacher.notEnteredYet}
                          </Text>
                        </View>
                        <QuietButton
                          label={existing ? t.common.edit : t.teacher.enterMark}
                          tone="accent"
                          onPress={() => {
                            setMarkStudent(st);
                            setMarkScore(
                              existing?.marksObtained !== undefined
                                ? String(existing.marksObtained)
                                : '',
                            );
                            setMarkRemark(existing?.remark ?? '');
                          }}
                        />
                      </View>
                    </SurfaceCard>
                  );
                })
              )}
            </>
          ) : (
            <EmptyState message={t.teacher.noExamSheets} />
          )}
        </View>
      ) : null}

      {/* TAB 4: MY WORK (Server-stamped Check-in/Out, DatePicker Leave, Payslips) */}
      {tab === 'mywork' ? (
        <>
          <SurfaceCard>
            <SectionHeader title={t.teacher.myShiftToday} icon="time-outline" />
            <Text style={[styles.body, { fontFamily: font('medium') }]}>
              {interpolate(t.teacher.shiftWindow, {
                start: workspace?.staffAttendance?.shiftStart ?? '08:30',
                end: workspace?.staffAttendance?.shiftEnd ?? '16:00',
              })}
            </Text>
            <Text style={[styles.mutedBody, { fontFamily: font('regular') }]}>
              {interpolate(t.teacher.checkInOutSummary, {
                inTime: workspace?.staffAttendance?.checkInAt ?? t.common.notYet,
                outTime: workspace?.staffAttendance?.checkOutAt ?? t.common.notYet,
              })}
            </Text>
            <View style={styles.rowGap}>
              <View style={styles.flex}>
                <SecondaryButton
                  label={t.teacher.checkInNow}
                  selected={Boolean(workspace?.staffAttendance?.checkInAt)}
                  onPress={() => void handlePunch('check_in')}
                />
              </View>
              <View style={styles.flex}>
                <SecondaryButton
                  label={t.teacher.checkOutNow}
                  selected={Boolean(workspace?.staffAttendance?.checkOutAt)}
                  onPress={() => void handlePunch('check_out')}
                />
              </View>
            </View>
          </SurfaceCard>

          <SurfaceCard>
            <View style={styles.betweenRow}>
              <StatTile
                label={t.teacher.paidLeaveBalance}
                value={interpolate(t.teacher.daysCount, {
                  count: workspace?.leaveBalance ?? 6,
                })}
                tone="accent"
              />
            </View>
            <SecondaryButton
              label={t.teacher.requestLeave}
              icon="calendar-outline"
              tone="soft"
              onPress={() => setLeaveSheetOpen(true)}
            />
            {workspace?.myLeaves.map((lv) => (
              <View key={lv.id} style={styles.betweenRow}>
                <Text style={[styles.body, { fontFamily: font('medium'), flex: 1 }]}>
                  {`${formatShortSchoolDate(lv.date, language)} · ${lv.reason}`}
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
            ))}
          </SurfaceCard>

          <View style={styles.group}>
            <SectionHeader title={t.teacher.myPayslips} icon="wallet-outline" />
            {!workspace || workspace.myPayslips.length === 0 ? (
              <EmptyState message={t.teacher.noPayslipsYet} />
            ) : (
              workspace.myPayslips.map((slip) => (
                <SurfaceCard key={slip.id}>
                  <View style={styles.betweenRow}>
                    <View style={styles.flex}>
                      <Text style={[styles.heading, { fontFamily: font('semibold') }]}>
                        {slip.periodLabel}
                      </Text>
                      <Text style={[styles.mutedSmall, { fontFamily: font('regular') }]}>
                        {slip.designation}
                      </Text>
                    </View>
                    <TagChip
                      label={
                        slip.paymentStatus === 'paid'
                          ? t.labels.payslipPaid
                          : t.labels.payslipUnpaid
                      }
                      tone={slip.paymentStatus === 'paid' ? 'good' : 'warn'}
                    />
                  </View>
                  <Text style={[styles.mutedBody, { fontFamily: font('regular') }]}>
                    {interpolate(t.teacher.payslipBreakdown, {
                      base: formatINR(slip.basePay),
                      allowances: formatINR(slip.allowances),
                      extra: formatINR(slip.extraDuty),
                      deductions: formatINR(slip.deductions),
                    })}
                  </Text>
                  <Text style={[styles.heroSmall, { fontFamily: font('bold') }]}>
                    {interpolate(t.teacher.netPayWithAmount, {
                      amount: formatINR(slip.netPay),
                    })}
                  </Text>
                </SurfaceCard>
              ))
            )}
          </View>
        </>
      ) : null}

      {/* Post Lesson Sheet with DatePickerField */}
      <BottomSheet
        visible={lessonSheetOpen}
        title={t.teacher.postLessonOnce}
        onClose={() => setLessonSheetOpen(false)}
      >
        <FormField label={t.teacher.subjectLabel} value={subject} onChangeText={setSubject} />
        <FormField label={t.teacher.chapterLabel} value={chapter} onChangeText={setChapter} />
        <FormField label={t.teacher.topicLabel} value={topic} onChangeText={setTopic} />
        <FormField
          label={t.teacher.classworkLabel}
          value={classwork}
          onChangeText={setClasswork}
          multiline
        />
        <FormField
          label={t.teacher.homeworkLabel}
          value={homeworkTitle}
          onChangeText={setHomeworkTitle}
        />
        <DatePickerField
          label={t.teacher.homeworkDueDateLabel}
          value={homeworkDueDate}
          baseDate={demoDate}
          onChange={setHomeworkDueDate}
        />
        <FormField
          label={t.teacher.materialsLabel}
          value={materials}
          onChangeText={setMaterials}
        />
        <PrimaryButton
          label={t.teacher.publishToClassBtn}
          loading={saving}
          onPress={() => void handlePublishLesson()}
        />
      </BottomSheet>

      {/* Enter Mark Sheet */}
      <BottomSheet
        visible={Boolean(markStudent)}
        title={
          markStudent ? interpolate(t.teacher.marksSheetTitle, { name: markStudent.fullName }) : ''
        }
        onClose={() => setMarkStudent(null)}
      >
        <FormField
          label={interpolate(t.teacher.scoreOutOfLabel, {
            max: activeExamSheet?.maxMarks ?? 20,
          })}
          value={markScore}
          onChangeText={setMarkScore}
          keyboardType="numeric"
        />
        <FormField label={t.teacher.remarkLabel} value={markRemark} onChangeText={setMarkRemark} />
        <PrimaryButton
          label={t.teacher.submitMarkForApproval}
          loading={saving}
          disabled={markScore.trim().length === 0}
          onPress={() => void handleSaveMark('scored')}
        />
        <SecondaryButton
          label={t.teacher.markAbsentForExam}
          onPress={() => void handleSaveMark('absent')}
        />
      </BottomSheet>

      {/* Request Leave Sheet with DatePickerField */}
      <BottomSheet
        visible={leaveSheetOpen}
        title={t.teacher.requestLeaveTitle}
        onClose={() => setLeaveSheetOpen(false)}
      >
        <DatePickerField
          label={t.teacher.leaveDateLabel}
          value={leaveDate}
          baseDate={demoDate}
          onChange={setLeaveDate}
        />
        <View style={styles.group}>
          <Text style={[styles.mutedSmall, { fontFamily: font('semibold') }]}>
            {t.teacher.leaveTypeLabel}
          </Text>
          <View style={styles.rowGap}>
            {(['paid', 'casual', 'unpaid'] as const).map((lt) => (
              <View key={lt} style={styles.flex}>
                <SecondaryButton
                  label={formatLeaveTypeLabel(lt, t)}
                  selected={leaveType === lt}
                  onPress={() => setLeaveType(lt)}
                />
              </View>
            ))}
          </View>
        </View>
        <FormField
          label={t.teacher.reasonLabel}
          value={leaveReason}
          onChangeText={setLeaveReason}
          multiline
        />
        <PrimaryButton
          label={t.teacher.sendToPrincipal}
          loading={saving}
          disabled={leaveReason.trim().length < 3}
          onPress={() => void handleSubmitLeave()}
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
  group: { gap: LAYOUT.insideGap },
  sectionTitle: { fontSize: FONT_SIZES.title, color: COLORS.ink },
  heading: { fontSize: FONT_SIZES.heading, color: COLORS.ink },
  heroSmall: { fontSize: FONT_SIZES.title, color: COLORS.orangeAction },
  body: { fontSize: FONT_SIZES.body, lineHeight: 24, color: COLORS.ink },
  mutedBody: { fontSize: FONT_SIZES.body, color: COLORS.muted },
  mutedText: { fontSize: FONT_SIZES.body, color: COLORS.muted },
  mutedSmall: { fontSize: FONT_SIZES.label, color: COLORS.muted },
  hwLine: { fontSize: FONT_SIZES.body, color: COLORS.orangeAction },
  ttRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm, paddingVertical: SPACING.xs },
  ttTime: { width: 55, fontSize: FONT_SIZES.label, color: COLORS.orangeAction },
  rowBorder: { borderBottomWidth: 1, borderBottomColor: COLORS.line },
  examChipRow: { gap: SPACING.xs, paddingBottom: SPACING.xs },
  examChip: {
    minHeight: LAYOUT.minTouchTarget,
    paddingHorizontal: SPACING.md,
    borderRadius: LAYOUT.cardRadius,
    borderWidth: 1,
    borderColor: COLORS.line,
    backgroundColor: COLORS.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  examChipActive: {
    backgroundColor: COLORS.orangeSoft,
    borderColor: COLORS.orange,
  },
  examChipText: { fontSize: FONT_SIZES.label },
});
