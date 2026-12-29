import { Ionicons } from '@expo/vector-icons';
import {
  AcknowledgementAction,
  AttendanceStatus,
  SchoolDate,
  addDaysToSchoolDate,
  formatINR,
  formatSchoolDate,
  formatShortSchoolDate,
} from '@schoolchapter/domain';
import {
  AccessDeniedState,
  ActionCard,
  BookmarkHeader,
  BottomSheet,
  BottomTabBar,
  COLORS,
  DatePickerField,
  DividerRow,
  EmptyState,
  ErrorState,
  FONT_SIZES,
  FamilyStudentHubResponse,
  FormField,
  GuardianChildDayItem,
  LAYOUT,
  LoadingState,
  MonthlyAttendanceHistoryResponse,
  PrimaryButton,
  ProfileSheet,
  QuietButton,
  SPACING,
  SaveErrorBanner,
  Screen,
  SecondaryButton,
  SectionHeader,
  SentTick,
  StatTile,
  StatusPill,
  SurfaceCard,
  TabItem,
  TagChip,
  createAdminApi,
  createModulesApi,
  formatLeaveStatusLabel,
  formatMarkOutcomeLabel,
  formatNoticeTypeLabel,
  formatPaymentModeLabel,
  printOrOpenHtmlDocument,
  shareOrDownloadTextDocument,
  triggerLightHaptic,
  triggerSuccessHaptic,
  useApp,
  useAutoRefresh,
  useI18n,
} from '@schoolchapter/ui';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

function firstNameOf(fullName: string): string {
  return fullName.split(' ')[0] ?? fullName;
}

function makeKey(prefix: string): string {
  return `${prefix}_${Date.now()}`;
}

type ParentTab = 'today' | 'diary' | 'fees' | 'results' | 'inbox';

