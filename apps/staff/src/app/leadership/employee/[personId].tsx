import { formatINR, formatShortSchoolDate } from '@schoolchapter/domain';
import {
  AccessDeniedState,
  ApiRequestError,
  COLORS,
  EmptyState,
  ErrorState,
  FONT_SIZES,
  LAYOUT,
  LoadingState,
  SPACING,
  Screen,
  SectionHeader,
  SurfaceCard,
  TagChip,
  createAdminApi,
  formatLeaveStatusLabel,
  useApp,
  useAutoRefresh,
  useI18n,
} from '@schoolchapter/ui';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

type Employee360Data = Awaited<ReturnType<ReturnType<typeof createAdminApi>['getEmployee360']>>;

export default function Employee360Screen() {
  const router = useRouter();
  const { personId } = useLocalSearchParams<{ personId: string }>();
  const { api, actor, demoDate } = useApp();
  const { language, t, font, interpolate } = useI18n();
  const adminApi = useMemo(() => createAdminApi(api), [api]);

  const [data, setData] = useState<Employee360Data | null>(null);
  const [loading, setLoading] = useState(true);
  const [accessDenied, setAccessDenied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!actor || !personId) return;
    try {
      const res = await adminApi.getEmployee360(personId, demoDate);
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
  }, [actor, adminApi, demoDate, personId, t.common.serverUnreachableBody]);

  useAutoRefresh(load, Boolean(actor && personId), 0);

  if (!actor || accessDenied) {
    return (
      <Screen onBack={() => router.back()}>
        <AccessDeniedState />
      </Screen>
    );
  }

  return (
    <Screen
      title={data?.employee.fullName ?? t.task4.employee360Title}
      onBack={() => router.back()}
    >
      {loading && !data ? <LoadingState /> : null}
      {error && !data ? <ErrorState message={error} onRetry={() => void load()} /> : null}

      {data ? (
        <View style={styles.group}>
          <SurfaceCard tone="soft">
            <View style={styles.between}>
              <Text style={[styles.heading, { fontFamily: font('semibold'), flex: 1 }]}>
                {data.employee.fullName}
              </Text>
              <TagChip label={data.employee.department} tone="orange" />
            </View>
            <Text style={[styles.body, { fontFamily: font('regular') }]}>
              {`${data.employee.designation} · ${data.employee.staffCode} · ${data.employee.branchName}`}
            </Text>
            <Text style={[styles.muted, { fontFamily: font('regular') }]}>
              {interpolate(t.task4.shiftLabel, { shift: data.employee.shiftLabel })}
            </Text>
            <Text style={[styles.muted, { fontFamily: font('regular') }]}>
              {interpolate(t.task4.leaveBalanceDays, { days: data.employee.paidDaysRemaining })}
            </Text>
            {data.employee.assignedClasses.length > 0 ? (
              <Text style={[styles.muted, { fontFamily: font('regular') }]}>
                {interpolate(t.task4.assignedClassesLabel, {
                  classes: data.employee.assignedClasses.join(', '),
                })}
              </Text>
            ) : null}
          </SurfaceCard>

          <SurfaceCard>
            <SectionHeader title={t.task4.staffTimetableHeading} icon="book-outline" />
            {data.timetable.length === 0 ? (
              <EmptyState message={t.task4.noScheduleAssigned} />
            ) : (
              data.timetable.map((p) => (
                <View key={p.id} style={styles.rowBorder}>
                  <Text style={[styles.body, { fontFamily: font('semibold') }]}>
                    {`${p.startTime}–${p.endTime} · ${p.subject} (${p.sectionName})`}
                  </Text>
                  {p.room ? (
                    <Text style={[styles.muted, { fontFamily: font('regular') }]}>{p.room}</Text>
                  ) : null}
                </View>
              ))
            )}
          </SurfaceCard>

          <SurfaceCard>
            <SectionHeader title={t.task4.staffAttendanceHistory} icon="time-outline" />
            {data.attendance.length === 0 ? (
              <EmptyState message={t.partD.noHistoryDays} />
            ) : (
              data.attendance.map((a) => (
                <View key={a.id} style={styles.rowBorder}>
                  <View style={styles.between}>
                    <Text style={[styles.body, { fontFamily: font('semibold') }]}>
                      {formatShortSchoolDate(a.date, language)}
                    </Text>
                    <TagChip label={a.status} tone={a.status === 'present' ? 'good' : 'warn'} />
                  </View>
                  <Text style={[styles.muted, { fontFamily: font('regular') }]}>
                    {`${a.checkInAt ?? '—'} → ${a.checkOutAt ?? '—'}`}
                  </Text>
                </View>
              ))
            )}
          </SurfaceCard>

          <SurfaceCard>
            <SectionHeader title={t.leadership.staffLeaveRequests} icon="calendar-outline" />
            {data.leaves.length === 0 ? (
              <EmptyState message={t.leadership.noStaffLeaves} />
            ) : (
              data.leaves.map((lv) => (
                <View key={lv.id} style={styles.rowBorder}>
                  <View style={styles.between}>
                    <Text style={[styles.body, { fontFamily: font('semibold'), flex: 1 }]}>
                      {formatShortSchoolDate(lv.date, language)}
                    </Text>
                    <TagChip
                      label={formatLeaveStatusLabel(lv.status, t)}
                      tone={lv.status === 'approved' ? 'good' : 'warn'}
                    />
                  </View>
                  <Text style={[styles.muted, { fontFamily: font('regular') }]}>{lv.reason}</Text>
                </View>
              ))
            )}
          </SurfaceCard>

          <SurfaceCard>
            <SectionHeader title={t.task4.staffPayslipsHeading} icon="wallet-outline" />
            {data.payslips.length === 0 ? (
              <EmptyState message={t.teacher.noPayslipsYet} />
            ) : (
              data.payslips.map((ps) => (
                <View key={ps.id} style={styles.rowBorder}>
                  <View style={styles.between}>
                    <Text style={[styles.body, { fontFamily: font('semibold'), flex: 1 }]}>
                      {ps.periodLabel}
                    </Text>
                    <TagChip
                      label={
                        ps.paymentStatus === 'paid'
                          ? t.labels.payslipPaid
                          : t.labels.payslipUnpaid
                      }
                      tone={ps.paymentStatus === 'paid' ? 'good' : 'orange'}
                    />
                  </View>
                  <Text style={[styles.heading, { fontFamily: font('bold') }]}>
                    {formatINR(ps.netPay)}
                  </Text>
                </View>
              ))
            )}
          </SurfaceCard>
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  group: { gap: LAYOUT.insideGap },
  between: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: SPACING.xs,
  },
  heading: { fontSize: FONT_SIZES.heading, color: COLORS.ink },
  body: { fontSize: FONT_SIZES.body, lineHeight: 24, color: COLORS.ink },
  muted: { fontSize: FONT_SIZES.label, color: COLORS.muted },
  rowBorder: {
    paddingTop: SPACING.xs,
    borderTopWidth: 1,
    borderTopColor: COLORS.line,
    gap: 2,
  },
});
