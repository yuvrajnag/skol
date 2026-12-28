import { Ionicons } from '@expo/vector-icons';
import {
  COLORS,
  DemoPersona,
  ErrorState,
  FONT_SIZES,
  LAYOUT,
  LoadingState,
  ProfileSheet,
  QuietButton,
  SPACING,
  Screen,
  useApp,
  useI18n,
} from '@schoolchapter/ui';
import { useRouter } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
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
        <View style={styles.mark}>
          <Ionicons name="book" size={24} color={COLORS.orange} />
        </View>
        <Text style={[styles.appName, { fontFamily: font('bold') }]}>{STAFF_BRAND.appName}</Text>
        <Text style={[styles.prompt, { fontFamily: font('regular') }]}>
          {t.signIn.staffPrompt}
        </Text>
      </View>

      {loading && people.length === 0 ? <LoadingState /> : null}
      {error && people.length === 0 ? (
        <ErrorState message={error} onRetry={() => void loadPeople()} />
      ) : null}

      <View style={styles.list}>
        {people.map((person) => (
          <Pressable
            key={`${person.personId}-${person.role}`}
            accessibilityRole="button"
            onPress={() => handleSelect(person)}
            style={({ pressed }) => [styles.personRow, pressed && styles.personRowPressed]}
          >
            <View style={styles.personText}>
              <Text style={[styles.personName, { fontFamily: font('semibold') }]}>
                {person.fullName}
              </Text>
              <Text style={[styles.personSub, { fontFamily: font('regular') }]}>
                {person.subtitle}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={COLORS.orange} />
          </Pressable>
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
    gap: LAYOUT.insideGap,
  },
  mark: {
    width: 48,
    height: 48,
    borderRadius: LAYOUT.cardRadius,
    backgroundColor: COLORS.orangeSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  appName: {
    fontSize: FONT_SIZES.title,
    color: COLORS.ink,
  },
  prompt: {
    fontSize: FONT_SIZES.body,
    color: COLORS.muted,
  },
  list: {
    gap: LAYOUT.insideGap,
  },
  personRow: {
    minHeight: 68,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    borderRadius: LAYOUT.cardRadius,
    borderWidth: 1,
    borderColor: COLORS.line,
    backgroundColor: COLORS.white,
  },
  personRowPressed: {
    backgroundColor: COLORS.orangeSoft,
    borderColor: COLORS.orange,
  },
  personText: {
    flex: 1,
    gap: SPACING.tiny,
  },
  personName: {
    fontSize: FONT_SIZES.heading,
    color: COLORS.ink,
  },
  personSub: {
    fontSize: FONT_SIZES.body,
    color: COLORS.muted,
  },
  demoNote: {
    fontSize: FONT_SIZES.label,
    lineHeight: 21,
    color: COLORS.muted,
  },
});
