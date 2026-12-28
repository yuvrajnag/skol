import { Ionicons } from '@expo/vector-icons';
import {
  AttendanceCounts,
  BranchAttendanceSummary,
  OrganisationAttendanceSummary,
  formatAttendanceRate,
  formatSchoolDate,
} from '@schoolchapter/domain';
import {
  AccessDeniedState,
  COLORS,
  ErrorState,
  FONT_SIZES,
  LAYOUT,
  LoadingState,
  ProfileSheet,
  SPACING,
  Screen,
  useApp,
  useAutoRefresh,
  useI18n,
} from '@schoolchapter/ui';
import { useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

export default function LeadershipHomeScreen() {
  const router = useRouter();
  const { api, actor, demoDate } = useApp();
  const { language, t, font, interpolate } = useI18n();

  const [orgSummary, setOrgSummary] = useState<OrganisationAttendanceSummary | null>(null);
  const [branchSummary, setBranchSummary] = useState<BranchAttendanceSummary | null>(null);
  const [isSingleBranch, setIsSingleBranch] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);

  const loadData = useCallback(async () => {
    if (!actor) return;
    try {
      if (actor.activeRole === 'owner') {
        const res = await api.getLeadershipOverview(actor, demoDate);
        setOrgSummary(res.summary);
        setIsSingleBranch(res.isSingleBranch);
        setBranchSummary(null);
      } else if (actor.activeRole === 'principal' && actor.activeBranchId) {
        const res = await api.getLeadershipBranch(actor, actor.activeBranchId, demoDate);
        setBranchSummary(res.summary);
        setIsSingleBranch(res.isSingleBranch);
        setOrgSummary(null);
      }
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.common.serverUnreachableBody);
    } finally {
      setLoading(false);
    }
  }, [actor, api, demoDate, t.common.serverUnreachableBody]);

  useAutoRefresh(loadData, Boolean(actor), 5000);

  if (!actor || (actor.activeRole !== 'owner' && actor.activeRole !== 'principal')) {
    return (
      <Screen onBack={() => router.replace('/')}>
        <AccessDeniedState />
      </Screen>
    );
  }

  const activeCounts: AttendanceCounts | null =
    orgSummary?.counts ?? branchSummary?.counts ?? null;
  const registersSubmitted =
    orgSummary?.registersSubmitted ?? branchSummary?.registersSubmitted ?? 0;
  const sectionsTotal = orgSummary?.sectionsTotal ?? branchSummary?.sectionsTotal ?? 0;

  const title = orgSummary
    ? orgSummary.organisationName
    : branchSummary
      ? branchSummary.branchName
      : t.leadership.overviewTitle;

  const singleBranchSections =
    orgSummary && isSingleBranch ? orgSummary.branches[0]?.sections ?? [] : [];

  return (
    <Screen
      title={title}
      subtitle={formatSchoolDate(demoDate, language)}
      onOpenProfile={() => setProfileOpen(true)}
      refreshing={loading}
      onRefresh={() => void loadData()}
    >
      {loading && !activeCounts ? <LoadingState /> : null}
      {error && !activeCounts ? (
        <ErrorState message={error} onRetry={() => void loadData()} />
      ) : null}

      {activeCounts ? (
        <>
          {/* One big figure + rate */}
          <View style={styles.heroBlock}>
            <Text style={[styles.heroNumber, { fontFamily: font('bold') }]}>
              {interpolate(t.leadership.hereBig, {
                here: activeCounts.attending,
                total: activeCounts.enrolled,
              })}
            </Text>
            <Text style={[styles.rateLine, { fontFamily: font('semibold') }]}>
              {activeCounts.markedForRate === 0
                ? `${formatAttendanceRate(null)} · ${t.leadership.noRegistersYet}`
                : interpolate(t.leadership.rateOfMarked, {
                    rate: formatAttendanceRate(activeCounts.ratePercent),
                    marked: activeCounts.markedForRate,
                  })}
            </Text>
            <Text style={[styles.subLine, { fontFamily: font('regular') }]}>
              {interpolate(t.leadership.registersSent, {
                sent: registersSubmitted,
                total: sectionsTotal,
              })}
            </Text>
          </View>

          {/* Breakdown: not marked, absent, late, leave */}
          <View style={styles.metricsGrid}>
            <MetricCell label={t.status.unmarked} value={activeCounts.unmarked} font={font} />
            <MetricCell
              label={t.status.absent}
              value={activeCounts.absent}
              tint={COLORS.status.absent.text}
              font={font}
            />
            <MetricCell
              label={t.status.late}
              value={activeCounts.late}
              tint={COLORS.status.late.text}
              font={font}
            />
            <MetricCell
              label={t.status.approved_leave}
              value={activeCounts.approvedLeave}
              tint={COLORS.status.leave.text}
              font={font}
            />
          </View>

          {/* Multi-branch Owner sees Branches; single-branch or Principal sees Sections */}
          {orgSummary && !isSingleBranch ? (
            <View style={styles.group}>
              <Text style={[styles.groupHeading, { fontFamily: font('semibold') }]}>
                {t.leadership.branchesHeading}
              </Text>
              {orgSummary.branches.map((branch) => (
                <Pressable
                  key={branch.branchId}
                  accessibilityRole="button"
                  onPress={() => router.push(`/leadership/branch/${branch.branchId}`)}
                  style={({ pressed }) => [styles.drillRow, pressed && styles.rowPressed]}
                >
                  <View style={styles.drillText}>
                    <Text style={[styles.rowTitle, { fontFamily: font('semibold') }]}>
                      {branch.branchName}
                    </Text>
                    <Text style={[styles.rowSub, { fontFamily: font('regular') }]}>
                      {interpolate(t.leadership.hereBig, {
                        here: branch.counts.attending,
                        total: branch.counts.enrolled,
                      })}{' '}
                      · {formatAttendanceRate(branch.counts.ratePercent)}
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={20} color={COLORS.orange} />
                </Pressable>
              ))}
            </View>
          ) : (
            <View style={styles.group}>
              <Text style={[styles.groupHeading, { fontFamily: font('semibold') }]}>
                {t.leadership.sectionsHeading}
              </Text>
              {(branchSummary?.sections ?? singleBranchSections).map((sec) => (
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
          )}
        </>
      ) : null}

      <ProfileSheet
        visible={profileOpen}
        onClose={() => setProfileOpen(false)}
        onSignedOut={() => router.replace('/')}
        onOpenPreview={__DEV__ ? () => router.push('/preview') : undefined}
      />
    </Screen>
  );
}

function MetricCell({
  label,
  value,
  tint,
  font,
}: {
  label: string;
  value: number;
  tint?: string;
  font: (w?: 'regular' | 'medium' | 'semibold' | 'bold') => string;
}) {
  return (
    <View style={styles.metricCell}>
      <Text style={[styles.metricValue, { fontFamily: font('bold'), color: tint ?? COLORS.ink }]}>
        {value}
      </Text>
      <Text style={[styles.metricLabel, { fontFamily: font('medium') }]}>{label}</Text>
    </View>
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
  subLine: {
    fontSize: FONT_SIZES.label,
    color: COLORS.muted,
  },
  metricsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: LAYOUT.insideGap,
  },
  metricCell: {
    minWidth: '45%',
    flex: 1,
    padding: SPACING.md,
    borderRadius: LAYOUT.cardRadius,
    borderWidth: 1,
    borderColor: COLORS.line,
    backgroundColor: COLORS.white,
    gap: SPACING.tiny,
  },
  metricValue: {
    fontSize: FONT_SIZES.title,
  },
  metricLabel: {
    fontSize: FONT_SIZES.label,
    color: COLORS.muted,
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
