import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

/** Light haptic tap feedback (safe no-op on web & unsupported hardware). */
export function triggerLightHaptic(): void {
  if (Platform.OS === 'web') return;
  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
}

/** Gentle success haptic on save/submit (safe no-op on web). */
export function triggerSuccessHaptic(): void {
  if (Platform.OS === 'web') return;
  void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
}
