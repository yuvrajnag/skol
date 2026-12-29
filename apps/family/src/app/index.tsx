import { Ionicons } from '@expo/vector-icons';
import {
  ActionCard,
  BookmarkLogoMark,
  BottomSheet,
  COLORS,
  DemoPersona,
  DividerRow,
  FONT_SIZES,
  FormField,
  LAYOUT,
  PrimaryButton,
  ProfileSheet,
  QuietButton,
  SHADOWS,
  SPACING,
  SaveErrorBanner,
  Screen,
  SurfaceCard,
  triggerLightHaptic,
  triggerSuccessHaptic,
  useApp,
  useI18n,
} from '@schoolchapter/ui';
import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { FAMILY_BRAND } from '../config/brand';

export default function FamilySignInScreen() {
  const router = useRouter();
  const { api, deviceId, signInWithToken, refreshVersion } = useApp();
  const { t, font, interpolate } = useI18n();

  const [roleChoice, setRoleChoice] = useState<'guardian' | 'student' | null>(null);
  const [people, setPeople] = useState<DemoPersona[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);

  // Parent mobile + OTP + first-sign-in consent state
  const [mobileNumber, setMobileNumber] = useState('');
  const [otpRequested, setOtpRequested] = useState(false);
  const [requiresConsent, setRequiresConsent] = useState(false);
  const [acceptConsent, setAcceptConsent] = useState(false);
  const [devOtpCode, setDevOtpCode] = useState<string | null>(null);
  const [otp, setOtp] = useState('');

  // Student schoolCode + admissionId + password state
  const [schoolCode, setSchoolCode] = useState('');
  const [admissionId, setAdmissionId] = useState('');
  const [password, setPassword] = useState('');

  // Forced temp password change modal for students
  const [forceChangeVisible, setForceChangeVisible] = useState(false);
  const [newPassword, setNewPassword] = useState('');

  useEffect(() => {
    if (!__DEV__) return;
    let active = true;
    void api
      .getDemoPeople('family')
      .then((res) => {
        if (active) setPeople(res.people);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [api, refreshVersion]);

  const handleRequestParentOtp = async () => {
    if (mobileNumber.trim().length < 8 || loading) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.parentRequestOtp({ mobileNumber: mobileNumber.trim() });
      setOtpRequested(true);
      setRequiresConsent(res.requiresConsent);
      setDevOtpCode(res.devOtpCode ?? null);
      if (res.devOtpCode) setOtp(res.devOtpCode);
      triggerLightHaptic();
    } catch (err) {
      setError(err instanceof Error ? err.message : t.common.serverUnreachableBody);
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyParentOtp = async () => {
    if (otp.trim().length < 4 || loading) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.parentVerifyOtp({
        mobileNumber: mobileNumber.trim(),
        otp: otp.trim(),
        acceptConsent: requiresConsent ? acceptConsent : true,
        deviceId,
      });
      await signInWithToken(res.token, res.session);
      triggerSuccessHaptic();
      router.replace('/parent');
    } catch (err) {
      setError(err instanceof Error ? err.message : t.common.serverUnreachableBody);
    } finally {
      setLoading(false);
    }
  };

  const handleStudentLogin = async () => {
    if (!schoolCode.trim() || !admissionId.trim() || !password || loading) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.studentLogin({
        schoolCode: schoolCode.trim(),
        admissionId: admissionId.trim(),
        password,
        deviceId,
      });
      await signInWithToken(res.token, res.session);
      triggerSuccessHaptic();
      if (res.mustChangePassword) {
        setForceChangeVisible(true);
      } else {
        router.replace('/student');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : t.common.serverUnreachableBody);
    } finally {
      setLoading(false);
    }
  };

  const handleCompleteForcePasswordChange = async () => {
    if (newPassword.length < 8 || loading) return;
    setLoading(true);
    setError(null);
    try {
      await api.changePassword({ currentPassword: password, newPassword });
      triggerSuccessHaptic();
      setForceChangeVisible(false);
      router.replace('/student');
    } catch (err) {
      setError(err instanceof Error ? err.message : t.common.serverUnreachableBody);
    } finally {
      setLoading(false);
    }
  };

  const handleDevPickPerson = async (persona: DemoPersona) => {
    if (!__DEV__ || loading) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.devLogin({
        personId: persona.personId,
        context: 'family',
        deviceId,
      });
      await signInWithToken(res.token, res.session);
      triggerLightHaptic();
      if (persona.role === 'student') {
        router.replace('/student');
      } else {
        router.replace('/parent');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : t.common.serverUnreachableBody);
    } finally {
      setLoading(false);
    }
  };

  const filteredDemoPeople = roleChoice ? people.filter((p) => p.role === roleChoice) : [];

  return (
    <Screen
      onBack={
        roleChoice
          ? () => {
              setRoleChoice(null);
              setOtpRequested(false);
              setError(null);
            }
          : undefined
      }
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
        <Text style={[styles.appName, { fontFamily: font('bold') }]}>{FAMILY_BRAND.appName}</Text>
        <Text style={[styles.prompt, { fontFamily: font('medium') }]}>
          {roleChoice === 'guardian'
            ? t.signIn.iAmParent
            : roleChoice === 'student'
              ? t.signIn.iAmStudent
              : t.signIn.familyPrompt}
        </Text>
      </View>

      {error ? <SaveErrorBanner message={error} onDismiss={() => setError(null)} /> : null}

      {!roleChoice ? (
        <View style={styles.choiceStack}>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              triggerLightHaptic();
              setRoleChoice('guardian');
            }}
            style={({ pressed }) => [styles.raisedChoice, pressed && styles.choicePressed]}
          >
            <View style={styles.choiceIcon}>
              <Ionicons name="people" size={26} color={COLORS.orange} />
            </View>
            <Text style={[styles.bigChoiceLabel, { fontFamily: font('bold') }]}>
              {t.signIn.iAmParent}
            </Text>
            <Ionicons name="chevron-forward" size={22} color={COLORS.orangeAction} />
          </Pressable>

          <Pressable
            accessibilityRole="button"
            onPress={() => {
              triggerLightHaptic();
              setRoleChoice('student');
            }}
            style={({ pressed }) => [styles.raisedChoice, pressed && styles.choicePressed]}
          >
            <View style={styles.choiceIcon}>
              <Ionicons name="school" size={26} color={COLORS.orange} />
            </View>
            <Text style={[styles.bigChoiceLabel, { fontFamily: font('bold') }]}>
              {t.signIn.iAmStudent}
            </Text>
            <Ionicons name="chevron-forward" size={22} color={COLORS.orangeAction} />
          </Pressable>
        </View>
      ) : roleChoice === 'guardian' ? (
        <ActionCard>
          <FormField
            label={t.signIn.mobileNumberLabel}
            value={mobileNumber}
            onChangeText={setMobileNumber}
            placeholder={t.signIn.mobileNumberPlaceholder}
            keyboardType="phone-pad"
          />

          {!otpRequested ? (
            <PrimaryButton
              label={t.signIn.sendOtpBtn}
              loading={loading}
              disabled={mobileNumber.trim().length < 8}
              onPress={() => void handleRequestParentOtp()}
            />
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

              {requiresConsent ? (
                <Pressable
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: acceptConsent }}
                  onPress={() => setAcceptConsent((v) => !v)}
                  style={styles.consentRow}
                >
                  <Ionicons
                    name={acceptConsent ? 'checkbox' : 'square-outline'}
                    size={24}
                    color={acceptConsent ? COLORS.status.present.text : COLORS.orange}
                  />
                  <Text style={[styles.consentText, { fontFamily: font('regular') }]}>
                    {t.signIn.parentConsentCheckbox}
                  </Text>
                </Pressable>
              ) : null}

              <PrimaryButton
                label={t.signIn.verifySignInBtn}
                loading={loading}
                disabled={otp.trim().length < 4 || (requiresConsent && !acceptConsent)}
                onPress={() => void handleVerifyParentOtp()}
              />
            </>
          )}
        </ActionCard>
      ) : (
        <ActionCard>
          <FormField
            label={t.signIn.schoolCodeLabel}
            value={schoolCode}
            onChangeText={setSchoolCode}
            placeholder={t.signIn.schoolCodePlaceholder}
            autoCapitalize="characters"
          />
          <FormField
            label={t.signIn.admissionIdLabel}
            value={admissionId}
            onChangeText={setAdmissionId}
            placeholder={t.signIn.admissionIdPlaceholder}
            autoCapitalize="none"
          />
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
            disabled={!schoolCode.trim() || !admissionId.trim() || !password}
            onPress={() => void handleStudentLogin()}
          />
        </ActionCard>
      )}

      {/* Strictly compiled out in release builds (__DEV__ === false) */}
      {__DEV__ && roleChoice && filteredDemoPeople.length > 0 ? (
        <View style={styles.devDemoBlock}>
          <Text style={[styles.devHeading, { fontFamily: font('semibold') }]}>
            {t.signIn.devQuickDemoHeading}
          </Text>
          {filteredDemoPeople.map((person, idx) => (
            <DividerRow
              key={`${person.personId}-${person.role}`}
              icon={person.role === 'student' ? 'school-outline' : 'person-outline'}
              title={person.fullName}
              subtitle={person.subtitle}
              isLast={idx === filteredDemoPeople.length - 1}
              onPress={() => void handleDevPickPerson(person)}
            />
          ))}
        </View>
      ) : null}

      <BottomSheet
        visible={forceChangeVisible}
        title={t.signIn.mustChangePasswordTitle}
        onClose={() => setForceChangeVisible(false)}
      >
        <Text style={[styles.consentText, { fontFamily: font('regular') }]}>
          {t.signIn.mustChangePasswordSub}
        </Text>
        <FormField
          label={t.signIn.newPasswordLabel}
          value={newPassword}
          onChangeText={setNewPassword}
          secureTextEntry
          autoCapitalize="none"
        />
        <PrimaryButton
          label={t.signIn.changePasswordBtn}
          loading={loading}
          disabled={newPassword.length < 8}
          onPress={() => void handleCompleteForcePasswordChange()}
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
  prompt: {
    fontSize: FONT_SIZES.heading,
    color: COLORS.muted,
  },
  choiceStack: {
    gap: SPACING.md,
  },
  raisedChoice: {
    minHeight: 84,
    flexDirection: 'row',
    alignItems: 'center',
    gap: LAYOUT.insideGap,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.md,
    borderRadius: LAYOUT.cardRadius,
    backgroundColor: COLORS.white,
    ...SHADOWS.raised,
  },
  choicePressed: {
    backgroundColor: COLORS.orangeSoft,
  },
  choiceIcon: {
    width: 52,
    height: 52,
    borderRadius: LAYOUT.cardRadius,
    backgroundColor: COLORS.orangeSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bigChoiceLabel: {
    flex: 1,
    fontSize: FONT_SIZES.heading,
    color: COLORS.ink,
  },
  consentRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.sm,
    paddingVertical: SPACING.xs,
  },
  consentText: {
    flex: 1,
    fontSize: FONT_SIZES.label,
    lineHeight: 21,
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
