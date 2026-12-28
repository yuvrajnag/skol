import { Stack } from 'expo-router';
import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useI18n } from '../src/i18n';
import { COLORS, FONT_SIZES, SPACING } from '../src/theme/tokens';

export default function HelpScreen() {
  const { t, font } = useI18n();

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <Stack.Screen options={{ title: t.help.title }} />
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={[styles.intro, { fontFamily: font('medium') }]}>{t.help.intro}</Text>

        <View style={styles.block}>
          <Text style={[styles.heading, { fontFamily: font('semibold') }]}>
            {t.help.staffHeading}
          </Text>
          <Text style={[styles.body, { fontFamily: font('regular') }]}>{t.help.staffBody}</Text>
        </View>

        <View style={styles.divider} />

        <View style={styles.block}>
          <Text style={[styles.heading, { fontFamily: font('semibold') }]}>
            {t.help.familyHeading}
          </Text>
          <Text style={[styles.body, { fontFamily: font('regular') }]}>{t.help.familyBody}</Text>
        </View>

        <View style={styles.divider} />

        <View style={styles.block}>
          <Text style={[styles.heading, { fontFamily: font('semibold') }]}>
            {t.help.privacyHeading}
          </Text>
          <Text style={[styles.body, { fontFamily: font('regular') }]}>{t.help.privacyBody}</Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  content: {
    padding: SPACING.lg,
    gap: SPACING.lg,
  },
  intro: {
    fontSize: FONT_SIZES.bodyLarge,
    lineHeight: 26,
    color: COLORS.ink,
  },
  block: {
    gap: SPACING.xs,
  },
  heading: {
    fontSize: FONT_SIZES.bodyLarge,
    color: COLORS.primary,
  },
  body: {
    fontSize: FONT_SIZES.body,
    lineHeight: 24,
    color: COLORS.ink,
  },
  divider: {
    height: 1,
    backgroundColor: COLORS.divider,
  },
});
