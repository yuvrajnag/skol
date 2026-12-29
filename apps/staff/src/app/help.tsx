import { COLORS, FONT_SIZES, LAYOUT, Screen, useI18n } from '@schoolchapter/ui';
import { useRouter } from 'expo-router';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

export default function StaffHelpScreen() {
  const router = useRouter();
  const { t, font } = useI18n();

  return (
    <Screen title={t.signIn.staffHelpTitle} onBack={() => router.back()}>
      <View style={styles.block}>
        <Text style={[styles.body, { fontFamily: font('regular') }]}>
          {t.signIn.staffHelpBody}
        </Text>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  block: {
    gap: LAYOUT.insideGap,
  },
  body: {
    fontSize: FONT_SIZES.body,
    lineHeight: 26,
    color: COLORS.ink,
  },
});
