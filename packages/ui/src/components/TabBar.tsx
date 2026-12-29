import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useI18n } from '../i18n';
import { COLORS, LAYOUT, SPACING } from '../tokens';

type IconName = React.ComponentProps<typeof Ionicons>['name'];

export interface TabItem {
  key: string;
  label: string;
  icon: IconName;
  activeIcon?: IconName;
  badgeCount?: number;
}

/**
 * Clean bottom tab bar used when a workspace has 2+ real destinations.
 * Orange indicates active selection; every tab always pairs an icon with a short word.
 */
export function BottomTabBar({
  tabs,
  activeKey,
  onSelect,
}: {
  tabs: TabItem[];
  activeKey: string;
  onSelect: (key: string) => void;
}) {
  const { font } = useI18n();
  const { width } = useWindowDimensions();
  const isDesktop = width >= 960;

  return (
    <View style={isDesktop ? styles.rail : styles.bar}>
      {tabs.map((tab) => {
        const isActive = tab.key === activeKey;
        return (
          <Pressable
            key={tab.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: isActive }}
            onPress={() => onSelect(tab.key)}
            style={({ pressed }) => [
              isDesktop ? styles.railTab : styles.tab,
              isDesktop && isActive && styles.railTabActive,
              pressed && styles.tabPressed,
            ]}
          >
            <View style={[styles.iconWrap, !isDesktop && isActive && styles.iconWrapActive]}>
              <Ionicons
                name={isActive && tab.activeIcon ? tab.activeIcon : tab.icon}
                size={21}
                color={isActive ? COLORS.orangeAction : COLORS.muted}
              />
              {tab.badgeCount && tab.badgeCount > 0 ? (
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>
                    {tab.badgeCount > 9 ? '9+' : tab.badgeCount}
                  </Text>
                </View>
              ) : null}
            </View>
            <Text
              numberOfLines={1}
              style={[
                isDesktop ? styles.railLabel : styles.label,
                {
                  fontFamily: font(isActive ? 'semibold' : 'medium'),
                  color: isActive ? COLORS.orangeAction : COLORS.muted,
                },
              ]}
            >
              {tab.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderTopColor: COLORS.line,
    backgroundColor: COLORS.white,
    paddingTop: SPACING.xs,
    paddingBottom: SPACING.xs,
    paddingHorizontal: SPACING.xs,
  },
  tab: {
    flex: 1,
    minHeight: LAYOUT.minTouchTarget,
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.tiny,
  },
  tabPressed: {
    opacity: 0.7,
  },
  iconWrap: {
    paddingHorizontal: SPACING.sm,
    paddingVertical: SPACING.tiny,
    borderRadius: LAYOUT.cardRadius,
    position: 'relative',
  },
  iconWrapActive: {
    backgroundColor: COLORS.orangeSoft,
  },
  label: {
    fontSize: 12,
  },
  badge: {
    position: 'absolute',
    top: -2,
    right: 2,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: COLORS.status.absent.text,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  badgeText: {
    color: COLORS.white,
    fontSize: 11,
    fontWeight: '700',
  },
  rail: {
    flexDirection: 'column',
    gap: SPACING.xs,
  },
  railTab: {
    minHeight: LAYOUT.minTouchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    paddingHorizontal: SPACING.sm,
    paddingVertical: SPACING.xs,
    borderRadius: LAYOUT.cardRadius,
  },
  railTabActive: {
    backgroundColor: COLORS.orangeSoft,
  },
  railLabel: {
    fontSize: 15,
  },
});
