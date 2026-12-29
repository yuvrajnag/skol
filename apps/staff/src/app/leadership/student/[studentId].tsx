import { AttendanceStatus, formatINR, formatShortSchoolDate } from '@schoolchapter/domain';
import {
  AccessDeniedState,
  ApiRequestError,
  BottomSheet,
  COLORS,
  EmptyState,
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
  StatusPill,
  Student360Response,
  SurfaceCard,
  TagChip,
  createExtendedApi,
  formatAttendanceStatusLabel,
  formatDeliveryStatusLabel,
  formatLanguageName,
  formatMarkOutcomeLabel,
  formatMarkStatusLabel,
  formatNoticeTypeLabel,
  formatPaymentModeLabel,
  formatRemarkCategoryLabel,
  formatRemarkVisibilityLabel,
  useApp,
  useAutoRefresh,
  useI18n,
} from '@schoolchapter/ui';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

const TAB_KEYS = [
  'overview',
  'profile',
  'attendance',
  'learning',
  'results',
  'finance',
  'communication',
  'development',
] as const;
type StudentTab = (typeof TAB_KEYS)[number];

export default function Student360Screen() {
  const router = useRouter();
  const { studentId } = useLocalSearchParams<{ studentId: string }>();
  const { api, actor, demoDate } = useApp();
  const { language, t, font, interpolate } = useI18n();
  const extApi = useMemo(() => createExtendedApi(api), [api]);

  const [tab, setTab] = useState<StudentTab>('overview');
  const [data, setData] = useState<Student360Response | null>(null);
  const [loading, setLoading] = useState(true);
  const [accessDenied, setAccessDenied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<{ message: string; retry: () => void } | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Add remark sheet
  const [remarkOpen, setRemarkOpen] = useState(false);
  const [remarkVis, setRemarkVis] = useState<'staff_only' | 'guardian_only' | 'student_visible'>(
    'guardian_only',
  );
  const [remarkText, setRemarkText] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    if (!actor || !studentId) return;
    try {
      const res = await extApi.getStudent360(actor, studentId, demoDate);
      setData(res);
      setError(null);
    } catch (err) {
      if (err instanceof ApiRequestError && err.status === 403) {
        setAccessDenied(true);
      } else {
        setError(err instanceof Error ? err.message : t.common.serverUnreachableBody);
      }
    } finally {
      setLoading(false);
    }
  }, [actor, demoDate, extApi, studentId, t.common.serverUnreachableBody]);

  useAutoRefresh(load, Boolean(actor && studentId), 0);

  const handleSaveRemark = async () => {
    if (!actor || !studentId || remarkText.trim().length < 3 || saving) return;
    setSaving(true);
    setSaveError(null);
    try {
      await extApi.addStudentRemark(actor, {
        studentId,
        category: 'appreciation',
        visibility: remarkVis,
        text: remarkText.trim(),
      });
      setRemarkOpen(false);
      setRemarkText('');
      setFeedback(t.student360.remarkSavedFeedback);
      await load();
    } catch (err) {
      setSaveError({
        message: err instanceof Error ? err.message : t.common.serverUnreachableBody,
        retry: () => void handleSaveRemark(),
      });
    } finally {
      setSaving(false);
    }
  };

  if (!actor || accessDenied) {
    return (
      <Screen onBack={() => router.back()}>
        <AccessDeniedState />
      </Screen>
    );
  }

  const tabLabels: Record<StudentTab, string> = {
    overview: t.student360.tabOverview,
    profile: t.student360.tabProfile,
    attendance: t.student360.tabAttendance,
    learning: t.student360.tabLearning,
    results: t.student360.tabResults,
    finance: t.student360.tabFinance,
    communication: t.student360.tabCommunication,
    development: t.student360.tabDevelopment,
  };

  return (
    <Screen
      title={data?.student.fullName ?? t.student360.titleFallback}
      onBack={() => router.back()}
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
      {error && !data ? <ErrorState message={error} onRetry={() => void load()} /> : null}

      {data ? (
        <>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.tabStrip}
          >
            {TAB_KEYS.map((key) => {
              if (key === 'finance' && !data.finance) return null;
              const active = tab === key;
              return (
                <Pressable
                  key={key}
                  onPress={() => setTab(key)}
                  style={[styles.pillTab, active && styles.pillTabActive]}
                >
                  <Text
                    style={[
                      styles.pillTabText,
                      {
                        fontFamily: font(active ? 'semibold' : 'medium'),
                        color: active ? COLORS.orangeAction : COLORS.muted,
                      },
                    ]}
                  >
                    {tabLabels[key]}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {tab === 'overview' ? (
            <SurfaceCard>
              <Text style={[styles.muted, { fontFamily: font('regular') }]}>
                {`${data.branchName} · ${data.gradeName} (${data.sectionName}) · ${interpolate(
                  t.common.rollWithValue,
                  { roll: data.rollNumber },
                )}`}
              </Text>
              <Text style={[styles.muted, { fontFamily: font('regular') }]}>
                {interpolate(t.student360.admissionWithId, { id: data.student.admissionId })}
              </Text>
              <StatusPill
                status={(data.attendance?.status as AttendanceStatus) ?? 'unmarked'}
                size="large"
              />
              {data.finance ? (
                <Text style={[styles.body, { fontFamily: font('semibold') }]}>
                  {interpolate(t.student360.feeBalanceWithAmount, {
                    amount: formatINR(data.finance.items.reduce((s, f) => s + f.balance, 0)),
                  })}
                </Text>
              ) : null}
            </SurfaceCard>
          ) : null}

          {tab === 'profile' ? (
            <SurfaceCard>
              <SectionHeader title={t.student360.enrolmentGuardians} icon="person-outline" />
              <Text style={[styles.body, { fontFamily: font('regular') }]}>
                {interpolate(t.student360.activeSince, {
                  id: data.student.admissionId,
                  date: formatShortSchoolDate(data.enrolmentStartDate, language),
                })}
              </Text>
              {data.guardians.map((g, i) => (
                <View key={i} style={styles.rowBorderPad}>
                  <Text style={[styles.body, { fontFamily: font('semibold') }]}>{g.name}</Text>
                  <Text style={[styles.muted, { fontFamily: font('regular') }]}>
                    {interpolate(t.student360.guardianMeta, {
                      rel: g.relationship,
                      verified: g.verified ? t.common.verified : t.common.pending,
                      lang: formatLanguageName(g.language, t),
                    })}
                  </Text>
                </View>
              ))}
            </SurfaceCard>
          ) : null}

          {tab === 'attendance' ? (
            <View style={styles.group}>
              <SurfaceCard>
                <SectionHeader
                  title={t.student360.todayAttendance}
                  icon="checkmark-circle-outline"
                />
                <StatusPill
                  status={(data.attendance?.status as AttendanceStatus) ?? 'unmarked'}
                  size="large"
                />
              </SurfaceCard>
              <SectionHeader title={t.student360.correctionHistory} icon="time-outline" />
              {data.revisions.length === 0 ? (
                <EmptyState message={t.student360.noCorrections} />
              ) : (
                data.revisions.map((r) => (
                  <SurfaceCard key={r.id}>
                    <Text style={[styles.body, { fontFamily: font('semibold') }]}>
                      {`${formatAttendanceStatusLabel(r.previousStatus, t)} → ${formatAttendanceStatusLabel(r.newStatus, t)}`}
                    </Text>
                    <Text style={[styles.muted, { fontFamily: font('regular') }]}>{r.reason}</Text>
                  </SurfaceCard>
                ))
              )}
            </View>
          ) : null}

          {tab === 'learning' ? (
            <View style={styles.group}>
              <SectionHeader title={t.student360.recentLessons} icon="book-outline" />
              {data.lessons.length === 0 ? (
                <EmptyState message={t.student360.noSectionLessons} />
              ) : (
                data.lessons.map((l) => (
                  <SurfaceCard key={l.id}>
                    <TagChip label={l.subject} tone="orange" />
                    <Text style={[styles.heading, { fontFamily: font('semibold') }]}>
                      {l.topic}
                    </Text>
                    {l.homeworkTitle ? (
                      <Text style={[styles.muted, { fontFamily: font('regular') }]}>
                        {interpolate(t.teacher.homeworkWithTitle, { title: l.homeworkTitle })}
                      </Text>
                    ) : null}
                  </SurfaceCard>
                ))
              )}
            </View>
          ) : null}

          {tab === 'results' ? (
            <View style={styles.group}>
              <SectionHeader title={t.student360.assessmentMarks} icon="ribbon-outline" />
              {data.results.length === 0 ? (
                <EmptyState message={t.student360.noExamMarks} />
              ) : (
                data.results.map((r) => (
                  <SurfaceCard key={r.id}>
                    <View style={styles.between}>
                      <Text style={[styles.heading, { fontFamily: font('semibold'), flex: 1 }]}>
                        {`${r.examName} · ${r.subject}`}
                      </Text>
                      <TagChip
                        label={formatMarkStatusLabel(r.status, t)}
                        tone={r.status === 'published' ? 'good' : 'warn'}
                      />
                    </View>
                    <Text style={[styles.body, { fontFamily: font('bold') }]}>
                      {r.outcome === 'scored'
                        ? `${r.marksObtained}/${r.maxMarks}`
                        : formatMarkOutcomeLabel(r.outcome, t)}
                    </Text>
                  </SurfaceCard>
                ))
              )}
            </View>
          ) : null}

          {tab === 'finance' && data.finance ? (
            <View style={styles.group}>
              <SectionHeader title={t.student360.feeScheduleReceipts} icon="wallet-outline" />
              {data.finance.items.map((f) => (
                <SurfaceCard key={f.id}>
                  <Text style={[styles.heading, { fontFamily: font('semibold') }]}>
                    {f.feeHead}
                  </Text>
                  <Text style={[styles.body, { fontFamily: font('bold') }]}>
                    {interpolate(t.student360.balanceDueLine, {
                      amount: formatINR(f.balance),
                      date: formatShortSchoolDate(f.dueDate, language),
                    })}
                  </Text>
                </SurfaceCard>
              ))}
              {data.finance.receipts.map((r) => (
                <SurfaceCard key={r.id}>
                  <Text style={[styles.body, { fontFamily: font('semibold') }]}>
                    {interpolate(t.student360.receiptLine, {
                      num: r.receiptNumber,
                      amount: formatINR(r.amount),
                      mode: formatPaymentModeLabel(r.mode, t),
                    })}
                  </Text>
                </SurfaceCard>
              ))}
            </View>
          ) : null}

          {tab === 'communication' ? (
            <View style={styles.group}>
              <SectionHeader title={t.student360.noticesFollowUps} icon="mail-outline" />
              {data.notices.length === 0 ? (
                <EmptyState message={t.student360.noStudentNotices} />
              ) : (
                data.notices.map((n) => (
                  <SurfaceCard key={n.id}>
                    <View style={styles.between}>
                      <TagChip
                        label={formatNoticeTypeLabel(n.type, t)}
                        tone={n.type === 'absence_correction' ? 'good' : 'danger'}
                      />
                      <TagChip label={formatDeliveryStatusLabel(n.deliveryStatus, t)} />
                    </View>
                    <Text style={[styles.muted, { fontFamily: font('medium') }]}>
                      {formatShortSchoolDate(n.date, language)}
                    </Text>
                  </SurfaceCard>
                ))
              )}
            </View>
          ) : null}

          {tab === 'development' ? (
            <View style={styles.group}>
              <SecondaryButton
                label={t.student360.addRemarkBtn}
                icon="star-outline"
                tone="soft"
                onPress={() => setRemarkOpen(true)}
              />
              {data.remarks.length === 0 ? (
                <EmptyState message={t.hub.noRemarksYet} />
              ) : (
                data.remarks.map((r) => (
                  <SurfaceCard key={r.id}>
                    <View style={styles.between}>
                      <TagChip label={formatRemarkCategoryLabel(r.category, t)} tone="orange" />
                      <TagChip
                        label={formatRemarkVisibilityLabel(r.visibility, t)}
                        tone="neutral"
                      />
                    </View>
                    <Text style={[styles.body, { fontFamily: font('regular') }]}>{r.text}</Text>
                  </SurfaceCard>
                ))
              )}
            </View>
          ) : null}
        </>
      ) : null}

      <BottomSheet
        visible={remarkOpen}
        title={t.student360.addRemarkTitle}
        onClose={() => setRemarkOpen(false)}
      >
        <View style={styles.rowGap}>
          {(['staff_only', 'guardian_only', 'student_visible'] as const).map((v) => (
            <View key={v} style={styles.flex}>
              <SecondaryButton
                label={
                  v === 'staff_only'
                    ? t.student360.visStaffShort
                    : v === 'guardian_only'
                      ? t.student360.visParentShort
                      : t.student360.visAllShort
                }
                selected={remarkVis === v}
                onPress={() => setRemarkVis(v)}
              />
            </View>
          ))}
        </View>
        <FormField
          label={t.teacher.remarkLabel}
          value={remarkText}
          onChangeText={setRemarkText}
          placeholder={t.student360.remarkPlaceholder}
          multiline
        />
        <PrimaryButton
          label={t.student360.saveRemarkBtn}
          loading={saving}
          disabled={remarkText.trim().length < 3}
          onPress={() => void handleSaveRemark()}
        />
      </BottomSheet>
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
    gap: SPACING.xs,
  },
  tabStrip: { gap: SPACING.xs, paddingBottom: SPACING.xs },
  pillTab: {
    minHeight: 40,
    paddingHorizontal: SPACING.sm,
    borderRadius: LAYOUT.cardRadius,
    borderWidth: 1,
    borderColor: COLORS.line,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.white,
  },
  pillTabActive: { backgroundColor: COLORS.orangeSoft, borderColor: COLORS.orange },
  pillTabText: { fontSize: FONT_SIZES.label },
  heading: { fontSize: FONT_SIZES.heading, color: COLORS.ink },
  body: { fontSize: FONT_SIZES.body, lineHeight: 24, color: COLORS.ink },
  muted: { fontSize: FONT_SIZES.label, color: COLORS.muted },
  rowBorderPad: { paddingTop: SPACING.xs, borderTopWidth: 1, borderTopColor: COLORS.line },
});
