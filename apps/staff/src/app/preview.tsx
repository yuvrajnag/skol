import { AccessDeniedState, DesignPreview, Screen } from '@schoolchapter/ui';
import { useRouter } from 'expo-router';
import React from 'react';
import { STAFF_BRAND } from '../config/brand';

export default function StaffDesignPreviewRoute() {
  const router = useRouter();
  if (!__DEV__) {
    return (
      <Screen onBack={() => router.back()}>
        <AccessDeniedState />
      </Screen>
    );
  }
  return <DesignPreview appName={STAFF_BRAND.appName} onBack={() => router.back()} />;
}
