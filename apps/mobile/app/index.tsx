import {
  DEFAULT_DEMO_DATE,
  LAKEVIEW_IDS,
  computeOrganisationAttendanceSummary,
  createLakeviewSeedData,
  formatAttendanceRate,
  formatSchoolDate,
} from '@daybook/domain';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { BRAND } from '../src/config/brand';
import { useI18n } from '../src/i18n';
import { COLORS, FONT_SIZES, MIN_TOUCH_TARGET, RADIUS, SPACING } from '../src/theme/tokens';

export default function EntryScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { language, setLanguage, t, font, interpolate } = useI18n();

  const summary = useMemo(() => {
    const seed = createLakeviewSeedData(DEFAULT_DEMO_DATE);
    return computeOrganisationAttendanceSummary(seed, LAKEVIEW_IDS.org, DEFAULT_DEMO_DATE);
  }, []);

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <View style={[styles.header, { paddingTop: Math.max(insets.top, SPACING.lg) + SPACING.md }]}>
        <View style={styles.brandRow}>
          <View style={styles.logoBadge} accessibilityElementsHidden>
            <Text style={[styles.logoText, { fontFamily: font('bold') }]}>{BRAND.logoMark}</Text>
          </View>
          <View style={styles.brandTextWrap}>
            <Text style={[styles.appName, { fontFamily: font('bold') }]}>{BRAND.appName}</Text>
            <Text style={[styles.tagline, { fontFamily: font('regular') }]}>{t.entry.tagline}</Text>
          </View>
        </View>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* Language switcher */}
        <View style={styles.section}>
          <Text style={[styles.sectionLabel, { fontFamily: font('semibold') }]}>
            {t.entry.chooseLanguage}
          </Text>
          <View style={styles.langRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: language === 'en' }}
              onPress={() => setLanguage('en')}
              style={[styles.langButton, language === 'en' && styles.langButtonSelected]}
            >
              <Ionicons
                name={language === 'en' ? 'checkmark-circle' : 'ellipse-outline'}
                size={20}
                color={language === 'en' ? COLORS.primary : COLORS.inkMuted}
              />
              <Text
                style={[
                  styles.langButtonText,
                  { fontFamily: 'NotoSans_600SemiBold' },
                  language === 'en' && styles.langButtonTextSelected,
                ]}
              >
                {t.common.languageEnglish}
              </Text>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: language === 'te' }}
              onPress={() => setLanguage('te')}
              style={[styles.langButton, language === 'te' && styles.langButtonSelected]}
            >
              <Ionicons
                name={language === 'te' ? 'checkmark-circle' : 'ellipse-outline'}
                size={20}
                color={language === 'te' ? COLORS.primary : COLORS.inkMuted}
              />
              <Text
                style={[
                  styles.langButtonText,
                  { fontFamily: 'NotoSansTelugu_600SemiBold' },
                  language === 'te' && styles.langButtonTextSelected,
                ]}
              >
                {t.common.languageTelugu}
              </Text>
            </Pressable>
          </View>
        </View>

        <View style={styles.divider} />

        {/* Phone check & live domain verification */}
        <View style={styles.section}>
          <View style={styles.statusHeaderRow}>
            <Ionicons name="checkmark-circle" size={22} color={COLORS.primary} />
            <Text style={[styles.sectionHeading, { fontFamily: font('semibold') }]}>
              {t.entry.setupReadyTitle}
            </Text>
          </View>
          <Text style={[styles.bodyText, { fontFamily: font('regular') }]}>
            {t.entry.setupReadyBody}
          </Text>
        </View>

        {/* Ruled summary list — Lakeview baseline from @daybook/domain */}
        <View style={styles.registerBox}>
          <RuledRow
            label={t.entry.demoSchoolLabel}
            value={summary.organisationName}
            font={font}
          />
          <RuledRow
            label={t.entry.dateLabel}
            value={formatSchoolDate(summary.date, language)}
            font={font}
          />
          <RuledRow
            label={t.entry.branchesLabel}
            value={String(summary.branches.length)}
            font={font}
          />
          <RuledRow
            label={t.entry.studentsLabel}
            value={String(summary.counts.enrolled)}
            font={font}
          />
          <RuledRow
            label={t.entry.registersLabel}
            value={`${summary.registersSubmitted} / ${summary.sectionsTotal}`}
            font={font}
          />
          <RuledRow
            label={t.entry.attendanceRateLabel}
            value={`${formatAttendanceRate(summary.counts.ratePercent)} (${interpolate(
              t.entry.ofMarkedSuffix,
              { count: summary.counts.markedForRate },
            )})`}
            font={font}
          />
          <RuledRow
            label={t.entry.unmarkedLabel}
            value={String(summary.counts.unmarked)}
            font={font}
            isLast
          />
        </View>

        <View style={styles.noticeBox}>
          <Ionicons name="shield-checkmark-outline" size={20} color={COLORS.primary} />
          <Text style={[styles.noticeText, { fontFamily: font('regular') }]}>
            {t.common.demoNotice}
          </Text>
        </View>
      </ScrollView>

      {/* Bottom thumb-reachable action */}
      <View style={styles.bottomBar}>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/help')}
          style={styles.secondaryAction}
        >
          <Ionicons name="help-circle-outline" size={22} color={COLORS.primary} />
          <Text style={[styles.secondaryActionText, { fontFamily: font('semibold') }]}>
            {t.common.needHelp}
          </Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

