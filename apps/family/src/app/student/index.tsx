import { Ionicons } from '@expo/vector-icons';
import { formatSchoolDate, formatShortSchoolDate } from '@schoolchapter/domain';
import {
  AccessDeniedState,
  ActionCard,
  BookmarkHeader,
  BottomSheet,
  BottomTabBar,
  COLORS,
  DividerRow,
  EmptyState,
  ErrorState,
  FONT_SIZES,
  FamilyStudentHubResponse,
  FormField,
  LAYOUT,
  LoadingState,
  PrimaryButton,
  ProfileSheet,
  SPACING,
  SaveErrorBanner,
  Screen,
  SecondaryButton,
  SectionHeader,
  SegmentedTabs,
  StatusPill,
  StudentOwnDayResponse,
  SurfaceCard,
  TabItem,
  TagChip,
  WeekTimetableResponse,
  createAdminApi,
  createExtendedApi,
  createModulesApi,
  formatMarkOutcomeLabel,
  printOrOpenHtmlDocument,
  shareOrDownloadTextDocument,
  triggerLightHaptic,
  triggerSuccessHaptic,
  useApp,
  useAutoRefresh,
  useI18n,
} from '@schoolchapter/ui';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

function firstNameOf(fullName: string): string {
  return fullName.split(' ')[0] ?? fullName;
}

type StudentTab = 'today' | 'study' | 'schedule' | 'results';

