import { describe, expect, it } from '@jest/globals';
import { formatShortSchoolDate } from '@schoolchapter/domain';
import {
  en,
  formatDeliveryStatusLabel,
  formatFollowUpStatusLabel,
  formatNoticeTypeLabel,
  te,
} from '@schoolchapter/ui';

function flattenDictionary(obj: Record<string, unknown>, prefix = ''): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(obj)) {
    const nextKey = prefix ? `${prefix}.${key}` : key;
    if (typeof value === 'string') {
      out[nextKey] = value;
    } else if (value && typeof value === 'object') {
      Object.assign(out, flattenDictionary(value as Record<string, unknown>, nextKey));
    }
  }
  return out;
}

describe('Part A i18n parity, Telugu coverage, Staff Help, and human-readable labels', () => {
  it('maintains 100% EN/TE translation parity with real Telugu translations', () => {
    const flatEn = flattenDictionary(en as unknown as Record<string, unknown>);
    const flatTe = flattenDictionary(te as unknown as Record<string, unknown>);
    expect(Object.keys(flatTe).sort()).toEqual(Object.keys(flatEn).sort());

    const allowedSame = new Set(['common.english', 'common.telugu', 'leadership.branchTitle']);
    const untranslated: string[] = [];
    for (const [key, enVal] of Object.entries(flatEn)) {
      const teVal = flatTe[key];
      if (!teVal || teVal.trim().length === 0) {
        untranslated.push(`${key}: empty`);
      } else if (teVal === enVal && !allowedSame.has(key)) {
        untranslated.push(`${key}: still English ("${teVal}")`);
      }
    }
    expect(untranslated).toEqual([]);
  });

  it('keeps Staff Help free of family/child copy and formats internal enums & dates cleanly', () => {
    expect(en.signIn.staffHelpBody.toLowerCase()).not.toContain('child');
    expect(te.signIn.staffHelpBody).not.toContain('బిడ్డ');

    expect(formatFollowUpStatusLabel('awaiting_response', en)).toBe('Waiting for parent');
    expect(formatNoticeTypeLabel('absence', en)).toBe('Absence alert');
    expect(formatDeliveryStatusLabel('queued', en)).toBe('Queued (5-min window)');
    expect(formatShortSchoolDate('2027-07-15', 'en')).toBe('15 Jul');
    expect(formatShortSchoolDate('2027-07-15', 'te')).toBe('15 జూలై');
  });
});