function RuledRow({
  label,
  value,
  font,
  isLast = false,
}: {
  label: string;
  value: string;
  font: (weight?: 'regular' | 'medium' | 'semibold' | 'bold') => string;
  isLast?: boolean;
}) {
  return (
    <View style={[styles.ruledRow, !isLast && styles.ruledRowBorder]}>
      <Text style={[styles.ruledLabel, { fontFamily: font('regular') }]}>{label}</Text>
      <Text style={[styles.ruledValue, { fontFamily: font('semibold') }]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  header: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.xl,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  logoBadge: {
    width: 44,
    height: 44,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.selectedSurface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoText: {
    fontSize: 22,
    color: COLORS.primary,
  },
  brandTextWrap: {
    flex: 1,
  },
  appName: {
    fontSize: FONT_SIZES.title,
    color: COLORS.onPrimary,
  },
  tagline: {
    fontSize: FONT_SIZES.body,
    color: COLORS.selectedSurface,
    marginTop: 2,
  },
  scroll: {
    flex: 1,
  },
  content: {
    padding: SPACING.lg,
    gap: SPACING.lg,
  },
  section: {
    gap: SPACING.sm,
  },
  sectionLabel: {
    fontSize: FONT_SIZES.body,
    color: COLORS.ink,
  },
  statusHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  sectionHeading: {
    fontSize: FONT_SIZES.bodyLarge,
    color: COLORS.ink,
    flex: 1,
  },
  bodyText: {
    fontSize: FONT_SIZES.body,
    lineHeight: 24,
    color: COLORS.ink,
  },
  langRow: {
    flexDirection: 'row',
    gap: SPACING.md,
  },
  langButton: {
    flex: 1,
    minHeight: MIN_TOUCH_TARGET,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.divider,
    backgroundColor: COLORS.surface,
  },
  langButtonSelected: {
    backgroundColor: COLORS.selectedSurface,
    borderColor: COLORS.primary,
  },
  langButtonText: {
    fontSize: FONT_SIZES.body,
    color: COLORS.ink,
  },
  langButtonTextSelected: {
    color: COLORS.primary,
  },
  divider: {
    height: 1,
    backgroundColor: COLORS.divider,
  },
  registerBox: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.divider,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.lg,
  },
  ruledRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: SPACING.sm,
    paddingVertical: SPACING.md,
  },
  ruledRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: COLORS.ruledLine,
  },
  ruledLabel: {
    fontSize: FONT_SIZES.body,
    color: COLORS.inkMuted,
  },
  ruledValue: {
    fontSize: FONT_SIZES.body,
    color: COLORS.ink,
    textAlign: 'right',
    flexShrink: 1,
  },
  noticeBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.sm,
    backgroundColor: COLORS.subtleSurface,
    padding: SPACING.md,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.divider,
  },
  noticeText: {
    flex: 1,
    fontSize: FONT_SIZES.body,
    lineHeight: 22,
    color: COLORS.inkMuted,
  },
  bottomBar: {
    padding: SPACING.lg,
    borderTopWidth: 1,
    borderTopColor: COLORS.divider,
    backgroundColor: COLORS.background,
  },
  secondaryAction: {
    minHeight: MIN_TOUCH_TARGET,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
    borderWidth: 1.5,
    borderColor: COLORS.primary,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    backgroundColor: COLORS.surface,
  },
  secondaryActionText: {
    fontSize: FONT_SIZES.body,
    color: COLORS.primary,
  },
});
