import { Ionicons } from '@expo/vector-icons';
import { formatSchoolDate, formatShortSchoolDate } from '@schoolchapter/domain';
import {
  AccessDeniedState,
  BottomSheet,
  BottomTabBar,
  COLORS,
  EmptyState,
  ErrorState,
  FONT_SIZES,
  FamilyExtendedResponse,
  LAYOUT,
  LoadingState,
  PrimaryButton,
  SPACING,
  SaveErrorBanner,
  Screen,
  SecondaryButton,
  SectionHeader,
  SegmentedTabs,
  SurfaceCard,
  TabItem,
  TagChip,
  createAdminApi,
  createExtendedApi,
  formatCalendarCategoryLabel,
  formatRemarkCategoryLabel,
  formatSyllabusStatusLabel,
  shareOrDownloadTextDocument,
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
  const { language, t, font, interpolate } = useI18n();
  const extApi = useMemo(() => createExtendedApi(api), [api]);
  const adminApi = useMemo(() => createAdminApi(api), [api]);

  const [tab, setTab] = useState<HubTab>(
    initialTab === 'syllabus' || initialTab === 'library' || initialTab === 'albums'
      ? initialTab
      : 'calendar',
  );
  const [data, setData] = useState<FamilyExtendedResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<{ message: string; retry: () => void } | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [viewer, setViewer] = useState<{
    title: string;
    subtitle: string;
    content: string;
    fileName?: string;
  } | null>(null);

  const load = useCallback(async () => {
    if (!actor || !studentId) return;
    try {
      const res = await extApi.getFamilyExtended(actor, studentId, demoDate);
      setData(res);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.common.serverUnreachableBody);
    } finally {
      setLoading(false);
    }
  }, [actor, demoDate, extApi, studentId, t.common.serverUnreachableBody]);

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
    setSaveError(null);
    try {
      await extApi.respondToCalendarEvent(actor, eventId, action);
      setFeedback(t.hub.eventUpdatedFeedback);
      await load();
    } catch (err) {
      setSaveError({
        message: err instanceof Error ? err.message : t.common.serverUnreachableBody,
        retry: () => void handleEventAction(eventId, action),
      });
    }
  };

  const handleOpenResource = async (res: FamilyExtendedResponse['studyResources'][number]) => {
    const idMatch = /(file_[a-zA-Z0-9_]+)/.exec(res.fileSizeLabel);
    if (idMatch) {
      try {
        const fetched = await adminApi.getUploadedFile(idMatch[1]!);
        setViewer({
          title: res.title,
          subtitle: `${res.subject} · ${res.chapterTitle}`,
          content: fetched.textPreview ?? `${fetched.fileName} (${res.fileSizeLabel})\n\n${res.summary}`,
          fileName: fetched.fileName,
        });
        return;
      } catch {
        // Fall through to summary preview
      }
    }
    setViewer({
      title: res.title,
      subtitle: `${res.subject} · ${res.chapterTitle} (${res.fileSizeLabel})`,
      content: res.summary,
      fileName: `${res.title.replace(/\s+/g, '-')}.txt`,
    });
  };

  const handleOpenAlbum = (alb: FamilyExtendedResponse['photoAlbums'][number]) => {
    setViewer({
      title: alb.title,
      subtitle: interpolate(t.hub.photosWithDate, {
        count: alb.photoCount,
        date: formatShortSchoolDate(alb.eventDate, language),
      }),
      content: t.hub.photoAlbumsSub,
    });
  };

  const handleRequestRemoval = async (albumId: string) => {
    setSaveError(null);
    try {
      await extApi.requestPhotoRemoval(actor, albumId);
      setFeedback(t.hub.photoRemovalFeedback);
      await load();
    } catch (err) {
      setSaveError({
        message: err instanceof Error ? err.message : t.common.serverUnreachableBody,
        retry: () => void handleRequestRemoval(albumId),
      });
    }
  };

  // Preserve the role's EXACT bottom navigation bar (never swap tabs!)
  const roleTabs: TabItem[] = isGuardian
    ? [
        { key: 'today', label: t.tabs.today, icon: 'today-outline', activeIcon: 'today' },
        { key: 'diary', label: t.tabs.diary, icon: 'book-outline', activeIcon: 'book' },
        { key: 'fees', label: t.tabs.fees, icon: 'wallet-outline', activeIcon: 'wallet' },
        { key: 'results', label: t.tabs.results, icon: 'ribbon-outline', activeIcon: 'ribbon' },
        { key: 'inbox', label: t.tabs.inbox, icon: 'mail-outline', activeIcon: 'mail' },
      ]
    : [
        { key: 'today', label: t.tabs.today, icon: 'today-outline', activeIcon: 'today' },
        { key: 'study', label: t.tabs.study, icon: 'book-outline', activeIcon: 'book' },
        { key: 'schedule', label: t.tabs.schedule, icon: 'time-outline', activeIcon: 'time' },
        { key: 'results', label: t.tabs.results, icon: 'ribbon-outline', activeIcon: 'ribbon' },
      ];

  const sectionItems: { key: HubTab; label: string }[] = [
    { key: 'calendar', label: t.hub.tabCalendar },
    { key: 'syllabus', label: t.hub.tabSyllabus },
    { key: 'library', label: t.hub.tabNotes },
    { key: 'albums', label: t.hub.tabAlbums },
  ];

  return (
    <Screen
      title={
        tab === 'calendar'
          ? t.hub.calendarTitle
          : tab === 'syllabus'
            ? t.hub.syllabusTitle
            : tab === 'library'
              ? t.hub.libraryTitle
              : t.hub.albumsTitle
      }
      onBack={() => router.back()}
      refreshing={loading}
      onRefresh={() => void load()}
      bottomTabs={
        <BottomTabBar
          tabs={roleTabs}
          activeKey="today"
          onSelect={(k) => router.replace(isGuardian ? `/parent?tab=${k}` : `/student?tab=${k}`)}
        />
      }
    >
      <SegmentedTabs items={sectionItems} activeKey={tab} onSelect={setTab} />

      {saveError ? (
        <SaveErrorBanner
          message={saveError.message}
          onRetry={saveError.retry}
          onDismiss={() => setSaveError(null)}
        />
      ) : null}

      {feedback ? (
        <SurfaceCard tone="soft">
          <Text style={[styles.body, { fontFamily: font('semibold'), color: COLORS.orangeAction }]}>
            {feedback}
          </Text>
        </SurfaceCard>
      ) : null}

      {loading && !data ? <LoadingState /> : null}
      {error && !data ? <ErrorState message={error} onRetry={() => void load()} /> : null}

      {/* SECTION 1: SCHOOL CALENDAR */}
      {data && tab === 'calendar' ? (
        <>
          <SurfaceCard tone="soft">
            <Text style={[styles.mutedSmall, { fontFamily: font('semibold') }]}>
              {t.hub.nextWorkingDay}
            </Text>
            <Text style={[styles.heading, { fontFamily: font('bold') }]}>
              {formatSchoolDate(data.nextWorkingDate, language)}
            </Text>
          </SurfaceCard>

          <View style={styles.group}>
            <SectionHeader title={t.hub.upcomingCalendar} icon="calendar-outline" />
            {data.calendarEvents.map((ev) => (
              <SurfaceCard key={ev.id}>
                <View style={styles.betweenRow}>
                  <TagChip
                    label={formatCalendarCategoryLabel(ev.category, t)}
                    tone={
                      ev.category === 'holiday'
                        ? 'good'
                        : ev.category === 'exam'
                          ? 'danger'
                          : 'orange'
                    }
                  />
                  <Text style={[styles.dateText, { fontFamily: font('semibold') }]}>
                    {formatShortSchoolDate(ev.date, language)}
                  </Text>
                </View>
                <Text style={[styles.heading, { fontFamily: font('semibold') }]}>{ev.title}</Text>
                {ev.location ? (
                  <Text style={[styles.mutedSmall, { fontFamily: font('regular') }]}>
                    {interpolate(t.hub.locationWithVal, { location: ev.location })}
                  </Text>
                ) : null}
                {ev.requiredItems.length > 0 ? (
                  <Text style={[styles.mutedSmall, { fontFamily: font('medium') }]}>
                    {interpolate(t.hub.bringWithVal, { items: ev.requiredItems.join(', ') })}
                  </Text>
                ) : null}
                {isGuardian && ev.category !== 'holiday' ? (
                  <View style={styles.actionRow}>
                    <View style={styles.flex}>
                      <SecondaryButton
                        label={ev.acknowledged ? t.hub.notedCheck : t.hub.acknowledge}
                        selected={ev.acknowledged}
                        onPress={() => void handleEventAction(ev.id, 'acknowledge')}
                      />
                    </View>
                    {ev.requiresRsvp ? (
                      <View style={styles.flex}>
                        <SecondaryButton
                          label={ev.rsvped ? t.hub.goingCheck : t.hub.rsvp}
                          selected={ev.rsvped}
                          onPress={() => void handleEventAction(ev.id, 'rsvp')}
                        />
                      </View>
                    ) : null}
                    {ev.requiresConsent ? (
                      <View style={styles.flex}>
                        <SecondaryButton
                          label={ev.consented ? t.hub.consentCheck : t.hub.giveConsent}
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

      {/* SECTION 2: SYLLABUS */}
      {data && tab === 'syllabus' ? (
        <View style={styles.group}>
          <SectionHeader
            title={t.hub.chaptersPortionsHeading}
            subtitle={t.hub.chaptersPortionsSub}
            icon="list-outline"
          />
          {data.syllabusChapters.map((ch) => (
            <SurfaceCard key={ch.id}>
              <View style={styles.betweenRow}>
                <TagChip label={ch.subject} tone="orange" />
                <TagChip
                  label={formatSyllabusStatusLabel(ch.status, t)}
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
                {interpolate(t.hub.chapterItemTitle, {
                  num: ch.chapterNumber,
                  title: ch.title,
                })}
              </Text>
              {ch.includedInNextExam ? (
                <TagChip label={t.hub.includedInUt2} icon="ribbon" tone="info" />
              ) : null}
            </SurfaceCard>
          ))}
        </View>
      ) : null}

      {/* SECTION 3: STUDY LIBRARY */}
      {data && tab === 'library' ? (
        <View style={styles.group}>
          <SectionHeader title={t.hub.studyNotesHeading} icon="folder-outline" />
          {data.studyResources.length === 0 ? (
            <EmptyState message={t.hub.noStudyNotes} />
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
                <SecondaryButton
                  label={t.partD.openItemBtn}
                  icon="document-text-outline"
                  tone="soft"
                  onPress={() => void handleOpenResource(res)}
                />
              </SurfaceCard>
            ))
          )}
        </View>
      ) : null}

      {/* SECTION 4: REMARKS & PHOTO ALBUMS */}
      {data && tab === 'albums' ? (
        <>
          <View style={styles.group}>
            <SectionHeader title={t.hub.remarksAchievements} icon="star-outline" />
            {data.remarks.length === 0 ? (
              <EmptyState message={t.hub.noRemarksYet} />
            ) : (
              data.remarks.map((rem) => (
                <SurfaceCard key={rem.id}>
                  <TagChip
                    label={formatRemarkCategoryLabel(rem.category, t)}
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
              title={t.hub.classPhotoAlbums}
              subtitle={t.hub.photoAlbumsSub}
              icon="images-outline"
            />
            {data.photoAlbums.map((alb) => (
              <SurfaceCard key={alb.id}>
                <View style={styles.betweenRow}>
                  <Ionicons name="images" size={24} color={COLORS.orange} />
                  <TagChip
                    label={interpolate(t.hub.photosWithDate, {
                      count: alb.photoCount,
                      date: formatShortSchoolDate(alb.eventDate, language),
                    })}
                    tone="neutral"
                  />
                </View>
                <Text style={[styles.heading, { fontFamily: font('semibold') }]}>{alb.title}</Text>
                <SecondaryButton
                  label={t.partD.openItemBtn}
                  icon="images-outline"
                  tone="soft"
                  onPress={() => handleOpenAlbum(alb)}
                />
                {isGuardian ? (
                  <SecondaryButton
                    label={
                      alb.removalRequested ? t.hub.removalRequestSent : t.hub.requestPhotoRemoval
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

      {/* Document / Photo Viewer BottomSheet */}
      <BottomSheet
        visible={Boolean(viewer)}
        title={viewer?.title ?? t.partD.documentViewerTitle}
        onClose={() => setViewer(null)}
      >
        {viewer ? (
          <>
            <Text style={[styles.mutedSmall, { fontFamily: font('semibold') }]}>
              {viewer.subtitle}
            </Text>
            <SurfaceCard tone="soft">
              <Text style={[styles.body, { fontFamily: font('regular') }]}>{viewer.content}</Text>
            </SurfaceCard>
            {viewer.fileName ? (
              <PrimaryButton
                label={t.partD.shareOrSaveBtn}
                icon="share-outline"
                onPress={() =>
                  void shareOrDownloadTextDocument(viewer.fileName!, `${viewer.title}\n\n${viewer.content}`)
                }
              />
            ) : null}
          </>
        ) : null}
      </BottomSheet>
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
