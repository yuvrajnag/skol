import { Ionicons } from '@expo/vector-icons';
import {
  BranchAttendanceSummary,
  formatAttendanceRate,
} from '@schoolchapter/domain';
import {
  AccessDeniedState,
  ApiRequestError,
  COLORS,
  ErrorState,
  FONT_SIZES,
  LAYOUT,
  LoadingState,
  SPACING,
  Screen,
  useApp,
  useI18n,
} from '@schoolchapter/ui';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

export default function LeadershipBranchScreen() {
  const router = useRouter();
  const { branchId } = useLocalSearchParams<{ branchId: string }>();
  const { api, actor, demoDate } = useApp();
  const { t, font, interpolate } = useI18n();

  const [summary, setSummary] = useState<BranchAttendanceSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [accessDenied, setAccessDenied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    if (!actor || !branchId) return;
    void api
      .getLeadershipBranch(actor, branchId, demoDate)
      .then((res) => {
        if (!active) return;
        setSummary(res.summary);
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
  }, [actor, api, branchId, demoDate, t.common.serverUnreachableBody]);

  if (!actor || accessDenied) {
    return (
      <Screen onBack={() => router.back()}>
        <AccessDeniedState />
      </Screen>
    );
  }

  return (
    <Screen title={summary?.branchName ?? ''} onBack={() => router.back()}>
      {loading && !summary ? <LoadingState /> : null}
      {error && !summary ? <ErrorState message={error} /> : null}

      {summary ? (
        <>
          <View style={styles.heroBlock}>
            <Text style={[styles.heroNumber, { fontFamily: font('bold') }]}>
              {interpolate(t.leadership.hereBig, {
                here: summary.counts.attending,
                total: summary.counts.enrolled,
              })}
            </Text>
            <Text style={[styles.rateLine, { fontFamily: font('semibold') }]}>
              {summary.counts.markedForRate === 0
                ? formatAttendanceRate(null)
                : interpolate(t.leadership.rateOfMarked, {
                    rate: formatAttendanceRate(summary.counts.ratePercent),
                    marked: summary.counts.markedForRate,
                  })}
            </Text>
          </View>

          <View style={styles.group}>
            <Text style={[styles.groupHeading, { fontFamily: font('semibold') }]}>
              {t.leadership.sectionsHeading}
            </Text>
            {summary.sections.map((sec) => (
              <Pressable
                key={sec.sectionId}
                accessibilityRole="button"
                onPress={() => router.push(`/leadership/section/${sec.sectionId}`)}
                style={({ pressed }) => [styles.drillRow, pressed && styles.rowPressed]}
              >
                <View style={styles.drillText}>
                  <Text style={[styles.rowTitle, { fontFamily: font('semibold') }]}>
                    {interpolate(t.leadership.sectionTitle, { section: sec.sectionName })}
                  </Text>
                  <Text style={[styles.rowSub, { fontFamily: font('regular') }]}>
                    {sec.registerStatus === 'not_submitted'
                      ? t.teacher.notMarkedYet
                      : `${interpolate(t.leadership.hereBig, {
                          here: sec.counts.attending,
                          total: sec.counts.enrolled,
                        })} · ${formatAttendanceRate(sec.counts.ratePercent)}`}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={20} color={COLORS.orange} />
              </Pressable>
            ))}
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
  drillRow: {
    minHeight: 68,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    borderRadius: LAYOUT.cardRadius,
    borderWidth: 1,
    borderColor: COLORS.line,
    backgroundColor: COLORS.white,
  },
  rowPressed: {
    backgroundColor: COLORS.orangeSoft,
    borderColor: COLORS.orange,
  },
  drillText: {
    flex: 1,
    gap: SPACING.tiny,
  },
  rowTitle: {
    fontSize: FONT_SIZES.heading,
    color: COLORS.ink,
  },
  rowSub: {
    fontSize: FONT_SIZES.body,
    color: COLORS.muted,
  },
});
