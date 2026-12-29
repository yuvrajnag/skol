import { Ionicons } from '@expo/vector-icons';
import { AttendanceStatus } from '@schoolchapter/domain';
import {
  AccessDeniedState,
  ApiRequestError,
  COLORS,
  ErrorState,
  FONT_SIZES,
  LAYOUT,
  LoadingState,
  PrimaryButton,
  SPACING,
  Screen,
  StatusPill,
  TeacherRegisterResponse,
  clearLocalDraft,
  clearPendingSubmission,
  loadLocalDraft,
  savePendingSubmission,
  triggerSuccessHaptic,
  useApp,
  useI18n,
} from '@schoolchapter/ui';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

export default function TeacherCheckScreen() {
  const router = useRouter();
  const { sectionId } = useLocalSearchParams<{ sectionId: string }>();
  const { api, actor, demoDate, triggerRefresh } = useApp();
  const { t, font, interpolate } = useI18n();

  const [data, setData] = useState<TeacherRegisterResponse | null>(null);
  const [statuses, setStatuses] = useState<Record<string, AttendanceStatus>>({});
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [accessDenied, setAccessDenied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Single idempotency key per check attempt so double-tapping creates at most one register/notice.
  const idempotencyKeyRef = useRef<string | null>(null);

  const loadData = useCallback(async () => {
    if (!actor || !sectionId) return;
    try {
      const res = await api.getTeacherRegister(actor, sectionId, demoDate);
      setData(res);
      setError(null);
      const draft = await loadLocalDraft(sectionId, demoDate);
      const merged: Record<string, AttendanceStatus> = {};
      for (const row of res.roster) {
        merged[row.student.id] = draft?.[row.student.id] ?? row.status;
      }
      setStatuses(merged);
    } catch (err) {
      if (err instanceof ApiRequestError && err.status === 403) {
        setAccessDenied(true);
      } else {
        setError(err instanceof Error ? err.message : t.common.serverUnreachableBody);
      }
    } finally {
      setLoading(false);
    }
  }, [actor, api, demoDate, sectionId, t.common.serverUnreachableBody]);

  useEffect(() => {
    let active = true;
    if (!actor || !sectionId) return;
    void (async () => {
      try {
        const res = await api.getTeacherRegister(actor, sectionId, demoDate);
        if (!active) return;
        setData(res);
        setError(null);
        const draft = await loadLocalDraft(sectionId, demoDate);
        if (!active) return;
        const merged: Record<string, AttendanceStatus> = {};
        for (const row of res.roster) {
          merged[row.student.id] = draft?.[row.student.id] ?? row.status;
        }
        setStatuses(merged);
      } catch (err) {
        if (!active) return;
        if (err instanceof ApiRequestError && err.status === 403) {
          setAccessDenied(true);
        } else {
          setError(err instanceof Error ? err.message : t.common.serverUnreachableBody);
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [actor, api, demoDate, sectionId, t.common.serverUnreachableBody]);

  const counts = useMemo(() => {
    let present = 0;
    let late = 0;
    let absent = 0;
    let leave = 0;
    let unmarked = 0;
    for (const row of data?.roster ?? []) {
      const st = statuses[row.student.id] ?? 'unmarked';
      if (st === 'present') present += 1;
      else if (st === 'late') late += 1;
      else if (st === 'absent') absent += 1;
      else if (st === 'approved_leave') leave += 1;
      else unmarked += 1;
    }
    return { present, late, absent, leave, unmarked };
  }, [data, statuses]);

  const exceptions = useMemo(() => {
    if (!data) return [];
    return data.roster
      .map((row) => ({ ...row, status: statuses[row.student.id] ?? 'unmarked' }))
      .filter((row) => row.status !== 'present');
  }, [data, statuses]);

  const handleSend = async () => {
    if (!actor || !sectionId || !data || sending) return;
    if (!idempotencyKeyRef.current) {
      idempotencyKeyRef.current = `submit_${sectionId}_${demoDate}_${Date.now()}`;
    }
    const idempotencyKey = idempotencyKeyRef.current;
    setSending(true);
    setError(null);
    try {
      const res = await api.submitRegister(actor, sectionId, {
        date: demoDate,
        statusesByStudentId: statuses,
        idempotencyKey,
        expectedVersion: data.register?.version,
      });
      await clearLocalDraft(sectionId, demoDate);
      await clearPendingSubmission(sectionId, demoDate);
      triggerSuccessHaptic();
      triggerRefresh();
      router.replace({
        pathname: `/teacher/register/${sectionId}/done`,
        params: {
          mode: res.register.status,
          notices: String(res.createdNoticesCount),
        },
      });
    } catch (err) {
      if (err instanceof ApiRequestError && err.isNetworkError) {
        await savePendingSubmission({
          sectionId,
          date: demoDate,
          statusesByStudentId: statuses,
          idempotencyKey,
          savedAt: new Date().toISOString(),
        });
        router.replace({
          pathname: `/teacher/register/${sectionId}/done`,
          params: { mode: 'offline', notices: '0' },
        });
      } else {
        setError(err instanceof Error ? err.message : t.common.serverUnreachableBody);
      }
    } finally {
      setSending(false);
    }
  };

  if (!actor || accessDenied) {
    return (
      <Screen onBack={() => router.back()}>
        <AccessDeniedState />
      </Screen>
    );
  }

  if (loading && !data) {
    return (
      <Screen title={t.teacher.checkTitle} onBack={() => router.back()}>
        <LoadingState />
      </Screen>
    );
  }

  if (!data) {
    return (
      <Screen title={t.teacher.checkTitle} onBack={() => router.back()}>
        <ErrorState message={error ?? undefined} onRetry={() => void loadData()} />
      </Screen>
    );
  }

  return (
    <Screen
      title={t.teacher.checkTitle}
      onBack={() => router.back()}
      footer={
        <PrimaryButton
          label={t.teacher.sendAttendance}
          icon="send"
          loading={sending}
          onPress={() => void handleSend()}
        />
      }
    >
      <View style={styles.summaryGrid}>
        <CountRow label={t.status.present} value={counts.present} font={font} />
        <CountRow label={t.status.late} value={counts.late} font={font} />
        <CountRow label={t.status.absent} value={counts.absent} font={font} />
        <CountRow label={t.status.approved_leave} value={counts.leave} font={font} />
        <CountRow label={t.status.unmarked} value={counts.unmarked} font={font} isLast />
      </View>

      {counts.unmarked > 0 ? (
        <View style={styles.warningBox}>
          <Ionicons name="warning-outline" size={22} color={COLORS.status.late.text} />
          <Text style={[styles.warningText, { fontFamily: font('medium') }]}>
            {interpolate(t.teacher.unmarkedWarning, { count: counts.unmarked })}
          </Text>
        </View>
      ) : null}

      <View style={styles.group}>
        <Text style={[styles.heading, { fontFamily: font('semibold') }]}>
          {t.teacher.notPresentHeading}
        </Text>
        {exceptions.length === 0 ? (
          <Text style={[styles.body, { fontFamily: font('regular') }]}>
            {t.teacher.everyoneMarkedPresent}
          </Text>
        ) : (
          <View style={styles.list}>
            {exceptions.map((row) => (
              <View key={row.student.id} style={styles.exceptionRow}>
                <Text style={[styles.roll, { fontFamily: font('semibold') }]}>
                  {row.rollNumber}
                </Text>
                <Text style={[styles.studentName, { fontFamily: font('medium') }]}>
                  {row.student.fullName}
                </Text>
                <StatusPill status={row.status} />
              </View>
            ))}
          </View>
        )}
      </View>

      {error ? <ErrorState message={error} onRetry={() => void handleSend()} /> : null}
    </Screen>
  );
}

function CountRow({
  label,
  value,
  font,
  isLast = false,
}: {
  label: string;
  value: number;
  font: (w?: 'regular' | 'medium' | 'semibold' | 'bold') => string;
  isLast?: boolean;
}) {
  return (
    <View style={[styles.countRow, !isLast && styles.rowBorder]}>
      <Text style={[styles.body, { fontFamily: font('regular') }]}>{label}</Text>
      <Text style={[styles.countVal, { fontFamily: font('bold') }]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  summaryGrid: {
    borderWidth: 1,
    borderColor: COLORS.line,
    borderRadius: LAYOUT.cardRadius,
    paddingHorizontal: SPACING.md,
    backgroundColor: COLORS.white,
  },
  countRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: SPACING.sm,
  },
  rowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: COLORS.line,
  },
  countVal: {
    fontSize: FONT_SIZES.heading,
    color: COLORS.ink,
  },
  warningBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.sm,
    padding: SPACING.md,
    borderRadius: LAYOUT.cardRadius,
    backgroundColor: COLORS.status.late.bg,
  },
  warningText: {
    flex: 1,
    fontSize: FONT_SIZES.body,
    lineHeight: 24,
    color: COLORS.status.late.text,
  },
  group: {
    gap: LAYOUT.insideGap,
  },
  heading: {
    fontSize: FONT_SIZES.heading,
    color: COLORS.ink,
  },
  body: {
    fontSize: FONT_SIZES.body,
    color: COLORS.ink,
  },
  list: {
    gap: SPACING.xs,
  },
  exceptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    paddingVertical: SPACING.sm,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.line,
  },
  roll: {
    width: 34,
    fontSize: FONT_SIZES.body,
    color: COLORS.muted,
  },
  studentName: {
    flex: 1,
    fontSize: FONT_SIZES.body,
    color: COLORS.ink,
  },
});