export default function StudentHomeScreen() {
  const router = useRouter();
  const { tab: tabParam } = useLocalSearchParams<{ tab?: string }>();
  const { api, actor, demoDate } = useApp();
  const { language, t, font, interpolate } = useI18n();
  const modApi = useMemo(() => createModulesApi(api), [api]);
  const adminApi = useMemo(() => createAdminApi(api), [api]);
  const extApi = useMemo(() => createExtendedApi(api), [api]);

  const [tab, setTab] = useState<StudentTab>(
    tabParam === 'study' || tabParam === 'schedule' || tabParam === 'results'
      ? tabParam
      : 'today',
  );
  const [data, setData] = useState<StudentOwnDayResponse | null>(null);
  const [hub, setHub] = useState<FamilyStudentHubResponse | null>(null);
  const [weekTimetable, setWeekTimetable] = useState<WeekTimetableResponse | null>(null);
  const [schedMode, setSchedMode] = useState<'today' | 'week'>('today');
  const [selectedDayIdx, setSelectedDayIdx] = useState(0);
  const [docViewer, setDocViewer] = useState<{
    fileName: string;
    content: string;
    htmlContent?: string;
  } | null>(null);
  const [submitLessonId, setSubmitLessonId] = useState<string | null>(null);
  const [submitText, setSubmitText] = useState('');
  const [submitAttach, setSubmitAttach] = useState('');
  const [submittingWork, setSubmittingWork] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [checkedBag, setCheckedBag] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<{ message: string; retry: () => void } | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);

  const loadDay = useCallback(async () => {
    if (!actor) return;
    try {
      const res = await api.getStudentDay(actor, demoDate);
      setData(res);
      try {
        const hubRes = await modApi.getFamilyStudentHub(actor, res.student.id, demoDate);
        setHub(hubRes);
        try {
          const wk = await adminApi.getWeekTimetable();
          setWeekTimetable(wk);
        } catch {
          // Optional week timetable when mocked
        }
      } catch {
        // Keep core student view working cleanly even in unit tests mocking only getStudentDay.
      }
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.common.serverUnreachableBody);
    } finally {
      setLoading(false);
    }
  }, [actor, adminApi, api, demoDate, modApi, t.common.serverUnreachableBody]);

  useAutoRefresh(loadDay, Boolean(actor), 5000);

  if (!actor || actor.activeRole !== 'student') {
    return (
      <Screen onBack={() => router.replace('/')}>
        <AccessDeniedState />
      </Screen>
    );
  }

  const firstName = data
    ? firstNameOf(data.student.preferredName ?? data.student.fullName)
    : '';

  const handleToggleHomework = async (lessonPostId: string, done: boolean) => {
    if (!data) return;
    triggerLightHaptic();
    setSaveError(null);
    try {
      await modApi.toggleHomeworkDone(actor, {
        lessonPostId,
        studentId: data.student.id,
        done,
      });
      triggerSuccessHaptic();
      await loadDay();
    } catch (err) {
      setSaveError({
        message: err instanceof Error ? err.message : t.common.serverUnreachableBody,
        retry: () => void handleToggleHomework(lessonPostId, done),
      });
    }
  };

  const handleDownloadReportCard = async () => {
    if (!data) return;
    setSaveError(null);
    try {
      const res = await adminApi.downloadReportCard(data.student.id);
      setDocViewer({
        fileName: res.fileName,
        content: res.textContent,
        htmlContent: res.htmlContent,
      });
    } catch (err) {
      setSaveError({
        message: err instanceof Error ? err.message : t.common.serverUnreachableBody,
        retry: () => void handleDownloadReportCard(),
      });
    }
  };

  const handleSubmitDigitalWork = async () => {
    if (!data || !submitLessonId || submitText.trim().length < 2 || submittingWork) return;
    setSubmittingWork(true);
    setSaveError(null);
    try {
      await extApi.submitHomeworkWork(actor, {
        lessonPostId: submitLessonId,
        studentId: data.student.id,
        submissionText: submitText.trim(),
        attachmentLabel: submitAttach.trim() || undefined,
      });
      setSubmitLessonId(null);
      setSubmitText('');
      setSubmitAttach('');
      triggerSuccessHaptic();
      setFeedback(t.task4.submissionSentFeedback);
      await loadDay();
    } catch (err) {
      setSaveError({
        message: err instanceof Error ? err.message : t.common.serverUnreachableBody,
        retry: () => void handleSubmitDigitalWork(),
      });
    } finally {
      setSubmittingWork(false);
    }
  };

  const tabs: TabItem[] = [
    { key: 'today', label: t.tabs.today, icon: 'today-outline', activeIcon: 'today' },
    { key: 'study', label: t.tabs.study, icon: 'book-outline', activeIcon: 'book' },
    { key: 'schedule', label: t.tabs.schedule, icon: 'time-outline', activeIcon: 'time' },
    { key: 'results', label: t.tabs.results, icon: 'ribbon-outline', activeIcon: 'ribbon' },
  ];

  const hwLessons = hub?.lessons.filter((l) => Boolean(l.homeworkTitle)) ?? [];
  const nextClass = hub?.timetable.find((p) => !p.isBreak);
  const subtitle = data
    ? `${data.isSingleBranch ? '' : `${data.branchName} · `}${interpolate(
        t.common.classWithSection,
        { section: data.sectionName },
      )} · ${formatSchoolDate(demoDate, language)}`
    : formatSchoolDate(demoDate, language);

  const heroHeader =
    tab === 'today' ? (
      <BookmarkHeader
        eyebrow={t.family.studentTodayLabel}
        subtitle={subtitle}
        heroText={data ? interpolate(t.family.studentGreeting, { name: firstName }) : undefined}
        onOpenProfile={() => setProfileOpen(true)}
      >
        {data ? (
          <View style={styles.heroStatusRow}>
            <StatusPill status={data.attendance.status} />
          </View>
        ) : null}
      </BookmarkHeader>
    ) : undefined;

  return (
    <Screen
      title={data ? interpolate(t.family.studentGreeting, { name: firstName }) : ''}
      subtitle={subtitle}
      heroHeader={heroHeader}
      onOpenProfile={() => setProfileOpen(true)}
      refreshing={loading}
      onRefresh={() => void loadDay()}
      bottomTabs={
        <BottomTabBar tabs={tabs} activeKey={tab} onSelect={(k) => setTab(k as StudentTab)} />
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

      {loading && !data ? <LoadingState /> : null}
      {error && !data ? <ErrorState message={error} onRetry={() => void loadDay()} /> : null}

      {/* TAB 1: TODAY — Bookmark hero "Hi Jai", tonight's homework as large tick rows, then Pack My Bag */}
      {data && tab === 'today' ? (
        <>
          {hub ? (
            <>
              <View style={styles.group}>
                <SectionHeader title={t.family.tonightsHomework} icon="checkbox-outline" />
                {hwLessons.length === 0 ? (
                  <EmptyState message={t.teacher.noLessonsYet} kind="book" />
                ) : (
                  <ActionCard>
                    {hwLessons.map((lesson, idx) => {
                      const isDone = lesson.homeworkStatus === 'self_reported_done';
                      return (
                        <Pressable
                          key={lesson.id}
                          accessibilityRole="checkbox"
                          accessibilityState={{ checked: isDone }}
                          onPress={() => void handleToggleHomework(lesson.id, !isDone)}
                          style={[
                            styles.tickRow,
                            idx < hwLessons.length - 1 && styles.rowBorder,
                          ]}
                        >
                          <Ionicons
                            name={isDone ? 'checkmark-circle' : 'ellipse-outline'}
                            size={28}
                            color={isDone ? COLORS.status.present.text : COLORS.orange}
                          />
                          <View style={styles.flex}>
                            <Text
                              style={[
                                styles.tickTitle,
                                {
                                  fontFamily: font('semibold'),
                                  textDecorationLine: isDone ? 'line-through' : 'none',
                                  color: isDone ? COLORS.muted : COLORS.ink,
                                },
                              ]}
                            >
                              {lesson.homeworkTitle}
                            </Text>
                            <Text style={[styles.label, { fontFamily: font('regular') }]}>
                              {lesson.subject}
                              {lesson.homeworkDueDate
                                ? ` · ${interpolate(t.common.dueWithDate, {
                                    date: formatShortSchoolDate(lesson.homeworkDueDate, language),
                                  })}`
                                : ''}
                            </Text>
                          </View>
                        </Pressable>
                      );
                    })}
                  </ActionCard>
                )}
              </View>

              <View style={styles.group}>
                <SectionHeader title={t.family.packMyBagTitle} icon="bag-handle-outline" />
                {hub.packMyBag.length === 0 ? (
                  <EmptyState message={t.family.nothingExtraToPack} kind="bag" />
                ) : (
                  <View>
                    {hub.packMyBag.map((item, idx) => {
                      const packed = Boolean(checkedBag[item]);
                      return (
                        <Pressable
                          key={item}
                          onPress={() => {
                            triggerLightHaptic();
                            setCheckedBag((prev) => ({ ...prev, [item]: !prev[item] }));
                          }}
                          style={[
                            styles.bagRow,
                            idx < hub.packMyBag.length - 1 && styles.rowBorder,
                          ]}
                        >
                          <Ionicons
                            name={packed ? 'checkbox' : 'square-outline'}
                            size={24}
                            color={packed ? COLORS.status.present.text : COLORS.orange}
                          />
                          <Text
                            style={[
                              styles.body,
                              {
                                fontFamily: font('medium'),
                                textDecorationLine: packed ? 'line-through' : 'none',
                                color: packed ? COLORS.muted : COLORS.ink,
                              },
                            ]}
                          >
                            {item}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                )}
              </View>

              {nextClass ? (
                <SurfaceCard tone="soft">
                  <TagChip
                    label={interpolate(t.family.nextClassLabel, { time: nextClass.startTime })}
                    tone="orange"
                  />
                  <Text style={[styles.heading, { fontFamily: font('bold') }]}>
                    {nextClass.subject}
                  </Text>
                  <Text style={[styles.mutedBody, { fontFamily: font('regular') }]}>
                    {nextClass.substituteName
                      ? interpolate(t.family.teacherWithSub, { name: nextClass.substituteName })
                      : nextClass.teacherName}
                    {nextClass.room ? ` · ${nextClass.room}` : ''}
                  </Text>
                </SurfaceCard>
              ) : null}

              <View style={styles.group}>
                <SectionHeader title={t.common.moreHeading} />
                <View>
                  <DividerRow
                    icon="calendar-outline"
                    title={t.family.calendarBtn}
                    onPress={() =>
                      router.push(`/hub?studentId=${data.student.id}&initialTab=calendar`)
                    }
                  />
                  <DividerRow
                    icon="library-outline"
                    title={t.family.syllabusNotesBtn}
                    onPress={() =>
                      router.push(`/hub?studentId=${data.student.id}&initialTab=syllabus`)
                    }
                    isLast
                  />
                </View>
              </View>
            </>
          ) : null}
        </>
      ) : null}

      {/* TAB 2: STUDY */}
      {data && tab === 'study' ? (
        <>
          {hub && hub.catchUpLessons.length > 0 ? (
            <SurfaceCard tone="soft">
              <SectionHeader
                title={t.family.catchUpStudentTitle}
                subtitle={t.family.catchUpStudentSub}
                icon="sparkles-outline"
              />
            </SurfaceCard>
          ) : null}

          <View style={styles.group}>
            <SectionHeader title={t.family.todayLessonsHomework} icon="book-outline" />
            {!hub || hub.lessons.length === 0 ? (
              <EmptyState message={t.teacher.noLessonsYet} kind="book" />
            ) : (
              hub.lessons.map((lesson) => {
                const isDone = lesson.homeworkStatus === 'self_reported_done';
                return (
                  <SurfaceCard key={lesson.id}>
                    <View style={styles.betweenRow}>
                      <TagChip label={lesson.subject} tone="orange" />
                      {isDone ? (
                        <TagChip
                          label={t.family.doneSelfReported}
                          icon="checkmark"
                          tone="good"
                        />
                      ) : null}
                    </View>
                    <Text style={[styles.heading, { fontFamily: font('semibold') }]}>
                      {lesson.topic}
                    </Text>
                    <Text style={[styles.body, { fontFamily: font('regular') }]}>
                      {lesson.classwork}
                    </Text>
                    {lesson.homeworkTitle ? (
                      <>
                        <View style={styles.hwBox}>
                          <Text style={[styles.hwTitle, { fontFamily: font('semibold') }]}>
                            {interpolate(t.teacher.homeworkWithTitle, {
                              title: lesson.homeworkTitle,
                            })}
                          </Text>
                        </View>
                        <SecondaryButton
                          label={isDone ? t.family.markedDoneUndo : t.family.markHomeworkDone}
                          icon={isDone ? 'checkmark-circle' : 'ellipse-outline'}
                          selected={isDone}
                          onPress={() => void handleToggleHomework(lesson.id, !isDone)}
                        />
                        <SecondaryButton
                          label={t.task4.submitDigitalWorkBtn}
                          icon="cloud-upload-outline"
                          tone="soft"
                          onPress={() => setSubmitLessonId(lesson.id)}
                        />
                      </>
                    ) : null}
                  </SurfaceCard>
                );
              })
            )}
          </View>
        </>
      ) : null}

      {/* TAB 3: SCHEDULE */}
      {data && tab === 'schedule' ? (
        <View style={styles.group}>
          <SectionHeader title={t.teacher.todayTimetable} icon="time-outline" />
          <SegmentedTabs
            items={[
              { key: 'today', label: t.partD.todayViewLabel },
              { key: 'week', label: t.partD.weekViewLabel },
            ]}
            activeKey={schedMode}
            onSelect={(k) => setSchedMode(k as 'today' | 'week')}
          />
          {schedMode === 'week' && weekTimetable ? (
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
              {(weekTimetable.week[selectedDayIdx]?.periods ?? []).map((p) => (
                <SurfaceCard key={`${selectedDayIdx}-${p.id}`} tone={p.isBreak ? 'soft' : 'white'}>
                  <Text style={[styles.timeText, { fontFamily: font('semibold') }]}>
                    {`${p.startTime} – ${p.endTime}`}
                  </Text>
                  <Text style={[styles.heading, { fontFamily: font('semibold') }]}>{p.subject}</Text>
                  {!p.isBreak ? (
                    <Text style={[styles.mutedBody, { fontFamily: font('regular') }]}>
                      {p.substituteName ?? p.teacherName}
                      {p.room ? ` · ${p.room}` : ''}
                    </Text>
                  ) : null}
                </SurfaceCard>
              ))}
            </>
          ) : !hub || hub.timetable.length === 0 ? (
            <EmptyState message={t.family.noPeriodsToday} kind="calendar" />
          ) : (
            hub.timetable.map((p) => (
              <SurfaceCard key={p.id} tone={p.isBreak ? 'soft' : 'white'}>
                <View style={styles.betweenRow}>
                  <Text style={[styles.timeText, { fontFamily: font('semibold') }]}>
                    {`${p.startTime} – ${p.endTime}`}
                  </Text>
                  {p.substituteName ? (
                    <TagChip label={t.family.substituteTag} tone="warn" />
                  ) : null}
                </View>
                <Text style={[styles.heading, { fontFamily: font('semibold') }]}>{p.subject}</Text>
                {!p.isBreak ? (
                  <Text style={[styles.mutedBody, { fontFamily: font('regular') }]}>
                    {p.substituteName ?? p.teacherName}
                    {p.room ? ` · ${p.room}` : ''}
                  </Text>
                ) : null}
              </SurfaceCard>
            ))
          )}
        </View>
      ) : null}

      {/* TAB 4: PUBLISHED RESULTS */}
      {data && tab === 'results' ? (
        <View style={styles.group}>
          <SectionHeader title={t.family.myResultsHeading} icon="ribbon-outline" />
          {hub && hub.publishedResults.length > 0 ? (
            <SecondaryButton
              label={t.partD.downloadReportCardBtn}
              icon="download-outline"
              tone="soft"
              onPress={() => void handleDownloadReportCard()}
            />
          ) : null}
          {!hub || hub.publishedResults.length === 0 ? (
            <EmptyState message={t.family.noResultsYet} kind="award" />
          ) : (
            hub.publishedResults.map((mark) => (
              <SurfaceCard key={mark.id}>
                <View style={styles.betweenRow}>
                  <View style={styles.flex}>
                    <Text style={[styles.heading, { fontFamily: font('semibold') }]}>
                      {mark.subject}
                    </Text>
                    <Text style={[styles.label, { fontFamily: font('regular') }]}>
                      {mark.examName}
                    </Text>
                  </View>
                  <Text style={[styles.score, { fontFamily: font('bold') }]}>
                    {mark.outcome === 'scored'
                      ? `${mark.marksObtained}/${mark.maxMarks}`
                      : formatMarkOutcomeLabel(mark.outcome, t)}
                  </Text>
                </View>
                {mark.remark ? (
                  <Text style={[styles.body, { fontFamily: font('regular') }]}>{mark.remark}</Text>
                ) : null}
              </SurfaceCard>
            ))
          )}
        </View>
      ) : null}

      <BottomSheet
        visible={Boolean(docViewer)}
        title={t.partD.downloadReportCardBtn}
        onClose={() => setDocViewer(null)}
      >
        {docViewer ? (
          <>
            <SurfaceCard tone="soft">
              <Text style={[styles.docMono, { fontFamily: font('regular') }]}>
                {docViewer.content}
              </Text>
            </SurfaceCard>
            <PrimaryButton
              label={t.partD.shareOrSaveBtn}
              icon="share-outline"
              onPress={() => void shareOrDownloadTextDocument(docViewer.fileName, docViewer.content)}
            />
            {docViewer.htmlContent ? (
              <SecondaryButton
                label={t.task4.printOrPdfBtn}
                icon="print-outline"
                tone="soft"
                onPress={() => {
                  if (docViewer.htmlContent) printOrOpenHtmlDocument(docViewer.htmlContent);
                }}
              />
            ) : null}
          </>
        ) : null}
      </BottomSheet>

      {/* Submit Digital Homework Sheet */}
      <BottomSheet
        visible={Boolean(submitLessonId)}
        title={t.task4.submitWorkTitle}
        onClose={() => setSubmitLessonId(null)}
      >
        <FormField
          label={t.task4.answerTextLabel}
          value={submitText}
          onChangeText={setSubmitText}
          multiline
        />
        <FormField
          label={t.task4.attachmentOptionalLabel}
          value={submitAttach}
          onChangeText={setSubmitAttach}
        />
        <PrimaryButton
          label={t.task4.sendSubmissionBtn}
          loading={submittingWork}
          disabled={submitText.trim().length < 2}
          onPress={() => void handleSubmitDigitalWork()}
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
  heroStatusRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  betweenRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  group: { gap: LAYOUT.insideGap },
  label: { fontSize: FONT_SIZES.label, color: COLORS.muted },
  heading: { fontSize: FONT_SIZES.heading, color: COLORS.ink },
  body: { fontSize: FONT_SIZES.body, lineHeight: 24, color: COLORS.ink },
  mutedBody: { fontSize: FONT_SIZES.body, color: COLORS.muted },
  timeText: { fontSize: FONT_SIZES.label, color: COLORS.orangeAction },
  score: { fontSize: FONT_SIZES.title, color: COLORS.orangeAction },
  hwBox: {
    padding: SPACING.sm,
    borderRadius: LAYOUT.cardRadius,
    backgroundColor: COLORS.orangeSoft,
  },
  hwTitle: { fontSize: FONT_SIZES.body, color: COLORS.orangeAction },
  tickRow: {
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    paddingVertical: SPACING.xs,
  },
  tickTitle: {
    fontSize: FONT_SIZES.body,
    lineHeight: 22,
  },
  bagRow: {
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    paddingVertical: SPACING.xs,
  },
  rowBorder: { borderBottomWidth: 1, borderBottomColor: COLORS.line },
  rowGap: { flexDirection: 'row', gap: SPACING.xs },
  docMono: { fontSize: 13, lineHeight: 20, color: COLORS.ink },
});
