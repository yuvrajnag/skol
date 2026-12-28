import { AccessDeniedState, DesignPreview, Screen } from '@schoolchapter/ui';
import { useRouter } from 'expo-router';
import React from 'react';
import { FAMILY_BRAND } from '../config/brand';

export default function FamilyDesignPreviewRoute() {
  const router = useRouter();
  if (!__DEV__) {
    return (
      <Screen onBack={() => router.back()}>
        <AccessDeniedState />
      </Screen>
    );
  }
  return <DesignPreview appName={FAMILY_BRAND.appName} onBack={() => router.back()} />;
}
