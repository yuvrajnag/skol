import {
  AccessDeniedState,
  ApiRequestError,
  COLORS,
  ErrorState,
  FONT_SIZES,
  LAYOUT,
  LeadershipStudentDetailResponse,
  LoadingState,
  SPACING,
  Screen,
  StatusPill,
  useApp,
  useI18n,
} from '@schoolchapter/ui';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

export default function LeadershipStudentScreen() {
  const router = useRouter();
  const { studentId } = useLocalSearchParams<{ studentId: string }>();
  const { api, actor, demoDate } = useApp();
  const { t, font } = useI18n();

  const [data, setData] = useState<LeadershipStudentDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [accessDenied, setAccessDenied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    if (!actor || !studentId) return;
    void api
      .getLeadershipStudent(actor, studentId, demoDate)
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
  }, [actor, api, demoDate, studentId, t.common.serverUnreachableBody]);

  if (!actor || accessDenied) {
    return (
      <Screen onBack={() => router.back()}>
        <AccessDeniedState />
      </Screen>
    );
  }

  return (
    <Screen title={data?.student.fullName ?? t.leadership.studentTitle} onBack={() => router.back()}>
      {loading && !data ? <LoadingState /> : null}
      {error && !data ? <ErrorState message={error} /> : null}

      {data ? (
        <>
          <View style={styles.card}>
            <Text style={[styles.meta, { fontFamily: font('regular') }]}>
              {data.branchName} · Class {data.sectionName} · Roll {data.rollNumber}
            </Text>
            <Text style={[styles.meta, { fontFamily: font('regular') }]}>
              {t.leadership.admissionLabel}: {data.student.admissionId}
            </Text>
            <StatusPill status={data.attendance.status} size="large" />
          </View>

          <View style={styles.group}>
            <Text style={[styles.heading, { fontFamily: font('semibold') }]}>
              {t.leadership.revisionsHeading}
            </Text>
            {data.revisions.length === 0 ? (
              <Text style={[styles.meta, { fontFamily: font('regular') }]}>
                {t.leadership.noRevisions}
              </Text>
            ) : (
              data.revisions.map((rev) => (
                <View key={rev.id} style={styles.revCard}>
                  <Text style={[styles.revTitle, { fontFamily: font('semibold') }]}>
                    {t.status[rev.previousStatus]} → {t.status[rev.newStatus]}
                  </Text>
                  <Text style={[styles.meta, { fontFamily: font('regular') }]}>{rev.reason}</Text>
                </View>
              ))
            )}
          </View>
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: LAYOUT.screenPadding,
    borderRadius: LAYOUT.cardRadius,
    borderWidth: 1,
    borderColor: COLORS.line,
    backgroundColor: COLORS.white,
    gap: LAYOUT.insideGap,
  },
  meta: {
    fontSize: FONT_SIZES.body,
    color: COLORS.muted,
  },
  group: {
    gap: LAYOUT.insideGap,
  },
  heading: {
    fontSize: FONT_SIZES.heading,
    color: COLORS.ink,
  },
  revCard: {
    padding: SPACING.md,
    borderRadius: LAYOUT.cardRadius,
    borderWidth: 1,
    borderColor: COLORS.line,
    gap: SPACING.tiny,
  },
  revTitle: {
    fontSize: FONT_SIZES.body,
    color: COLORS.ink,
  },
});
