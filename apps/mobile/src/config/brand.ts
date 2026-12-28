/**
 * Single brand configuration file.
 * "Daybook" is a temporary name — update name, mark, and palette here.
 */
export const BRAND = {
  appName: 'Daybook',
  logoMark: 'D',
  colors: {
    /** Deep green — headers and main actions */
    primary: '#14453D',
    /** Warm white — paper register background */
    background: '#FAFAF5',
    /** Light green — selected and confirmed states */
    selectedSurface: '#DCEFE0',
    /** Ink — primary text */
    ink: '#17211E',
    /** Amber — late and pending sync */
    amber: '#8A5300',
    /** Red — absent and errors */
    danger: '#B3261E',
    /** Blue — approved leave */
    leave: '#2E5AA8',

    // Supporting neutral register tones derived from warm white & ink
    surface: '#FFFFFF',
    subtleSurface: '#F2F2EA',
    inkMuted: '#4A5954',
    divider: '#D6DDD8',
    ruledLine: '#E2E7E3',
    amberSurface: '#FDF3DF',
    dangerSurface: '#FBEAE8',
    leaveSurface: '#E8F0FC',
    onPrimary: '#FAFAF5',
  },
} as const;
