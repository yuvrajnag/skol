import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useI18n } from '../i18n';
import { COLORS, FONT_SIZES, LAYOUT, SPACING } from '../tokens';
import { PrimaryButton, QuietButton, SecondaryButton } from './Buttons';
import { Screen } from './Screen';
import { SentTick } from './SentTick';
import { StatusPill } from './StatusPill';

/**
 * Step 3 Design Preview showing exact white-and-orange colours,
 * golden-ratio spacing, Plus Jakarta Sans & Noto Sans Telugu type scale,
 * buttons, and all attendance statuses.
 */
export function DesignPreview({
  appName,
  onBack,
}: {
  appName: string;
  onBack?: () => void;
}) {
  const { language, setLanguage, t, font } = useI18n();
  const [tapped, setTapped] = useState(false);

  const swatches = [
    { name: 'white', hex: COLORS.white },
    { name: 'ink', hex: COLORS.ink },
    { name: 'muted', hex: COLORS.muted },
    { name: 'line', hex: COLORS.line },
    { name: 'orange', hex: COLORS.orange },
    { name: 'orangeAction', hex: COLORS.orangeAction },
    { name: 'orangeSoft', hex: COLORS.orangeSoft },
  ];

  return (
    <Screen
      title={t.preview.title}
      subtitle={appName}
      onBack={onBack}
      footer={
        <PrimaryButton
          label={t.preview.samplePrimary}
          icon="checkmark-circle-outline"
          onPress={() => setTapped(true)}
        />
      }
    >
      <View style={styles.langRow}>
        <View style={styles.flex}>
          <SecondaryButton
            label={t.common.english}
            selected={language === 'en'}
            onPress={() => setLanguage('en')}
          />
        </View>
        <View style={styles.flex}>
          <SecondaryButton
            label={t.common.telugu}
            selected={language === 'te'}
            onPress={() => setLanguage('te')}
          />
        </View>
      </View>

      {/* Typography scale */}
      <View style={styles.group}>
        <Text style={[styles.groupLabel, { fontFamily: font('semibold') }]}>
          {t.preview.typeHeading}
        </Text>
        <Text style={[styles.hero, { fontFamily: font('bold') }]}>20 of 22</Text>
        <Text style={[styles.title, { fontFamily: font('bold') }]}>{appName}</Text>
        <Text style={[styles.heading, { fontFamily: font('semibold') }]}>
          Madhapur · Class 7A
        </Text>
        <Text style={[styles.body, { fontFamily: font('regular') }]}>
          Body 16 sp — calm, clear and spacious on 360 dp screens.
        </Text>
        <Text style={[styles.smallLabel, { fontFamily: font('medium') }]}>
          Small label 14 sp · Mon, 12 Jul 2027
        </Text>
      </View>

      {/* Colours */}
      <View style={styles.group}>
        <Text style={[styles.groupLabel, { fontFamily: font('semibold') }]}>
          {t.preview.coloursHeading}
        </Text>
        <View style={styles.swatchList}>
          {swatches.map((swatch) => (
            <View key={swatch.name} style={styles.swatchRow}>
              <View style={[styles.swatchChip, { backgroundColor: swatch.hex }]} />
              <Text style={[styles.body, { fontFamily: font('medium') }]}>{swatch.name}</Text>
              <Text style={[styles.smallLabel, { fontFamily: font('regular') }]}>
                {swatch.hex}
              </Text>
            </View>
          ))}
        </View>
      </View>

      {/* Attendance statuses */}
      <View style={styles.group}>
        <Text style={[styles.groupLabel, { fontFamily: font('semibold') }]}>
          {t.preview.statusesHeading}
        </Text>
        <View style={styles.statusWrap}>
          <StatusPill status="present" size="large" />
          <StatusPill status="late" size="large" />
          <StatusPill status="absent" size="large" />
          <StatusPill status="approved_leave" size="large" />
          <StatusPill status="unmarked" size="large" />
        </View>
      </View>

      {/* Buttons */}
      <View style={styles.group}>
        <Text style={[styles.groupLabel, { fontFamily: font('semibold') }]}>
          {t.preview.buttonsHeading}
        </Text>
        <SecondaryButton
          label={t.preview.sampleSecondary}
          icon="call-outline"
          tone="soft"
          onPress={() => setTapped(true)}
        />
        <QuietButton
          label={t.preview.sampleQuiet}
          onPress={() => setTapped(true)}
        />
        {tapped ? <SentTick /> : null}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  langRow: {
    flexDirection: 'row',
    gap: LAYOUT.insideGap,
  },
  flex: {
    flex: 1,
  },
  group: {
    gap: LAYOUT.insideGap,
  },
  groupLabel: {
    fontSize: FONT_SIZES.label,
    color: COLORS.muted,
  },
  hero: {
    fontSize: FONT_SIZES.hero,
    color: COLORS.ink,
  },
  title: {
    fontSize: FONT_SIZES.title,
    color: COLORS.ink,
  },
  heading: {
    fontSize: FONT_SIZES.heading,
    color: COLORS.ink,
  },
  body: {
    fontSize: FONT_SIZES.body,
    color: COLORS.ink,
    lineHeight: 24,
  },
  smallLabel: {
    fontSize: FONT_SIZES.label,
    color: COLORS.muted,
  },
  swatchList: {
    gap: SPACING.xs,
  },
  swatchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
    paddingVertical: SPACING.xs,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.line,
  },
  swatchChip: {
    width: 34,
    height: 34,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.line,
  },
  statusWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.xs,
  },
});
