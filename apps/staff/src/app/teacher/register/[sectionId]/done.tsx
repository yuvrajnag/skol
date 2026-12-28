import {
  COLORS,
  FONT_SIZES,
  LAYOUT,
  PrimaryButton,
  QuietButton,
  Screen,
  SentTick,
  useI18n,
} from '@schoolchapter/ui';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

export default function TeacherDoneScreen() {
  const router = useRouter();
  const { sectionId, mode, notices } = useLocalSearchParams<{
    sectionId: string;
    mode?: string;
    notices?: string;
  }>();
  const { t, font, interpolate } = useI18n();

  const noticeCount = Number(notices ?? 0);
  let headline = t.teacher.doneNoAbsence;
  if (mode === 'offline') {
    headline = t.teacher.doneOffline;
  } else if (mode === 'incomplete') {
    headline = t.teacher.doneIncomplete;
  } else if (noticeCount === 1) {
    headline = t.teacher.doneParentsOne;
  } else if (noticeCount > 1) {
    headline = interpolate(t.teacher.doneParentsMany, { count: noticeCount });
  }

  return (
    <Screen
      footer={
        <PrimaryButton
          label={t.teacher.backHome}
          onPress={() => router.replace('/teacher')}
        />
      }
    >
      <View style={styles.center}>
        <SentTick />
        <Text style={[styles.title, { fontFamily: font('bold') }]}>
          {mode === 'offline' ? t.common.notSentYet : t.teacher.doneTitle}
        </Text>
        <Text style={[styles.message, { fontFamily: font('regular') }]}>{headline}</Text>

        {mode !== 'offline' && sectionId ? (
          <QuietButton
            label={t.teacher.fixMistake}
            tone="accent"
            icon="create-outline"
            onPress={() => router.replace(`/teacher/register/${sectionId}/fix`)}
          />
        ) : null}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: {
    paddingTop: LAYOUT.groupGap,
    alignItems: 'center',
    gap: LAYOUT.insideGap,
  },
  title: {
    fontSize: FONT_SIZES.title,
    color: COLORS.ink,
    textAlign: 'center',
  },
  message: {
    fontSize: FONT_SIZES.body,
    lineHeight: 26,
    color: COLORS.muted,
    textAlign: 'center',
  },
});
