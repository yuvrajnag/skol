import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useI18n } from '../i18n';
import { COLORS, FONT_SIZES, LAYOUT, SPACING } from '../tokens';

/**
 * Calm white screen shell with golden-ratio 21 dp sides, optional top bar
 * (Back + single Profile button), pull-to-refresh, and optional bottom primary slot.
 */
export function Screen({
  title,
  subtitle,
  heroHeader,
  onBack,
  onOpenProfile,
  refreshing = false,
  onRefresh,
  offlineBanner,
  footer,
  bottomTabs,
  scroll = true,
  children,
}: {
  title?: string;
  subtitle?: string;
  heroHeader?: React.ReactNode;
  onBack?: () => void;
  onOpenProfile?: () => void;
  refreshing?: boolean;
  onRefresh?: () => void;
  offlineBanner?: React.ReactNode;
  footer?: React.ReactNode;
  bottomTabs?: React.ReactNode;
  scroll?: boolean;
  children: React.ReactNode;
}) {
  const { font, t } = useI18n();
  const { width } = useWindowDimensions();
  const isDesktop = width >= 960;

  const header =
    !heroHeader && (title || onBack || onOpenProfile) ? (
      <View style={styles.topBar}>
        <View style={styles.leftRow}>
          {onBack ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t.common.back}
              onPress={onBack}
              style={styles.iconButton}
            >
              <Ionicons name="arrow-back" size={22} color={COLORS.ink} />
              <Text style={[styles.iconButtonLabel, { fontFamily: font('medium') }]}>
                {t.common.back}
              </Text>
            </Pressable>
          ) : (
            <View style={styles.titleBlock}>
              {title ? (
                <Text style={[styles.title, { fontFamily: font('bold') }]}>{title}</Text>
              ) : null}
              {subtitle ? (
                <Text style={[styles.subtitle, { fontFamily: font('regular') }]}>{subtitle}</Text>
              ) : null}
            </View>
          )}
        </View>

        {onBack && title ? (
          <View style={styles.centerTitle}>
            <Text style={[styles.backTitle, { fontFamily: font('semibold') }]}>{title}</Text>
          </View>
        ) : null}

        {onOpenProfile ? (
          <Pressable
            testID="profile-button"
            accessibilityRole="button"
            accessibilityLabel={t.common.profile}
            onPress={onOpenProfile}
            style={styles.profileButton}
          >
            <Ionicons name="person-circle-outline" size={22} color={COLORS.orange} />
            <Text style={[styles.profileLabel, { fontFamily: font('medium') }]}>
              {t.common.profile}
            </Text>
          </Pressable>
        ) : null}
      </View>
    ) : null;

  const mainColumn = (
    <View style={styles.mainColumn}>
      {header}
      {offlineBanner}
      {scroll ? (
        <ScrollView
          style={styles.flex}
          contentContainerStyle={[
            heroHeader ? styles.scrollContentHero : styles.scrollContent,
            isDesktop && styles.desktopContentContainer,
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          refreshControl={
            onRefresh ? (
              <RefreshControl
                refreshing={refreshing}
                onRefresh={onRefresh}
                tintColor={COLORS.orangeAction}
              />
            ) : undefined
          }
        >
          {heroHeader}
          {heroHeader ? <View style={styles.heroBody}>{children}</View> : children}
        </ScrollView>
      ) : (
        <View style={[styles.flex, styles.nonScrollContent, isDesktop && styles.desktopContentContainer]}>
          {children}
        </View>
      )}
      {footer ? <View style={styles.footer}>{footer}</View> : null}
    </View>
  );

  return (
    <SafeAreaView
      style={[styles.safeArea, heroHeader && !isDesktop ? styles.safeAreaHero : null]}
      edges={['top', 'bottom']}
    >
      {isDesktop && bottomTabs ? (
        <View style={styles.desktopShell}>
          <View style={styles.desktopRail}>{bottomTabs}</View>
          {mainColumn}
        </View>
      ) : (
        <>
          {mainColumn}
          {bottomTabs}
        </>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.white,
  },
  safeAreaHero: {
    backgroundColor: COLORS.orangeHeaderStart,
  },
  flex: {
    flex: 1,
    backgroundColor: COLORS.white,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.xs,
    paddingHorizontal: LAYOUT.screenPadding,
    paddingTop: SPACING.sm,
    paddingBottom: SPACING.sm,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.line,
    backgroundColor: COLORS.white,
  },
  leftRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  titleBlock: {
    flex: 1,
    gap: SPACING.tiny,
  },
  title: {
    fontSize: FONT_SIZES.title,
    color: COLORS.ink,
  },
  subtitle: {
    fontSize: FONT_SIZES.label,
    color: COLORS.muted,
  },
  centerTitle: {
    flex: 2,
    alignItems: 'flex-start',
  },
  backTitle: {
    fontSize: FONT_SIZES.heading,
    color: COLORS.ink,
  },
  iconButton: {
    minHeight: LAYOUT.minTouchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.tiny,
    paddingRight: SPACING.sm,
  },
  iconButtonLabel: {
    fontSize: FONT_SIZES.body,
    color: COLORS.ink,
  },
  profileButton: {
    minHeight: LAYOUT.minTouchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.tiny,
    paddingHorizontal: SPACING.sm,
    borderRadius: LAYOUT.cardRadius,
    backgroundColor: COLORS.orangeSoft,
  },
  profileLabel: {
    fontSize: FONT_SIZES.label,
    color: COLORS.orangeAction,
  },
  scrollContent: {
    paddingHorizontal: LAYOUT.screenPadding,
    paddingTop: SPACING.md,
    paddingBottom: LAYOUT.groupGap,
    gap: LAYOUT.groupGap,
  },
  scrollContentHero: {
    paddingBottom: LAYOUT.groupGap,
    backgroundColor: COLORS.white,
  },
  heroBody: {
    paddingHorizontal: LAYOUT.screenPadding,
    paddingTop: SPACING.sm,
    gap: LAYOUT.groupGap,
  },
  nonScrollContent: {
    paddingHorizontal: LAYOUT.screenPadding,
    paddingTop: SPACING.md,
    gap: LAYOUT.insideGap,
  },
  footer: {
    paddingHorizontal: LAYOUT.screenPadding,
    paddingTop: SPACING.sm,
    paddingBottom: SPACING.md,
    borderTopWidth: 1,
    borderTopColor: COLORS.line,
    backgroundColor: COLORS.white,
    gap: SPACING.xs,
  },
  desktopShell: {
    flex: 1,
    flexDirection: 'row',
    backgroundColor: COLORS.white,
  },
  desktopRail: {
    width: 236,
    borderRightWidth: 1,
    borderRightColor: COLORS.line,
    backgroundColor: COLORS.white,
    paddingVertical: SPACING.md,
    paddingHorizontal: SPACING.sm,
  },
  mainColumn: {
    flex: 1,
    backgroundColor: COLORS.white,
  },
  desktopContentContainer: {
    width: '100%',
    maxWidth: 1080,
    alignSelf: 'center',
  },
});
