import { formatSchoolDate } from '@schoolchapter/domain';
import React, { useEffect, useState } from 'react';
import { StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { useI18n } from '../i18n';
import { useApp } from '../state/AppContext';
import { COLORS, FONT_SIZES, LAYOUT, SPACING } from '../tokens';
import { BottomSheet } from './BottomSheet';
import { QuietButton, SecondaryButton } from './Buttons';

/**
 * Single profile sheet holding Language, Sign out, and __DEV__-only developer controls.
 * In release builds (__DEV__ === false), developer controls are completely unreachable.
 */
export function ProfileSheet({
  visible,
  onClose,
  onSignedOut,
  onOpenPreview,
}: {
  visible: boolean;
  onClose: () => void;
  onSignedOut: () => void;
  onOpenPreview?: () => void;
}) {
  const { language, setLanguage, t, font, interpolate } = useI18n();
  const {
    api,
    session,
    demoDate,
    includeFortyStudents,
    serverUrl,
    simulatedOffline,
    signOut,
    setServerUrl,
    setSimulatedOffline,
    triggerRefresh,
  } = useApp();

  const [urlInput, setUrlInput] = useState(serverUrl);
  const [devMessage, setDevMessage] = useState<string | null>(null);

  useEffect(() => {
    setUrlInput(serverUrl);
  }, [serverUrl, visible]);

  const handleSignOut = () => {
    signOut();
    onClose();
    onSignedOut();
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
        <SecondaryButton
          label={t.common.signOut}
          icon="log-out-outline"
          onPress={handleSignOut}
        />
      ) : null}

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
