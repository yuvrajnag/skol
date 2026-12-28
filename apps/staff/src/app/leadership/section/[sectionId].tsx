import { formatAttendanceRate } from '@schoolchapter/domain';
import {
  AccessDeniedState,
  ApiRequestError,
  COLORS,
  ErrorState,
  FONT_SIZES,
  LAYOUT,
  LeadershipSectionDetailResponse,
  LoadingState,
  SPACING,
  Screen,
  StatusPill,
  useApp,
  useI18n,
} from '@schoolchapter/ui';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

export default function LeadershipSectionScreen() {
  const router = useRouter();
  const { sectionId } = useLocalSearchParams<{ sectionId: string }>();
  const { api, actor, demoDate } = useApp();
  const { t, font, interpolate } = useI18n();

  const [data, setData] = useState<LeadershipSectionDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [accessDenied, setAccessDenied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    if (!actor || !sectionId) return;
    void api
      .getLeadershipSection(actor, sectionId, demoDate)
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

  if (!actor || accessDenied) {
    return (
      <Screen onBack={() => router.back()}>
        <AccessDeniedState />
      </Screen>
    );
  }

  return (
    <Screen
      title={
        data
          ? `${data.branchName} · ${interpolate(t.leadership.sectionTitle, {
              section: data.summary.sectionName,
            })}`
          : ''
      }
      onBack={() => router.back()}
    >
      {loading && !data ? <LoadingState /> : null}
      {error && !data ? <ErrorState message={error} /> : null}

      {data ? (
        <>
          <View style={styles.heroBlock}>
            <Text style={[styles.heroNumber, { fontFamily: font('bold') }]}>
              {interpolate(t.leadership.hereBig, {
                here: data.summary.counts.attending,
                total: data.summary.counts.enrolled,
              })}
            </Text>
            <Text style={[styles.rateLine, { fontFamily: font('semibold') }]}>
              {data.summary.registerStatus === 'not_submitted'
                ? `${formatAttendanceRate(null)} · ${t.teacher.notMarkedYet}`
                : interpolate(t.leadership.rateOfMarked, {
                    rate: formatAttendanceRate(data.summary.counts.ratePercent),
                    marked: data.summary.counts.markedForRate,
                  })}
            </Text>
          </View>

          <View style={styles.group}>
            <Text style={[styles.groupHeading, { fontFamily: font('semibold') }]}>
              {t.leadership.studentsHeading}
            </Text>
            <View style={styles.list}>
              {data.students.map((st) => (
                <Pressable
                  key={st.studentId}
                  accessibilityRole="button"
                  onPress={() => router.push(`/leadership/student/${st.studentId}`)}
                  style={({ pressed }) => [styles.studentRow, pressed && styles.rowPressed]}
                >
                  <Text style={[styles.roll, { fontFamily: font('semibold') }]}>
                    {st.rollNumber}
                  </Text>
                  <View style={styles.nameBlock}>
                    <Text style={[styles.name, { fontFamily: font('medium') }]}>{st.fullName}</Text>
                    <Text style={[styles.adm, { fontFamily: font('regular') }]}>
                      {st.admissionId}
                    </Text>
                  </View>
                  <StatusPill status={st.status} />
                </Pressable>
              ))}
            </View>
          </View>
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  heroBlock: {
    gap: SPACING.xs,
  },
  heroNumber: {
    fontSize: FONT_SIZES.hero,
    color: COLORS.ink,
  },
  rateLine: {
    fontSize: FONT_SIZES.heading,
    color: COLORS.orangeAction,
  },
  group: {
    gap: LAYOUT.insideGap,
  },
  groupHeading: {
    fontSize: FONT_SIZES.heading,
    color: COLORS.ink,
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
  nameBlock: {
    flex: 1,
    gap: SPACING.tiny,
  },
  name: {
    fontSize: FONT_SIZES.body,
    color: COLORS.ink,
  },
  adm: {
    fontSize: FONT_SIZES.label,
    color: COLORS.muted,
  },
});
