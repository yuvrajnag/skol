import { LanguageCode } from '@daybook/domain';
import { BRAND } from '../config/brand';

export const COLORS = BRAND.colors;

export const SPACING = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
} as const;

/** Android accessibility minimum touch target (48 dp). */
export const MIN_TOUCH_TARGET = 48;

export const RADIUS = {
  sm: 6,
  md: 10,
  lg: 14,
} as const;

/** Body text is at least 16 sp and always scales with the phone's font size setting. */
export const FONT_SIZES = {
  caption: 14,
  body: 16,
  bodyLarge: 18,
  heading: 20,
  title: 24,
  metric: 28,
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
      return 'NotoSans_700Bold';
    case 'semibold':
      return 'NotoSans_600SemiBold';
    case 'medium':
      return 'NotoSans_500Medium';
    default:
      return 'NotoSans_400Regular';
  }
}
