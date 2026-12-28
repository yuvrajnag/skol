import { COLORS, FONT_SIZES, LAYOUT } from '@schoolchapter/ui';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { STAFF_BRAND } from '../config/brand';

export default function StaffSignInShell() {
  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.inner}>
        <Text style={styles.title}>{STAFF_BRAND.appName}</Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.white },
  inner: { flex: 1, padding: LAYOUT.screenPadding, justifyContent: 'center' },
  title: {
    fontFamily: 'PlusJakartaSans_700Bold',
    fontSize: FONT_SIZES.title,
    color: COLORS.ink,
  },
});