export default function ParentHomeScreen() {
  const router = useRouter();
  const { tab: tabParam } = useLocalSearchParams<{ tab?: string }>();
  const { api, actor, demoDate, triggerRefresh } = useApp();
  const { language, t, font, interpolate } = useI18n();
  const modApi = useMemo(() => createModulesApi(api), [api]);
  const adminApi = useMemo(() => createAdminApi(api), [api]);

  const [tab, setTab] = useState<ParentTab>(
    tabParam === 'diary' || tabParam === 'fees' || tabParam === 'results' || tabParam === 'inbox'
      ? tabParam
      : 'today',
  );
  const [children, setChildren] = useState<GuardianChildDayItem[]>([]);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [hub, setHub] = useState<FamilyStudentHubResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [sendingAction, setSendingAction] = useState<AcknowledgementAction | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<{ message: string; retry: () => void } | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);

  // Already-paid sheet
  const [paidSheetFeeId, setPaidSheetFeeId] = useState<string | null>(null);
  const [paidRef, setPaidRef] = useState('');
  const [submittingSheet, setSubmittingSheet] = useState(false);

  // Leave request sheet with real date pickers
  const [leaveSheetOpen, setLeaveSheetOpen] = useState(false);
  const [leaveFromDateOverride, setLeaveFromDate] = useState<SchoolDate | null>(null);
  const [leaveToDateOverride, setLeaveToDate] = useState<SchoolDate | null>(null);
  const [leaveReason, setLeaveReason] = useState('');

  // Monthly attendance history sheet & Document download viewer sheet
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyData, setHistoryData] = useState<MonthlyAttendanceHistoryResponse | null>(null);
  const [docViewer, setDocViewer] = useState<{
    title: string;
    fileName: string;
    content: string;
    htmlContent?: string;
  } | null>(null);

  const defaultTomorrow = addDaysToSchoolDate(demoDate, 1);
  const leaveFromDate = leaveFromDateOverride ?? defaultTomorrow;
  const leaveToDate = leaveToDateOverride ?? leaveFromDate;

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
    setSaveError(null);
    try {
      await api.respondToNotice(actor, actionableAbsenceNotice.id, {
        action,
        idempotencyKey: makeKey(`resp_${actionableAbsenceNotice.id}_${action}`),
      });
      triggerSuccessHaptic();
      if (action === 'acknowledged') setFeedback(t.family.responseSavedAck);
      else if (action === 'callback_requested') setFeedback(t.family.responseSavedCall);
      else setFeedback(t.family.responseSavedWrong);
      triggerRefresh();
      await loadDay();
    } catch (err) {
      setSaveError({
        message: err instanceof Error ? err.message : t.common.serverUnreachableBody,
        retry: () => void handleRespond(action),
      });
    } finally {
      setSendingAction(null);
    }
  };

  const handleAlreadyPaid = async () => {
    if (!paidSheetFeeId || paidRef.trim().length < 2 || submittingSheet) return;
    setSubmittingSheet(true);
    setSaveError(null);
    try {
      await modApi.reportAlreadyPaid(actor, {
        feeLedgerItemId: paidSheetFeeId,
        reference: paidRef.trim(),
      });
      triggerSuccessHaptic();
      setPaidSheetFeeId(null);
      setPaidRef('');
      setFeedback(t.family.paymentRefSentFeedback);
      await loadDay();
    } catch (err) {
      setSaveError({
        message: err instanceof Error ? err.message : t.common.serverUnreachableBody,
        retry: () => void handleAlreadyPaid(),
      });
    } finally {
      setSubmittingSheet(false);
    }
  };

  const handleSubmitLeave = async () => {
    if (!activeChild || leaveReason.trim().length < 3 || submittingSheet) return;
    const toDate = leaveToDate < leaveFromDate ? leaveFromDate : leaveToDate;
    setSubmittingSheet(true);
    setSaveError(null);
    try {
      await modApi.submitStudentLeave(actor, {
        studentId: activeChild.student.id,
        fromDate: leaveFromDate,
        toDate,
        reason: leaveReason.trim(),
      });
      triggerSuccessHaptic();
      setLeaveSheetOpen(false);
      setLeaveReason('');
      setFeedback(t.family.leaveRequestSentFeedback);
      await loadDay();
    } catch (err) {
      setSaveError({
        message: err instanceof Error ? err.message : t.common.serverUnreachableBody,
        retry: () => void handleSubmitLeave(),
      });
    } finally {
      setSubmittingSheet(false);
    }
  };

  const handleRsvp = async (announcementId: string) => {
    setSaveError(null);
    try {
      await modApi.toggleAnnouncementRsvp(actor, announcementId);
      await loadDay();
    } catch (err) {
      setSaveError({
        message: err instanceof Error ? err.message : t.common.serverUnreachableBody,
        retry: () => void handleRsvp(announcementId),
      });
    }
  };

  const handleOpenHistory = async () => {
    if (!activeChild) return;
    setHistoryOpen(true);
    try {
      const res = await adminApi.getMonthlyAttendanceHistory(
        activeChild.student.id,
        demoDate.slice(0, 7),
      );
      setHistoryData(res);
    } catch (err) {
      setSaveError({
        message: err instanceof Error ? err.message : t.common.serverUnreachableBody,
        retry: () => void handleOpenHistory(),
      });
    }
  };

  const handleDownloadReceipt = async (receiptId: string) => {
    setSaveError(null);
    try {
      const res = await adminApi.downloadReceipt(receiptId);
      setDocViewer({
        title: t.partD.downloadReceiptBtn,
        fileName: res.fileName,
        content: res.textContent,
        htmlContent: res.htmlContent,
      });
    } catch (err) {
      setSaveError({
        message: err instanceof Error ? err.message : t.common.serverUnreachableBody,
        retry: () => void handleDownloadReceipt(receiptId),
      });
    }
  };

  const handleDownloadReportCard = async () => {
    if (!activeChild) return;
    setSaveError(null);
    try {
      const res = await adminApi.downloadReportCard(activeChild.student.id);
      setDocViewer({
        title: t.partD.downloadReportCardBtn,
        fileName: res.fileName,
        content: res.textContent,
        htmlContent: res.htmlContent,
      });
    } catch (err) {
      setSaveError({
        message: err instanceof Error ? err.message : t.common.serverUnreachableBody,
        retry: () => void handleDownloadReportCard(),
      });
    }
  };

  const handleShareDoc = async () => {
    if (!docViewer) return;
    try {
      await shareOrDownloadTextDocument(docViewer.fileName, docViewer.content);
      setFeedback(t.partD.fileSavedFeedback);
    } catch {
      // User dismissed share sheet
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

  const totalDue = hub?.feeItems.reduce((sum, f) => sum + f.balance, 0) ?? 0;
  const nextDueItem = hub?.feeItems
    .filter((f) => f.balance > 0)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0];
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
    ? `${activeChild.isSingleBranch ? '' : `${activeChild.branchName} · `}${interpolate(
        t.common.classWithSection,
        { section: activeChild.sectionName },
      )} · ${formatSchoolDate(demoDate, language)}`
    : formatSchoolDate(demoDate, language);

  const nonBreakClasses = (hub?.timetable ?? []).filter((p) => !p.isBreak);

  const heroHeader =
    tab === 'today' ? (
      <BookmarkHeader
        eyebrow={activeChild ? activeChild.student.fullName : ''}
        subtitle={headerSubtitle}
        heroText={activeChild ? renderStatusHeadline(activeChild) : undefined}
        onOpenProfile={() => setProfileOpen(true)}
      >
        {activeChild ? (
          <View style={styles.heroMetaRow}>
            <StatusPill status={activeChild.attendance.status} />
          </View>
        ) : null}
        {children.length > 1 ? (
          <View style={styles.childSwitchRow}>
            {children.map((child, idx) => {
              const selected = idx === selectedIndex;
              return (
                <Pressable
                  key={child.student.id}
                  accessibilityRole="button"
                  onPress={() => {
                    triggerLightHaptic();
                    setSelectedIndex(idx);
                    setFeedback(null);
                  }}
                  style={[styles.childPill, selected && styles.childPillActive]}
                >
                  <Text
                    style={[
                      styles.childPillText,
                      {
                        fontFamily: font(selected ? 'bold' : 'medium'),
                        color: selected ? COLORS.orangeAction : COLORS.white,
                      },
                    ]}
                  >
                    {child.student.fullName}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        ) : null}
      </BookmarkHeader>
    ) : undefined;

  return (
    <Screen
      title={activeChild ? activeChild.student.fullName : ''}
      subtitle={headerSubtitle}
      heroHeader={heroHeader}
      onOpenProfile={() => setProfileOpen(true)}
      refreshing={loading}
      onRefresh={() => void loadDay()}
      bottomTabs={
        <BottomTabBar tabs={tabs} activeKey={tab} onSelect={(k) => setTab(k as ParentTab)} />
      }
    >
      {saveError ? (
        <SaveErrorBanner
          message={saveError.message}
          onRetry={saveError.retry}
          onDismiss={() => setSaveError(null)}
        />
      ) : null}

      {loading && children.length === 0 ? <LoadingState /> : null}
      {error && children.length === 0 ? (
        <ErrorState message={error} onRetry={() => void loadDay()} />
      ) : null}
      {!loading && !error && children.length === 0 ? (
        <EmptyState message={t.family.noLinkedChildren} kind="book" />
      ) : null}

      {/* TAB 1: TODAY — Bookmark hero above, raised action card if absent, Today's classes ribbon with Now marker, Needs action, More */}
      {activeChild && tab === 'today' ? (
        <>
          {actionableAbsenceNotice ? (
            <ActionCard>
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
            </ActionCard>
          ) : null}

          {/* Today's classes as a horizontal ribbon with a "Now" marker */}
          {nonBreakClasses.length > 0 ? (
            <View style={styles.group}>
              <SectionHeader title={t.family.todayClassesHeading} icon="time-outline" />
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.ribbonContent}
              >
                {nonBreakClasses.map((period, idx) => {
                  const isNow = idx === 1 || (nonBreakClasses.length === 1 && idx === 0);
                  return (
                    <View
                      key={period.id}
                      style={[styles.ribbonItem, isNow && styles.ribbonItemNow]}
                    >
                      <View style={styles.ribbonTop}>
                        <Text
                          style={[
                            styles.ribbonTime,
                            {
                              fontFamily: font('semibold'),
                              color: isNow ? COLORS.orangeAction : COLORS.muted,
                            },
                          ]}
                        >
                          {period.startTime}
                        </Text>
                        {isNow ? (
                          <View style={styles.nowPill}>
                            <View style={styles.nowDot} />
                            <Text style={[styles.nowText, { fontFamily: font('bold') }]}>
                              {t.common.now}
                            </Text>
                          </View>
                        ) : null}
                      </View>
                      <Text style={[styles.ribbonSubject, { fontFamily: font('bold') }]}>
                        {period.subject}
                      </Text>
                      <Text style={[styles.mutedSmall, { fontFamily: font('regular') }]} numberOfLines={1}>
                        {period.substituteName
                          ? interpolate(t.family.teacherWithSub, {
                              name: period.substituteName,
                            })
                          : period.teacherName}
                      </Text>
                    </View>
                  );
                })}
              </ScrollView>
            </View>
          ) : null}

          {/* What needs action (fee, homework, notices) */}
          {hub ? (
            <View style={styles.group}>
              <SectionHeader title={t.common.needsActionHeading} icon="flash-outline" />
              <View>
                <DividerRow
                  icon="wallet-outline"
                  title={t.family.feeBalanceLabel}
                  subtitle={
                    nextDueItem
                      ? interpolate(t.common.dueWithDate, {
                          date: formatShortSchoolDate(nextDueItem.dueDate, language),
                        })
                      : t.common.allSettled
                  }
                  rightText={formatINR(totalDue)}
                  onPress={() => setTab('fees')}
                />
                <DividerRow
                  icon="book-outline"
                  title={t.family.homeworkDueLabel}
                  subtitle={interpolate(t.family.itemsForBag, { count: hub.packMyBag.length })}
                  rightText={interpolate(t.family.homeworkCountHint, { count: homeworkCount })}
                  onPress={() => setTab('diary')}
                  isLast={activeChild.notices.length === 0}
                />
                {activeChild.notices.length > 0 ? (
                  <DividerRow
                    icon="mail-unread-outline"
                    title={t.family.messagesHeading}
                    subtitle={formatNoticeTypeLabel(activeChild.notices[activeChild.notices.length - 1]!.type, t)}
                    rightText={String(activeChild.notices.length)}
                    onPress={() => setTab('inbox')}
                    isLast
                  />
                ) : null}
              </View>
            </View>
          ) : null}

          {/* School messages (visible inline when present) */}
          {activeChild.notices.length > 0 ? (
            <View style={styles.group}>
              <SectionHeader title={t.family.messagesHeading} icon="chatbubble-ellipses-outline" />
              {activeChild.notices.map((notice) => {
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
                  <SurfaceCard key={notice.id} tone="soft">
                    <TagChip
                      label={formatNoticeTypeLabel(notice.type, t)}
                      icon={isCorrection ? 'checkmark-circle' : 'alert-circle'}
                      tone={isCorrection ? 'good' : 'danger'}
                    />
                    <Text style={[styles.body, { fontFamily: font('regular') }]}>{body}</Text>
                  </SurfaceCard>
                );
              })}
            </View>
          ) : null}

          {/* Everything else under one "More" list */}
          {hub ? (
            <View style={styles.group}>
              <SectionHeader title={t.common.moreHeading} />
              <View>
                <DividerRow
                  icon="stats-chart-outline"
                  title={t.partD.attendanceHistoryBtn}
                  onPress={() => void handleOpenHistory()}
                />
                <DividerRow
                  icon="calendar-outline"
                  title={t.family.calendarEventsBtn}
                  onPress={() =>
                    router.push(`/hub?studentId=${activeChild.student.id}&initialTab=calendar`)
                  }
                />
                <DividerRow
                  icon="library-outline"
                  title={t.family.syllabusNotesBtn}
                  onPress={() =>
                    router.push(`/hub?studentId=${activeChild.student.id}&initialTab=syllabus`)
                  }
                />
                <DividerRow
                  icon="images-outline"
                  title={t.family.remarksAlbumsBtn}
                  onPress={() =>
                    router.push(`/hub?studentId=${activeChild.student.id}&initialTab=albums`)
                  }
                  isLast
                />
              </View>
            </View>
          ) : null}
        </>
      ) : null}

      {/* TAB 2: DIARY, HOMEWORK, CATCH-UP & PACK MY BAG */}
      {activeChild && tab === 'diary' ? (
        <>
          {hub && hub.catchUpLessons.length > 0 ? (
            <SurfaceCard tone="soft">
              <SectionHeader
                title={t.family.catchUpTitle}
                subtitle={interpolate(t.family.catchUpParentSub, {
                  name: childFirstName,
                  count: hub.catchUpLessons.length,
                })}
                icon="sparkles-outline"
              />
            </SurfaceCard>
          ) : null}

          <View style={styles.group}>
            <SectionHeader title={t.family.classDiaryHeading} icon="book-outline" />
            {!hub || hub.lessons.length === 0 ? (
              <EmptyState message={t.family.waitingForLessons} />
            ) : (
              hub.lessons.map((lesson) => (
                <SurfaceCard key={lesson.id}>
                  <View style={styles.betweenRow}>
                    <TagChip label={lesson.subject} tone="orange" />
                    {lesson.homeworkStatus === 'self_reported_done' ? (
                      <TagChip
                        label={t.family.doneSelfReported}
                        icon="checkmark"
                        tone="good"
                      />
                    ) : null}
                  </View>
                  <Text style={[styles.heading, { fontFamily: font('semibold') }]}>
                    {lesson.topic}
                  </Text>
                  <Text style={[styles.mutedSmall, { fontFamily: font('medium') }]}>
                    {`${lesson.chapter} · ${lesson.authorName}`}
                  </Text>
                  <Text style={[styles.body, { fontFamily: font('regular') }]}>
                    {lesson.classwork}
                  </Text>
                  {lesson.homeworkTitle ? (
                    <View style={styles.hwBox}>
                      <Text style={[styles.hwLabel, { fontFamily: font('semibold') }]}>
                        {lesson.homeworkDueDate
                          ? interpolate(t.family.homeworkDueWithDate, {
                              date: formatShortSchoolDate(lesson.homeworkDueDate, language),
                            })
                          : t.family.homeworkLabel}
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
              title={t.family.packMyBagTitle}
              subtitle={t.family.packMyBagSub}
              icon="bag-handle-outline"
            />
            {!hub || hub.packMyBag.length === 0 ? (
              <EmptyState message={t.family.noBagItems} />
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
              {t.family.outstandingBalance}
            </Text>
            <Text style={[styles.heroNumber, { fontFamily: font('bold') }]}>
              {formatINR(totalDue)}
            </Text>
            <TagChip
              label={
                nextDueItem
                  ? interpolate(t.common.dueWithDate, {
                      date: formatShortSchoolDate(nextDueItem.dueDate, language),
                    })
                  : t.family.allFeesSettled
              }
              icon={totalDue > 0 ? 'calendar-outline' : 'checkmark-circle'}
              tone={totalDue > 0 ? 'warn' : 'good'}
            />
          </SurfaceCard>

          {hub?.feeItems.map((item) => (
            <SurfaceCard key={item.id}>
              <Text style={[styles.heading, { fontFamily: font('semibold') }]}>{item.feeHead}</Text>
              <Text style={[styles.mutedSmall, { fontFamily: font('regular') }]}>
                {`${item.termLabel} · ${interpolate(t.common.dueWithDate, {
                  date: formatShortSchoolDate(item.dueDate, language),
                })}`}
              </Text>
              <FeeLine label={t.family.billedLabel} value={formatINR(item.billedAmount)} font={font} />
              {item.concessionAmount > 0 ? (
                <FeeLine
                  label={t.family.concessionLabel}
                  value={`−${formatINR(item.concessionAmount)}`}
                  font={font}
                />
              ) : null}
              <FeeLine label={t.family.paidLabel} value={formatINR(item.paidAmount)} font={font} />
              <FeeLine
                label={t.family.balanceLabel}
                value={formatINR(item.balance)}
                bold
                font={font}
              />

              {item.disputedReference ? (
                <TagChip
                  label={interpolate(t.family.underReviewRef, { ref: item.disputedReference })}
                  icon="time-outline"
                  tone="warn"
                />
              ) : item.balance > 0 ? (
                <SecondaryButton
                  label={t.family.alreadyPaidBtn}
                  icon="receipt-outline"
                  tone="soft"
                  onPress={() => setPaidSheetFeeId(item.id)}
                />
              ) : null}
            </SurfaceCard>
          ))}

          <View style={styles.group}>
            <SectionHeader title={t.family.receiptsHeading} icon="document-text-outline" />
            {!hub || hub.feeReceipts.length === 0 ? (
              <EmptyState message={t.family.noReceiptsYet} />
            ) : (
              hub.feeReceipts.map((r) => (
                <SurfaceCard key={r.id}>
                  <View style={styles.betweenRow}>
                    <Text style={[styles.body, { fontFamily: font('semibold') }]}>
                      {r.receiptNumber}
                    </Text>
                    <Text
                      style={[
                        styles.heading,
                        { fontFamily: font('bold'), color: COLORS.status.present.text },
                      ]}
                    >
                      {formatINR(r.amount)}
                    </Text>
                  </View>
                  <Text style={[styles.mutedSmall, { fontFamily: font('regular') }]}>
                    {interpolate(t.family.modeWithValue, {
                      mode: formatPaymentModeLabel(r.mode, t),
                    })}
                    {r.reference ? ` · ${r.reference}` : ''}
                  </Text>
                  <SecondaryButton
                    label={t.partD.downloadReceiptBtn}
                    icon="download-outline"
                    tone="soft"
                    onPress={() => void handleDownloadReceipt(r.id)}
                  />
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
            title={t.family.resultsHeading}
            subtitle={t.family.resultsSub}
            icon="ribbon-outline"
          />
          {hub && hub.publishedResults.length > 0 ? (
            <SecondaryButton
              label={t.partD.downloadReportCardBtn}
              icon="download-outline"
              tone="soft"
              onPress={() => void handleDownloadReportCard()}
            />
          ) : null}
          {!hub || hub.publishedResults.length === 0 ? (
            <EmptyState message={t.family.noResultsYet} />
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
                      : formatMarkOutcomeLabel(mark.outcome, t)}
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
            label={t.family.applyLeaveBtn}
            icon="calendar-outline"
            tone="soft"
            onPress={() => setLeaveSheetOpen(true)}
          />

          {hub && hub.leaveRequests.length > 0 ? (
            <View style={styles.group}>
              <SectionHeader title={t.family.leaveRequestsHeading} icon="calendar-outline" />
              {hub.leaveRequests.map((lr) => (
                <SurfaceCard key={lr.id}>
                  <View style={styles.betweenRow}>
                    <Text style={[styles.body, { fontFamily: font('semibold') }]}>
                      {lr.fromDate === lr.toDate
                        ? formatShortSchoolDate(lr.fromDate, language)
                        : `${formatShortSchoolDate(lr.fromDate, language)} – ${formatShortSchoolDate(lr.toDate, language)}`}
                    </Text>
                    <TagChip
                      label={formatLeaveStatusLabel(lr.status, t)}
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
            <SectionHeader title={t.family.circularsEventsHeading} icon="megaphone-outline" />
            {!hub || hub.announcements.length === 0 ? (
              <EmptyState message={t.family.noCircularsYet} />
            ) : (
              hub.announcements.map((ann) => (
                <SurfaceCard key={ann.id}>
                  <TagChip
                    label={
                      ann.kind === 'event' ? t.family.schoolEventTag : t.family.circularTag
                    }
                    icon={ann.kind === 'event' ? 'calendar' : 'document-text'}
                    tone={ann.kind === 'event' ? 'orange' : 'info'}
                  />
                  <Text style={[styles.heading, { fontFamily: font('semibold') }]}>
                    {ann.title}
                  </Text>
                  <Text style={[styles.body, { fontFamily: font('regular') }]}>{ann.body}</Text>
                  {ann.kind === 'event' ? (
                    <SecondaryButton
                      label={ann.hasRsvped ? t.family.rsvpGoing : t.family.rsvpAttend}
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
        title={t.family.reportPaymentTitle}
        onClose={() => setPaidSheetFeeId(null)}
      >
        <Text style={[styles.mutedBody, { fontFamily: font('regular') }]}>
          {t.family.reportPaymentSub}
        </Text>
        <FormField
          label={t.family.paymentRefLabel}
          value={paidRef}
          onChangeText={setPaidRef}
          placeholder={t.family.paymentRefPlaceholder}
        />
        <PrimaryButton
          label={t.family.sendToOfficeBtn}
          loading={submittingSheet}
          disabled={paidRef.trim().length < 2}
          onPress={() => void handleAlreadyPaid()}
        />
      </BottomSheet>

      {/* Apply for Student Leave BottomSheet with DatePickerField */}
      <BottomSheet
        visible={leaveSheetOpen}
        title={t.family.applyLeaveTitle}
        onClose={() => setLeaveSheetOpen(false)}
      >
        <Text style={[styles.mutedBody, { fontFamily: font('regular') }]}>
          {interpolate(t.family.applyLeaveForStudent, {
            name: activeChild?.student.fullName ?? '',
          })}
        </Text>
        <DatePickerField
          label={t.family.fromDateLabel}
          value={leaveFromDate}
          baseDate={demoDate}
          onChange={(d) => {
            setLeaveFromDate(d);
            if (leaveToDate < d) setLeaveToDate(d);
          }}
        />
        <DatePickerField
          label={t.family.toDateLabel}
          value={leaveToDate}
          baseDate={demoDate}
          onChange={(d) => setLeaveToDate(d < leaveFromDate ? leaveFromDate : d)}
        />
        <FormField
          label={t.teacher.reasonLabel}
          value={leaveReason}
          onChangeText={setLeaveReason}
          placeholder={t.family.leaveReasonPlaceholder}
          multiline
        />
        <PrimaryButton
          label={t.family.sendLeaveBtn}
          loading={submittingSheet}
          disabled={leaveReason.trim().length < 3}
          onPress={() => void handleSubmitLeave()}
        />
      </BottomSheet>

      {/* Monthly Attendance History Sheet */}
      <BottomSheet
        visible={historyOpen}
        title={t.partD.attendanceHistoryTitle}
        onClose={() => setHistoryOpen(false)}
      >
        {historyData ? (
          <>
            <View style={styles.historyGrid}>
              <StatTile
                label={t.partD.presentShort}
                value={String(historyData.counts.present)}
                tone="good"
              />
              <StatTile
                label={t.partD.lateShort}
                value={String(historyData.counts.late)}
                tone="warn"
              />
              <StatTile
                label={t.partD.absentShort}
                value={String(historyData.counts.absent)}
                tone="danger"
              />
              <StatTile
                label={t.partD.leaveShort}
                value={String(historyData.counts.approvedLeave)}
              />
            </View>
            {historyData.days.length === 0 ? (
              <Text style={[styles.mutedBody, { fontFamily: font('regular') }]}>
                {t.partD.noHistoryDays}
              </Text>
            ) : (
              historyData.days.map((d) => (
                <View key={d.date} style={[styles.betweenRow, styles.rowBorder, { paddingVertical: SPACING.xs }]}>
                  <Text style={[styles.body, { fontFamily: font('medium') }]}>
                    {formatShortSchoolDate(d.date, language)}
                  </Text>
                  <StatusPill status={d.status as AttendanceStatus} />
                </View>
              ))
            )}
          </>
        ) : (
          <LoadingState />
        )}
      </BottomSheet>

      {/* Receipt / Report Card Document Viewer Sheet */}
      <BottomSheet
        visible={Boolean(docViewer)}
        title={docViewer?.title ?? t.partD.documentViewerTitle}
        onClose={() => setDocViewer(null)}
      >
        {docViewer ? (
          <>
            <SurfaceCard tone="soft">
              <Text style={[styles.docMono, { fontFamily: font('regular') }]}>
                {docViewer.content}
              </Text>
            </SurfaceCard>
            <PrimaryButton
              label={t.partD.shareOrSaveBtn}
              icon="share-outline"
              onPress={() => void handleShareDoc()}
            />
            {docViewer.htmlContent ? (
              <SecondaryButton
                label={t.task4.printOrPdfBtn}
                icon="print-outline"
                tone="soft"
                onPress={() => {
                  if (docViewer.htmlContent) printOrOpenHtmlDocument(docViewer.htmlContent);
                }}
              />
            ) : null}
          </>
        ) : null}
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
    backgroundColor: COLORS.orangeSoft,
  },
  ttRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    paddingVertical: SPACING.xs,
  },
  ttTime: { width: 55, fontSize: FONT_SIZES.label, color: COLORS.orangeAction },
  rowBorder: { borderBottomWidth: 1, borderBottomColor: COLORS.line },
  historyGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: LAYOUT.insideGap },
  docMono: { fontSize: 13, lineHeight: 20, color: COLORS.ink },
  hwBox: {
    padding: SPACING.sm,
    borderRadius: LAYOUT.cardRadius,
    backgroundColor: COLORS.orangeSoft,
    gap: SPACING.tiny,
  },
  hwLabel: { fontSize: FONT_SIZES.label, color: COLORS.orangeAction },
  bagRow: {
    minHeight: LAYOUT.minTouchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    paddingVertical: SPACING.xs,
  },
  heroMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  childSwitchRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.xs,
    paddingTop: SPACING.tiny,
  },
  childPill: {
    minHeight: 38,
    paddingHorizontal: SPACING.sm,
    borderRadius: LAYOUT.cardRadius,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  childPillActive: {
    backgroundColor: COLORS.white,
  },
  childPillText: {
    fontSize: FONT_SIZES.label,
  },
  ribbonContent: {
    gap: SPACING.sm,
    paddingVertical: SPACING.tiny,
  },
  ribbonItem: {
    width: 152,
    padding: SPACING.sm,
    borderRadius: LAYOUT.cardRadius,
    backgroundColor: COLORS.status.unmarked.bg,
    gap: SPACING.tiny,
  },
  ribbonItemNow: {
    backgroundColor: COLORS.orangeSoft,
    borderWidth: 1.5,
    borderColor: COLORS.orange,
  },
  ribbonTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.xs,
  },
  ribbonTime: {
    fontSize: FONT_SIZES.label,
  },
  nowPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 8,
    backgroundColor: COLORS.white,
  },
  nowDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: COLORS.orange,
  },
  nowText: {
    fontSize: 12,
    color: COLORS.orangeAction,
  },
  ribbonSubject: {
    fontSize: FONT_SIZES.body,
    color: COLORS.ink,
  },
});
