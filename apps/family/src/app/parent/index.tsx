import { Ionicons } from '@expo/vector-icons';
import { AcknowledgementAction, formatSchoolDate } from '@schoolchapter/domain';
import {
  AccessDeniedState,
  COLORS,
  EmptyState,
  ErrorState,
  FONT_SIZES,
  GuardianChildDayItem,
  LAYOUT,
  LoadingState,
  PrimaryButton,
  ProfileSheet,
  QuietButton,
  SPACING,
  Screen,
  SecondaryButton,
  SentTick,
  StatusPill,
  getStatusColors,
  useApp,
  useAutoRefresh,
  useI18n,
} from '@schoolchapter/ui';
import { useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

function firstNameOf(fullName: string): string {
  return fullName.split(' ')[0] ?? fullName;
}

export default function ParentHomeScreen() {
  const router = useRouter();
  const { api, actor, demoDate, triggerRefresh } = useApp();
  const { language, t, font, interpolate } = useI18n();

  const [children, setChildren] = useState<GuardianChildDayItem[]>([]);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [sendingAction, setSendingAction] = useState<AcknowledgementAction | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);

  const loadDay = useCallback(async () => {
    if (!actor) return;
    try {
      const res = await api.getGuardianDay(actor, demoDate);
      setChildren(res.children);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.common.serverUnreachableBody);
    } finally {
      setLoading(false);
    }
  }, [actor, api, demoDate, t.common.serverUnreachableBody]);

  useAutoRefresh(loadDay, Boolean(actor), 5000);

  if (!actor || actor.activeRole !== 'guardian') {
    return (
      <Screen onBack={() => router.replace('/')}>
        <AccessDeniedState />
      </Screen>
    );
  }

  const activeChild = children[selectedIndex] ?? children[0];
  const childFirstName = activeChild
    ? firstNameOf(activeChild.student.preferredName ?? activeChild.student.fullName)
    : '';

  const latestNotice = activeChild?.notices[activeChild.notices.length - 1];
  const actionableAbsenceNotice =
    activeChild?.attendance.status === 'absent' && latestNotice?.type === 'absence'
      ? latestNotice
      : undefined;

  const existingAckForLatest = actionableAbsenceNotice
    ? activeChild?.acknowledgements.find((a) => a.noticeId === actionableAbsenceNotice.id)
    : undefined;

  const handleRespond = async (action: AcknowledgementAction) => {
    if (!actionableAbsenceNotice || sendingAction) return;
    setSendingAction(action);
    setError(null);
    try {
      await api.respondToNotice(actor, actionableAbsenceNotice.id, {
        action,
        idempotencyKey: `resp_${actionableAbsenceNotice.id}_${action}_${Date.now()}`,
      });
      if (action === 'acknowledged') {
        setFeedback(t.family.responseSavedAck);
      } else if (action === 'callback_requested') {
        setFeedback(t.family.responseSavedCall);
      } else {
        setFeedback(t.family.responseSavedWrong);
      }
      triggerRefresh();
      await loadDay();
    } catch (err) {
      setError(err instanceof Error ? err.message : t.common.serverUnreachableBody);
    } finally {
      setSendingAction(null);
    }
  };

  const renderStatusHeadline = (child: GuardianChildDayItem) => {
    const name = firstNameOf(child.student.preferredName ?? child.student.fullName);
    switch (child.attendance.status) {
      case 'present':
        return interpolate(t.family.statusPresent, { name });
      case 'late':
        return interpolate(t.family.statusLate, { name });
      case 'absent':
        return interpolate(t.family.statusAbsent, { name });
      case 'approved_leave':
        return interpolate(t.family.statusLeave, { name });
      default:
        return t.family.statusNotMarked;
    }
  };

  const headerSubtitle = activeChild
    ? `${activeChild.isSingleBranch ? '' : `${activeChild.branchName} · `}Class ${activeChild.sectionName} · ${formatSchoolDate(demoDate, language)}`
    : formatSchoolDate(demoDate, language);

  return (
    <Screen
      title={activeChild ? activeChild.student.fullName : ''}
      subtitle={headerSubtitle}
      onOpenProfile={() => setProfileOpen(true)}
      refreshing={loading}
      onRefresh={() => void loadDay()}
    >
      {loading && children.length === 0 ? <LoadingState /> : null}
      {error && children.length === 0 ? (
        <ErrorState message={error} onRetry={() => void loadDay()} />
      ) : null}
      {!loading && !error && children.length === 0 ? (
        <EmptyState message={t.family.noLinkedChildren} />
      ) : null}

      {/* Simple switcher ONLY when parent has more than one child */}
      {children.length > 1 ? (
        <View style={styles.switcherRow}>
          {children.map((child, idx) => (
            <View key={child.student.id} style={styles.flex}>
              <SecondaryButton
                label={child.student.fullName}
                selected={idx === selectedIndex}
                onPress={() => {
                  setSelectedIndex(idx);
                  setFeedback(null);
                }}
              />
            </View>
          ))}
        </View>
      ) : null}

      {activeChild ? (
        <>
          {/* One large status */}
          <View
            style={[
              styles.statusCard,
              { backgroundColor: getStatusColors(activeChild.attendance.status).bg },
            ]}
          >
            <StatusPill status={activeChild.attendance.status} size="large" />
            <Text style={[styles.statusHeadline, { fontFamily: font('bold') }]}>
              {renderStatusHeadline(activeChild)}
            </Text>
          </View>

          {/* Actions when absent and a notice has arrived */}
          {actionableAbsenceNotice ? (
            <View style={styles.actionsGroup}>
              {feedback || existingAckForLatest ? (
                <View style={styles.confirmationBox}>
                  <SentTick />
                  <Text style={[styles.confirmText, { fontFamily: font('medium') }]}>
                    {feedback ??
                      (existingAckForLatest?.action === 'callback_requested'
                        ? t.family.responseSavedCall
                        : existingAckForLatest?.action === 'error_reported'
                          ? t.family.responseSavedWrong
                          : t.family.responseSavedAck)}
                  </Text>
                </View>
              ) : null}

              <PrimaryButton
                label={t.family.okIKnow}
                icon="checkmark-circle-outline"
                loading={sendingAction === 'acknowledged'}
                onPress={() => void handleRespond('acknowledged')}
              />

              <SecondaryButton
                label={t.family.callMe}
                icon="call-outline"
                tone="soft"
                disabled={Boolean(sendingAction)}
                onPress={() => void handleRespond('callback_requested')}
              />

              <QuietButton
                label={t.family.thisIsWrong}
                onPress={() => void handleRespond('error_reported')}
              />
            </View>
          ) : null}

          {/* Real school messages only — original and correction preserved */}
          <View style={styles.messagesGroup}>
            <Text style={[styles.sectionHeading, { fontFamily: font('semibold') }]}>
              {t.family.messagesHeading}
            </Text>

            {activeChild.notices.length === 0 ? (
              <Text style={[styles.mutedBody, { fontFamily: font('regular') }]}>
                {t.family.noMessages}
              </Text>
            ) : (
              <View style={styles.timeline}>
                {activeChild.notices.map((notice) => {
                  const isCorrection = notice.type === 'absence_correction';
                  const body = isCorrection
                    ? interpolate(t.family.correctionNoticeText, {
                        school: notice.schoolName,
                        name: childFirstName,
                        status: notice.correctedToStatus
                          ? t.status[notice.correctedToStatus]
                          : '',
                      })
                    : interpolate(t.family.absenceNoticeText, {
                        school: notice.schoolName,
                        name: childFirstName,
                        date: formatSchoolDate(notice.date, language),
                      });

                  return (
                    <View key={notice.id} style={styles.messageRow}>
                      <View
                        style={[
                          styles.timelineDot,
                          {
                            backgroundColor: isCorrection
                              ? COLORS.status.present.bg
                              : COLORS.status.absent.bg,
                          },
                        ]}
                      >
                        <Ionicons
                          name={isCorrection ? 'checkmark-circle' : 'alert-circle'}
                          size={18}
                          color={
                            isCorrection
                              ? COLORS.status.present.text
                              : COLORS.status.absent.text
                          }
                        />
                      </View>
                      <View style={styles.messageCard}>
                        <Text style={[styles.messageText, { fontFamily: font('regular') }]}>
                          {body}
                        </Text>
                      </View>
                    </View>
                  );
                })}
              </View>
            )}
          </View>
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

const styles = StyleSheet.create({
  switcherRow: {
    flexDirection: 'row',
    gap: LAYOUT.insideGap,
  },
  flex: {
    flex: 1,
  },
  statusCard: {
    padding: LAYOUT.screenPadding,
    borderRadius: LAYOUT.cardRadius,
    gap: LAYOUT.insideGap,
  },
  statusHeadline: {
    fontSize: FONT_SIZES.title,
    lineHeight: 34,
    color: COLORS.ink,
  },
  actionsGroup: {
    gap: LAYOUT.insideGap,
  },
  confirmationBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: LAYOUT.insideGap,
    padding: SPACING.md,
    borderRadius: LAYOUT.cardRadius,
    borderWidth: 1,
    borderColor: COLORS.line,
    backgroundColor: COLORS.white,
  },
  confirmText: {
    flex: 1,
    fontSize: FONT_SIZES.body,
    lineHeight: 24,
    color: COLORS.ink,
  },
  messagesGroup: {
    gap: LAYOUT.insideGap,
  },
  sectionHeading: {
    fontSize: FONT_SIZES.heading,
    color: COLORS.ink,
  },
  mutedBody: {
    fontSize: FONT_SIZES.body,
    color: COLORS.muted,
  },
  timeline: {
    gap: LAYOUT.insideGap,
  },
  messageRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.sm,
  },
  timelineDot: {
    width: 34,
    height: 34,
    borderRadius: 34,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  messageCard: {
    flex: 1,
    padding: SPACING.md,
    borderRadius: LAYOUT.cardRadius,
    borderWidth: 1,
    borderColor: COLORS.line,
    backgroundColor: COLORS.white,
  },
  messageText: {
    fontSize: FONT_SIZES.body,
    lineHeight: 24,
    color: COLORS.ink,
  },
});
