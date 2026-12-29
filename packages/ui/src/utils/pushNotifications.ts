import { Platform } from 'react-native';
import Constants from 'expo-constants';
import type { SchoolChapterApiClient } from '../api/client';

export interface PushRegistrationStatus {
  registered: boolean;
  reason: 'registered' | 'expo_go_skipped' | 'web_skipped' | 'unavailable';
}

/**
 * Registers device push token with the SchoolChapter API when running in a
 * standalone / development build (never relies on Expo Go remote push).
 */
export async function registerDevBuildPushToken(
  api: SchoolChapterApiClient,
  nativeToken?: string,
): Promise<PushRegistrationStatus> {
  if (Platform.OS === 'web') {
    return { registered: false, reason: 'web_skipped' };
  }
  const executionEnv = Constants.executionEnvironment;
  if (executionEnv === 'storeClient') {
    return { registered: false, reason: 'expo_go_skipped' };
  }
  if (!nativeToken) {
    return { registered: false, reason: 'unavailable' };
  }
  await api.registerPushToken({
    token: nativeToken,
    platform: Platform.OS === 'ios' ? 'ios' : 'android',
  });
  return { registered: true, reason: 'registered' };
}
