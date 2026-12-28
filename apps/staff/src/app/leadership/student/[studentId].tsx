import { AttendanceStatus, formatINR } from '@schoolchapter/domain';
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
  Screen,
  SecondaryButton,
  SectionHeader,
  StatusPill,
  Student360Response,
  SurfaceCard,
  TagChip,
  createExtendedApi,
  useApp,
  useAutoRefresh,
  useI18n,
} from '@schoolchapter/ui';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

const TABS = [
  'Overview',
  'Profile',
  'Attendance',
  'Learning',
  'Results',
  'Finance',
  'Communication',
  'Development',
] as const;
type StudentTab = (typeof TABS)[number];

export default function Student360Screen() {
  const router = useRouter();
  const { studentId } = useLocalSearchParams<{ studentId: string }>();
  const { api, actor, demoDate } = useApp();
  const { font } = useI18n();
  const extApi = useMemo(() => createExtendedApi(api), [api]);

  const [tab, setTab] = useState<StudentTab>('Overview');
  const [data, setData] = useState<Student360Response | null>(null);
  const [loading, setLoading] = useState(true);
  const [accessDenied, setAccessDenied] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
        setError(err instanceof Error ? err.message : 'Could not load student profile');
      }
    } finally {
      setLoading(false);
    }
  }, [actor, demoDate, extApi, studentId]);

  useAutoRefresh(load, Boolean(actor && studentId), 0);

  const handleSaveRemark = async () => {
    if (!actor || !studentId || remarkText.trim().length < 3 || saving) return;
    setSaving(true);
    try {
      await extApi.addStudentRemark(actor, {
        studentId,
        category: 'appreciation',
        visibility: remarkVis,
        text: remarkText.trim(),
      });
      setRemarkOpen(false);
      setRemarkText('');
      await load();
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

  return (
    <Screen title={data?.student.fullName ?? 'Student 360°'} onBack={() => router.back()}>
      {loading && !data ? <LoadingState /> : null}
      {error && !data ? <ErrorState message={error} onRetry={() => void load()} /> : null}

      {data ? (
        <>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.tabStrip}
          >
            {TABS.map((tName) => {
              // Hide Finance tab from teachers (private fee data out of classroom views)
              if (tName === 'Finance' && !data.finance) return null;
              const active = tab === tName;
              return (
                <Pressable
                  key={tName}
                  onPress={() => setTab(tName)}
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
                    {tName}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {tab === 'Overview' ? (
            <SurfaceCard>
              <Text style={[styles.muted, { fontFamily: font('regular') }]}>
                {data.branchName} · {data.gradeName} ({data.sectionName}) · Roll {data.rollNumber}
              </Text>
              <Text style={[styles.muted, { fontFamily: font('regular') }]}>
                Admission ID: {data.student.admissionId}
              </Text>
              <StatusPill
                status={(data.attendance?.status as AttendanceStatus) ?? 'unmarked'}
                size="large"
              />
              {data.finance ? (
                <Text style={[styles.body, { fontFamily: font('semibold') }]}>
                  Fee balance:{' '}
                  {formatINR(data.finance.items.reduce((s, f) => s + f.balance, 0))}
                </Text>
              ) : null}
            </SurfaceCard>
          ) : null}

          {tab === 'Profile' ? (
            <SurfaceCard>
              <SectionHeader title="Enrolment & verified guardians" icon="person-outline" />
              <Text style={[styles.body, { fontFamily: font('regular') }]}>
                Admission ID: {data.student.admissionId} · Active since {data.enrolmentStartDate}
              </Text>
              {data.guardians.map((g, i) => (
                <View key={i} style={styles.rowBorderPad}>
                  <Text style={[styles.body, { fontFamily: font('semibold') }]}>{g.name}</Text>
                  <Text style={[styles.muted, { fontFamily: font('regular') }]}>
                    {g.relationship} · {g.verified ? 'Verified' : 'Pending'} · Language:{' '}
                    {g.language.toUpperCase()}
                  </Text>
                </View>
              ))}
            </SurfaceCard>
          ) : null}

          {tab === 'Attendance' ? (
            <View style={styles.group}>
              <SurfaceCard>
                <SectionHeader title="Today’s attendance" icon="checkmark-circle-outline" />
                <StatusPill
                  status={(data.attendance?.status as AttendanceStatus) ?? 'unmarked'}
                  size="large"
                />
              </SurfaceCard>
              <SectionHeader title="Correction history" icon="time-outline" />
              {data.revisions.length === 0 ? (
                <EmptyState message="No attendance corrections recorded." />
              ) : (
                data.revisions.map((r) => (
                  <SurfaceCard key={r.id}>
                    <Text style={[styles.body, { fontFamily: font('semibold') }]}>
                      {r.previousStatus} → {r.newStatus}
                    </Text>
                    <Text style={[styles.muted, { fontFamily: font('regular') }]}>{r.reason}</Text>
                  </SurfaceCard>
                ))
              )}
            </View>
          ) : null}

          {tab === 'Learning' ? (
            <View style={styles.group}>
              <SectionHeader title="Recent lessons & homework" icon="book-outline" />
              {data.lessons.length === 0 ? (
                <EmptyState message="No lessons posted for this section yet." />
              ) : (
                data.lessons.map((l) => (
                  <SurfaceCard key={l.id}>
                    <TagChip label={l.subject} tone="orange" />
                    <Text style={[styles.heading, { fontFamily: font('semibold') }]}>{l.topic}</Text>
                    {l.homeworkTitle ? (
                      <Text style={[styles.muted, { fontFamily: font('regular') }]}>
                        Homework: {l.homeworkTitle}
                      </Text>
                    ) : null}
                  </SurfaceCard>
                ))
              )}
            </View>
          ) : null}

          {tab === 'Results' ? (
            <View style={styles.group}>
              <SectionHeader title="Assessment marks" icon="ribbon-outline" />
              {data.results.length === 0 ? (
                <EmptyState message="No exam marks recorded yet." />
              ) : (
                data.results.map((r) => (
                  <SurfaceCard key={r.id}>
                    <View style={styles.between}>
                      <Text style={[styles.heading, { fontFamily: font('semibold') }]}>
                        {r.examName} · {r.subject}
                      </Text>
                      <TagChip
                        label={r.status}
                        tone={r.status === 'published' ? 'good' : 'warn'}
                      />
                    </View>
                    <Text style={[styles.body, { fontFamily: font('bold') }]}>
                      {r.outcome === 'scored' ? `${r.marksObtained}/${r.maxMarks}` : r.outcome}
                    </Text>
                  </SurfaceCard>
                ))
              )}
            </View>
          ) : null}

          {tab === 'Finance' && data.finance ? (
            <View style={styles.group}>
              <SectionHeader title="Fee schedule & receipts" icon="wallet-outline" />
              {data.finance.items.map((f) => (
                <SurfaceCard key={f.id}>
                  <Text style={[styles.heading, { fontFamily: font('semibold') }]}>
                    {f.feeHead}
                  </Text>
                  <Text style={[styles.body, { fontFamily: font('bold') }]}>
                    Balance: {formatINR(f.balance)} (Due {f.dueDate})
                  </Text>
                </SurfaceCard>
              ))}
              {data.finance.receipts.map((r) => (
                <SurfaceCard key={r.id}>
                  <Text style={[styles.body, { fontFamily: font('semibold') }]}>
                    Receipt {r.receiptNumber} · {formatINR(r.amount)} ({r.mode.toUpperCase()})
                  </Text>
                </SurfaceCard>
              ))}
            </View>
          ) : null}

          {tab === 'Communication' ? (
            <View style={styles.group}>
              <SectionHeader title="Notices & office follow-ups" icon="mail-outline" />
              {data.notices.length === 0 ? (
                <EmptyState message="No notices sent for this student." />
              ) : (
                data.notices.map((n) => (
                  <SurfaceCard key={n.id}>
                    <Text style={[styles.body, { fontFamily: font('semibold') }]}>
                      {n.type} ({n.deliveryStatus}) · {n.date}
                    </Text>
                  </SurfaceCard>
                ))
              )}
            </View>
          ) : null}

          {tab === 'Development' ? (
            <View style={styles.group}>
              <SecondaryButton
                label="Add remark / achievement"
                icon="star-outline"
                tone="soft"
                onPress={() => setRemarkOpen(true)}
              />
              {data.remarks.length === 0 ? (
                <EmptyState message="No remarks recorded yet." />
              ) : (
                data.remarks.map((r) => (
                  <SurfaceCard key={r.id}>
                    <View style={styles.between}>
                      <TagChip label={r.category} tone="orange" />
                      <TagChip label={r.visibility.replace('_', ' ')} tone="neutral" />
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
        title="Add student remark"
        onClose={() => setRemarkOpen(false)}
      >
        <View style={styles.rowGap}>
          {(['staff_only', 'guardian_only', 'student_visible'] as const).map((v) => (
            <View key={v} style={styles.flex}>
              <SecondaryButton
                label={v === 'staff_only' ? 'Staff' : v === 'guardian_only' ? 'Parent' : 'All'}
                selected={remarkVis === v}
                onPress={() => setRemarkVis(v)}
              />
            </View>
          ))}
        </View>
        <FormField
          label="Remark"
          value={remarkText}
          onChangeText={setRemarkText}
          placeholder="Never auto-published on report cards"
          multiline
        />
        <PrimaryButton
          label="Save remark"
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
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: SPACING.xs },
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
