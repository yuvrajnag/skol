export const en = {
  common: {
    languageEnglish: 'English',
    languageTelugu: 'తెలుగు',
    loading: 'Loading...',
    back: 'Back',
    needHelp: 'Need help?',
    demoNotice: 'Milestone 1 demo uses fictional Lakeview School data and sends nothing to anyone.',
  },
  entry: {
    tagline: 'School register and daily family updates',
    chooseLanguage: 'Choose language',
    setupReadyTitle: 'Phone check ready',
    setupReadyBody:
      'Daybook is running natively on your phone. Try switching between English and Telugu and increasing your phone font size in Android settings.',
    demoSchoolLabel: 'Fictional demo school',
    dateLabel: 'Demo date',
    branchesLabel: 'Branches',
    studentsLabel: 'Students',
    registersLabel: 'Registers submitted',
    attendanceRateLabel: 'Attendance rate',
    unmarkedLabel: 'Unmarked',
    ofMarkedSuffix: 'of {{count}} marked',
  },
  help: {
    title: 'Need help?',
    intro:
      'Daybook connects teachers, families, the school office, and school leaders on one shared record.',
    staffHeading: 'For teachers and school staff',
    staffBody:
      'Your school office sends an invitation before you sign in to work. Do not share a login between staff members.',
    familyHeading: 'For parents and guardians',
    familyBody:
      'The school office verifies your link to each child before enabling your account. Contact the school office if your phone number changes.',
    privacyHeading: 'Demo privacy note',
    privacyBody:
      'This Milestone 1 build runs only on this phone with fictional data. No real student records are stored and no messages are sent.',
  },
} as const;

export type TranslationDictionary = typeof en;
