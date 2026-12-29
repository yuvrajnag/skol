import {
  AccessDeniedState,
  BottomSheet,
  BottomTabBar,
  COLORS,
  ErrorState,
  FONT_SIZES,
  FormField,
  LAYOUT,
  LoadingState,
  PrimaryButton,
  SPACING,
  SaveErrorBanner,
  Screen,
  SecondaryButton,
  SectionHeader,
  SegmentedTabs,
  SetupOverviewResponse,
  SurfaceCard,
  TabItem,
  TagChip,
  WeekTimetableResponse,
  createAdminApi,
  triggerSuccessHaptic,
  useApp,
  useAutoRefresh,
  useI18n,
} from '@schoolchapter/ui';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

type SetupTab = 'students' | 'staff' | 'classes' | 'timetable';

export default function SchoolSetupScreen() {
  const router = useRouter();
  const { initialTab } = useLocalSearchParams<{ initialTab?: string }>();
  const { api, actor } = useApp();
  const { t, font, interpolate } = useI18n();
  const adminApi = useMemo(() => createAdminApi(api), [api]);

  const [tab, setTab] = useState<SetupTab>(
    initialTab === 'staff' || initialTab === 'classes' || initialTab === 'timetable'
      ? initialTab
      : 'students',
  );
  const [data, setData] = useState<SetupOverviewResponse | null>(null);
  const [weekData, setWeekData] = useState<WeekTimetableResponse | null>(null);
  const [selectedSectionId, setSelectedSectionId] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<{ message: string; retry: () => void } | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Add student sheet
  const [addStudOpen, setAddStudOpen] = useState(false);
  const [stAdmissionId, setStAdmissionId] = useState('');
  const [stFullName, setStFullName] = useState('');
  const [stRoll, setStRoll] = useState('');
  const [stSectionId, setStSectionId] = useState('');
  const [stGuardianName, setStGuardianName] = useState('');
  const [stGuardianMobile, setStGuardianMobile] = useState('');

  // Link parent sheet
  const [linkStudentId, setLinkStudentId] = useState<string | null>(null);
  const [lpName, setLpName] = useState('');
  const [lpMobile, setLpMobile] = useState('');
  const [lpRel, setLpRel] = useState<'parent' | 'guardian'>('parent');

  // Add / Invite staff sheet
  const [staffSheetMode, setStaffSheetMode] = useState<'add' | 'invite' | null>(null);
  const [sfName, setSfName] = useState('');
  const [sfMobile, setSfMobile] = useState('');
  const [sfRole, setSfRole] = useState<'teacher' | 'office' | 'principal' | 'owner' | 'support'>(
    'teacher',
  );
  const [sfDesignation, setSfDesignation] = useState('');

  // Add section & assign teacher
  const [addSecOpen, setAddSecOpen] = useState(false);
  const [secGrade, setSecGrade] = useState('');
  const [secLetter, setSecLetter] = useState('');
  const [assignSecId, setAssignSecId] = useState<string | null>(null);

  // Add subject
  const [newSubject, setNewSubject] = useState('');

  // Add timetable period sheet
  const [addPeriodOpen, setAddPeriodOpen] = useState(false);
  const [pNum, setPNum] = useState('7');
  const [pStart, setPStart] = useState('14:15');
  const [pEnd, setPEnd] = useState('15:00');
  const [pSubject, setPSubject] = useState('');
  const [pTeacherId, setPTeacherId] = useState('');
  const [pRoom, setPRoom] = useState('');

  const load = useCallback(async () => {
    if (!actor) return;
    try {
      const ov = await adminApi.getSetupOverview();
      setData(ov);
      const secId = selectedSectionId || ov.sections[0]?.id || '';
      if (secId) {
        const wk = await adminApi.getWeekTimetable(secId);
        setWeekData(wk);
      }
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.common.serverUnreachableBody);
    } finally {
      setLoading(false);
    }
  }, [actor, adminApi, selectedSectionId, t.common.serverUnreachableBody]);

  useAutoRefresh(load, Boolean(actor), 12000);

  if (
    !actor ||
    actor.activeContext !== 'staff' ||
    (actor.activeRole !== 'office' &&
      actor.activeRole !== 'principal' &&
      actor.activeRole !== 'owner')
  ) {
    return (
      <Screen onBack={() => router.back()}>
        <AccessDeniedState />
      </Screen>
    );
  }

  const effectiveSectionId = selectedSectionId || data?.sections[0]?.id || '';
  const effectiveStudentSectionId = stSectionId || data?.sections[0]?.id || '';
  const teachers = (data?.staff ?? []).filter((s) => s.active && s.role === 'teacher');
  const effectiveTeacherId = pTeacherId || teachers[0]?.personId || '';
  const defaultBranchId = data?.branches[0]?.id ?? '';

  const roleLabel = (r: string) =>
    r === 'teacher'
      ? t.partD.roleTeacher
      : r === 'office'
        ? t.partD.roleOffice
        : r === 'principal'
          ? t.partD.rolePrincipal
          : r === 'support'
            ? t.partD.roleSupport
            : t.partD.roleOwner;

  const roleBaseRoute = actor.activeRole === 'office' ? '/office' : '/leadership';
  const roleTabs: TabItem[] =
    actor.activeRole === 'office'
      ? [
          { key: 'tocall', label: t.tabs.toCall, icon: 'call-outline', activeIcon: 'call' },
          { key: 'fees', label: t.tabs.fees, icon: 'wallet-outline', activeIcon: 'wallet' },
          { key: 'students', label: t.tabs.students, icon: 'people-outline', activeIcon: 'people' },
          {
            key: 'notices',
            label: t.tabs.notices,
            icon: 'megaphone-outline',
            activeIcon: 'megaphone',
          },
        ]
      : [
          { key: 'overview', label: t.tabs.overview, icon: 'grid-outline', activeIcon: 'grid' },
          { key: 'money', label: t.tabs.money, icon: 'wallet-outline', activeIcon: 'wallet' },
          {
            key: 'academics',
            label: t.tabs.academics,
            icon: 'ribbon-outline',
            activeIcon: 'ribbon',
          },
          { key: 'people', label: t.tabs.people, icon: 'people-outline', activeIcon: 'people' },
        ];

  const sectionItems: { key: SetupTab; label: string }[] = [
    { key: 'students', label: t.partD.tabStudents },
    { key: 'staff', label: t.partD.tabStaff },
    { key: 'classes', label: t.partD.tabClasses },
    { key: 'timetable', label: t.partD.tabTimetable },
  ];

  const handleAddStudent = async () => {
    if (!stAdmissionId.trim() || !stFullName.trim() || !effectiveStudentSectionId || saving) return;
    setSaving(true);
    setSaveError(null);
    try {
      const res = await adminApi.createStudent({
        admissionId: stAdmissionId.trim(),
        fullName: stFullName.trim(),
        sectionId: effectiveStudentSectionId,
        rollNumber: stRoll.trim() || '99',
        guardianName: stGuardianName.trim() || undefined,
        guardianMobile: stGuardianMobile.trim() || undefined,
      });
      setAddStudOpen(false);
      setStAdmissionId('');
      setStFullName('');
      setStRoll('');
      setStGuardianName('');
      setStGuardianMobile('');
      triggerSuccessHaptic();
      setFeedback(
        interpolate(t.partD.studentAddedFeedback, {
          name: stFullName.trim(),
          password: res.temporaryPassword,
        }),
      );
      await load();
    } catch (err) {
      setSaveError({
        message: err instanceof Error ? err.message : t.common.serverUnreachableBody,
        retry: () => void handleAddStudent(),
      });
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStudentActive = async (studentId: string, active: boolean) => {
    setSaveError(null);
    try {
      await adminApi.editStudent(studentId, { active });
      triggerSuccessHaptic();
      setFeedback(t.partD.studentUpdatedFeedback);
      await load();
    } catch (err) {
      setSaveError({
        message: err instanceof Error ? err.message : t.common.serverUnreachableBody,
        retry: () => void handleToggleStudentActive(studentId, active),
      });
    }
  };

  const handleResetPassword = async (studentId: string) => {
    setSaveError(null);
    try {
      const res = await adminApi.resetStudentPassword(studentId);
      triggerSuccessHaptic();
      setFeedback(
        interpolate(t.partD.tempPasswordIssued, {
          id: res.admissionId,
          password: res.temporaryPassword,
        }),
      );
    } catch (err) {
      setSaveError({
        message: err instanceof Error ? err.message : t.common.serverUnreachableBody,
        retry: () => void handleResetPassword(studentId),
      });
    }
  };

  const handleLinkParent = async () => {
    if (!linkStudentId || !lpName.trim() || lpMobile.trim().length < 8 || saving) return;
    setSaving(true);
    setSaveError(null);
    try {
      await adminApi.linkParentToStudent(linkStudentId, {
        guardianName: lpName.trim(),
        mobileNumber: lpMobile.trim(),
        relationship: lpRel,
      });
      setLinkStudentId(null);
      setLpName('');
      setLpMobile('');
      triggerSuccessHaptic();
      setFeedback(t.partD.parentLinkedFeedback);
      await load();
    } catch (err) {
      setSaveError({
        message: err instanceof Error ? err.message : t.common.serverUnreachableBody,
        retry: () => void handleLinkParent(),
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSaveStaff = async () => {
    if (!sfName.trim() || sfMobile.trim().length < 8 || !staffSheetMode || saving) return;
    setSaving(true);
    setSaveError(null);
    try {
      if (staffSheetMode === 'invite') {
        const res = await adminApi.createStaffInvite({
          fullName: sfName.trim(),
          mobileNumber: sfMobile.trim(),
          role: sfRole,
          branchId: defaultBranchId || undefined,
        });
        setFeedback(
          interpolate(t.partD.inviteCreatedFeedback, { code: res.invitation.inviteCode }),
        );
      } else {
        await adminApi.createStaff({
          fullName: sfName.trim(),
          mobileNumber: sfMobile.trim(),
          role: sfRole,
          branchId: defaultBranchId || undefined,
          designation: sfDesignation.trim() || undefined,
        });
        setFeedback(t.partD.staffAddedFeedback);
      }
      setStaffSheetMode(null);
      setSfName('');
      setSfMobile('');
      setSfDesignation('');
      triggerSuccessHaptic();
      await load();
    } catch (err) {
      setSaveError({
        message: err instanceof Error ? err.message : t.common.serverUnreachableBody,
        retry: () => void handleSaveStaff(),
      });
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStaffActive = async (personId: string, active: boolean) => {
    setSaveError(null);
    try {
      await adminApi.editStaff(personId, { active });
      triggerSuccessHaptic();
      setFeedback(t.partD.staffUpdatedFeedback);
      await load();
    } catch (err) {
      setSaveError({
        message: err instanceof Error ? err.message : t.common.serverUnreachableBody,
        retry: () => void handleToggleStaffActive(personId, active),
      });
    }
  };

  const handleAddSection = async () => {
    if (!secGrade.trim() || !secLetter.trim() || !defaultBranchId || saving) return;
    setSaving(true);
    setSaveError(null);
    try {
      await adminApi.createSection({
        branchId: defaultBranchId,
        gradeName: secGrade.trim(),
        sectionLabel: secLetter.trim(),
      });
      setAddSecOpen(false);
      setSecGrade('');
      setSecLetter('');
      triggerSuccessHaptic();
      setFeedback(t.partD.sectionAddedFeedback);
      await load();
    } catch (err) {
      setSaveError({
        message: err instanceof Error ? err.message : t.common.serverUnreachableBody,
        retry: () => void handleAddSection(),
      });
    } finally {
      setSaving(false);
    }
  };

  const handleAssignTeacher = async (teacherPersonId: string) => {
    if (!assignSecId) return;
    setSaveError(null);
    try {
      await adminApi.assignTeacherToSection(assignSecId, teacherPersonId);
      setAssignSecId(null);
      triggerSuccessHaptic();
      setFeedback(t.partD.teacherAssignedFeedback);
      await load();
    } catch (err) {
      setSaveError({
        message: err instanceof Error ? err.message : t.common.serverUnreachableBody,
        retry: () => void handleAssignTeacher(teacherPersonId),
      });
    }
  };

  const handleAddSubject = async () => {
    if (newSubject.trim().length < 2 || saving) return;
    setSaving(true);
    setSaveError(null);
    try {
      await adminApi.createSubject({ name: newSubject.trim() });
      setNewSubject('');
      triggerSuccessHaptic();
      setFeedback(t.partD.subjectAddedFeedback);
      await load();
    } catch (err) {
      setSaveError({
        message: err instanceof Error ? err.message : t.common.serverUnreachableBody,
        retry: () => void handleAddSubject(),
      });
    } finally {
      setSaving(false);
    }
  };

  const handleAddPeriod = async () => {
    if (!effectiveSectionId || !pSubject.trim() || !effectiveTeacherId || saving) return;
    setSaving(true);
    setSaveError(null);
    try {
      await adminApi.createTimetablePeriod({
        sectionId: effectiveSectionId,
        periodNumber: Math.max(1, Number(pNum) || 1),
        startTime: pStart.trim(),
        endTime: pEnd.trim(),
        subject: pSubject.trim(),
        teacherPersonId: effectiveTeacherId,
        room: pRoom.trim() || undefined,
      });
      setAddPeriodOpen(false);
      setPSubject('');
      setPRoom('');
      triggerSuccessHaptic();
      setFeedback(t.partD.periodAddedFeedback);
      await load();
    } catch (err) {
      setSaveError({
        message: err instanceof Error ? err.message : t.common.serverUnreachableBody,
        retry: () => void handleAddPeriod(),
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDeletePeriod = async (periodId: string) => {
    setSaveError(null);
    try {
      await adminApi.deleteTimetablePeriod(periodId);
      triggerSuccessHaptic();
      setFeedback(t.partD.periodDeletedFeedback);
      await load();
    } catch (err) {
      setSaveError({
        message: err instanceof Error ? err.message : t.common.serverUnreachableBody,
        retry: () => void handleDeletePeriod(periodId),
      });
    }
  };

  const handleSelectTimetableSection = async (secId: string) => {
    setSelectedSectionId(secId);
    try {
      const wk = await adminApi.getWeekTimetable(secId);
      setWeekData(wk);
    } catch {
      // Handled on refresh
    }
  };

  return (
    <Screen
      title={t.partD.setupTitle}
      onBack={() => router.back()}
      refreshing={loading}
      onRefresh={() => void load()}
      bottomTabs={
        <BottomTabBar
          tabs={roleTabs}
          activeKey={roleTabs[0]?.key ?? 'tocall'}
          onSelect={(k) => router.replace(`${roleBaseRoute}?tab=${k}`)}
        />
      }
    >
      <SegmentedTabs items={sectionItems} activeKey={tab} onSelect={setTab} />

      {saveError ? (
        <SaveErrorBanner
          message={saveError.message}
          onRetry={saveError.retry}
          onDismiss={() => setSaveError(null)}
        />
      ) : null}

      {feedback ? (
        <SurfaceCard tone="soft">
          <Text style={[styles.body, { fontFamily: font('semibold'), color: COLORS.orangeAction }]}>
            {feedback}
          </Text>
        </SurfaceCard>
      ) : null}

      {loading && !data ? <LoadingState /> : null}
      {error && !data ? <ErrorState message={error} onRetry={() => void load()} /> : null}

      {/* STUDENTS TAB */}
      {data && tab === 'students' ? (
        <>
          <PrimaryButton
            label={t.partD.addStudentBtn}
            icon="person-add-outline"
            onPress={() => setAddStudOpen(true)}
          />
          <View style={styles.group}>
            {data.students.map((st) => (
              <SurfaceCard key={st.id}>
                <View style={styles.between}>
                  <View style={styles.flex}>
                    <Text style={[styles.heading, { fontFamily: font('semibold') }]}>
                      {st.fullName}
                    </Text>
                    <Text style={[styles.muted, { fontFamily: font('regular') }]}>
                      {`${interpolate(t.common.idWithValue, { id: st.admissionId })} · ${interpolate(
                        t.common.classWithSection,
                        { section: st.sectionName },
                      )} · ${interpolate(t.common.rollWithValue, { roll: st.rollNumber })}`}
                    </Text>
                    <Text style={[styles.muted, { fontFamily: font('regular') }]}>
                      {interpolate(t.partD.guardiansCountLabel, { count: st.guardians.length })}
                    </Text>
                  </View>
                  <TagChip
                    label={st.active ? t.partD.activeTag : t.partD.inactiveTag}
                    tone={st.active ? 'good' : 'danger'}
                  />
                </View>
                <View style={styles.wrapRow}>
                  <SecondaryButton
                    label={t.partD.linkParentBtn}
                    onPress={() => setLinkStudentId(st.id)}
                  />
                  <SecondaryButton
                    label={t.partD.resetPasswordBtn}
                    onPress={() => void handleResetPassword(st.id)}
                  />
                  <SecondaryButton
                    label={st.active ? t.partD.deactivateBtn : t.partD.reactivateBtn}
                    onPress={() => void handleToggleStudentActive(st.id, !st.active)}
                  />
                </View>
              </SurfaceCard>
            ))}
          </View>
        </>
      ) : null}

      {/* STAFF TAB */}
      {data && tab === 'staff' ? (
        <>
          <View style={styles.rowGap}>
            <View style={styles.flex}>
              <PrimaryButton
                label={t.partD.addStaffBtn}
                icon="person-add-outline"
                onPress={() => setStaffSheetMode('add')}
              />
            </View>
            <View style={styles.flex}>
              <SecondaryButton
                label={t.partD.inviteStaffBtn}
                icon="mail-outline"
                tone="soft"
                onPress={() => setStaffSheetMode('invite')}
              />
            </View>
          </View>
          <View style={styles.group}>
            {data.staff.map((stf) => (
              <SurfaceCard key={stf.personId}>
                <View style={styles.between}>
                  <View style={styles.flex}>
                    <Text style={[styles.heading, { fontFamily: font('semibold') }]}>
                      {stf.fullName}
                    </Text>
                    <Text style={[styles.muted, { fontFamily: font('regular') }]}>
                      {`${roleLabel(stf.role)} · ${stf.branchName}`}
                    </Text>
                    {stf.mobileNumber ? (
                      <Text style={[styles.muted, { fontFamily: font('regular') }]}>
                        {stf.mobileNumber}
                      </Text>
                    ) : null}
                  </View>
                  <TagChip
                    label={stf.active ? t.partD.activeTag : t.partD.inactiveTag}
                    tone={stf.active ? 'good' : 'danger'}
                  />
                </View>
                <SecondaryButton
                  label={stf.active ? t.partD.deactivateBtn : t.partD.reactivateBtn}
                  onPress={() => void handleToggleStaffActive(stf.personId, !stf.active)}
                />
              </SurfaceCard>
            ))}
          </View>
        </>
      ) : null}

      {/* CLASSES & SUBJECTS TAB */}
      {data && tab === 'classes' ? (
        <>
          <PrimaryButton
            label={t.partD.addSectionBtn}
            icon="add-circle-outline"
            onPress={() => setAddSecOpen(true)}
          />
          <View style={styles.group}>
            {data.sections.map((sec) => (
              <SurfaceCard key={sec.id}>
                <View style={styles.between}>
                  <View style={styles.flex}>
                    <Text style={[styles.heading, { fontFamily: font('semibold') }]}>
                      {interpolate(t.common.classWithSection, { section: sec.name })}
                    </Text>
                    <Text style={[styles.muted, { fontFamily: font('regular') }]}>
                      {sec.teacherName
                        ? interpolate(t.partD.classTeacherLabel, { name: sec.teacherName })
                        : t.partD.noClassTeacherYet}
                    </Text>
                  </View>
                  <TagChip label={sec.branchName} tone="neutral" />
                </View>
                <SecondaryButton
                  label={t.partD.assignTeacherBtn}
                  icon="person-outline"
                  onPress={() => setAssignSecId(sec.id)}
                />
              </SurfaceCard>
            ))}
          </View>

          <SurfaceCard>
            <SectionHeader title={t.partD.subjectsHeading} icon="book-outline" />
            <View style={styles.wrapRow}>
              {data.subjects.map((subj) => (
                <TagChip key={subj} label={subj} tone="orange" />
              ))}
            </View>
            <FormField
              label={t.partD.addSubjectLabel}
              value={newSubject}
              onChangeText={setNewSubject}
            />
            <SecondaryButton
              label={t.partD.addSubjectBtn}
              tone="soft"
              onPress={() => void handleAddSubject()}
            />
          </SurfaceCard>
        </>
      ) : null}

      {/* TIMETABLE EDITOR TAB */}
      {data && tab === 'timetable' ? (
        <>
          <SectionHeader title={t.partD.timetableEditorHeading} icon="time-outline" />
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <View style={styles.rowGap}>
              {data.sections.map((sec) => (
                <SecondaryButton
                  key={sec.id}
                  label={sec.name}
                  selected={effectiveSectionId === sec.id}
                  onPress={() => void handleSelectTimetableSection(sec.id)}
                />
              ))}
            </View>
          </ScrollView>

          <PrimaryButton
            label={t.partD.addPeriodBtn}
            icon="add-circle-outline"
            onPress={() => setAddPeriodOpen(true)}
          />

          <View style={styles.group}>
            {(weekData?.week[0]?.periods ?? []).map((p) => (
              <SurfaceCard key={p.id} tone={p.isBreak ? 'soft' : 'white'}>
                <View style={styles.between}>
                  <View style={styles.flex}>
                    <Text style={[styles.muted, { fontFamily: font('semibold') }]}>
                      {`${p.startTime} – ${p.endTime}`}
                    </Text>
                    <Text style={[styles.heading, { fontFamily: font('semibold') }]}>
                      {p.subject}
                    </Text>
                    <Text style={[styles.muted, { fontFamily: font('regular') }]}>
                      {`${p.teacherName}${p.room ? ` · ${p.room}` : ''}`}
                    </Text>
                  </View>
                  <SecondaryButton
                    label={t.partD.deletePeriodBtn}
                    onPress={() => void handleDeletePeriod(p.id)}
                  />
                </View>
              </SurfaceCard>
            ))}
          </View>
        </>
      ) : null}

      {/* Add Student Sheet */}
      <BottomSheet
        visible={addStudOpen}
        title={t.partD.addStudentTitle}
        onClose={() => setAddStudOpen(false)}
      >
        <FormField
          label={t.partD.admissionIdLabel}
          value={stAdmissionId}
          onChangeText={setStAdmissionId}
        />
        <FormField
          label={t.partD.fullNameLabel}
          value={stFullName}
          onChangeText={setStFullName}
        />
        <FormField
          label={t.partD.rollNumberLabel}
          value={stRoll}
          onChangeText={setStRoll}
        />
        <Text style={[styles.muted, { fontFamily: font('semibold') }]}>{t.partD.sectionLabel}</Text>
        <View style={styles.wrapRow}>
          {(data?.sections ?? []).map((sec) => (
            <SecondaryButton
              key={sec.id}
              label={sec.name}
              selected={effectiveStudentSectionId === sec.id}
              onPress={() => setStSectionId(sec.id)}
            />
          ))}
        </View>
        <FormField
          label={t.partD.guardianNameOptional}
          value={stGuardianName}
          onChangeText={setStGuardianName}
        />
        <FormField
          label={t.partD.guardianMobileOptional}
          value={stGuardianMobile}
          onChangeText={setStGuardianMobile}
          keyboardType="phone-pad"
        />
        <PrimaryButton
          label={t.partD.saveStudentBtn}
          loading={saving}
          onPress={() => void handleAddStudent()}
        />
      </BottomSheet>

      {/* Link Parent Sheet */}
      <BottomSheet
        visible={Boolean(linkStudentId)}
        title={t.partD.linkParentTitle}
        onClose={() => setLinkStudentId(null)}
      >
        <FormField label={t.partD.fullNameLabel} value={lpName} onChangeText={setLpName} />
        <FormField
          label={t.partD.parentMobileLabel}
          value={lpMobile}
          onChangeText={setLpMobile}
          keyboardType="phone-pad"
        />
        <Text style={[styles.muted, { fontFamily: font('semibold') }]}>
          {t.partD.relationshipLabel}
        </Text>
        <View style={styles.rowGap}>
          <View style={styles.flex}>
            <SecondaryButton
              label={t.partD.parentRel}
              selected={lpRel === 'parent'}
              onPress={() => setLpRel('parent')}
            />
          </View>
          <View style={styles.flex}>
            <SecondaryButton
              label={t.partD.guardianRel}
              selected={lpRel === 'guardian'}
              onPress={() => setLpRel('guardian')}
            />
          </View>
        </View>
        <PrimaryButton
          label={t.partD.linkParentBtn}
          loading={saving}
          onPress={() => void handleLinkParent()}
        />
      </BottomSheet>

      {/* Add / Invite Staff Sheet */}
      <BottomSheet
        visible={Boolean(staffSheetMode)}
        title={staffSheetMode === 'invite' ? t.partD.inviteStaffTitle : t.partD.addStaffTitle}
        onClose={() => setStaffSheetMode(null)}
      >
        <FormField label={t.partD.fullNameLabel} value={sfName} onChangeText={setSfName} />
        <FormField
          label={t.partD.parentMobileLabel}
          value={sfMobile}
          onChangeText={setSfMobile}
          keyboardType="phone-pad"
        />
        <Text style={[styles.muted, { fontFamily: font('semibold') }]}>{t.partD.roleLabel}</Text>
        <View style={styles.wrapRow}>
          {(['teacher', 'office', 'support', 'principal', 'owner'] as const).map((r) => (
            <SecondaryButton
              key={r}
              label={roleLabel(r)}
              selected={sfRole === r}
              onPress={() => setSfRole(r)}
            />
          ))}
        </View>
        {staffSheetMode === 'add' ? (
          <FormField
            label={t.partD.designationLabel}
            value={sfDesignation}
            onChangeText={setSfDesignation}
          />
        ) : null}
        <PrimaryButton
          label={staffSheetMode === 'invite' ? t.partD.inviteStaffBtn : t.partD.addStaffBtn}
          loading={saving}
          onPress={() => void handleSaveStaff()}
        />
      </BottomSheet>

      {/* Add Section Sheet */}
      <BottomSheet
        visible={addSecOpen}
        title={t.partD.addSectionTitle}
        onClose={() => setAddSecOpen(false)}
      >
        <FormField
          label={t.partD.gradeNameLabel}
          value={secGrade}
          onChangeText={setSecGrade}
        />
        <FormField
          label={t.partD.sectionLetterLabel}
          value={secLetter}
          onChangeText={setSecLetter}
        />
        <PrimaryButton
          label={t.partD.addSectionBtn}
          loading={saving}
          onPress={() => void handleAddSection()}
        />
      </BottomSheet>

      {/* Assign Teacher Sheet */}
      <BottomSheet
        visible={Boolean(assignSecId)}
        title={t.partD.assignTeacherTitle}
        onClose={() => setAssignSecId(null)}
      >
        <View style={styles.group}>
          {teachers.map((tc) => (
            <SecondaryButton
              key={tc.personId}
              label={tc.fullName}
              icon="person-outline"
              onPress={() => void handleAssignTeacher(tc.personId)}
            />
          ))}
        </View>
      </BottomSheet>

      {/* Add Period Sheet */}
      <BottomSheet
        visible={addPeriodOpen}
        title={t.partD.addPeriodTitle}
        onClose={() => setAddPeriodOpen(false)}
      >
        <FormField
          label={t.partD.periodNumLabel}
          value={pNum}
          onChangeText={setPNum}
          keyboardType="numeric"
        />
        <View style={styles.rowGap}>
          <View style={styles.flex}>
            <FormField label={t.partD.startTimeLabel} value={pStart} onChangeText={setPStart} />
          </View>
          <View style={styles.flex}>
            <FormField label={t.partD.endTimeLabel} value={pEnd} onChangeText={setPEnd} />
          </View>
        </View>
        <FormField label={t.partD.subjectLabel} value={pSubject} onChangeText={setPSubject} />
        <FormField label={t.partD.roomOptionalLabel} value={pRoom} onChangeText={setPRoom} />
        <Text style={[styles.muted, { fontFamily: font('semibold') }]}>
          {t.partD.teacherLabel}
        </Text>
        <View style={styles.wrapRow}>
          {teachers.map((tc) => (
            <SecondaryButton
              key={tc.personId}
              label={tc.fullName}
              selected={effectiveTeacherId === tc.personId}
              onPress={() => setPTeacherId(tc.personId)}
            />
          ))}
        </View>
        <PrimaryButton
          label={t.partD.addPeriodBtn}
          loading={saving}
          onPress={() => void handleAddPeriod()}
        />
      </BottomSheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  group: { gap: LAYOUT.insideGap },
  rowGap: { flexDirection: 'row', gap: LAYOUT.insideGap },
  wrapRow: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.xs },
  between: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  heading: { fontSize: FONT_SIZES.heading, color: COLORS.ink },
  body: { fontSize: FONT_SIZES.body, lineHeight: 24, color: COLORS.ink },
  muted: { fontSize: FONT_SIZES.label, color: COLORS.muted },
});
