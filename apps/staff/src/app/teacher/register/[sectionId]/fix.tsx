import { Ionicons } from '@expo/vector-icons';
import { AttendanceStatus } from '@schoolchapter/domain';
import {
  AccessDeniedState,
  ApiRequestError,
  BottomSheet,
  COLORS,
  ErrorState,
  FONT_SIZES,
  LAYOUT,
  LoadingState,
  PrimaryButton,
  SPACING,
  SaveErrorBanner,
  Screen,
  SecondaryButton,
  StatusPill,
  TeacherRegisterResponse,
  getStatusColors,
  getStatusIcon,
  useApp,
  useI18n,
} from '@schoolchapter/ui';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

const STATUS_CHOICES: Exclude<AttendanceStatus, 'unmarked'>[] = [
  'present',
  'late',
  'absent',
  'approved_leave',
];

type ReasonChip = 'came_late' | 'mistake' | 'other';

function makeKey(prefix: string): string {
  return `${prefix}_${Date.now()}`;
}

export default function TeacherFixMistakeScreen() {
  const router = useRouter();
  const { sectionId } = useLocalSearchParams<{ sectionId: string }>();
  const { api, actor, demoDate, triggerRefresh } = useApp();
  const { t, font, interpolate } = useI18n();

  const [data, setData] = useState<TeacherRegisterResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [accessDenied, setAccessDenied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<{ message: string; retry: () => void } | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [selectedStudent, setSelectedStudent] = useState<{
    id: string;
    fullName: string;
    currentStatus: AttendanceStatus;
  } | null>(null);
  const [newStatus, setNewStatus] = useState<Exclude<AttendanceStatus, 'unmarked'>>('late');
  const [reasonChip, setReasonChip] = useState<ReasonChip>('came_late');
  const [otherReason, setOtherReason] = useState('');

  const loadData = useCallback(async () => {
    if (!actor || !sectionId) return;
    try {
      const res = await api.getTeacherRegister(actor, sectionId, demoDate);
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
  }, [actor, api, demoDate, sectionId, t.common.serverUnreachableBody]);

  useEffect(() => {
    let active = true;
    if (!actor || !sectionId) return;
    void api
      .getTeacherRegister(actor, sectionId, demoDate)
      .then((res) => {
        if (!active) return;
        setData(res);
        setError(null);
      })
      .catch((err: unknown) => {
        if (!active) return;
        if (err instanceof ApiRequestError && err.status === 403) {
          setAccessDenied(true);
        } else {
          setError(err instanceof Error ? err.message : t.common.serverUnreachableBody);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [actor, api, demoDate, sectionId, t.common.serverUnreachableBody]);

  const resolveReasonText = () => {
    if (reasonChip === 'came_late') return t.teacher.reasonCameLate;
    if (reasonChip === 'mistake') return t.teacher.reasonMistake;
    return otherReason.trim();
  };

  const handleSaveFix = async () => {
    if (!actor || !data?.register || !selectedStudent || saving) return;
    const reasonText = resolveReasonText();
    if (reasonText.length < 3) return;

    setSaving(true);
    setSaveError(null);
    try {
      await api.correctRegisterEntry(actor, data.register.id, {
        studentId: selectedStudent.id,
        newStatus,
        reason: reasonText,
        idempotencyKey: makeKey(`fix_${data.register.id}_${selectedStudent.id}`),
      });
      setFeedback(
        interpolate(t.teacher.fixSavedMessage, {
          name: selectedStudent.fullName,
          status: t.status[newStatus],
        }),
      );
      setSelectedStudent(null);
      setOtherReason('');
      triggerRefresh();
      await loadData();
    } catch (err) {
      setSaveError({
        message: err instanceof Error ? err.message : t.common.serverUnreachableBody,
        retry: () => void handleSaveFix(),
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

  if (loading && !data) {
    return (
      <Screen title={t.teacher.fixTitle} onBack={() => router.back()}>
        <LoadingState />
      </Screen>
    );
  }

  if (!data || !data.register) {
    return (
      <Screen title={t.teacher.fixTitle} onBack={() => router.back()}>
        <ErrorState message={error ?? t.teacher.notMarkedYet} onRetry={() => void loadData()} />
      </Screen>
    );
  }

  return (
    <Screen title={t.teacher.fixTitle} onBack={() => router.back()}>
      {feedback ? (
        <View style={styles.feedbackBox}>
          <Ionicons name="checkmark-circle" size={20} color={COLORS.status.present.text} />
          <Text style={[styles.feedbackText, { fontFamily: font('medium') }]}>{feedback}</Text>
        </View>
      ) : null}

      <Text style={[styles.prompt, { fontFamily: font('medium') }]}>
        {t.teacher.fixChooseStudent}
      </Text>

      <View style={styles.list}>
        {data.roster.map((row) => (
          <Pressable
            key={row.student.id}
            accessibilityRole="button"
            onPress={() => {
              setSelectedStudent({
                id: row.student.id,
                fullName: row.student.fullName,
                currentStatus: row.status,
              });
              setNewStatus(row.status === 'absent' ? 'late' : 'absent');
              setReasonChip(row.status === 'absent' ? 'came_late' : 'mistake');
            }}
            style={({ pressed }) => [styles.studentRow, pressed && styles.rowPressed]}
          >
            <Text style={[styles.roll, { fontFamily: font('semibold') }]}>{row.rollNumber}</Text>
            <Text style={[styles.name, { fontFamily: font('medium') }]}>
              {row.student.fullName}
            </Text>
            <StatusPill status={row.status} />
          </Pressable>
        ))}
      </View>

      <BottomSheet
        visible={Boolean(selectedStudent)}
        title={selectedStudent?.fullName ?? ''}
        onClose={() => setSelectedStudent(null)}
      >
        <Text style={[styles.sectionLabel, { fontFamily: font('semibold') }]}>
          {t.teacher.fixChooseStatus}
        </Text>
        <View style={styles.statusGrid}>
          {STATUS_CHOICES.map((status) => {
            const colors = getStatusColors(status);
            const icon = getStatusIcon(status);
            const active = newStatus === status;
            return (
              <Pressable
                key={status}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() => setNewStatus(status)}
                style={[
                  styles.statusChip,
                  { backgroundColor: colors.bg },
                  active && { borderColor: colors.text, borderWidth: 2 },
                ]}
              >
                <Ionicons name={icon} size={18} color={colors.text} />
                <Text
                  style={[
                    styles.statusChipText,
                    { fontFamily: font('semibold'), color: colors.text },
                  ]}
                >
                  {t.status[status]}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={[styles.sectionLabel, { fontFamily: font('semibold') }]}>
          {t.teacher.fixChooseReason}
        </Text>
        <View style={styles.reasonList}>
          <SecondaryButton
            label={t.teacher.reasonCameLate}
            selected={reasonChip === 'came_late'}
            onPress={() => setReasonChip('came_late')}
          />
          <SecondaryButton
            label={t.teacher.reasonMistake}
            selected={reasonChip === 'mistake'}
            onPress={() => setReasonChip('mistake')}
          />
          <SecondaryButton
            label={t.teacher.reasonOther}
            selected={reasonChip === 'other'}
            onPress={() => setReasonChip('other')}
          />
        </View>

        {reasonChip === 'other' ? (
          <TextInput
            value={otherReason}
            onChangeText={setOtherReason}
            placeholder={t.teacher.reasonOtherPlaceholder}
            placeholderTextColor={COLORS.muted}
            style={[styles.input, { fontFamily: font('regular') }]}
          />
        ) : null}

        {saveError ? (
          <SaveErrorBanner
            message={saveError.message}
            onRetry={saveError.retry}
            onDismiss={() => setSaveError(null)}
          />
        ) : null}

        <PrimaryButton
          label={t.teacher.saveFix}
          loading={saving}
          disabled={resolveReasonText().length < 3}
          onPress={() => void handleSaveFix()}
        />
      </BottomSheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  feedbackBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    padding: SPACING.sm,
    borderRadius: LAYOUT.cardRadius,
    backgroundColor: COLORS.status.present.bg,
  },
  feedbackText: {
    flex: 1,
    fontSize: FONT_SIZES.body,
    color: COLORS.status.present.text,
  },
  prompt: {
    fontSize: FONT_SIZES.body,
    color: COLORS.muted,
  },
  list: {
    borderTopWidth: 1,
    borderTopColor: COLORS.line,
  },
  studentRow: {
    minHeight: 55,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    paddingVertical: SPACING.sm,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.line,
  },
  rowPressed: {
    backgroundColor: COLORS.orangeSoft,
  },
  roll: {
    width: 34,
    fontSize: FONT_SIZES.body,
    color: COLORS.muted,
  },
  name: {
    flex: 1,
    fontSize: FONT_SIZES.body,
    color: COLORS.ink,
  },
  sectionLabel: {
    fontSize: FONT_SIZES.label,
    color: COLORS.muted,
  },
  statusGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.xs,
  },
  statusChip: {
    minHeight: LAYOUT.minTouchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    paddingHorizontal: SPACING.sm,
    borderRadius: LAYOUT.cardRadius,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  statusChipText: {
    fontSize: FONT_SIZES.body,
  },
  reasonList: {
    gap: SPACING.xs,
  },
  input: {
    minHeight: LAYOUT.minTouchTarget,
    borderWidth: 1,
    borderColor: COLORS.line,
    borderRadius: LAYOUT.cardRadius,
    paddingHorizontal: SPACING.sm,
    fontSize: FONT_SIZES.body,
    color: COLORS.ink,
  },
});
