import React from 'react';
import Svg, { Circle, Line, Path, Rect } from 'react-native-svg';
import { COLORS } from '../tokens';

export type EmptyIllustrationKind = 'book' | 'calendar' | 'phone' | 'bell' | 'award' | 'bag';

/**
 * Small original two-tone line drawings (#1C1917 ink + #FF6A00 accent) for empty states.
 */
export function EmptyIllustration({ kind = 'book' }: { kind?: EmptyIllustrationKind }) {
  switch (kind) {
    case 'phone':
      return (
        <Svg width={56} height={56} viewBox="0 0 56 56" fill="none">
          <Circle cx={28} cy={28} r={24} fill={COLORS.orangeSoft} />
          <Path
            d="M21 17 C20 17 18 19 18 22 C18 31 25 38 34 38 C37 38 39 36 39 35 L35 31 L32 33 C29 31.5 24.5 27 23 24 L25 21 Z"
            stroke={COLORS.ink}
            strokeWidth={2}
            strokeLinejoin="round"
          />
          <Path
            d="M32 18 C35 19 37 21 38 24"
            stroke={COLORS.orange}
            strokeWidth={2.2}
            strokeLinecap="round"
          />
        </Svg>
      );
    case 'calendar':
      return (
        <Svg width={56} height={56} viewBox="0 0 56 56" fill="none">
          <Circle cx={28} cy={28} r={24} fill={COLORS.orangeSoft} />
          <Rect x={16} y={19} width={24} height={20} rx={4} stroke={COLORS.ink} strokeWidth={2} />
          <Line x1={16} y1={25} x2={40} y2={25} stroke={COLORS.ink} strokeWidth={2} />
          <Line x1={22} y1={16} x2={22} y2={21} stroke={COLORS.orange} strokeWidth={2.2} strokeLinecap="round" />
          <Line x1={34} y1={16} x2={34} y2={21} stroke={COLORS.orange} strokeWidth={2.2} strokeLinecap="round" />
          <Circle cx={28} cy={32} r={2.5} fill={COLORS.orange} />
        </Svg>
      );
    case 'bell':
      return (
        <Svg width={56} height={56} viewBox="0 0 56 56" fill="none">
          <Circle cx={28} cy={28} r={24} fill={COLORS.orangeSoft} />
          <Path
            d="M20 33 L36 33 L34 25 C34 21 31.5 18 28 18 C24.5 18 22 21 22 25 Z"
            stroke={COLORS.ink}
            strokeWidth={2}
            strokeLinejoin="round"
          />
          <Path
            d="M25 36 C26 38 30 38 31 36"
            stroke={COLORS.orange}
            strokeWidth={2.2}
            strokeLinecap="round"
          />
        </Svg>
      );
    case 'award':
      return (
        <Svg width={56} height={56} viewBox="0 0 56 56" fill="none">
          <Circle cx={28} cy={28} r={24} fill={COLORS.orangeSoft} />
          <Circle cx={28} cy={24} r={8} stroke={COLORS.ink} strokeWidth={2} />
          <Path
            d="M23 31 L21 41 L28 37 L35 41 L33 31"
            stroke={COLORS.orange}
            strokeWidth={2.2}
            strokeLinejoin="round"
          />
        </Svg>
      );
    case 'bag':
      return (
        <Svg width={56} height={56} viewBox="0 0 56 56" fill="none">
          <Circle cx={28} cy={28} r={24} fill={COLORS.orangeSoft} />
          <Rect x={18} y={21} width={20} height={18} rx={4} stroke={COLORS.ink} strokeWidth={2} />
          <Path
            d="M23 21 C23 16.5 33 16.5 33 21"
            stroke={COLORS.orange}
            strokeWidth={2.2}
            strokeLinecap="round"
          />
          <Line x1={23} y1={29} x2={33} y2={29} stroke={COLORS.orange} strokeWidth={2} strokeLinecap="round" />
        </Svg>
      );
    default:
      return (
        <Svg width={56} height={56} viewBox="0 0 56 56" fill="none">
          <Circle cx={28} cy={28} r={24} fill={COLORS.orangeSoft} />
          <Path
            d="M18 18 L28 20 L38 18 L38 37 L28 39 L18 37 Z"
            stroke={COLORS.ink}
            strokeWidth={2}
            strokeLinejoin="round"
          />
          <Line x1={28} y1={20} x2={28} y2={39} stroke={COLORS.ink} strokeWidth={2} />
          <Path
            d="M32 19 L32 28 L34.5 26 L37 28 L37 18.5"
            stroke={COLORS.orange}
            strokeWidth={2}
            strokeLinejoin="round"
          />
        </Svg>
      );
  }
}
