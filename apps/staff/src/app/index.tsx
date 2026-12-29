import {
  ActionCard,
  BookmarkLogoMark,
  COLORS,
  DemoPersona,
  DividerRow,
  FONT_SIZES,
  FormField,
  LAYOUT,
  PrimaryButton,
  ProfileSheet,
  QuietButton,
  SPACING,
  SaveErrorBanner,
  Screen,
  SegmentedTabs,
  SurfaceCard,
  triggerLightHaptic,
  triggerSuccessHaptic,
  useApp,
  useI18n,
} from '@schoolchapter/ui';
import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { STAFF_BRAND } from '../config/brand';

type StaffAuthMode = 'login' | 'invite' | 'register';

export default function StaffSignInScreen() {
  const router = useRouter();
  const { api, deviceId, signInWithToken, refreshVersion } = useApp();
  const { t, font, interpolate } = useI18n();

  const [mode, setMode] = useState<StaffAuthMode>('login');
  const [people, setPeople] = useState<DemoPersona[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);

  // Staff mobile + password + new-device OTP state
  const [mobileNumber, setMobileNumber] = useState('');
  const [password, setPassword] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [needsDeviceOtp, setNeedsDeviceOtp] = useState(false);
  const [devOtpCode, setDevOtpCode] = useState<string | null>(null);
  const [otp, setOtp] = useState('');

  // Self-service school registration state
  const [schoolName, setSchoolName] = useState('');
  const [schoolCode, setSchoolCode] = useState('');
  const [branchName, setBranchName] = useState('');
  const [city, setCity] = useState('');
  const [ownerName, setOwnerName] = useState('');

  useEffect(() => {
    if (!__DEV__) return;
    let active = true;
    void api
      .getDemoPeople('staff')
      .then((res) => {
        if (active) setPeople(res.people);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [api, refreshVersion]);

  const routeByRole = (role: DemoPersona['role']) => {
    if (role === 'teacher') router.replace('/teacher');
    else if (role === 'office') router.replace('/office');
    else if (role === 'support') router.replace('/employee');
    else router.replace('/leadership');
  };

  const handleStaffLogin = async () => {
    if (mobileNumber.trim().length < 8 || !password || loading) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.staffLogin({
        mobileNumber: mobileNumber.trim(),
        password,
        deviceId,
      });
      if (res.requiresDeviceOtp) {
        setNeedsDeviceOtp(true);
        setDevOtpCode(res.devOtpCode ?? null);
        if (res.devOtpCode) setOtp(res.devOtpCode);
        triggerLightHaptic();
      } else if (res.token && res.session) {
        await signInWithToken(res.token, res.session);
        triggerSuccessHaptic();
        routeByRole(res.session.role);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : t.common.serverUnreachableBody);
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyDeviceOtp = async () => {
    if (otp.trim().length < 4 || loading) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.staffVerifyDeviceOtp({
        mobileNumber: mobileNumber.trim(),
        otp: otp.trim(),
        deviceId,
      });
      await signInWithToken(res.token, res.session);
      triggerSuccessHaptic();
      routeByRole(res.session.role);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.common.serverUnreachableBody);
    } finally {
      setLoading(false);
    }
  };

  const handleAcceptInvite = async () => {
    if (!inviteCode.trim() || mobileNumber.trim().length < 8 || password.length < 8 || loading) {
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await api.staffAcceptInvite({
        inviteCode: inviteCode.trim(),
        mobileNumber: mobileNumber.trim(),
        password,
        deviceId,
      });
      await signInWithToken(res.token, res.session);
      triggerSuccessHaptic();
      routeByRole(res.session.role);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.common.serverUnreachableBody);
    } finally {
      setLoading(false);
    }
  };

  const handleRegisterSchool = async () => {
    if (
      schoolName.trim().length < 3 ||
      branchName.trim().length < 2 ||
      city.trim().length < 2 ||
      ownerName.trim().length < 2 ||
      mobileNumber.trim().length < 8 ||
      password.length < 8 ||
      loading
    ) {
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await api.registerSchool({
        schoolName: schoolName.trim(),
        schoolCode: schoolCode.trim() || undefined,
        branchName: branchName.trim(),
        city: city.trim(),
        ownerName: ownerName.trim(),
        mobileNumber: mobileNumber.trim(),
        password,
        deviceId,
      });
      await signInWithToken(res.token, res.session);
      triggerSuccessHaptic();
      routeByRole(res.session.role);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.common.serverUnreachableBody);
    } finally {
      setLoading(false);
    }
  };

  const handleDevSelect = async (persona: DemoPersona) => {
    if (!__DEV__ || loading) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.devLogin({
        personId: persona.personId,
        context: 'staff',
        deviceId,
      });
      await signInWithToken(res.token, res.session);
      triggerLightHaptic();
      routeByRole(res.session.role);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.common.serverUnreachableBody);
    } finally {
      setLoading(false);
    }
  };

  const modeItems: { key: StaffAuthMode; label: string }[] = [
    { key: 'login', label: t.signIn.existingStaffTab },
    { key: 'invite', label: t.signIn.acceptInviteTab },
    { key: 'register', label: t.task4.registerSchoolTab },
  ];

  return (
    <Screen
      onOpenProfile={() => setProfileOpen(true)}
      footer={
        <QuietButton
          label={t.common.needHelp}
          icon="help-circle-outline"
          onPress={() => router.push('/help')}
        />
      }
    >
      <View style={styles.brandBlock}>
        <BookmarkLogoMark size={55} />
        <Text style={[styles.appName, { fontFamily: font('bold') }]}>{STAFF_BRAND.appName}</Text>
      </View>

      <SegmentedTabs
        items={modeItems}
        activeKey={mode}
        onSelect={(m) => {
          setMode(m);
          setNeedsDeviceOtp(false);
          setError(null);
        }}
      />

      {error ? <SaveErrorBanner message={error} onDismiss={() => setError(null)} /> : null}

      {mode === 'login' ? (
        <ActionCard>
          <FormField
            label={t.signIn.mobileNumberLabel}
            value={mobileNumber}
            onChangeText={setMobileNumber}
            placeholder={t.signIn.mobileNumberPlaceholder}
            keyboardType="phone-pad"
          />
          {!needsDeviceOtp ? (
            <>
              <FormField
                label={t.signIn.passwordLabel}
                value={password}
                onChangeText={setPassword}
                placeholder={t.signIn.passwordPlaceholder}
                secureTextEntry
                autoCapitalize="none"
              />
              <PrimaryButton
                label={t.signIn.signInBtn}
                loading={loading}
                disabled={mobileNumber.trim().length < 8 || !password}
                onPress={() => void handleStaffLogin()}
              />
            </>
          ) : (
            <>
              {devOtpCode ? (
                <SurfaceCard tone="soft">
                  <Text style={[styles.devNote, { fontFamily: font('semibold') }]}>
                    {interpolate(t.signIn.devOtpNotice, { code: devOtpCode })}
                  </Text>
                </SurfaceCard>
              ) : null}
              <FormField
                label={t.signIn.otpCodeLabel}
                value={otp}
                onChangeText={setOtp}
                placeholder={t.signIn.otpCodePlaceholder}
                keyboardType="numeric"
              />
              <PrimaryButton
                label={t.signIn.verifySignInBtn}
                loading={loading}
                disabled={otp.trim().length < 4}
                onPress={() => void handleVerifyDeviceOtp()}
              />
            </>
          )}
        </ActionCard>
      ) : mode === 'invite' ? (
        <ActionCard>
          <FormField
            label={t.signIn.inviteCodeLabel}
            value={inviteCode}
            onChangeText={setInviteCode}
            placeholder={t.signIn.inviteCodePlaceholder}
            autoCapitalize="characters"
          />
          <FormField
            label={t.signIn.mobileNumberLabel}
            value={mobileNumber}
            onChangeText={setMobileNumber}
            placeholder={t.signIn.mobileNumberPlaceholder}
            keyboardType="phone-pad"
          />
          <FormField
            label={t.signIn.newPasswordLabel}
            value={password}
            onChangeText={setPassword}
            placeholder={t.signIn.passwordPlaceholder}
            secureTextEntry
            autoCapitalize="none"
          />
          <PrimaryButton
            label={t.signIn.acceptInviteBtn}
            loading={loading}
            disabled={!inviteCode.trim() || mobileNumber.trim().length < 8 || password.length < 8}
            onPress={() => void handleAcceptInvite()}
          />
        </ActionCard>
      ) : (
        <ActionCard>
          <FormField
            label={t.task4.schoolNameLabel}
            value={schoolName}
            onChangeText={setSchoolName}
          />
          <FormField
            label={t.signIn.schoolCodeLabel}
            value={schoolCode}
            onChangeText={setSchoolCode}
            placeholder={t.signIn.schoolCodePlaceholder}
            autoCapitalize="characters"
          />
          <FormField
            label={t.task4.branchNameLabel}
            value={branchName}
            onChangeText={setBranchName}
          />
          <FormField label={t.task4.cityLabel} value={city} onChangeText={setCity} />
          <FormField label={t.task4.ownerNameLabel} value={ownerName} onChangeText={setOwnerName} />
          <FormField
            label={t.signIn.mobileNumberLabel}
            value={mobileNumber}
            onChangeText={setMobileNumber}
            placeholder={t.signIn.mobileNumberPlaceholder}
            keyboardType="phone-pad"
          />
          <FormField
            label={t.signIn.newPasswordLabel}
            value={password}
            onChangeText={setPassword}
            placeholder={t.signIn.passwordPlaceholder}
            secureTextEntry
            autoCapitalize="none"
          />
          <PrimaryButton
            label={t.task4.registerSchoolBtn}
            loading={loading}
            disabled={
              schoolName.trim().length < 3 ||
              branchName.trim().length < 2 ||
              city.trim().length < 2 ||
              ownerName.trim().length < 2 ||
              mobileNumber.trim().length < 8 ||
              password.length < 8
            }
            onPress={() => void handleRegisterSchool()}
          />
        </ActionCard>
      )}

      {/* Strictly compiled out in release builds (__DEV__ === false) */}
      {__DEV__ && people.length > 0 ? (
        <View style={styles.devDemoBlock}>
          <Text style={[styles.devHeading, { fontFamily: font('semibold') }]}>
            {t.signIn.devQuickDemoHeading}
          </Text>
          {people.map((person, idx) => (
            <DividerRow
              key={`${person.personId}-${person.role}`}
              icon={
                person.role === 'teacher'
                  ? 'clipboard-outline'
                  : person.role === 'office'
                    ? 'call-outline'
                    : 'school-outline'
              }
              title={person.fullName}
              subtitle={person.subtitle}
              isLast={idx === people.length - 1}
              onPress={() => void handleDevSelect(person)}
            />
          ))}
        </View>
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
  brandBlock: {
    paddingTop: SPACING.sm,
    gap: LAYOUT.insideGap,
  },
  appName: {
    fontSize: FONT_SIZES.hero,
    lineHeight: 46,
    color: COLORS.ink,
  },
  devDemoBlock: {
    paddingTop: SPACING.sm,
    borderTopWidth: 1,
    borderTopColor: COLORS.line,
    gap: SPACING.xs,
  },
  devHeading: {
    fontSize: FONT_SIZES.label,
    color: COLORS.muted,
  },
  devNote: {
    fontSize: FONT_SIZES.label,
    color: COLORS.orangeAction,
  },
});
