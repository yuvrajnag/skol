import { formatSchoolDate } from '@schoolchapter/domain';
import {
  AccessDeniedState,
  COLORS,
  ErrorState,
  FONT_SIZES,
  LAYOUT,
  LoadingState,
  ProfileSheet,
  SPACING,
  Screen,
  StatusPill,
  StudentOwnDayResponse,
  getStatusColors,
  useApp,
  useAutoRefresh,
  useI18n,
} from '@schoolchapter/ui';
import { useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

function firstNameOf(fullName: string): string {
  return fullName.split(' ')[0] ?? fullName;
}

export default function StudentHomeScreen() {
  const router = useRouter();
  const { api, actor, demoDate } = useApp();
  const { language, t, font, interpolate } = useI18n();

  const [data, setData] = useState<StudentOwnDayResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);

  const loadDay = useCallback(async () => {
    if (!actor) return;
    try {
      const res = await api.getStudentDay(actor, demoDate);
      setData(res);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.common.serverUnreachableBody);
    } finally {
      setLoading(false);
    }
  }, [actor, api, demoDate, t.common.serverUnreachableBody]);

  useAutoRefresh(loadDay, Boolean(actor), 5000);

  if (!actor || actor.activeRole !== 'student') {
    return (
      <Screen onBack={() => router.replace('/')}>
        <AccessDeniedState />
      </Screen>
    );
  }

  const firstName = data
    ? firstNameOf(data.student.preferredName ?? data.student.fullName)
    : '';

  return (
    <Screen
      title={data ? interpolate(t.family.studentGreeting, { name: firstName }) : ''}
      subtitle={
        data
          ? `${data.isSingleBranch ? '' : `${data.branchName} · `}Class ${data.sectionName} · ${formatSchoolDate(demoDate, language)}`
          : formatSchoolDate(demoDate, language)
      }
      onOpenProfile={() => setProfileOpen(true)}
      refreshing={loading}
      onRefresh={() => void loadDay()}
    >
      {loading && !data ? <LoadingState /> : null}
      {error && !data ? <ErrorState message={error} onRetry={() => void loadDay()} /> : null}

      {data ? (
        <View
          style={[
            styles.statusCard,
            { backgroundColor: getStatusColors(data.attendance.status).bg },
          ]}
        >
          <Text style={[styles.label, { fontFamily: font('medium') }]}>
            {t.family.studentTodayLabel}
          </Text>
          <StatusPill status={data.attendance.status} size="large" />
        </View>
      ) : null}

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
  statusCard: {
    padding: LAYOUT.screenPadding,
    borderRadius: LAYOUT.cardRadius,
    gap: SPACING.sm,
  },
  label: {
    fontSize: FONT_SIZES.label,
    color: COLORS.muted,
  },
});
