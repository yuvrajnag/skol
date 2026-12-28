import { Ionicons } from '@expo/vector-icons';
import { AcknowledgementAction, formatINR, formatSchoolDate } from '@schoolchapter/domain';
import {
  AccessDeniedState,
  BottomSheet,
  BottomTabBar,
  COLORS,
  EmptyState,
  ErrorState,
  FONT_SIZES,
  FamilyStudentHubResponse,
  FormField,
  GuardianChildDayItem,
  LAYOUT,
  LoadingState,
  PrimaryButton,
  ProfileSheet,
  QuietButton,
  SPACING,
  Screen,
  SecondaryButton,
  SectionHeader,
  SentTick,
  StatTile,
  StatusPill,
  SurfaceCard,
  TabItem,
  TagChip,
  createModulesApi,
  getStatusColors,
  useApp,
  useAutoRefresh,
  useI18n,
} from '@schoolchapter/ui';
import { useRouter } from 'expo-router';
import React, { useCallback, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

function firstNameOf(fullName: string): string {
  return fullName.split(' ')[0] ?? fullName;
}

type ParentTab = 'today' | 'diary' | 'fees' | 'results' | 'inbox';

export default function ParentHomeScreen() {
  const router = useRouter();
  const { api, actor, demoDate, triggerRefresh } = useApp();
  const { language, t, font, interpolate } = useI18n();
  const modApi = useMemo(() => createModulesApi(api), [api]);

  const [tab, setTab] = useState<ParentTab>('today');
  const [children, setChildren] = useState<GuardianChildDayItem[]>([]);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [hub, setHub] = useState<FamilyStudentHubResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [sendingAction, setSendingAction] = useState<AcknowledgementAction | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);

  // Already-paid sheet
  const [paidSheetFeeId, setPaidSheetFeeId] = useState<string | null>(null);
  const [paidRef, setPaidRef] = useState('');
  const [submittingSheet, setSubmittingSheet] = useState(false);

  // Leave request sheet
  const [leaveSheetOpen, setLeaveSheetOpen] = useState(false);
  const [leaveReason, setLeaveReason] = useState('');

  const loadDay = useCallback(async () => {
    if (!actor) return;
    try {
      const res = await api.getGuardianDay(actor, demoDate);
      setChildren(res.children);
      const chosen = res.children[selectedIndex] ?? res.children[0];
      if (chosen) {
        try {
          const hubRes = await modApi.getFamilyStudentHub(actor, chosen.student.id, demoDate);
          setHub(hubRes);
        } catch {
          // Keep attendance day usable even if hub call is mocked/unavailable.
        }
      }
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.common.serverUnreachableBody);
    } finally {
      setLoading(false);
    }
  }, [actor, api, demoDate, modApi, selectedIndex, t.common.serverUnreachableBody]);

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
      if (action === 'acknowledged') setFeedback(t.family.responseSavedAck);
      else if (action === 'callback_requested') setFeedback(t.family.responseSavedCall);
      else setFeedback(t.family.responseSavedWrong);
      triggerRefresh();
      await loadDay();
    } catch (err) {
      setError(err instanceof Error ? err.message : t.common.serverUnreachableBody);
    } finally {
      setSendingAction(null);
    }
  };

  const handleAlreadyPaid = async () => {
    if (!paidSheetFeeId || paidRef.trim().length < 2 || submittingSheet) return;
    setSubmittingSheet(true);
    try {
      await modApi.reportAlreadyPaid(actor, {
        feeLedgerItemId: paidSheetFeeId,
        reference: paidRef.trim(),
      });
      setPaidSheetFeeId(null);
      setPaidRef('');
      setFeedback('Reference sent to the school office for verification.');
      await loadDay();
    } finally {
      setSubmittingSheet(false);
    }
  };

  const handleSubmitLeave = async () => {
    if (!activeChild || leaveReason.trim().length < 3 || submittingSheet) return;
    setSubmittingSheet(true);
    try {
      await modApi.submitStudentLeave(actor, {
        studentId: activeChild.student.id,
        fromDate: '2027-07-13',
        toDate: '2027-07-13',
        reason: leaveReason.trim(),
      });
      setLeaveSheetOpen(false);
      setLeaveReason('');
      setFeedback('Leave request sent to the school office.');
      await loadDay();
    } finally {
      setSubmittingSheet(false);
    }
  };

  const handleRsvp = async (announcementId: string) => {
    await modApi.toggleAnnouncementRsvp(actor, announcementId);
    await loadDay();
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

  const totalDue = hub?.feeItems.reduce((sum, f) => sum + f.balance, 0) ?? 0;
  const homeworkCount = hub?.lessons.filter((l) => Boolean(l.homeworkTitle)).length ?? 0;

  const tabs: TabItem[] = [
    { key: 'today', label: t.tabs.today, icon: 'today-outline', activeIcon: 'today' },
    { key: 'diary', label: t.tabs.diary, icon: 'book-outline', activeIcon: 'book' },
    { key: 'fees', label: t.tabs.fees, icon: 'wallet-outline', activeIcon: 'wallet' },
    { key: 'results', label: t.tabs.results, icon: 'ribbon-outline', activeIcon: 'ribbon' },
    {
      key: 'inbox',
      label: t.tabs.inbox,
      icon: 'mail-outline',
      activeIcon: 'mail',
      badgeCount: activeChild?.notices.length ?? 0,
    },
  ];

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
      bottomTabs={
        <BottomTabBar
          tabs={tabs}
          activeKey={tab}
          onSelect={(k) => setTab(k as ParentTab)}
        />
      }
    >
      {loading && children.length === 0 ? <LoadingState /> : null}
      {error && children.length === 0 ? (
        <ErrorState message={error} onRetry={() => void loadDay()} />
      ) : null}
      {!loading && !error && children.length === 0 ? (
        <EmptyState message={t.family.noLinkedChildren} />
      ) : null}

      {children.length > 1 ? (
        <View style={styles.rowGap}>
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

      {/* TAB 1: TODAY */}
      {activeChild && tab === 'today' ? (
        <>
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

          {actionableAbsenceNotice ? (
            <View style={styles.group}>
              {feedback || existingAckForLatest ? (
                <View style={styles.confirmationBox}>
                  <SentTick />
                  <Text style={[styles.body, { fontFamily: font('medium'), flex: 1 }]}>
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

          {/* Quick Day Overview Cards */}
          {hub ? (
            <>
              <View style={styles.statGrid}>
                <Pressable style={styles.flex} onPress={() => setTab('diary')}>
                  <StatTile
                    label="Homework due"
                    value={String(homeworkCount)}
                    hint={`${hub.packMyBag.length} items for bag`}
                    tone="accent"
                  />
                </Pressable>
                <Pressable style={styles.flex} onPress={() => setTab('fees')}>
                  <StatTile
                    label="Fee balance"
                    value={formatINR(totalDue)}
                    hint={totalDue > 0 ? 'Due 15 Jul' : 'All settled'}
                    tone={totalDue > 0 ? 'warn' : 'good'}
                  />
                </Pressable>
              </View>

              <View style={styles.rowGap}>
                <View style={styles.flex}>
                  <SecondaryButton
                    label="Calendar & Events"
                    icon="calendar-outline"
                    onPress={() =>
                      router.push(
                        `/hub?studentId=${activeChild.student.id}&initialTab=calendar`,
                      )
                    }
                  />
                </View>
                <View style={styles.flex}>
                  <SecondaryButton
                    label="Syllabus & Notes"
                    icon="library-outline"
                    onPress={() =>
                      router.push(
                        `/hub?studentId=${activeChild.student.id}&initialTab=syllabus`,
                      )
                    }
                  />
                </View>
              </View>

              <SecondaryButton
                label="Remarks & Photo Albums"
                icon="images-outline"
                onPress={() =>
                  router.push(`/hub?studentId=${activeChild.student.id}&initialTab=albums`)
                }
              />
            </>
          ) : null}

          {/* Today's Timetable snapshot */}
          {hub && hub.timetable.length > 0 ? (
            <View style={styles.group}>
              <SectionHeader title="Today’s classes" icon="time-outline" />
              <SurfaceCard>
                {hub.timetable
                  .filter((p) => !p.isBreak)
                  .slice(0, 4)
                  .map((period, i, arr) => (
                    <View
                      key={period.id}
                      style={[styles.ttRow, i < arr.length - 1 && styles.rowBorder]}
                    >
                      <Text style={[styles.ttTime, { fontFamily: font('semibold') }]}>
                        {period.startTime}
                      </Text>
                      <View style={styles.flex}>
                        <Text style={[styles.body, { fontFamily: font('semibold') }]}>
                          {period.subject}
                        </Text>
                        <Text style={[styles.mutedSmall, { fontFamily: font('regular') }]}>
                          {period.substituteName
                            ? `${period.substituteName} (Substitute)`
                            : period.teacherName}
                          {period.room ? ` · ${period.room}` : ''}
                        </Text>
                      </View>
                    </View>
                  ))}
              </SurfaceCard>
            </View>
          ) : null}

          {/* Real school messages */}
          <View style={styles.group}>
            <SectionHeader title={t.family.messagesHeading} icon="chatbubble-ellipses-outline" />
            {activeChild.notices.length === 0 ? (
              <Text style={[styles.mutedBody, { fontFamily: font('regular') }]}>
                {t.family.noMessages}
              </Text>
            ) : (
              activeChild.notices.map((notice) => {
                const isCorrection = notice.type === 'absence_correction';
                const body = isCorrection
                  ? interpolate(t.family.correctionNoticeText, {
                      school: notice.schoolName,
                      name: childFirstName,
                      status: notice.correctedToStatus ? t.status[notice.correctedToStatus] : '',
                    })
                  : interpolate(t.family.absenceNoticeText, {
                      school: notice.schoolName,
                      name: childFirstName,
                      date: formatSchoolDate(notice.date, language),
                    });

                return (
                  <SurfaceCard key={notice.id}>
                    <TagChip
                      label={isCorrection ? 'Correction' : 'Absence alert'}
                      icon={isCorrection ? 'checkmark-circle' : 'alert-circle'}
                      tone={isCorrection ? 'good' : 'danger'}
                    />
                    <Text style={[styles.body, { fontFamily: font('regular') }]}>{body}</Text>
                  </SurfaceCard>
                );
              })
            )}
          </View>
        </>
      ) : null}

      {/* TAB 2: DIARY, HOMEWORK, CATCH-UP & PACK MY BAG */}
      {activeChild && tab === 'diary' ? (
        <>
          {hub && hub.catchUpLessons.length > 0 ? (
            <SurfaceCard tone="soft">
              <SectionHeader
                title="Catch-Up list"
                subtitle={`${childFirstName} missed ${hub.catchUpLessons.length} lesson(s) today — all notes and homework are grouped below.`}
                icon="sparkles-outline"
              />
            </SurfaceCard>
          ) : null}

          <View style={styles.group}>
            <SectionHeader title="Class diary & homework" icon="book-outline" />
            {!hub || hub.lessons.length === 0 ? (
              <EmptyState message="Waiting for today’s lesson updates from teachers." />
            ) : (
              hub.lessons.map((lesson) => (
                <SurfaceCard key={lesson.id}>
                  <View style={styles.betweenRow}>
                    <TagChip label={lesson.subject} tone="orange" />
                    {lesson.homeworkStatus === 'self_reported_done' ? (
                      <TagChip label="Done (Self-reported)" icon="checkmark" tone="good" />
                    ) : null}
                  </View>
                  <Text style={[styles.heading, { fontFamily: font('semibold') }]}>
                    {lesson.topic}
                  </Text>
                  <Text style={[styles.mutedSmall, { fontFamily: font('medium') }]}>
                    {lesson.chapter} · {lesson.authorName}
                  </Text>
                  <Text style={[styles.body, { fontFamily: font('regular') }]}>
                    {lesson.classwork}
                  </Text>
                  {lesson.homeworkTitle ? (
                    <View style={styles.hwBox}>
                      <Text style={[styles.hwLabel, { fontFamily: font('semibold') }]}>
                        Homework{lesson.homeworkDueDate ? ` · Due ${lesson.homeworkDueDate}` : ''}
                      </Text>
                      <Text style={[styles.body, { fontFamily: font('medium') }]}>
                        {lesson.homeworkTitle}
                      </Text>
                    </View>
                  ) : null}
                </SurfaceCard>
              ))
            )}
          </View>

          <View style={styles.group}>
            <SectionHeader
              title="Pack My Bag (Tomorrow)"
              subtitle="Combined automatically from tomorrow’s classes and homework."
              icon="bag-handle-outline"
            />
            {!hub || hub.packMyBag.length === 0 ? (
              <EmptyState message="No special items requested yet." />
            ) : (
              <SurfaceCard>
                {hub.packMyBag.map((item, idx) => (
                  <View
                    key={item}
                    style={[
                      styles.bagRow,
                      idx < hub.packMyBag.length - 1 && styles.rowBorder,
                    ]}
                  >
                    <Ionicons name="checkmark-circle-outline" size={20} color={COLORS.orange} />
                    <Text style={[styles.body, { fontFamily: font('medium') }]}>{item}</Text>
                  </View>
                ))}
              </SurfaceCard>
            )}
          </View>
        </>
      ) : null}

      {/* TAB 3: FEES & RECEIPTS */}
      {activeChild && tab === 'fees' ? (
        <>
          <SurfaceCard tone={totalDue > 0 ? 'soft' : 'white'}>
            <Text style={[styles.mutedSmall, { fontFamily: font('semibold') }]}>
              Outstanding balance
            </Text>
            <Text style={[styles.heroNumber, { fontFamily: font('bold') }]}>
              {formatINR(totalDue)}
            </Text>
            <TagChip
              label={totalDue > 0 ? 'Due 15 July 2027' : 'All fees settled'}
              icon={totalDue > 0 ? 'calendar-outline' : 'checkmark-circle'}
              tone={totalDue > 0 ? 'warn' : 'good'}
            />
          </SurfaceCard>

          {hub?.feeItems.map((item) => (
            <SurfaceCard key={item.id}>
              <Text style={[styles.heading, { fontFamily: font('semibold') }]}>{item.feeHead}</Text>
              <Text style={[styles.mutedSmall, { fontFamily: font('regular') }]}>
                {item.termLabel} · Due {item.dueDate}
              </Text>
              <FeeLine label="Billed" value={formatINR(item.billedAmount)} font={font} />
              {item.concessionAmount > 0 ? (
                <FeeLine
                  label="Concession"
                  value={`−${formatINR(item.concessionAmount)}`}
                  font={font}
                />
              ) : null}
              <FeeLine label="Paid" value={formatINR(item.paidAmount)} font={font} />
              <FeeLine label="Balance" value={formatINR(item.balance)} bold font={font} />

              {item.disputedReference ? (
                <TagChip
                  label={`Under review · Ref ${item.disputedReference}`}
                  icon="time-outline"
                  tone="warn"
                />
              ) : item.balance > 0 ? (
                <SecondaryButton
                  label="Already paid? Send reference"
                  icon="receipt-outline"
                  tone="soft"
                  onPress={() => setPaidSheetFeeId(item.id)}
                />
              ) : null}
            </SurfaceCard>
          ))}

          <View style={styles.group}>
            <SectionHeader title="Receipts" icon="document-text-outline" />
            {!hub || hub.feeReceipts.length === 0 ? (
              <EmptyState message="No receipts yet." />
            ) : (
              hub.feeReceipts.map((r) => (
                <SurfaceCard key={r.id}>
                  <View style={styles.betweenRow}>
                    <Text style={[styles.body, { fontFamily: font('semibold') }]}>
                      {r.receiptNumber}
                    </Text>
                    <Text style={[styles.heading, { fontFamily: font('bold'), color: COLORS.status.present.text }]}>
                      {formatINR(r.amount)}
                    </Text>
                  </View>
                  <Text style={[styles.mutedSmall, { fontFamily: font('regular') }]}>
                    Mode: {r.mode.toUpperCase()}
                    {r.reference ? ` · ${r.reference}` : ''}
                  </Text>
                </SurfaceCard>
              ))
            )}
          </View>
        </>
      ) : null}

      {/* TAB 4: PUBLISHED RESULTS */}
      {activeChild && tab === 'results' ? (
        <View style={styles.group}>
          <SectionHeader
            title="Report card & published marks"
            subtitle="Only principal-approved results appear here."
            icon="ribbon-outline"
          />
          {!hub || hub.publishedResults.length === 0 ? (
            <EmptyState message="No published results yet." />
          ) : (
            hub.publishedResults.map((mark) => (
              <SurfaceCard key={mark.id}>
                <View style={styles.betweenRow}>
                  <View style={styles.flex}>
                    <Text style={[styles.heading, { fontFamily: font('semibold') }]}>
                      {mark.subject}
                    </Text>
                    <Text style={[styles.mutedSmall, { fontFamily: font('regular') }]}>
                      {mark.examName}
                    </Text>
                  </View>
                  <Text style={[styles.titleNum, { fontFamily: font('bold') }]}>
                    {mark.outcome === 'scored'
                      ? `${mark.marksObtained}/${mark.maxMarks}`
                      : mark.outcome}
                  </Text>
                </View>
                {mark.remark ? (
                  <Text style={[styles.body, { fontFamily: font('regular') }]}>{mark.remark}</Text>
                ) : null}
              </SurfaceCard>
            ))
          )}
        </View>
      ) : null}

      {/* TAB 5: INBOX, EVENTS & STUDENT LEAVE */}
      {activeChild && tab === 'inbox' ? (
        <>
          <SecondaryButton
            label="Apply for student leave"
            icon="calendar-outline"
            tone="soft"
            onPress={() => setLeaveSheetOpen(true)}
          />

          {hub && hub.leaveRequests.length > 0 ? (
            <View style={styles.group}>
              <SectionHeader title="Leave requests" icon="calendar-outline" />
              {hub.leaveRequests.map((lr) => (
                <SurfaceCard key={lr.id}>
                  <View style={styles.betweenRow}>
                    <Text style={[styles.body, { fontFamily: font('semibold') }]}>
                      {lr.fromDate}
                    </Text>
                    <TagChip
                      label={lr.status}
                      tone={
                        lr.status === 'approved'
                          ? 'good'
                          : lr.status === 'declined'
                            ? 'danger'
                            : 'warn'
                      }
                    />
                  </View>
                  <Text style={[styles.body, { fontFamily: font('regular') }]}>{lr.reason}</Text>
                </SurfaceCard>
              ))}
            </View>
          ) : null}

          <View style={styles.group}>
            <SectionHeader title="Circulars & events" icon="megaphone-outline" />
            {!hub || hub.announcements.length === 0 ? (
              <EmptyState message="No school circulars yet." />
            ) : (
              hub.announcements.map((ann) => (
                <SurfaceCard key={ann.id}>
                  <TagChip
                    label={ann.kind === 'event' ? 'School event' : 'Circular'}
                    icon={ann.kind === 'event' ? 'calendar' : 'document-text'}
                    tone={ann.kind === 'event' ? 'orange' : 'info'}
                  />
                  <Text style={[styles.heading, { fontFamily: font('semibold') }]}>
                    {ann.title}
                  </Text>
                  <Text style={[styles.body, { fontFamily: font('regular') }]}>{ann.body}</Text>
                  {ann.kind === 'event' ? (
                    <SecondaryButton
                      label={ann.hasRsvped ? 'Going (RSVP confirmed)' : 'RSVP · I will attend'}
                      icon={ann.hasRsvped ? 'checkmark-circle' : 'hand-right-outline'}
                      selected={ann.hasRsvped}
                      onPress={() => void handleRsvp(ann.id)}
                    />
                  ) : null}
                </SurfaceCard>
              ))
            )}
          </View>
        </>
      ) : null}

      {/* Already Paid BottomSheet */}
      <BottomSheet
        visible={Boolean(paidSheetFeeId)}
        title="Report external payment"
        onClose={() => setPaidSheetFeeId(null)}
      >
        <Text style={[styles.mutedBody, { fontFamily: font('regular') }]}>
          Enter your UPI or bank reference. The school office will verify and issue a receipt.
        </Text>
        <FormField
          label="Payment reference"
          value={paidRef}
          onChangeText={setPaidRef}
          placeholder="e.g. UPI-994812"
        />
        <PrimaryButton
          label="Send to school office"
          loading={submittingSheet}
          disabled={paidRef.trim().length < 2}
          onPress={() => void handleAlreadyPaid()}
        />
      </BottomSheet>

      {/* Apply for Student Leave BottomSheet */}
      <BottomSheet
        visible={leaveSheetOpen}
        title="Apply for leave"
        onClose={() => setLeaveSheetOpen(false)}
      >
        <Text style={[styles.mutedBody, { fontFamily: font('regular') }]}>
          Requesting leave for {activeChild?.student.fullName} on 13 Jul 2027.
        </Text>
        <FormField
          label="Reason"
          value={leaveReason}
          onChangeText={setLeaveReason}
          placeholder="e.g. Doctor appointment"
          multiline
        />
        <PrimaryButton
          label="Send leave request"
          loading={submittingSheet}
          disabled={leaveReason.trim().length < 3}
          onPress={() => void handleSubmitLeave()}
        />
      </BottomSheet>

      <ProfileSheet
        visible={profileOpen}
        onClose={() => setProfileOpen(false)}
        onSignedOut={() => router.replace('/')}
        onOpenPreview={__DEV__ ? () => router.push('/preview') : undefined}
      />
    </Screen>
  );
}

function FeeLine({
  label,
  value,
  bold = false,
  font,
}: {
  label: string;
  value: string;
  bold?: boolean;
  font: (w?: 'regular' | 'medium' | 'semibold' | 'bold') => string;
}) {
  return (
    <View style={styles.betweenRow}>
      <Text style={[styles.mutedBody, { fontFamily: font(bold ? 'semibold' : 'regular') }]}>
        {label}
      </Text>
      <Text style={[styles.body, { fontFamily: font(bold ? 'bold' : 'medium') }]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  rowGap: { flexDirection: 'row', gap: LAYOUT.insideGap },
  statGrid: { flexDirection: 'row', gap: LAYOUT.insideGap },
  betweenRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  group: { gap: LAYOUT.insideGap },
  statusCard: {
    padding: LAYOUT.screenPadding,
    borderRadius: LAYOUT.cardRadius,
    gap: LAYOUT.insideGap,
  },
  statusHeadline: { fontSize: FONT_SIZES.title, lineHeight: 34, color: COLORS.ink },
  heroNumber: { fontSize: FONT_SIZES.hero, color: COLORS.ink },
  titleNum: { fontSize: FONT_SIZES.title, color: COLORS.orangeAction },
  heading: { fontSize: FONT_SIZES.heading, color: COLORS.ink },
  body: { fontSize: FONT_SIZES.body, lineHeight: 24, color: COLORS.ink },
  mutedBody: { fontSize: FONT_SIZES.body, color: COLORS.muted },
  mutedSmall: { fontSize: FONT_SIZES.label, color: COLORS.muted },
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
  ttRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    paddingVertical: SPACING.xs,
  },
  ttTime: { width: 55, fontSize: FONT_SIZES.label, color: COLORS.orangeAction },
  rowBorder: { borderBottomWidth: 1, borderBottomColor: COLORS.line },
  hwBox: {
    padding: SPACING.sm,
    borderRadius: LAYOUT.cardRadius,
    backgroundColor: COLORS.orangeSoft,
    gap: SPACING.tiny,
  },
  hwLabel: { fontSize: FONT_SIZES.label, color: COLORS.orangeAction },
  bagRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    paddingVertical: SPACING.xs,
  },
});
