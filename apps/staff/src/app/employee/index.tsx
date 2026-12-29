import {
  SchoolDate,
  addDaysToSchoolDate,
  formatINR,
  formatSchoolDate,
  formatShortSchoolDate,
} from '@schoolchapter/domain';
import {
  AccessDeniedState,
  BookmarkHeader,
  BottomSheet,
  COLORS,
  DatePickerField,
  EmptyState,
  ErrorState,
  FONT_SIZES,
  FormField,
  LoadingState,
  PrimaryButton,
  ProfileSheet,
  SPACING,
  SaveErrorBanner,
  Screen,
  SecondaryButton,
  SectionHeader,
  SurfaceCard,
  TagChip,
  createAdminApi,
  createModulesApi,
  formatLeaveStatusLabel,
  triggerSuccessHaptic,
  useApp,
  useAutoRefresh,
  useI18n,
} from '@schoolchapter/ui';
import { useRouter } from 'expo-router';
import React, { useCallback, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

type MyDayData = Awaited<ReturnType<ReturnType<typeof createAdminApi>['getEmployeeMyDay']>>;

export default function EmployeeMyDayScreen() {
  const router = useRouter();
  const { api, actor, demoDate } = useApp();
  const { language, t, font, interpolate } = useI18n();
  const adminApi = useMemo(() => createAdminApi(api), [api]);
  const modApi = useMemo(() => createModulesApi(api), [api]);

  const [data, setData] = useState<MyDayData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<{ message: string; retry: () => void } | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);

  const [leaveOpen, setLeaveOpen] = useState(false);
  const [leaveDateOverride, setLeaveDate] = useState<SchoolDate | null>(null);
  const [leaveReason, setLeaveReason] = useState('');
  const [saving, setSaving] = useState(false);

  const leaveDate = leaveDateOverride ?? addDaysToSchoolDate(demoDate, 1);

  const load = useCallback(async () => {
    if (!actor) return;
    try {
      const res = await adminApi.getEmployeeMyDay(demoDate);
      setData(res);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.common.serverUnreachableBody);
    } finally {
      setLoading(false);
    }
  }, [actor, adminApi, demoDate, t.common.serverUnreachableBody]);

  useAutoRefresh(load, Boolean(actor), 8000);

  if (!actor || actor.activeContext !== 'staff') {
    return (
      <Screen onOpenProfile={() => setProfileOpen(true)}>
        <AccessDeniedState />
        <ProfileSheet
          visible={profileOpen}
          onClose={() => setProfileOpen(false)}
          onSignedOut={() => router.replace('/')}
        />
      </Screen>
    );
  }

  const handlePunch = async (action: 'check_in' | 'check_out') => {
    if (saving) return;
    setSaving(true);
    setSaveError(null);
    try {
      const res = await modApi.recordStaffPunch(actor, demoDate, { action });
      triggerSuccessHaptic();
      setFeedback(
        action === 'check_in'
          ? interpolate(t.teacher.checkedInFeedback, { time: res.record.checkInAt ?? '' })
          : interpolate(t.teacher.checkedOutFeedback, { time: res.record.checkOutAt ?? '' }),
      );
      await load();
    } catch (err) {
      setSaveError({
        message: err instanceof Error ? err.message : t.common.serverUnreachableBody,
        retry: () => void handlePunch(action),
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSubmitLeave = async () => {
    if (leaveReason.trim().length < 3 || saving) return;
    setSaving(true);
    setSaveError(null);
    try {
      await modApi.submitStaffLeave(actor, {
        leaveType: 'paid',
        date: leaveDate,
        reason: leaveReason.trim(),
      });
      setLeaveOpen(false);
      setLeaveReason('');
      triggerSuccessHaptic();
      setFeedback(
        interpolate(t.teacher.leaveSentFeedback, {
          date: formatShortSchoolDate(leaveDate, language),
        }),
      );
      await load();
    } catch (err) {
      setSaveError({
        message: err instanceof Error ? err.message : t.common.serverUnreachableBody,
        retry: () => void handleSubmitLeave(),
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen
      heroHeader={
        <BookmarkHeader
          eyebrow={t.task4.myDayTitle}
          heroText={data?.employee.fullName ?? t.task4.myDayTitle}
          subtitle={
            data
              ? `${data.employee.branchName} · ${formatSchoolDate(demoDate, language)}`
              : formatSchoolDate(demoDate, language)
          }
          onOpenProfile={() => setProfileOpen(true)}
        />
      }
      onOpenProfile={() => setProfileOpen(true)}
      refreshing={loading}
      onRefresh={() => void load()}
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
          <Text style={[styles.accentText, { fontFamily: font('semibold') }]}>{feedback}</Text>
        </SurfaceCard>
      ) : null}

      {loading && !data ? <LoadingState /> : null}
      {error && !data ? <ErrorState message={error} onRetry={() => void load()} /> : null}

      {data ? (
        <>
          <SurfaceCard tone="soft">
            <Text style={[styles.heading, { fontFamily: font('semibold') }]}>
              {data.employee.fullName}
            </Text>
            <Text style={[styles.body, { fontFamily: font('regular') }]}>
              {`${data.employee.designation} · ${data.employee.department}`}
            </Text>
            <Text style={[styles.muted, { fontFamily: font('regular') }]}>
              {interpolate(t.task4.shiftLabel, { shift: data.employee.shiftLabel })}
            </Text>
            <Text style={[styles.muted, { fontFamily: font('regular') }]}>
              {t.task4.noStudentAccessNote}
            </Text>
          </SurfaceCard>

          <SurfaceCard>
            <SectionHeader title={t.task4.myShiftHeading} icon="time-outline" />
            <Text style={[styles.body, { fontFamily: font('medium') }]}>
              {data.attendance?.checkInAt
                ? interpolate(t.teacher.checkInOutSummary, {
                    inTime: data.attendance.checkInAt,
                    outTime: data.attendance.checkOutAt ?? t.common.onCampus,
                  })
                : t.teacher.notMarkedYet}
            </Text>
            <View style={styles.rowGap}>
              <View style={styles.flex}>
                <PrimaryButton
                  label={t.teacher.checkInNow}
                  icon="log-in-outline"
                  disabled={Boolean(data.attendance?.checkInAt) || saving}
                  onPress={() => void handlePunch('check_in')}
                />
              </View>
              <View style={styles.flex}>
                <SecondaryButton
                  label={t.teacher.checkOutNow}
                  icon="log-out-outline"
                  disabled={
                    !data.attendance?.checkInAt || Boolean(data.attendance?.checkOutAt) || saving
                  }
                  onPress={() => void handlePunch('check_out')}
                />
              </View>
            </View>
          </SurfaceCard>

          <SurfaceCard>
            <SectionHeader
              title={t.teacher.paidLeaveBalance}
              subtitle={interpolate(t.task4.leaveBalanceDays, {
                days: data.employee.paidDaysRemaining,
              })}
              icon="calendar-outline"
            />
            <SecondaryButton
              label={t.teacher.requestLeave}
              icon="add-circle-outline"
              tone="soft"
              onPress={() => setLeaveOpen(true)}
            />
            {data.leaves.map((lv) => (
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
            ))}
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
        </>
      ) : null}

      <BottomSheet
        visible={leaveOpen}
        title={t.teacher.requestLeaveTitle}
        onClose={() => setLeaveOpen(false)}
      >
        <DatePickerField
          label={t.teacher.leaveDateLabel}
          value={leaveDate}
          baseDate={demoDate}
          onChange={setLeaveDate}
        />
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
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  rowGap: { flexDirection: 'row', gap: SPACING.xs },
  between: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: SPACING.xs,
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
});
