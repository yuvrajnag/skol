import { formatINR, formatSchoolDate } from '@schoolchapter/domain';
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
  NotSentBanner,
  PendingRegisterSubmission,
  PrimaryButton,
  ProfileSheet,
  QuietButton,
  SPACING,
  Screen,
  SecondaryButton,
  SectionHeader,
  StatTile,
  StatusPill,
  SurfaceCard,
  TabItem,
  TagChip,
  TeacherSectionItem,
  TeacherWorkspaceResponse,
  clearLocalDraft,
  clearPendingSubmission,
  createModulesApi,
  loadLocalDraft,
  loadPendingSubmission,
  useApp,
  useAutoRefresh,
  useI18n,
} from '@schoolchapter/ui';
import { useRouter } from 'expo-router';
import React, { useCallback, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

type TeacherTab = 'today' | 'classes' | 'exams' | 'mywork';

export default function TeacherHomeScreen() {
  const router = useRouter();
  const { api, actor, demoDate, triggerRefresh } = useApp();
  const { language, t, font, interpolate } = useI18n();
  const modApi = useMemo(() => createModulesApi(api), [api]);

  const [tab, setTab] = useState<TeacherTab>('today');
  const [sections, setSections] = useState<TeacherSectionItem[]>([]);
  const [workspace, setWorkspace] = useState<TeacherWorkspaceResponse | null>(null);
  const [draftMap, setDraftMap] = useState<Record<string, boolean>>({});
  const [pendingMap, setPendingMap] = useState<Record<string, PendingRegisterSubmission>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);

  // Post Lesson bottom sheet
  const [lessonSheetOpen, setLessonSheetOpen] = useState(false);
  const [subject, setSubject] = useState('Mathematics');
  const [chapter, setChapter] = useState('Chapter 2 · Fractions');
  const [topic, setTopic] = useState('Fractions · Unlike denominators');
  const [classwork, setClasswork] = useState('Solved LCM examples on the board.');
  const [homeworkTitle, setHomeworkTitle] = useState('Page 42, questions 1–5');
  const [materials, setMaterials] = useState('Mathematics textbook, Geometry box');
  const [saving, setSaving] = useState(false);

  // Mark entry bottom sheet
  const [markStudent, setMarkStudent] = useState<{
    studentId: string;
    fullName: string;
    sectionId: string;
  } | null>(null);
  const [markScore, setMarkScore] = useState('18');
  const [markRemark, setMarkRemark] = useState('Good working');

  // Staff leave bottom sheet
  const [leaveSheetOpen, setLeaveSheetOpen] = useState(false);
  const [leaveReason, setLeaveReason] = useState('Personal family commitment');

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
      } catch {
        // Keep attendance functional even if extended workspace endpoint is mocked.
      }
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.common.serverUnreachableBody);
    } finally {
      setLoading(false);
    }
  }, [actor, api, demoDate, modApi, t.common.serverUnreachableBody]);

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

  const handleRetryPending = async (sub: PendingRegisterSubmission) => {
    try {
      await api.submitRegister(actor, sub.sectionId, {
        date: sub.date,
        statusesByStudentId: sub.statusesByStudentId,
        idempotencyKey: sub.idempotencyKey,
      });
      await clearPendingSubmission(sub.sectionId, sub.date);
      await clearLocalDraft(sub.sectionId, sub.date);
      triggerRefresh();
    } catch {
      setError(t.common.notSentYetBody);
    }
  };

  const handlePublishLesson = async () => {
    if (!primarySection || saving || !topic.trim()) return;
    setSaving(true);
    try {
      await modApi.publishLesson(actor, demoDate, {
        sectionId: primarySection.sectionId,
        subject: subject.trim(),
        chapter: chapter.trim(),
        topic: topic.trim(),
        classwork: classwork.trim(),
        homeworkTitle: homeworkTitle.trim() || undefined,
        homeworkDueDate: '2027-07-13',
        materialsForTomorrow: materials
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
      });
      setLessonSheetOpen(false);
      setFeedback('Lesson published to Class Diary, Homework, Catch-Up & Pack My Bag.');
      await loadData();
    } finally {
      setSaving(false);
    }
  };

  const handleSaveMark = async (outcome: 'scored' | 'absent') => {
    if (!markStudent || saving) return;
    setSaving(true);
    try {
      const numeric = Number(markScore);
      await modApi.upsertExamMark(actor, {
        sectionId: markStudent.sectionId,
        examName: 'Unit Test 1',
        subject: 'Mathematics',
        studentId: markStudent.studentId,
        maxMarks: 20,
        marksObtained: outcome === 'scored' ? numeric : undefined,
        outcome,
        remark: markRemark.trim() || undefined,
        submitForApproval: true,
      });
      setMarkStudent(null);
      setFeedback('Mark saved and sent for principal approval.');
      await loadData();
    } finally {
      setSaving(false);
    }
  };

  const handlePunch = async (action: 'check_in' | 'check_out') => {
    const res = await modApi.recordStaffPunch(actor, demoDate, { action });
    const stamped =
      action === 'check_in' ? res.record.checkInAt ?? '' : res.record.checkOutAt ?? '';
    setFeedback(
      action === 'check_in'
        ? `Checked in at ${stamped}.`
        : `Checked out at ${stamped}. You still count as attended today.`,
    );
    await loadData();
  };

  const handleSubmitLeave = async () => {
    if (leaveReason.trim().length < 3 || saving) return;
    setSaving(true);
    try {
      await modApi.submitStaffLeave(actor, {
        leaveType: 'paid',
        date: '2027-07-13',
        reason: leaveReason.trim(),
      });
      setLeaveSheetOpen(false);
      setFeedback('Leave request sent to Principal for 13 Jul 2027.');
      await loadData();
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
      onOpenProfile={() => setProfileOpen(true)}
      refreshing={loading}
      onRefresh={() => void loadData()}
      offlineBanner={
        primaryPending ? (
          <NotSentBanner onRetry={() => void handleRetryPending(primaryPending)} />
        ) : undefined
      }
      bottomTabs={
        <BottomTabBar
          tabs={tabs}
          activeKey={tab}
          onSelect={(k) => setTab(k as TeacherTab)}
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

      {loading && sections.length === 0 ? <LoadingState /> : null}
      {error && sections.length === 0 ? (
        <ErrorState message={error} onRetry={() => void loadData()} />
      ) : null}

      {/* TAB 1: TODAY (Attendance + Quick Post Lesson + Timetable) */}
      {tab === 'today' ? (
        <>
          {sections.map((sec) => {
            const hasDraft = draftMap[sec.sectionId];
            const pendingSub = pendingMap[sec.sectionId];
            const markedCount = sec.counts.enrolled - sec.counts.unmarked;

            return (
              <SurfaceCard key={sec.sectionId}>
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
              </SurfaceCard>
            );
          })}

          {primarySection ? (
            <>
              <SecondaryButton
                label="Post lesson (Diary, Homework & Bag)"
                icon="create-outline"
                tone="soft"
                onPress={() => setLessonSheetOpen(true)}
              />
              <SecondaryButton
                label="Calendar, Syllabus & Notes"
                icon="calendar-outline"
                onPress={() => router.push('/tools?initialTab=academics')}
              />
            </>
          ) : null}

          {workspace && workspace.timetable.length > 0 ? (
            <View style={styles.group}>
              <SectionHeader title="Today’s timetable" icon="time-outline" />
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
                          {p.subject} · Class {p.sectionName}
                        </Text>
                        <Text style={[styles.mutedSmall, { fontFamily: font('regular') }]}>
                          {p.substituteName
                            ? `Covered by ${p.substituteName}`
                            : p.needsCover
                              ? 'Needs substitute cover'
                              : p.room ?? ''}
                        </Text>
                      </View>
                    </View>
                  ))}
              </SurfaceCard>
            </View>
          ) : null}
        </>
      ) : null}

      {/* TAB 2: CLASSES & LESSON DIARY ("Teach once, use everywhere") */}
      {tab === 'classes' ? (
        <>
          <PrimaryButton
            label="Post lesson once"
            icon="add-circle-outline"
            onPress={() => setLessonSheetOpen(true)}
          />
          <View style={styles.group}>
            <SectionHeader
              title="Published lessons"
              subtitle="Every post updates Class Diary, Homework, Catch-Up & Pack My Bag automatically."
              icon="book-outline"
            />
            {!workspace || workspace.lessons.length === 0 ? (
              <EmptyState message="No lessons posted yet today." />
            ) : (
              workspace.lessons.map((l) => (
                <SurfaceCard key={l.id}>
                  <View style={styles.betweenRow}>
                    <TagChip label={`${l.subject} · Class ${l.sectionName}`} tone="orange" />
                  </View>
                  <Text style={[styles.heading, { fontFamily: font('semibold') }]}>{l.topic}</Text>
                  <Text style={[styles.mutedSmall, { fontFamily: font('medium') }]}>
                    {l.chapter}
                  </Text>
                  <Text style={[styles.body, { fontFamily: font('regular') }]}>{l.classwork}</Text>
                  {l.homeworkTitle ? (
                    <Text style={[styles.hwLine, { fontFamily: font('semibold') }]}>
                      Homework: {l.homeworkTitle}
                    </Text>
                  ) : null}
                  {l.materialsForTomorrow.length > 0 ? (
                    <Text style={[styles.mutedSmall, { fontFamily: font('regular') }]}>
                      Pack My Bag: {l.materialsForTomorrow.join(', ')}
                    </Text>
                  ) : null}
                </SurfaceCard>
              ))
            )}
          </View>
        </>
      ) : null}

      {/* TAB 3: EXAMS & MARK ENTRY */}
      {tab === 'exams' ? (
        <View style={styles.group}>
          <SectionHeader
            title="Unit Test 1 · Mathematics (Max 20)"
            subtitle="Marks stay hidden from families until the Principal approves and publishes."
            icon="document-text-outline"
          />
          {!workspace || workspace.students.length === 0 ? (
            <EmptyState message="No assigned students." />
          ) : (
            workspace.students.map((st) => {
              const existing = workspace.examMarks.find(
                (m) => m.studentId === st.studentId && m.subject === 'Mathematics',
              );
              return (
                <SurfaceCard key={st.studentId}>
                  <View style={styles.betweenRow}>
                    <View style={styles.flex}>
                      <Text style={[styles.body, { fontFamily: font('semibold') }]}>
                        {st.rollNumber} · {st.fullName}
                      </Text>
                      <Text style={[styles.mutedSmall, { fontFamily: font('regular') }]}>
                        {existing
                          ? existing.outcome === 'scored'
                            ? `${existing.marksObtained}/${existing.maxMarks} · ${existing.status}`
                            : `${existing.outcome} · ${existing.status}`
                          : 'Not entered yet'}
                      </Text>
                    </View>
                    <QuietButton
                      label={existing ? 'Edit' : 'Enter mark'}
                      tone="accent"
                      onPress={() => {
                        setMarkStudent(st);
                        setMarkScore(
                          existing?.marksObtained !== undefined
                            ? String(existing.marksObtained)
                            : '18',
                        );
                      }}
                    />
                  </View>
                </SurfaceCard>
              );
            })
          )}
        </View>
      ) : null}

      {/* TAB 4: MY WORK (Staff Check-in, Leave Request, Payslips) */}
      {tab === 'mywork' ? (
        <>
          <SurfaceCard>
            <SectionHeader title="My shift today" icon="time-outline" />
            <Text style={[styles.body, { fontFamily: font('medium') }]}>
              Shift: {workspace?.staffAttendance?.shiftStart ?? '08:30'} –{' '}
              {workspace?.staffAttendance?.shiftEnd ?? '16:00'}
            </Text>
            <Text style={[styles.mutedBody, { fontFamily: font('regular') }]}>
              Check-in: {workspace?.staffAttendance?.checkInAt ?? 'Not yet'} · Check-out:{' '}
              {workspace?.staffAttendance?.checkOutAt ?? 'Not yet'}
            </Text>
            <View style={styles.rowGap}>
              <View style={styles.flex}>
                <SecondaryButton
                  label="Check in (08:25)"
                  selected={Boolean(workspace?.staffAttendance?.checkInAt)}
                  onPress={() => void handlePunch('check_in')}
                />
              </View>
              <View style={styles.flex}>
                <SecondaryButton
                  label="Check out (16:05)"
                  selected={Boolean(workspace?.staffAttendance?.checkOutAt)}
                  onPress={() => void handlePunch('check_out')}
                />
              </View>
            </View>
          </SurfaceCard>

          <SurfaceCard>
            <View style={styles.betweenRow}>
              <StatTile
                label="Paid leave balance"
                value={`${workspace?.leaveBalance ?? 6} days`}
                tone="accent"
              />
            </View>
            <SecondaryButton
              label="Request leave (13 Jul)"
              icon="calendar-outline"
              tone="soft"
              onPress={() => setLeaveSheetOpen(true)}
            />
            {workspace?.myLeaves.map((lv) => (
              <View key={lv.id} style={styles.betweenRow}>
                <Text style={[styles.body, { fontFamily: font('medium') }]}>
                  {lv.date} · {lv.reason}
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
            ))}
          </SurfaceCard>

          <View style={styles.group}>
            <SectionHeader title="My payslips" icon="wallet-outline" />
            {!workspace || workspace.myPayslips.length === 0 ? (
              <EmptyState message="No released payslips yet." />
            ) : (
              workspace.myPayslips.map((slip) => (
                <SurfaceCard key={slip.id}>
                  <View style={styles.betweenRow}>
                    <View>
                      <Text style={[styles.heading, { fontFamily: font('semibold') }]}>
                        {slip.periodLabel}
                      </Text>
                      <Text style={[styles.mutedSmall, { fontFamily: font('regular') }]}>
                        {slip.designation}
                      </Text>
                    </View>
                    <TagChip
                      label={slip.paymentStatus === 'paid' ? 'Paid' : 'Unpaid'}
                      tone={slip.paymentStatus === 'paid' ? 'good' : 'warn'}
                    />
                  </View>
                  <Text style={[styles.mutedBody, { fontFamily: font('regular') }]}>
                    Base {formatINR(slip.basePay)} + Allowances {formatINR(slip.allowances)} + Extra
                    duty {formatINR(slip.extraDuty)} − Deductions {formatINR(slip.deductions)}
                  </Text>
                  <Text style={[styles.heroSmall, { fontFamily: font('bold') }]}>
                    Net pay: {formatINR(slip.netPay)}
                  </Text>
                </SurfaceCard>
              ))
            )}
          </View>
        </>
      ) : null}

      {/* Post Lesson Sheet */}
      <BottomSheet
        visible={lessonSheetOpen}
        title="Post lesson once"
        onClose={() => setLessonSheetOpen(false)}
      >
        <FormField label="Subject" value={subject} onChangeText={setSubject} />
        <FormField label="Chapter" value={chapter} onChangeText={setChapter} />
        <FormField label="Topic" value={topic} onChangeText={setTopic} />
        <FormField label="Classwork" value={classwork} onChangeText={setClasswork} multiline />
        <FormField label="Homework" value={homeworkTitle} onChangeText={setHomeworkTitle} />
        <FormField
          label="Materials for tomorrow (comma separated)"
          value={materials}
          onChangeText={setMaterials}
        />
        <PrimaryButton
          label="Publish to class & families"
          loading={saving}
          onPress={() => void handlePublishLesson()}
        />
      </BottomSheet>

      {/* Enter Mark Sheet */}
      <BottomSheet
        visible={Boolean(markStudent)}
        title={markStudent ? `Marks · ${markStudent.fullName}` : ''}
        onClose={() => setMarkStudent(null)}
      >
        <FormField
          label="Score out of 20 (0 is valid)"
          value={markScore}
          onChangeText={setMarkScore}
          keyboardType="numeric"
        />
        <FormField label="Remark" value={markRemark} onChangeText={setMarkRemark} />
        <PrimaryButton
          label="Submit mark for approval"
          loading={saving}
          onPress={() => void handleSaveMark('scored')}
        />
        <SecondaryButton
          label="Mark absent for exam"
          onPress={() => void handleSaveMark('absent')}
        />
      </BottomSheet>

      {/* Request Leave Sheet */}
      <BottomSheet
        visible={leaveSheetOpen}
        title="Request paid leave (13 Jul)"
        onClose={() => setLeaveSheetOpen(false)}
      >
        <FormField
          label="Reason"
          value={leaveReason}
          onChangeText={setLeaveReason}
          multiline
        />
        <PrimaryButton
          label="Send to Principal"
          loading={saving}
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
});
