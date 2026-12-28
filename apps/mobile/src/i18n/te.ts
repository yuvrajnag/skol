import type { TranslationDictionary } from './en';

/**
 * REVIEW(te): All Telugu strings below must be reviewed by a native Telugu speaker
 * before any school pilot or Play Store release.
 */
type DeepStringify<T> = {
  readonly [K in keyof T]: T[K] extends string ? string : DeepStringify<T[K]>;
};

export const te: DeepStringify<TranslationDictionary> = {
  common: {
    languageEnglish: 'English',
    languageTelugu: 'తెలుగు',
    loading: 'లోడ్ అవుతోంది...', // REVIEW(te)
    back: 'వెనుకకు', // REVIEW(te)
    needHelp: 'సహాయం కావాలా?', // REVIEW(te)
    demoNotice:
      'మైల్‌స్టోన్ 1 డెమో కల్పిత లేక్‌వ్యూ పాఠశాల వివరాలను మాత్రమే ఉపయోగిస్తుంది; ఎవరికీ సందేశాలు పంపదు.', // REVIEW(te)
  },
  entry: {
    tagline: 'పాఠశాల హాజరు పట్టిక మరియు కుటుంబ సమాచారం', // REVIEW(te)
    chooseLanguage: 'భాషను ఎంచుకోండి', // REVIEW(te)
    setupReadyTitle: 'ఫోన్ తనిఖీ సిద్ధంగా ఉంది', // REVIEW(te)
    setupReadyBody:
      'డేబుక్ మీ ఫోన్‌లో నేరుగా నడుస్తోంది. ఇంగ్లీష్ మరియు తెలుగు మధ్య మారుస్తూ, ఆండ్రాయిడ్ సెట్టింగ్స్‌లో అక్షరాల పరిమాణాన్ని పెంచి పరిశీలించండి.', // REVIEW(te)
    demoSchoolLabel: 'కల్పిత డెమో పాఠశాల', // REVIEW(te)
    dateLabel: 'డెమో తేదీ', // REVIEW(te)
    branchesLabel: 'శాఖలు', // REVIEW(te)
    studentsLabel: 'విద్యార్థులు', // REVIEW(te)
    registersLabel: 'సమర్పించిన రిజిస్టర్లు', // REVIEW(te)
    attendanceRateLabel: 'హాజరు శాతం', // REVIEW(te)
    unmarkedLabel: 'గుర్తించని వారు', // REVIEW(te)
    ofMarkedSuffix: '{{count}} మందిలో గుర్తించినవి', // REVIEW(te)
  },
  help: {
    title: 'సహాయం కావాలా?', // REVIEW(te)
    intro:
      'డేబుక్ ఉపాధ్యాయులు, కుటుంబాలు, పాఠశాల కార్యాలయం మరియు నాయకత్వాన్ని ఒకే రికార్డుతో అనుసంధానిస్తుంది.', // REVIEW(te)
    staffHeading: 'ఉపాధ్యాయులు మరియు సిబ్బంది కోసం', // REVIEW(te)
    staffBody:
      'మీరు పనిలో సైన్ ఇన్ అయ్యే ముందు పాఠశాల కార్యాలయం ఆహ్వానం పంపుతుంది. సిబ్బంది లాగిన్‌లను ఇతరులతో పంచుకోవద్దు.', // REVIEW(te)
    familyHeading: 'తల్లిదండ్రులు మరియు సంరక్షకుల కోసం', // REVIEW(te)
    familyBody:
      'మీ ఖాతాను ప్రారంభించే ముందు పాఠశాల కార్యాలయం ప్రతి విద్యార్థితో మీ అనుబంధాన్ని ధృవీకరిస్తుంది. ఫోన్ నంబర్ మారితే కార్యాలయాన్ని సంప్రదించండి.', // REVIEW(te)
    privacyHeading: 'డెమో గోప్యతా గమనిక', // REVIEW(te)
    privacyBody:
      'ఈ మైల్‌స్టోన్ 1 వెర్షన్ కల్పిత వివరాలతో ఈ ఫోన్‌లో మాత్రమే నడుస్తుంది. నిజమైన విద్యార్థుల వివరాలు లేవు మరియు ఎవరికీ సందేశాలు పంపబడవు.', // REVIEW(te)
  },
};
