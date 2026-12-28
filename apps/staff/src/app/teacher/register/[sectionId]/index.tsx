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
  Screen,
  SecondaryButton,
  StatusPill,
  TeacherRegisterResponse,
  getStatusColors,
  getStatusIcon,
  loadLocalDraft,
  saveLocalDraft,
  useApp,
  useI18n,
} from '@schoolchapter/ui';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

const STATUS_CHOICES: Exclude<AttendanceStatus, 'unmarked'>[] = [
  'present',
  'late',
  'absent',
  'approved_leave',
];

export default function TeacherRegisterScreen() {
  const router = useRouter();
  const { sectionId } = useLocalSearchParams<{ sectionId: string }>();
  const { api, actor, demoDate } = useApp();
  const { t, font, interpolate } = useI18n();

  const [data, setData] = useState<TeacherRegisterResponse | null>(null);
  const [statuses, setStatuses] = useState<Record<string, AttendanceStatus>>({});
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [accessDenied, setAccessDenied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeStudent, setActiveStudent] = useState<{
    id: string;
    fullName: string;
    rollNumber: string;
  } | null>(null);

  const loadRegister = useCallback(async () => {
    if (!actor || !sectionId) return;
    try {
      const res = await api.getTeacherRegister(actor, sectionId, demoDate);
      setData(res);
      setError(null);
      setAccessDenied(false);

      const baseStatuses: Record<string, AttendanceStatus> = {};
      for (const row of res.roster) {
        baseStatuses[row.student.id] = row.status;
      }
      const savedDraft = await loadLocalDraft(sectionId, demoDate);
      if (savedDraft && res.register?.status !== 'submitted') {
        for (const row of res.roster) {
          if (savedDraft[row.student.id]) {
            baseStatuses[row.student.id] = savedDraft[row.student.id]!;
          }
        }
      }
      setStatuses(baseStatuses);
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
        setAccessDenied(false);

        const baseStatuses: Record<string, AttendanceStatus> = {};
        for (const row of res.roster) {
          baseStatuses[row.student.id] = row.status;
        }
        const savedDraft = await loadLocalDraft(sectionId, demoDate);
        if (!active) return;
        if (savedDraft && res.register?.status !== 'submitted') {
          for (const row of res.roster) {
            if (savedDraft[row.student.id]) {
              baseStatuses[row.student.id] = savedDraft[row.student.id]!;
            }
          }
        }
        setStatuses(baseStatuses);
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

  const persistDraft = useCallback(
    (next: Record<string, AttendanceStatus>) => {
      if (!sectionId) return;
      void saveLocalDraft(sectionId, demoDate, next);
    },
    [demoDate, sectionId],
  );

  const handleMarkEveryonePresent = () => {
    if (!data) return;
    const next: Record<string, AttendanceStatus> = {};
    for (const row of data.roster) {
      next[row.student.id] = 'present';
    }
    setStatuses(next);
    persistDraft(next);
  };

  const handleChooseStatus = (studentId: string, status: AttendanceStatus) => {
    setStatuses((prev) => {
      const next = { ...prev, [studentId]: status };
      persistDraft(next);
      return next;
    });
    setActiveStudent(null);
  };

  const filteredRoster = useMemo(() => {
    if (!data) return [];
    const q = search.trim().toLowerCase();
    if (!q) return data.roster;
    return data.roster.filter(
      (row) =>
        row.student.fullName.toLowerCase().includes(q) ||
        row.rollNumber.toLowerCase().includes(q),
    );
  }, [data, search]);

  if (!actor || accessDenied) {
    return (
      <Screen onBack={() => router.back()}>
        <AccessDeniedState />
      </Screen>
    );
  }

  if (loading && !data) {
    return (
      <Screen title={t.teacher.takeAttendance} onBack={() => router.back()}>
        <LoadingState />
      </Screen>
    );
  }

  if (error || !data) {
    return (
      <Screen title={t.teacher.takeAttendance} onBack={() => router.back()}>
        <ErrorState message={error ?? undefined} onRetry={() => void loadRegister()} />
      </Screen>
    );
  }

  return (
    <Screen
      title={interpolate(t.teacher.registerTitle, { section: data.section.name })}
      onBack={() => router.back()}
      scroll={false}
      footer={
        <PrimaryButton
          label={t.teacher.checkAndSend}
          icon="arrow-forward"
          onPress={() => {
            persistDraft(statuses);
            router.push(`/teacher/register/${data.section.id}/check`);
          }}
        />
      }
    >
      <View style={styles.topControls}>
        <Text style={[styles.countText, { fontFamily: font('medium') }]}>
          {interpolate(t.teacher.enrolledCount, { count: data.roster.length })}
        </Text>

        <SecondaryButton
          label={t.teacher.everyoneIsHere}
          icon="checkmark-done-outline"
          tone="soft"
          onPress={handleMarkEveryonePresent}
        />

        <View style={styles.searchWrap}>
          <Ionicons name="search" size={18} color={COLORS.muted} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder={t.teacher.searchPlaceholder}
            placeholderTextColor={COLORS.muted}
            style={[styles.searchInput, { fontFamily: font('regular') }]}
          />
        </View>
      </View>

      <FlatList
        data={filteredRoster}
        keyExtractor={(item) => item.student.id}
        showsVerticalScrollIndicator={false}
        ItemSeparatorComponent={() => <View style={styles.divider} />}
        renderItem={({ item }) => {
          const current = statuses[item.student.id] ?? 'unmarked';
          return (
            <Pressable
              accessibilityRole="button"
              onPress={() =>
                setActiveStudent({
                  id: item.student.id,
                  fullName: item.student.fullName,
                  rollNumber: item.rollNumber,
                })
              }
              style={({ pressed }) => [styles.studentRow, pressed && styles.studentRowPressed]}
            >
              <Text style={[styles.roll, { fontFamily: font('semibold') }]}>
                {item.rollNumber}
              </Text>
              <Text style={[styles.studentName, { fontFamily: font('medium') }]}>
                {item.student.fullName}
              </Text>
              <StatusPill status={current} />
            </Pressable>
          );
        }}
      />

      <BottomSheet
        visible={Boolean(activeStudent)}
        title={
          activeStudent
            ? interpolate(t.teacher.chooseStatusFor, { name: activeStudent.fullName })
            : ''
        }
        onClose={() => setActiveStudent(null)}
      >
        <View style={styles.choiceList}>
          {STATUS_CHOICES.map((status) => {
            const colors = getStatusColors(status);
            const icon = getStatusIcon(status);
            const isSelected = activeStudent ? statuses[activeStudent.id] === status : false;
            return (
              <Pressable
                key={status}
                accessibilityRole="button"
                accessibilityState={{ selected: isSelected }}
                onPress={() => {
                  if (activeStudent) handleChooseStatus(activeStudent.id, status);
                }}
                style={[
                  styles.choiceButton,
                  { backgroundColor: colors.bg },
                  isSelected && { borderColor: colors.text, borderWidth: 2 },
                ]}
              >
                <Ionicons name={icon} size={22} color={colors.text} />
                <Text
                  style={[
                    styles.choiceText,
                    { fontFamily: font('semibold'), color: colors.text },
                  ]}
                >
                  {t.status[status]}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </BottomSheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  topControls: {
    gap: LAYOUT.insideGap,
  },
  countText: {
    fontSize: FONT_SIZES.label,
    color: COLORS.muted,
  },
  searchWrap: {
    minHeight: LAYOUT.minTouchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    paddingHorizontal: SPACING.sm,
    borderRadius: LAYOUT.cardRadius,
    borderWidth: 1,
    borderColor: COLORS.line,
    backgroundColor: COLORS.white,
  },
  searchInput: {
    flex: 1,
    fontSize: FONT_SIZES.body,
    color: COLORS.ink,
    paddingVertical: SPACING.xs,
  },
  divider: {
    height: 1,
    backgroundColor: COLORS.line,
  },
  studentRow: {
    minHeight: 55,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    paddingVertical: SPACING.sm,
  },
  studentRowPressed: {
    backgroundColor: COLORS.orangeSoft,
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
  choiceList: {
    gap: LAYOUT.insideGap,
  },
  choiceButton: {
    minHeight: LAYOUT.mainButtonHeight,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    paddingHorizontal: SPACING.md,
    borderRadius: LAYOUT.cardRadius,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  choiceText: {
    fontSize: FONT_SIZES.heading,
  },
});
