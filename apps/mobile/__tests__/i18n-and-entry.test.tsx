import { describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen } from '@testing-library/react-native';
import React from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import EntryScreen from '../app/index';
import { I18nProvider } from '../src/i18n';
import { en } from '../src/i18n/en';
import { te } from '../src/i18n/te';

const mockPush = jest.fn();

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush }),
}));

jest.mock('@expo/vector-icons', () => ({
  Ionicons: () => null,
}));

const testSafeAreaMetrics = {
  frame: { x: 0, y: 0, width: 360, height: 800 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

function collectKeys(obj: Record<string, unknown>, prefix = ''): string[] {
  return Object.entries(obj).flatMap(([key, value]) => {
    const full = prefix ? `${prefix}.${key}` : key;
    if (value && typeof value === 'object') {
      return collectKeys(value as Record<string, unknown>, full);
    }
    return [full];
  });
}

describe('i18n translations and scaffold entry screen', () => {
  it('keeps English and Telugu translation keys in exact parity', () => {
    const enKeys = collectKeys(en as unknown as Record<string, unknown>).sort();
    const teKeys = collectKeys(te as unknown as Record<string, unknown>).sort();
    expect(teKeys).toEqual(enKeys);
  });

  it('renders Lakeview baseline metrics, switches to Telugu, and opens Help', async () => {
    mockPush.mockClear();

    await render(
      <SafeAreaProvider initialMetrics={testSafeAreaMetrics}>
        <I18nProvider>
          <EntryScreen />
        </I18nProvider>
      </SafeAreaProvider>,
    );

    expect(screen.getByText('Daybook')).toBeTruthy();
    expect(screen.getByText('Lakeview School')).toBeTruthy();
    expect(screen.getByText('93.75% (of 16 marked)')).toBeTruthy();

    await fireEvent.press(screen.getByText('తెలుగు'));
    expect(screen.getByText(te.entry.setupReadyTitle)).toBeTruthy();

    await fireEvent.press(screen.getByText(te.common.needHelp));
    expect(mockPush).toHaveBeenCalledWith('/help');
  });
});
