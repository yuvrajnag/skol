import { Ionicons } from '@expo/vector-icons';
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
  SHADOWS,
  SPACING,
  Screen,
  triggerLightHaptic,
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
    triggerLightHaptic();
    signIn(persona);
    if (persona.role === 'student') {
      router.replace('/student');
    } else {
      router.replace('/parent');
    }
  };

  const filteredPeople = roleChoice ? people.filter((p) => p.role === roleChoice) : [];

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
        <BookmarkLogoMark size={55} />
        <Text style={[styles.appName, { fontFamily: font('bold') }]}>{FAMILY_BRAND.appName}</Text>
        <Text style={[styles.prompt, { fontFamily: font('medium') }]}>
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
      ) : (
        <View style={styles.listWrap}>
          {loading && filteredPeople.length === 0 ? <LoadingState /> : null}
          {error && filteredPeople.length === 0 ? (
            <ErrorState message={error} onRetry={() => void loadPeople()} />
          ) : null}

          {filteredPeople.map((person, idx) => (
            <DividerRow
              key={`${person.personId}-${person.role}`}
              icon={person.role === 'student' ? 'school-outline' : 'person-outline'}
              title={person.fullName}
              subtitle={person.subtitle}
              isLast={idx === filteredPeople.length - 1}
              onPress={() => handlePickPerson(person)}
            />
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
  listWrap: {
    gap: SPACING.tiny,
  },
  demoNote: {
    fontSize: FONT_SIZES.label,
    lineHeight: 21,
    color: COLORS.muted,
  },
});
