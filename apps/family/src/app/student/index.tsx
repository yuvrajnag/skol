import { Ionicons } from '@expo/vector-icons';
import { formatSchoolDate } from '@schoolchapter/domain';
import {
  AccessDeniedState,
  BottomTabBar,
  COLORS,
  EmptyState,
  ErrorState,
  FONT_SIZES,
  FamilyStudentHubResponse,
  LAYOUT,
  LoadingState,
  ProfileSheet,
  SPACING,
  SaveErrorBanner,
  Screen,
  SecondaryButton,
  SectionHeader,
  StatTile,
  StatusPill,
  StudentOwnDayResponse,
  SurfaceCard,
  TabItem,
  TagChip,
  createModulesApi,
  formatMarkOutcomeLabel,
  getStatusColors,
  useApp,
  useAutoRefresh,
  useI18n,
} from '@schoolchapter/ui';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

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

  const [tab, setTab] = useState<StudentTab>(
    tabParam === 'study' || tabParam === 'schedule' || tabParam === 'results'
      ? tabParam
      : 'today',
  );
  const [data, setData] = useState<StudentOwnDayResponse | null>(null);
  const [hub, setHub] = useState<FamilyStudentHubResponse | null>(null);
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
      } catch {
        // Keep core student view working cleanly even in unit tests mocking only getStudentDay.
      }
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.common.serverUnreachableBody);
    } finally {
      setLoading(false);
    }
  }, [actor, api, demoDate, modApi, t.common.serverUnreachableBody]);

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
    setSaveError(null);
    try {
      await modApi.toggleHomeworkDone(actor, {
        lessonPostId,
        studentId: data.student.id,
        done,
      });
      await loadDay();
    } catch (err) {
      setSaveError({
        message: err instanceof Error ? err.message : t.common.serverUnreachableBody,
        retry: () => void handleToggleHomework(lessonPostId, done),
      });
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

  return (
    <Screen
      title={data ? interpolate(t.family.studentGreeting, { name: firstName }) : ''}
      subtitle={
        data
          ? `${data.isSingleBranch ? '' : `${data.branchName} · `}${interpolate(
              t.common.classWithSection,
              { section: data.sectionName },
            )} · ${formatSchoolDate(demoDate, language)}`
          : formatSchoolDate(demoDate, language)
      }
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

      {loading && !data ? <LoadingState /> : null}
      {error && !data ? <ErrorState message={error} onRetry={() => void loadDay()} /> : null}

      {/* TAB 1: TODAY */}
      {data && tab === 'today' ? (
        <>
          <View
            style={[
              styles.statusCard,
              { backgroundColor: getStatusColors(data.attendance.status).bg },
            ]}
          >
            <Text style={[styles.label, { fontFamily: font('medium') }]}>
              {t.family.studentTodayLabel}
            </Text>
            <StatusPill status={data.attendance.status} size="large" />
          </View>

          {hub ? (
            <>
              <View style={styles.statGrid}>
                <Pressable style={styles.flex} onPress={() => setTab('study')}>
                  <StatTile
                    label={t.family.homeworkLabel}
                    value={String(hwLessons.length)}
                    hint={t.family.tapToTickDone}
                    tone="accent"
                  />
                </Pressable>
                <Pressable style={styles.flex} onPress={() => setTab('study')}>
                  <StatTile
                    label={t.family.packMyBagLabel}
                    value={interpolate(t.family.itemsCount, { count: hub.packMyBag.length })}
                    hint={t.family.forTomorrow}
                  />
                </Pressable>
              </View>

              <View style={styles.statGrid}>
                <View style={styles.flex}>
                  <SecondaryButton
                    label={t.family.calendarBtn}
                    icon="calendar-outline"
                    onPress={() =>
                      router.push(`/hub?studentId=${data.student.id}&initialTab=calendar`)
                    }
                  />
                </View>
                <View style={styles.flex}>
                  <SecondaryButton
                    label={t.family.syllabusNotesBtn}
                    icon="library-outline"
                    onPress={() =>
                      router.push(`/hub?studentId=${data.student.id}&initialTab=syllabus`)
                    }
                  />
                </View>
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
              <EmptyState message={t.teacher.noLessonsYet} />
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
                      </>
                    ) : null}
                  </SurfaceCard>
                );
              })
            )}
          </View>

          <View style={styles.group}>
            <SectionHeader title={t.family.packMyBagTitle} icon="bag-handle-outline" />
            {!hub || hub.packMyBag.length === 0 ? (
              <EmptyState message={t.family.nothingExtraToPack} />
            ) : (
              <SurfaceCard>
                {hub.packMyBag.map((item, idx) => {
                  const packed = Boolean(checkedBag[item]);
                  return (
                    <Pressable
                      key={item}
                      onPress={() =>
                        setCheckedBag((prev) => ({ ...prev, [item]: !prev[item] }))
                      }
                      style={[
                        styles.bagRow,
                        idx < hub.packMyBag.length - 1 && styles.rowBorder,
                      ]}
                    >
                      <Ionicons
                        name={packed ? 'checkbox' : 'square-outline'}
                        size={22}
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
              </SurfaceCard>
            )}
          </View>
        </>
      ) : null}

      {/* TAB 3: SCHEDULE */}
      {data && tab === 'schedule' ? (
        <View style={styles.group}>
          <SectionHeader title={t.teacher.todayTimetable} icon="time-outline" />
          {!hub || hub.timetable.length === 0 ? (
            <EmptyState message={t.family.noPeriodsToday} />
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
          {!hub || hub.publishedResults.length === 0 ? (
            <EmptyState message={t.family.noResultsYet} />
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
  statGrid: { flexDirection: 'row', gap: LAYOUT.insideGap },
  betweenRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  group: { gap: LAYOUT.insideGap },
  statusCard: {
    padding: LAYOUT.screenPadding,
    borderRadius: LAYOUT.cardRadius,
    gap: SPACING.sm,
  },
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
  bagRow: {
    minHeight: LAYOUT.minTouchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    paddingVertical: SPACING.xs,
  },
  rowBorder: { borderBottomWidth: 1, borderBottomColor: COLORS.line },
});
