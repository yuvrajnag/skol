import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useRef } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useI18n } from '../i18n';
import { COLORS, FONT_SIZES, LAYOUT, SPACING } from '../tokens';

/**
 * Single-level bottom sheet with 21 dp top corners and short, reduced-motion-aware slide transition.
 */
export function BottomSheet({
  visible,
  title,
  onClose,
  children,
}: {
  visible: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const { font, t } = useI18n();
  const translateY = useRef(new Animated.Value(24)).current;

  useEffect(() => {
    if (!visible) return;
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((reduced) => {
        if (!active) return;
        if (reduced) {
          translateY.setValue(0);
          return;
        }
        translateY.setValue(24);
        Animated.timing(translateY, {
          toValue: 0,
          duration: 170,
          useNativeDriver: true,
        }).start();
      })
      .catch(() => {
        translateY.setValue(0);
      });
    return () => {
      active = false;
    };
  }, [translateY, visible]);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={styles.scrim} onPress={onClose} accessibilityLabel={t.common.close} />
        <Animated.View
          style={[
            styles.sheet,
            {
              paddingBottom: Math.max(insets.bottom, SPACING.md),
              transform: [{ translateY }],
            },
          ]}
        >
          <View style={styles.handle} />
          <View style={styles.header}>
            <Text style={[styles.title, { fontFamily: font('semibold') }]}>{title}</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t.common.close}
              onPress={onClose}
              style={styles.closeButton}
            >
              <Ionicons name="close" size={22} color={COLORS.muted} />
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
            {children}
          </ScrollView>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(28, 25, 23, 0.42)',
  },
  scrim: {
    flex: 1,
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: COLORS.line,
    alignSelf: 'center',
    marginBottom: SPACING.xs,
  },
  sheet: {
    backgroundColor: COLORS.white,
    borderTopLeftRadius: LAYOUT.sheetRadius,
    borderTopRightRadius: LAYOUT.sheetRadius,
    paddingHorizontal: LAYOUT.screenPadding,
    paddingTop: SPACING.sm,
    maxHeight: '85%',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
    paddingBottom: SPACING.sm,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.line,
  },
  title: {
    flex: 1,
    fontSize: FONT_SIZES.heading,
    color: COLORS.ink,
  },
  closeButton: {
    minWidth: LAYOUT.minTouchTarget,
    minHeight: LAYOUT.minTouchTarget,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    paddingTop: SPACING.md,
    paddingBottom: SPACING.sm,
    gap: LAYOUT.insideGap,
  },
});
