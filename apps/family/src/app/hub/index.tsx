import { Ionicons } from '@expo/vector-icons';
import {
  AccessDeniedState,
  BottomTabBar,
  COLORS,
  EmptyState,
  ErrorState,
  FONT_SIZES,
  FamilyExtendedResponse,
  LAYOUT,
  LoadingState,
  SPACING,
  Screen,
  SecondaryButton,
  SectionHeader,
  SurfaceCard,
  TabItem,
  TagChip,
  createExtendedApi,
  useApp,
  useAutoRefresh,
  useI18n,
} from '@schoolchapter/ui';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

type HubTab = 'calendar' | 'syllabus' | 'library' | 'albums';

export default function FamilyExtendedHubScreen() {
  const router = useRouter();
  const { studentId, initialTab } = useLocalSearchParams<{
    studentId?: string;
    initialTab?: string;
  }>();
  const { api, actor, demoDate } = useApp();
  const { font } = useI18n();
  const extApi = useMemo(() => createExtendedApi(api), [api]);

  const [tab, setTab] = useState<HubTab>(
    initialTab === 'syllabus' || initialTab === 'library' || initialTab === 'albums'
      ? initialTab
      : 'calendar',
  );
  const [data, setData] = useState<FamilyExtendedResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!actor || !studentId) return;
    try {
      const res = await extApi.getFamilyExtended(actor, studentId, demoDate);
      setData(res);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load school hub');
    } finally {
      setLoading(false);
    }
  }, [actor, demoDate, extApi, studentId]);

  useAutoRefresh(load, Boolean(actor && studentId), 8000);

  if (!actor || !studentId) {
    return (
      <Screen onBack={() => router.back()}>
        <AccessDeniedState />
      </Screen>
    );
  }

  const isGuardian = actor.activeRole === 'guardian';

  const handleEventAction = async (
    eventId: string,
    action: 'acknowledge' | 'rsvp' | 'consent',
  ) => {
    await extApi.respondToCalendarEvent(actor, eventId, action);
    setFeedback(`Updated ${action} for this event.`);
    await load();
  };

  const handleRequestRemoval = async (albumId: string) => {
    await extApi.requestPhotoRemoval(actor, albumId);
    setFeedback('Photo removal request sent to the school office.');
    await load();
  };

  const tabs: TabItem[] = [
    { key: 'calendar', label: 'Calendar', icon: 'calendar-outline', activeIcon: 'calendar' },
    { key: 'syllabus', label: 'Syllabus', icon: 'list-outline', activeIcon: 'list' },
    { key: 'library', label: 'Notes', icon: 'folder-outline', activeIcon: 'folder' },
    { key: 'albums', label: 'More', icon: 'images-outline', activeIcon: 'images' },
  ];

  return (
    <Screen
      title={
        tab === 'calendar'
          ? 'School Calendar'
          : tab === 'syllabus'
            ? 'Syllabus & Portions'
            : tab === 'library'
              ? 'Study Library'
              : 'Remarks & Photos'
      }
      onBack={() => router.back()}
      refreshing={loading}
      onRefresh={() => void load()}
      bottomTabs={
        <BottomTabBar tabs={tabs} activeKey={tab} onSelect={(k) => setTab(k as HubTab)} />
      }
    >
      {feedback ? (
        <SurfaceCard tone="soft">
          <Text style={[styles.body, { fontFamily: font('semibold'), color: COLORS.orangeAction }]}>
            {feedback}
          </Text>
        </SurfaceCard>
      ) : null}

      {loading && !data ? <LoadingState /> : null}
      {error && !data ? <ErrorState message={error} onRetry={() => void load()} /> : null}

      {/* TAB 1: SCHOOL CALENDAR & EVENTS (Acknowledge / RSVP / Consent) */}
      {data && tab === 'calendar' ? (
        <>
          <SurfaceCard tone="soft">
            <Text style={[styles.mutedSmall, { fontFamily: font('semibold') }]}>
              Next working school day
            </Text>
            <Text style={[styles.heading, { fontFamily: font('bold') }]}>
              {data.nextWorkingDate}
            </Text>
          </SurfaceCard>

          <View style={styles.group}>
            <SectionHeader title="Upcoming calendar & events" icon="calendar-outline" />
            {data.calendarEvents.map((ev) => (
              <SurfaceCard key={ev.id}>
                <View style={styles.betweenRow}>
                  <TagChip
                    label={ev.category.replace('_', ' ')}
                    tone={
                      ev.category === 'holiday'
                        ? 'good'
                        : ev.category === 'exam'
                          ? 'danger'
                          : 'orange'
                    }
                  />
                  <Text style={[styles.dateText, { fontFamily: font('semibold') }]}>{ev.date}</Text>
                </View>
                <Text style={[styles.heading, { fontFamily: font('semibold') }]}>{ev.title}</Text>
                {ev.location ? (
                  <Text style={[styles.mutedSmall, { fontFamily: font('regular') }]}>
                    Location: {ev.location}
                  </Text>
                ) : null}
                {ev.requiredItems.length > 0 ? (
                  <Text style={[styles.mutedSmall, { fontFamily: font('medium') }]}>
                    Bring: {ev.requiredItems.join(', ')}
                  </Text>
                ) : null}
                {isGuardian && ev.category !== 'holiday' ? (
                  <View style={styles.actionRow}>
                    <View style={styles.flex}>
                      <SecondaryButton
                        label={ev.acknowledged ? 'Noted ✓' : 'Acknowledge'}
                        selected={ev.acknowledged}
                        onPress={() => void handleEventAction(ev.id, 'acknowledge')}
                      />
                    </View>
                    {ev.requiresRsvp ? (
                      <View style={styles.flex}>
                        <SecondaryButton
                          label={ev.rsvped ? 'Going ✓' : 'RSVP'}
                          selected={ev.rsvped}
                          onPress={() => void handleEventAction(ev.id, 'rsvp')}
                        />
                      </View>
                    ) : null}
                    {ev.requiresConsent ? (
                      <View style={styles.flex}>
                        <SecondaryButton
                          label={ev.consented ? 'Consent ✓' : 'Give consent'}
                          selected={ev.consented}
                          onPress={() => void handleEventAction(ev.id, 'consent')}
                        />
                      </View>
                    ) : null}
                  </View>
                ) : null}
              </SurfaceCard>
            ))}
          </View>
        </>
      ) : null}

      {/* TAB 2: SYLLABUS & EXAM PORTIONS */}
      {data && tab === 'syllabus' ? (
        <View style={styles.group}>
          <SectionHeader
            title="Chapters & exam portions"
            subtitle="Only teacher-selected chapters are included in the next exam."
            icon="list-outline"
          />
          {data.syllabusChapters.map((ch) => (
            <SurfaceCard key={ch.id}>
              <View style={styles.betweenRow}>
                <TagChip label={ch.subject} tone="orange" />
                <TagChip
                  label={ch.status.replace('_', ' ')}
                  tone={
                    ch.status === 'covered'
                      ? 'good'
                      : ch.status === 'needs_revision'
                        ? 'warn'
                        : 'neutral'
                  }
                />
              </View>
              <Text style={[styles.heading, { fontFamily: font('semibold') }]}>
                Ch {ch.chapterNumber} · {ch.title}
              </Text>
              {ch.includedInNextExam ? (
                <TagChip label="Included in Unit Test 2 portion" icon="ribbon" tone="info" />
              ) : null}
            </SurfaceCard>
          ))}
        </View>
      ) : null}

      {/* TAB 3: STUDY LIBRARY (Notes & PDFs with file size preview) */}
      {data && tab === 'library' ? (
        <View style={styles.group}>
          <SectionHeader title="Study notes & worksheets" icon="folder-outline" />
          {data.studyResources.length === 0 ? (
            <EmptyState message="No study notes shared for this class yet." />
          ) : (
            data.studyResources.map((res) => (
              <SurfaceCard key={res.id}>
                <View style={styles.betweenRow}>
                  <TagChip label={res.subject} tone="orange" />
                  <TagChip label={res.fileSizeLabel} icon="document-outline" tone="neutral" />
                </View>
                <Text style={[styles.heading, { fontFamily: font('semibold') }]}>{res.title}</Text>
                <Text style={[styles.mutedSmall, { fontFamily: font('medium') }]}>
                  {res.chapterTitle}
                </Text>
                <Text style={[styles.body, { fontFamily: font('regular') }]}>{res.summary}</Text>
              </SurfaceCard>
            ))
          )}
        </View>
      ) : null}

      {/* TAB 4: REMARKS & CONTROLLED PHOTO ALBUMS */}
      {data && tab === 'albums' ? (
        <>
          <View style={styles.group}>
            <SectionHeader title="Remarks & achievements" icon="star-outline" />
            {data.remarks.length === 0 ? (
              <EmptyState message="No remarks shared yet." />
            ) : (
              data.remarks.map((rem) => (
                <SurfaceCard key={rem.id}>
                  <TagChip
                    label={rem.category}
                    icon="star"
                    tone={rem.category === 'concern' ? 'warn' : 'good'}
                  />
                  <Text style={[styles.body, { fontFamily: font('regular') }]}>{rem.text}</Text>
                </SurfaceCard>
              ))
            )}
          </View>

          <View style={styles.group}>
            <SectionHeader
              title="Class photo albums"
              subtitle="Media consent verified · no public download links."
              icon="images-outline"
            />
            {data.photoAlbums.map((alb) => (
              <SurfaceCard key={alb.id}>
                <View style={styles.betweenRow}>
                  <Ionicons name="images" size={24} color={COLORS.orange} />
                  <TagChip
                    label={`${alb.photoCount} photos · ${alb.eventDate}`}
                    tone="neutral"
                  />
                </View>
                <Text style={[styles.heading, { fontFamily: font('semibold') }]}>{alb.title}</Text>
                {isGuardian ? (
                  <SecondaryButton
                    label={
                      alb.removalRequested
                        ? 'Removal request sent to office'
                        : 'Request photo removal'
                    }
                    disabled={alb.removalRequested}
                    onPress={() => void handleRequestRemoval(alb.id)}
                  />
                ) : null}
              </SurfaceCard>
            ))}
          </View>
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  group: { gap: LAYOUT.insideGap },
  betweenRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  actionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.xs,
  },
  heading: { fontSize: FONT_SIZES.heading, color: COLORS.ink },
  body: { fontSize: FONT_SIZES.body, lineHeight: 24, color: COLORS.ink },
  mutedSmall: { fontSize: FONT_SIZES.label, color: COLORS.muted },
  dateText: { fontSize: FONT_SIZES.label, color: COLORS.orangeAction },
});
