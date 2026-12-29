import {
  BookmarkLogoMark,
  COLORS,
  DemoPersona,
  DividerRow,
  ErrorState,
  FONT_SIZES,
  LAYOUT,
  LoadingState,
  ProfileSheet,
  QuietButton,
  SPACING,
  Screen,
  triggerLightHaptic,
  useApp,
  useI18n,
} from '@schoolchapter/ui';
import { useRouter } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { STAFF_BRAND } from '../config/brand';

export default function StaffSignInScreen() {
  const router = useRouter();
  const { api, signIn, refreshVersion } = useApp();
  const { t, font } = useI18n();

  const [people, setPeople] = useState<DemoPersona[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);

  const loadPeople = useCallback(async () => {
    try {
      const res = await api.getDemoPeople('staff');
      setPeople(res.people);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.common.serverUnreachableBody);
    } finally {
      setLoading(false);
    }
  }, [api, t.common.serverUnreachableBody]);

  useEffect(() => {
    let active = true;
    void api
      .getDemoPeople('staff')
      .then((res) => {
        if (!active) return;
        setPeople(res.people);
        setError(null);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : t.common.serverUnreachableBody);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [api, refreshVersion, t.common.serverUnreachableBody]);

  const handleSelect = (persona: DemoPersona) => {
    triggerLightHaptic();
    signIn(persona);
    if (persona.role === 'teacher') {
      router.replace('/teacher');
    } else if (persona.role === 'office') {
      router.replace('/office');
    } else {
      router.replace('/leadership');
    }
  };

  return (
    <Screen
      onOpenProfile={() => setProfileOpen(true)}
      refreshing={loading}
      onRefresh={() => {
        void loadPeople();
      }}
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
        <Text style={[styles.prompt, { fontFamily: font('medium') }]}>
          {t.signIn.staffPrompt}
        </Text>
      </View>

      {loading && people.length === 0 ? <LoadingState /> : null}
      {error && people.length === 0 ? (
        <ErrorState message={error} onRetry={() => void loadPeople()} />
      ) : null}

      <View style={styles.list}>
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
            onPress={() => handleSelect(person)}
          />
        ))}
      </View>

      <Text style={[styles.demoNote, { fontFamily: font('regular') }]}>
        {t.common.demoOnlyNote}
      </Text>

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
  list: {
    gap: SPACING.tiny,
  },
  demoNote: {
    fontSize: FONT_SIZES.label,
    lineHeight: 21,
    color: COLORS.muted,
  },
});
