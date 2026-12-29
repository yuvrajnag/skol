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
  TeacherRegisterResponse,
  getStatusColors,
  getStatusIcon,
  loadLocalDraft,
  saveLocalDraft,
  triggerLightHaptic,
  useApp,
  useI18n,
} from '@schoolchapter/ui';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

const STATUS_CHOICES: Exclude<AttendanceStatus, 'unmarked'>[] = [
  'present',
  'late',
  'absent',
  'approved_leave',
];

function initialsOf(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return (parts[0]![0] ?? '?').toUpperCase();
  return `${parts[0]![0] ?? ''}${parts[parts.length - 1]![0] ?? ''}`.toUpperCase();
}

function firstNameOf(fullName: string): string {
  return fullName.trim().split(/\s+/)[0] ?? fullName;
}

function SeatTile({
  fullName,
  rollNumber,
  status,
  statusLabel,
  font,
  onPress,
}: {
  fullName: string;
  rollNumber: string;
  status: AttendanceStatus;
  statusLabel: string;
  font: (w?: 'regular' | 'medium' | 'semibold' | 'bold') => string;
  onPress: () => void;
}) {
  const colors = getStatusColors(status);
  const icon = getStatusIcon(status);
  const [scale] = useState(() => new Animated.Value(1));
  const prevStatusRef = useRef<AttendanceStatus>(status);

  useEffect(() => {
    if (prevStatusRef.current === status) return;
    prevStatusRef.current = status;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((reduced) => {
        if (reduced) return;
        Animated.sequence([
          Animated.timing(scale, { toValue: 0.94, duration: 70, useNativeDriver: true }),
          Animated.spring(scale, { toValue: 1, friction: 6, tension: 160, useNativeDriver: true }),
        ]).start();
      })
      .catch(() => {});
  }, [scale, status]);

  return (
    <Animated.View style={[styles.seatCell, { transform: [{ scale }] }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${fullName}, ${rollNumber}, ${statusLabel}`}
        onPress={onPress}
        style={({ pressed }) => [
          styles.seatCard,
          { backgroundColor: colors.bg },
          pressed && styles.seatPressed,
        ]}
      >
        <View style={styles.seatTopRow}>
          <Text style={[styles.seatRoll, { fontFamily: font('semibold') }]}>{rollNumber}</Text>
          <Ionicons name={icon} size={18} color={colors.text} />
        </View>
        <View style={[styles.avatar, { backgroundColor: COLORS.white }]}>
          <Text style={[styles.avatarText, { fontFamily: font('bold'), color: colors.text }]}>
            {initialsOf(fullName)}
          </Text>
        </View>
        <Text
          numberOfLines={1}
          style={[styles.seatName, { fontFamily: font('semibold') }]}
        >
          {firstNameOf(fullName)}
        </Text>
        <Text
          numberOfLines={1}
          style={[styles.seatStatus, { fontFamily: font('semibold'), color: colors.text }]}
        >
          {statusLabel}
        </Text>
      </Pressable>
    </Animated.View>
  );
}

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
    triggerLightHaptic();
    const next: Record<string, AttendanceStatus> = {};
    for (const row of data.roster) {
      next[row.student.id] = 'present';
    }
    setStatuses(next);
    persistDraft(next);
  };

  const handleChooseStatus = (studentId: string, status: AttendanceStatus) => {
    triggerLightHaptic();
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

  const summary = useMemo(() => {
    const total = data?.roster.length ?? 0;
    let marked = 0;
    let absent = 0;
    for (const row of data?.roster ?? []) {
      const st = statuses[row.student.id] ?? 'unmarked';
      if (st !== 'unmarked') marked += 1;
      if (st === 'absent') absent += 1;
    }
    return { total, marked, absent };
  }, [data, statuses]);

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
        <View style={styles.footerRow}>
          <View style={styles.counterCol}>
            <Text style={[styles.counterPrimary, { fontFamily: font('bold') }]}>
              {interpolate(t.teacher.markedSummary, {
                marked: summary.marked,
                total: summary.total,
              })}
            </Text>
            <Text style={[styles.counterSub, { fontFamily: font('medium') }]}>
              {interpolate(t.teacher.absentCountShort, { count: summary.absent })}
            </Text>
          </View>
          <View style={styles.footerBtnWrap}>
            <PrimaryButton
              label={t.teacher.checkAndSend}
              icon="arrow-forward"
              onPress={() => {
                persistDraft(statuses);
                router.push(`/teacher/register/${data.section.id}/check`);
              }}
            />
          </View>
        </View>
      }
    >
      <View style={styles.topControls}>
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
        numColumns={3}
        columnWrapperStyle={styles.gridRow}
        contentContainerStyle={styles.gridContent}
        showsVerticalScrollIndicator={false}
        renderItem={({ item }) => {
          const current = statuses[item.student.id] ?? 'unmarked';
          return (
            <SeatTile
              fullName={item.student.fullName}
              rollNumber={item.rollNumber}
              status={current}
              statusLabel={t.status[current]}
              font={font}
              onPress={() => {
                triggerLightHaptic();
                setActiveStudent({
                  id: item.student.id,
                  fullName: item.student.fullName,
                  rollNumber: item.rollNumber,
                });
              }}
            />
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
                <Ionicons name={icon} size={24} color={colors.text} />
                <Text
                  style={[
                    styles.choiceText,
                    { fontFamily: font('bold'), color: colors.text },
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
    gap: SPACING.xs,
  },
  searchWrap: {
    minHeight: LAYOUT.minTouchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    paddingHorizontal: SPACING.sm,
    borderRadius: LAYOUT.cardRadius,
    backgroundColor: COLORS.status.unmarked.bg,
  },
  searchInput: {
    flex: 1,
    fontSize: FONT_SIZES.body,
    color: COLORS.ink,
    paddingVertical: SPACING.xs,
  },
  gridContent: {
    paddingTop: SPACING.xs,
    paddingBottom: SPACING.md,
    gap: SPACING.xs,
  },
  gridRow: {
    gap: SPACING.xs,
  },
  seatCell: {
    flex: 1,
    maxWidth: '33.33%',
  },
  seatCard: {
    minHeight: 118,
    borderRadius: LAYOUT.cardRadius,
    padding: SPACING.xs,
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 4,
  },
  seatPressed: {
    opacity: 0.85,
  },
  seatTopRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  seatRoll: {
    fontSize: 12,
    color: COLORS.muted,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontSize: FONT_SIZES.label,
  },
  seatName: {
    fontSize: FONT_SIZES.label,
    color: COLORS.ink,
  },
  seatStatus: {
    fontSize: 12,
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  counterCol: {
    minWidth: 105,
    gap: 2,
  },
  counterPrimary: {
    fontSize: FONT_SIZES.label,
    color: COLORS.ink,
  },
  counterSub: {
    fontSize: 12,
    color: COLORS.status.absent.text,
  },
  footerBtnWrap: {
    flex: 1,
  },
  choiceList: {
    gap: LAYOUT.insideGap,
  },
  choiceButton: {
    minHeight: 60,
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
