import { LanguageCode } from '@schoolchapter/domain';

/**
 * SchoolChapter & SchoolChapter Staff shared white-and-orange design tokens.
 * Never put white text on orange (#FF6A00); use orangeAction (#C2410C) for white-text buttons.
 */
export const COLORS = {
  white: '#FFFFFF',
  ink: '#1C1917',
  muted: '#57534E',
  line: '#EFEBE8',
  orange: '#FF6A00',
  orangeAction: '#C2410C',
  orangeHeaderStart: '#C2410C',
  orangeHeaderEnd: '#9A3412',
  orangeSoft: '#FFF3EA',

  status: {
    present: { text: '#15703A', bg: '#E7F5EC' },
    late: { text: '#7A5B00', bg: '#FFF6D1' },
    absent: { text: '#B3261E', bg: '#FBEAE8' },
    leave: { text: '#2E5AA8', bg: '#E8F0FC' },
    unmarked: { text: '#57534E', bg: '#F5F3F1' },
  },
} as const;

export const SHADOWS = {
  raised: {
    shadowColor: '#1C1917',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 16,
    elevation: 4,
  },
} as const;

/** Golden-ratio spacing steps: 8, 13, 21, 34, 55 (plus 4 for tiny gaps only). */
export const SPACING = {
  tiny: 4,
  xs: 8,
  sm: 13,
  md: 21,
  lg: 34,
  xl: 55,
} as const;

export const LAYOUT = {
  screenPadding: SPACING.md, // 21
  groupGap: SPACING.lg, // 34
  insideGap: SPACING.sm, // 13
  mainButtonHeight: SPACING.xl, // 55
  minTouchTarget: 48,
  cardRadius: 13,
  sheetRadius: 21,
} as const;

/** Type scale: 14 small labels only, 16 body, 21 heading, 26 title, 42 one big number. */
export const FONT_SIZES = {
  label: 14,
  body: 16,
  heading: 21,
  title: 26,
  hero: 42,
} as const;

export type FontWeightName = 'regular' | 'medium' | 'semibold' | 'bold';

export function getFontFamily(language: LanguageCode, weight: FontWeightName = 'regular'): string {
  if (language === 'te') {
    switch (weight) {
      case 'bold':
        return 'NotoSansTelugu_700Bold';
      case 'semibold':
        return 'NotoSansTelugu_600SemiBold';
      case 'medium':
        return 'NotoSansTelugu_500Medium';
      default:
        return 'NotoSansTelugu_400Regular';
    }
  }
  switch (weight) {
    case 'bold':
      return 'PlusJakartaSans_700Bold';
    case 'semibold':
      return 'PlusJakartaSans_600SemiBold';
    case 'medium':
      return 'PlusJakartaSans_500Medium';
    default:
      return 'PlusJakartaSans_400Regular';
  }
}
