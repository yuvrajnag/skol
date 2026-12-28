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
import { FAMILY_BRAND } from '../config/brand';

export default function FamilySignInScreen() {
  const router = useRouter();
  const { api, signIn, refreshVersion } = useApp();
  const { t, font } = useI18n();

  const [roleChoice, setRoleChoice] = useState<'guardian' | 'student' | null>(null);
  const [people, setPeople] = useState<DemoPersona[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);

  const loadPeople = useCallback(async () => {
    try {
      const res = await api.getDemoPeople('family');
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
      .getDemoPeople('family')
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

  const handlePickPerson = (persona: DemoPersona) => {
    signIn(persona);
    if (persona.role === 'student') {
      router.replace('/student');
    } else {
      router.replace('/parent');
    }
  };

  const filteredPeople = roleChoice
    ? people.filter((p) => p.role === roleChoice)
    : [];

  return (
    <Screen
      onBack={roleChoice ? () => setRoleChoice(null) : undefined}
      onOpenProfile={() => setProfileOpen(true)}
      refreshing={loading}
      onRefresh={() => void loadPeople()}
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
        <Text style={[styles.appName, { fontFamily: font('bold') }]}>{FAMILY_BRAND.appName}</Text>
        <Text style={[styles.prompt, { fontFamily: font('regular') }]}>
          {roleChoice === 'guardian'
            ? t.signIn.pickParent
            : roleChoice === 'student'
              ? t.signIn.pickStudent
              : t.signIn.familyPrompt}
        </Text>
      </View>

      {!roleChoice ? (
        <View style={styles.choiceStack}>
          <Pressable
            accessibilityRole="button"
            onPress={() => setRoleChoice('guardian')}
            style={({ pressed }) => [styles.bigChoice, pressed && styles.bigChoicePressed]}
          >
            <View style={styles.choiceIcon}>
              <Ionicons name="people" size={26} color={COLORS.orange} />
            </View>
            <Text style={[styles.bigChoiceLabel, { fontFamily: font('semibold') }]}>
              {t.signIn.iAmParent}
            </Text>
            <Ionicons name="chevron-forward" size={22} color={COLORS.orange} />
          </Pressable>

          <Pressable
            accessibilityRole="button"
            onPress={() => setRoleChoice('student')}
            style={({ pressed }) => [styles.bigChoice, pressed && styles.bigChoicePressed]}
          >
            <View style={styles.choiceIcon}>
              <Ionicons name="school" size={26} color={COLORS.orange} />
            </View>
            <Text style={[styles.bigChoiceLabel, { fontFamily: font('semibold') }]}>
              {t.signIn.iAmStudent}
            </Text>
            <Ionicons name="chevron-forward" size={22} color={COLORS.orange} />
          </Pressable>
        </View>
      ) : (
        <View style={styles.choiceStack}>
          {loading && filteredPeople.length === 0 ? <LoadingState /> : null}
          {error && filteredPeople.length === 0 ? (
            <ErrorState message={error} onRetry={() => void loadPeople()} />
          ) : null}

          {filteredPeople.map((person) => (
            <Pressable
              key={`${person.personId}-${person.role}`}
              accessibilityRole="button"
              onPress={() => handlePickPerson(person)}
              style={({ pressed }) => [styles.personRow, pressed && styles.bigChoicePressed]}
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
      )}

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
  choiceStack: {
    gap: LAYOUT.insideGap,
  },
  bigChoice: {
    minHeight: 76,
    flexDirection: 'row',
    alignItems: 'center',
    gap: LAYOUT.insideGap,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    borderRadius: LAYOUT.cardRadius,
    borderWidth: 1,
    borderColor: COLORS.line,
    backgroundColor: COLORS.white,
  },
  bigChoicePressed: {
    backgroundColor: COLORS.orangeSoft,
    borderColor: COLORS.orange,
  },
  choiceIcon: {
    width: 48,
    height: 48,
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
