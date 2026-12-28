import { describe, expect, it, jest } from '@jest/globals';
import { DesignPreview, I18nProvider, en, te } from '@schoolchapter/ui';
import { fireEvent, render, screen } from '@testing-library/react-native';
import React from 'react';

jest.mock('@expo/vector-icons', () => ({
  Ionicons: () => null,
}));

function collectKeys(obj: Record<string, unknown>, prefix = ''): string[] {
  return Object.entries(obj).flatMap(([key, value]) => {
    const full = prefix ? `${prefix}.${key}` : key;
    if (value && typeof value === 'object') {
      return collectKeys(value as Record<string, unknown>, full);
    }
    return [full];
  });
}

describe('packages/ui design system and i18n parity', () => {
  it('maintains 100% key parity between English and Telugu', () => {
    const enKeys = collectKeys(en as unknown as Record<string, unknown>).sort();
    const teKeys = collectKeys(te as unknown as Record<string, unknown>).sort();
    expect(teKeys).toEqual(enKeys);
  });

  it('renders DesignPreview with statuses and switches cleanly to Telugu', async () => {
    await render(
      <I18nProvider>
        <DesignPreview appName="SchoolChapter Staff" />
      </I18nProvider>,
    );

    expect(screen.getAllByText('SchoolChapter Staff').length).toBeGreaterThan(0);
    expect(screen.getByText('Present')).toBeTruthy();
    expect(screen.getByText('Late')).toBeTruthy();
    expect(screen.getByText('Absent')).toBeTruthy();
    expect(screen.getByText('Leave')).toBeTruthy();

    await fireEvent.press(screen.getByText('తెలుగు'));
    expect(screen.getByText(te.preview.title)).toBeTruthy();
    expect(screen.getByText(te.status.present)).toBeTruthy();
  });
});
