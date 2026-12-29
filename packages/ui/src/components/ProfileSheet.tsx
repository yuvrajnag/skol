import { formatSchoolDate } from '@schoolchapter/domain';
import React, { useEffect, useState } from 'react';
import { StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { DemoPersona } from '../api/client';
import { useI18n } from '../i18n';
import { useApp } from '../state/AppContext';
import { COLORS, FONT_SIZES, LAYOUT, SPACING } from '../tokens';
import { triggerSuccessHaptic } from '../utils/haptics';
import { BottomSheet } from './BottomSheet';
import { PrimaryButton, QuietButton, SecondaryButton } from './Buttons';
import { FormField, SurfaceCard } from './Cards';
import { SaveErrorBanner } from './DatePickerField';

/**
 * Single profile sheet holding Language, Change Password, Privacy Policy, Account Deletion Request,
 * Sign out, Sign out on all devices, and __DEV__-only developer controls.
 * In release builds (__DEV__ === false), developer controls are completely unreachable.
 */
export function ProfileSheet({
  visible,
  onClose,
  onSignedOut,
  onOpenPreview,
  onSwitchedWorkspace,
}: {
  visible: boolean;
  onClose: () => void;
  onSignedOut: () => void;
  onOpenPreview?: () => void;
  onSwitchedWorkspace?: (next: DemoPersona) => void;
}) {
  const { language, setLanguage, t, font, interpolate } = useI18n();
  const {
    api,
    session,
    availableContexts,
    demoDate,
    includeFortyStudents,
    serverUrl,
    simulatedOffline,
    switchWorkspace,
    signOut,
    signOutAllDevices,
    setServerUrl,
    setSimulatedOffline,
    triggerRefresh,
  } = useApp();

  const [urlInput, setUrlInput] = useState(serverUrl);
  const [devMessage, setDevMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  // Change password expandable panel
  const [showChangePw, setShowChangePw] = useState(false);
  const [currentPw, setCurrentPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [saving, setSaving] = useState(false);

  // Privacy & account deletion panels
  const [showPrivacy, setShowPrivacy] = useState(false);
  const [showDeletion, setShowDeletion] = useState(false);
  const [deletionReason, setDeletionReason] = useState('');

  useEffect(() => {
    setUrlInput(serverUrl);
  }, [serverUrl, visible]);

  const handleSwitchWorkspace = async (targetContext: 'staff' | 'family') => {
    if (saving) return;
    setSaving(true);
    setSaveError(null);
    try {
      const next = await switchWorkspace(targetContext);
      triggerSuccessHaptic();
      setStatusMessage(t.task4.switchedWorkspaceMsg);
      onClose();
      onSwitchedWorkspace?.(next);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : t.common.serverUnreachableBody);
    } finally {
      setSaving(false);
    }
  };

  const handleSignOut = () => {
    signOut();
    onClose();
    onSignedOut();
  };

  const handleSignOutAll = async () => {
    setSaveError(null);
    try {
      await signOutAllDevices();
      triggerSuccessHaptic();
      onClose();
      onSignedOut();
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : t.common.serverUnreachableBody);
    }
  };

  const handleChangePassword = async () => {
    if (!currentPw || newPw.length < 8 || saving) return;
    setSaving(true);
    setSaveError(null);
    try {
      await api.changePassword({ currentPassword: currentPw, newPassword: newPw });
      triggerSuccessHaptic();
      setCurrentPw('');
      setNewPw('');
      setShowChangePw(false);
      setStatusMessage(t.signIn.passwordUpdatedMsg);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : t.common.serverUnreachableBody);
    } finally {
      setSaving(false);
    }
  };

  const handleSubmitDeletion = async () => {
    if (deletionReason.trim().length < 3 || saving) return;
    setSaving(true);
    setSaveError(null);
    try {
      await api.requestAccountDeletion({ reason: deletionReason.trim() });
      triggerSuccessHaptic();
      setDeletionReason('');
      setShowDeletion(false);
      setStatusMessage(t.signIn.deletionRequestedMsg);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : t.common.serverUnreachableBody);
    } finally {
      setSaving(false);
    }
  };

  const handleDispatchNotices = async () => {
    try {
      const res = await api.devDispatchNoticesNow();
      setDevMessage(interpolate(t.common.sentQueuedNoticesMsg, { count: res.sentCount }));
      triggerRefresh();
    } catch {
      setDevMessage(t.common.serverUnreachableTitle);
    }
  };

  const handleReset = async (nextForty = includeFortyStudents) => {
    try {
      await api.devReset({ demoDate, includeFortyStudentSection: nextForty });
      setDevMessage(t.common.demoDataReset);
      triggerRefresh();
    } catch {
      setDevMessage(t.common.serverUnreachableTitle);
    }
  };

  const handleToggleDate = async () => {
    const nextDate = demoDate === '2027-07-12' ? '2027-07-13' : '2027-07-12';
    try {
      await api.devSetDemoDate(nextDate);
      setDevMessage(
        interpolate(t.common.demoDateUpdated, { date: formatSchoolDate(nextDate, language) }),
      );
      triggerRefresh();
    } catch {
      setDevMessage(t.common.serverUnreachableTitle);
    }
  };

  return (
    <BottomSheet visible={visible} title={t.common.profile} onClose={onClose}>
      {session ? (
        <View style={styles.identityBlock}>
          <Text style={[styles.name, { fontFamily: font('semibold') }]}>{session.fullName}</Text>
          <Text style={[styles.subtitle, { fontFamily: font('regular') }]}>
            {session.subtitle}
          </Text>
        </View>
      ) : null}

      {saveError ? (
        <SaveErrorBanner message={saveError} onDismiss={() => setSaveError(null)} />
      ) : null}

      {statusMessage ? (
        <SurfaceCard tone="soft">
          <Text style={[styles.devNote, { fontFamily: font('semibold') }]}>{statusMessage}</Text>
        </SurfaceCard>
      ) : null}

      <View style={styles.group}>
        <Text style={[styles.label, { fontFamily: font('semibold') }]}>{t.common.language}</Text>
        <View style={styles.langRow}>
          <View style={styles.flex}>
            <SecondaryButton
              label={t.common.english}
              selected={language === 'en'}
              onPress={() => setLanguage('en')}
            />
          </View>
          <View style={styles.flex}>
            <SecondaryButton
              label={t.common.telugu}
              selected={language === 'te'}
              onPress={() => setLanguage('te')}
            />
          </View>
        </View>
      </View>

      {session ? (
        <View style={styles.group}>
          {availableContexts.length > 1 ? (
            <SecondaryButton
              label={
                session.context === 'staff' ? t.task4.switchToParentBtn : t.task4.switchToStaffBtn
              }
              icon="swap-horizontal-outline"
              onPress={() =>
                void handleSwitchWorkspace(session.context === 'staff' ? 'family' : 'staff')
              }
            />
          ) : null}
          {session.role !== 'guardian' ? (
            <>
              <SecondaryButton
                label={t.signIn.changePasswordBtn}
                icon="key-outline"
                onPress={() => setShowChangePw((v) => !v)}
              />
              {showChangePw ? (
                <SurfaceCard tone="soft">
                  <FormField
                    label={t.signIn.currentPasswordLabel}
                    value={currentPw}
                    onChangeText={setCurrentPw}
                    secureTextEntry
                    autoCapitalize="none"
                  />
                  <FormField
                    label={t.signIn.newPasswordLabel}
                    value={newPw}
                    onChangeText={setNewPw}
                    secureTextEntry
                    autoCapitalize="none"
                  />
                  <PrimaryButton
                    label={t.signIn.changePasswordBtn}
                    loading={saving}
                    disabled={!currentPw || newPw.length < 8}
                    onPress={() => void handleChangePassword()}
                  />
                </SurfaceCard>
              ) : null}
            </>
          ) : null}

          <SecondaryButton
            label={t.common.signOut}
            icon="log-out-outline"
            onPress={handleSignOut}
          />
          <QuietButton
            label={t.signIn.signOutAllDevicesBtn}
            icon="phone-portrait-outline"
            onPress={() => void handleSignOutAll()}
          />
        </View>
      ) : null}

      <View style={styles.group}>
        <QuietButton
          label={t.signIn.privacyPolicyBtn}
          icon="shield-checkmark-outline"
          onPress={() => setShowPrivacy((v) => !v)}
        />
        {showPrivacy ? (
          <SurfaceCard tone="soft">
            <Text style={[styles.body, { fontFamily: font('regular') }]}>
              {t.signIn.privacyPolicyBody}
            </Text>
          </SurfaceCard>
        ) : null}

        {session ? (
          <>
            <QuietButton
              label={t.signIn.deleteAccountBtn}
              icon="trash-outline"
              onPress={() => setShowDeletion((v) => !v)}
            />
            {showDeletion ? (
              <SurfaceCard tone="soft">
                <Text style={[styles.subtitle, { fontFamily: font('regular') }]}>
                  {t.signIn.deleteAccountSub}
                </Text>
                <FormField
                  label={t.teacher.reasonLabel}
                  value={deletionReason}
                  onChangeText={setDeletionReason}
                  placeholder={t.signIn.deleteReasonPlaceholder}
                  multiline
                />
                <PrimaryButton
                  label={t.signIn.submitDeletionBtn}
                  loading={saving}
                  disabled={deletionReason.trim().length < 3}
                  onPress={() => void handleSubmitDeletion()}
                />
              </SurfaceCard>
            ) : null}
          </>
        ) : null}
      </View>

      {__DEV__ ? (
        <View style={styles.devSection}>
          <Text style={[styles.devHeading, { fontFamily: font('semibold') }]}>
            {t.common.devTools}
          </Text>

          <View style={styles.devRow}>
            <Text style={[styles.body, { fontFamily: font('regular') }]}>
              {t.common.simulateOffline}
            </Text>
            <Switch
              value={simulatedOffline}
              onValueChange={setSimulatedOffline}
              trackColor={{ false: COLORS.line, true: COLORS.orangeSoft }}
              thumbColor={simulatedOffline ? COLORS.orangeAction : COLORS.muted}
            />
          </View>

          <View style={styles.devRow}>
            <Text style={[styles.body, { fontFamily: font('regular') }]}>
              {t.common.toggleFortyStudents}
            </Text>
            <Switch
              value={includeFortyStudents}
              onValueChange={(val) => {
                void handleReset(val);
              }}
              trackColor={{ false: COLORS.line, true: COLORS.orangeSoft }}
              thumbColor={includeFortyStudents ? COLORS.orangeAction : COLORS.muted}
            />
          </View>

          <View style={styles.group}>
            <Text style={[styles.label, { fontFamily: font('medium') }]}>
              {t.common.serverUrl}
            </Text>
            <TextInput
              value={urlInput}
              onChangeText={setUrlInput}
              autoCapitalize="none"
              autoCorrect={false}
              style={[styles.input, { fontFamily: font('regular') }]}
            />
            <SecondaryButton
              label={t.common.applyUrl}
              onPress={() => {
                void setServerUrl(urlInput);
                setDevMessage(t.common.serverUrlUpdated);
              }}
            />
          </View>

          <SecondaryButton
            label={t.common.sendQueuedNotices}
            icon="send-outline"
            onPress={() => {
              void handleDispatchNotices();
            }}
          />

          <SecondaryButton
            label={`${t.common.demoDateLabel}: ${formatSchoolDate(demoDate, language)}`}
            icon="calendar-outline"
            onPress={() => {
              void handleToggleDate();
            }}
          />

          <SecondaryButton
            label={t.common.resetDemoData}
            icon="refresh-outline"
            onPress={() => {
              void handleReset(false);
            }}
          />

          {onOpenPreview ? (
            <QuietButton
              label={t.common.designPreview}
              tone="accent"
              icon="color-palette-outline"
              onPress={() => {
                onClose();
                onOpenPreview();
              }}
            />
          ) : null}

          {devMessage ? (
            <Text style={[styles.devNote, { fontFamily: font('medium') }]}>{devMessage}</Text>
          ) : null}
        </View>
      ) : null}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  identityBlock: {
    gap: SPACING.tiny,
    paddingBottom: SPACING.sm,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.line,
  },
  name: {
    fontSize: FONT_SIZES.heading,
    color: COLORS.ink,
  },
  subtitle: {
    fontSize: FONT_SIZES.body,
    color: COLORS.muted,
  },
  group: {
    gap: SPACING.xs,
  },
  label: {
    fontSize: FONT_SIZES.label,
    color: COLORS.muted,
  },
  body: {
    fontSize: FONT_SIZES.body,
    color: COLORS.ink,
    flex: 1,
  },
  langRow: {
    flexDirection: 'row',
    gap: LAYOUT.insideGap,
  },
  flex: {
    flex: 1,
  },
  devSection: {
    marginTop: SPACING.sm,
    paddingTop: SPACING.md,
    borderTopWidth: 1,
    borderTopColor: COLORS.line,
    gap: LAYOUT.insideGap,
  },
  devHeading: {
    fontSize: FONT_SIZES.label,
    color: COLORS.orangeAction,
  },
  devRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
    minHeight: LAYOUT.minTouchTarget,
  },
  input: {
    minHeight: LAYOUT.minTouchTarget,
    borderWidth: 1,
    borderColor: COLORS.line,
    borderRadius: LAYOUT.cardRadius,
    paddingHorizontal: SPACING.sm,
    fontSize: FONT_SIZES.body,
    color: COLORS.ink,
    backgroundColor: COLORS.white,
  },
  devNote: {
    fontSize: FONT_SIZES.label,
    color: COLORS.orangeAction,
  },
});
