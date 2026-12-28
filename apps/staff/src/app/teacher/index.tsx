import { formatSchoolDate } from '@schoolchapter/domain';
import {
  AccessDeniedState,
  COLORS,
  EmptyState,
  ErrorState,
  FONT_SIZES,
  LAYOUT,
  LoadingState,
  NotSentBanner,
  PendingRegisterSubmission,
  PrimaryButton,
  ProfileSheet,
  QuietButton,
  SPACING,
  Screen,
  StatusPill,
  TeacherSectionItem,
  clearLocalDraft,
  clearPendingSubmission,
  loadLocalDraft,
  loadPendingSubmission,
  useApp,
  useAutoRefresh,
  useI18n,
} from '@schoolchapter/ui';
import { useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

export default function TeacherHomeScreen() {
  const router = useRouter();
  const { api, actor, demoDate, triggerRefresh } = useApp();
  const { language, t, font, interpolate } = useI18n();

  const [sections, setSections] = useState<TeacherSectionItem[]>([]);
  const [draftMap, setDraftMap] = useState<Record<string, boolean>>({});
  const [pendingMap, setPendingMap] = useState<Record<string, PendingRegisterSubmission>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);

  const loadData = useCallback(async () => {
    if (!actor) return;
    setError(null);
    try {
      const res = await api.getTeacherSections(actor, demoDate);
      setSections(res.sections);

      const drafts: Record<string, boolean> = {};
      const pending: Record<string, PendingRegisterSubmission> = {};
      for (const sec of res.sections) {
        const d = await loadLocalDraft(sec.sectionId, demoDate);
        if (d) drafts[sec.sectionId] = true;
        const p = await loadPendingSubmission(sec.sectionId, demoDate);
        if (p) pending[sec.sectionId] = p;
      }
      setDraftMap(drafts);
      setPendingMap(pending);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.common.serverUnreachableBody);
    } finally {
      setLoading(false);
    }
  }, [actor, api, demoDate, t.common.serverUnreachableBody]);

  useAutoRefresh(loadData, Boolean(actor), 5000);

  if (!actor || actor.activeRole !== 'teacher') {
    return (
      <Screen onBack={() => router.replace('/')}>
        <AccessDeniedState />
      </Screen>
    );
  }

  const handleRetryPending = async (sub: PendingRegisterSubmission) => {
    try {
      await api.submitRegister(actor, sub.sectionId, {
        date: sub.date,
        statusesByStudentId: sub.statusesByStudentId,
        idempotencyKey: sub.idempotencyKey,
      });
      await clearPendingSubmission(sub.sectionId, sub.date);
      await clearLocalDraft(sub.sectionId, sub.date);
      triggerRefresh();
    } catch {
      setError(t.common.notSentYetBody);
    }
  };

  const primarySection = sections[0];
  const primaryPending = primarySection ? pendingMap[primarySection.sectionId] : undefined;

  return (
    <Screen
      title={t.teacher.todayTitle}
      subtitle={formatSchoolDate(demoDate, language)}
      onOpenProfile={() => setProfileOpen(true)}
      refreshing={loading}
      onRefresh={() => void loadData()}
      offlineBanner={
        primaryPending ? (
          <NotSentBanner onRetry={() => void handleRetryPending(primaryPending)} />
        ) : undefined
      }
      footer={
        primarySection ? (
          <View style={styles.footerWrap}>
            {primarySection.registerStatus === 'submitted' ? (
              <PrimaryButton
                label={t.teacher.fixMistake}
                icon="create-outline"
                onPress={() =>
                  router.push(`/teacher/register/${primarySection.sectionId}/fix`)
                }
              />
            ) : (
              <PrimaryButton
                label={
                  primarySection.registerStatus === 'incomplete'
                    ? t.teacher.continueAttendance
                    : t.teacher.takeAttendance
                }
                icon="clipboard-outline"
                onPress={() => router.push(`/teacher/register/${primarySection.sectionId}`)}
              />
            )}
          </View>
        ) : undefined
      }
    >
      {loading && sections.length === 0 ? <LoadingState /> : null}
      {error && sections.length === 0 ? (
        <ErrorState message={error} onRetry={() => void loadData()} />
      ) : null}
      {!loading && !error && sections.length === 0 ? (
        <EmptyState message={t.teacher.notMarkedYet} />
      ) : null}

      {sections.map((sec, idx) => {
        const hasDraft = draftMap[sec.sectionId];
        const pendingSub = pendingMap[sec.sectionId];
        const markedCount = sec.counts.enrolled - sec.counts.unmarked;

        return (
          <View key={sec.sectionId} style={styles.classCard}>
            <View style={styles.cardHeader}>
              <Text style={[styles.sectionTitle, { fontFamily: font('bold') }]}>
                {interpolate(t.teacher.registerTitle, { section: sec.sectionName })}
              </Text>
              {!sec.isSingleBranch ? (
                <Text style={[styles.branchText, { fontFamily: font('medium') }]}>
                  {sec.branchName}
                </Text>
              ) : null}
              <Text style={[styles.mutedText, { fontFamily: font('regular') }]}>
                {interpolate(t.teacher.enrolledCount, { count: sec.counts.enrolled })}
              </Text>
            </View>

            <View style={styles.statusBlock}>
              {pendingSub ? (
                <Text style={[styles.pendingText, { fontFamily: font('semibold') }]}>
                  {t.common.notSentYet}
                </Text>
              ) : sec.registerStatus === 'not_submitted' ? (
                <>
                  <StatusPill status="unmarked" size="large" />
                  <Text style={[styles.bodyText, { fontFamily: font('medium') }]}>
                    {hasDraft ? t.teacher.draftSaved : t.teacher.notMarkedYet}
                  </Text>
                </>
              ) : sec.registerStatus === 'incomplete' ? (
                <>
                  <StatusPill status="late" size="large" />
                  <Text style={[styles.bodyText, { fontFamily: font('medium') }]}>
                    {interpolate(t.teacher.incompleteStatus, {
                      marked: markedCount,
                      total: sec.counts.enrolled,
                    })}
                  </Text>
                </>
              ) : (
                <>
                  <StatusPill
                    status={sec.counts.absent > 0 ? 'absent' : 'present'}
                    size="large"
                  />
                  <Text style={[styles.bodyText, { fontFamily: font('medium') }]}>
                    {sec.counts.absent === 0
                      ? t.teacher.sentZeroAbsent
                      : interpolate(t.teacher.sentStatus, { absent: sec.counts.absent })}
                  </Text>
                </>
              )}
            </View>

            {idx > 0 ? (
              <QuietButton
                label={
                  sec.registerStatus === 'submitted'
                    ? t.teacher.fixMistake
                    : t.teacher.takeAttendance
                }
                tone="accent"
                onPress={() =>
                  router.push(
                    sec.registerStatus === 'submitted'
                      ? `/teacher/register/${sec.sectionId}/fix`
                      : `/teacher/register/${sec.sectionId}`,
                  )
                }
              />
            ) : null}
          </View>
        );
      })}

      <ProfileSheet
        visible={profileOpen}
        onClose={() => setProfileOpen(false)}
        onSignedOut={() => router.replace('/')}
        onOpenPreview={__DEV__ ? () => router.push('/preview') : undefined}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  footerWrap: {
    gap: SPACING.xs,
  },
  classCard: {
    padding: LAYOUT.screenPadding,
    borderRadius: LAYOUT.cardRadius,
    borderWidth: 1,
    borderColor: COLORS.line,
    backgroundColor: COLORS.white,
    gap: LAYOUT.insideGap,
  },
  cardHeader: {
    gap: SPACING.tiny,
  },
  sectionTitle: {
    fontSize: FONT_SIZES.title,
    color: COLORS.ink,
  },
  branchText: {
    fontSize: FONT_SIZES.body,
    color: COLORS.orangeAction,
  },
  mutedText: {
    fontSize: FONT_SIZES.body,
    color: COLORS.muted,
  },
  statusBlock: {
    paddingTop: SPACING.sm,
    borderTopWidth: 1,
    borderTopColor: COLORS.line,
    gap: SPACING.xs,
  },
  bodyText: {
    fontSize: FONT_SIZES.body,
    color: COLORS.ink,
  },
  pendingText: {
    fontSize: FONT_SIZES.body,
    color: COLORS.status.late.text,
  },
});
