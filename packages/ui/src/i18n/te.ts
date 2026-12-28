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
    english: 'English',
    telugu: 'తెలుగు',
    loading: 'లోడ్ అవుతోంది...', // REVIEW(te)
    retry: 'మళ్ళీ ప్రయత్నించండి', // REVIEW(te)
    back: 'వెనుకకు', // REVIEW(te)
    close: 'మూసివేయి', // REVIEW(te)
    cancel: 'రద్దు చేయి', // REVIEW(te)
    done: 'పూర్తయింది', // REVIEW(te)
    profile: 'ప్రొఫైల్', // REVIEW(te)
    signOut: 'సైన్ అవుట్', // REVIEW(te)
    needHelp: 'సహాయం కావాలా?', // REVIEW(te)
    language: 'భాష', // REVIEW(te)
    notSentYet: 'ఇంకా పంపలేదు', // REVIEW(te)
    notSentYetBody: 'ఈ ఫోన్‌లో భద్రపరచబడింది. పాఠశాల సర్వర్ అందుబాటులో లేదు.', // REVIEW(te)
    sendNow: 'ఇప్పుడు పంపండి', // REVIEW(te)
    accessDeniedTitle: 'మీరు దీన్ని తెరవలేరు', // REVIEW(te)
    accessDeniedBody: 'ఈ రికార్డును చూసే అనుమతి మీ ఖాతాకు లేదు.', // REVIEW(te)
    serverUnreachableTitle: 'సర్వర్ అందుబాటులో లేదు', // REVIEW(te)
    serverUnreachableBody: 'స్కూల్‌చాప్టర్ సర్వర్ అదే వై-ఫైలో నడుస్తోందో లేదో చూడండి.', // REVIEW(te)
    demoOnlyNote: 'ఇది కల్పిత లేక్‌వ్యూ పాఠశాల డెమో. నిజమైన వ్యక్తులకు ఏమీ పంపబడదు.', // REVIEW(te)
    devTools: 'డెవలపర్ ఎంపికలు', // REVIEW(te)
    serverUrl: 'సర్వర్ చిరునామా', // REVIEW(te)
    applyUrl: 'చిరునామా సేవ్ చేయి', // REVIEW(te)
    simulateOffline: 'ఆఫ్‌లైన్ పరీక్ష', // REVIEW(te)
    sendQueuedNotices: '5 నిమిషాల సందేశాలను ఇప్పుడే పంపు', // REVIEW(te)
    toggleFortyStudents: '40 మంది విద్యార్థుల పరీక్ష తరగతి', // REVIEW(te)
    resetDemoData: 'డెమో డేటా రీసెట్ చేయి', // REVIEW(te)
    demoDateLabel: 'డెమో తేదీ', // REVIEW(te)
    designPreview: 'డిజైన్ ప్రివ్యూ', // REVIEW(te)
  },
  status: {
    present: 'హాజరు', // REVIEW(te)
    late: 'ఆలస్యం', // REVIEW(te)
    absent: 'గైర్హాజరు', // REVIEW(te)
    approved_leave: 'సెలవు', // REVIEW(te)
    unmarked: 'గుర్తించలేదు', // REVIEW(te)
  },
  signIn: {
    familyPrompt: 'ఈ ఫోన్ ఎవరు ఉపయోగిస్తున్నారు?', // REVIEW(te)
    iAmParent: 'నేను తల్లిదండ్రుని', // REVIEW(te)
    iAmStudent: 'నేను విద్యార్థిని', // REVIEW(te)
    pickParent: 'డెమో తల్లిదండ్రులను ఎంచుకోండి', // REVIEW(te)
    pickStudent: 'డెమో విద్యార్థిని ఎంచుకోండి', // REVIEW(te)
    staffPrompt: 'డెమో సిబ్బంది ఖాతాను ఎంచుకోండి', // REVIEW(te)
    helpTitle: 'సహాయం కావాలా?', // REVIEW(te)
    helpBody:
      'సైన్ ఇన్ చేయడానికి లేదా వివరాలు మార్చడానికి మీ పాఠశాల కార్యాలయాన్ని సంప్రదించండి. ఈ డెమో కల్పిత వివరాలను మాత్రమే ఉపయోగిస్తుంది.', // REVIEW(te)
  },
  teacher: {
    todayTitle: 'ఈరోజు', // REVIEW(te)
    takeAttendance: 'హాజరు తీసుకోండి', // REVIEW(te)
    continueAttendance: 'హాజరు కొనసాగించండి', // REVIEW(te)
    fixMistake: 'తప్పు సరిదిద్దండి', // REVIEW(te)
    notMarkedYet: 'ఇంకా గుర్తించలేదు', // REVIEW(te)
    incompleteStatus: 'అసంపూర్తి — {{total}} లో {{marked}} గుర్తించారు', // REVIEW(te)
    sentStatus: 'పంపబడింది · {{absent}} గైర్హాజరు', // REVIEW(te)
    sentZeroAbsent: 'పంపబడింది · అందరూ వచ్చారు', // REVIEW(te)
    draftSaved: 'డ్రాఫ్ట్ ఈ ఫోన్‌లో సేవ్ అయింది', // REVIEW(te)
    registerTitle: 'తరగతి {{section}}', // REVIEW(te)
    enrolledCount: '{{count}} మంది విద్యార్థులు', // REVIEW(te)
    searchPlaceholder: 'పేరు లేదా రోల్ నంబర్ వెతకండి', // REVIEW(te)
    everyoneIsHere: 'అందరూ వచ్చారు', // REVIEW(te)
    checkAndSend: 'చూసి పంపండి', // REVIEW(te)
    chooseStatusFor: '{{name}} స్థితి', // REVIEW(te)
    checkTitle: 'హాజరు పరిశీలించండి', // REVIEW(te)
    sendAttendance: 'హాజరు పంపండి', // REVIEW(te)
    notPresentHeading: 'హాజరు కాని వారు', // REVIEW(te)
    everyoneMarkedPresent: 'అందరూ హాజరైనట్లు గుర్తించారు.', // REVIEW(te)
    unmarkedWarning:
      '{{count}} మంది ఇంకా గుర్తించబడలేదు. ఇప్పుడు పంపితే అసంపూర్తిగా సేవ్ అవుతుంది; తల్లిదండ్రులకు సందేశం వెళ్ళదు.', // REVIEW(te)
    doneTitle: 'పంపబడింది', // REVIEW(te)
    doneParentsOne: 'పంపబడింది. 1 తల్లిదండ్రులకు 5 నిమిషాల్లో తెలియజేయబడుతుంది.', // REVIEW(te)
    doneParentsMany: 'పంపబడింది. {{count}} మంది తల్లిదండ్రులకు 5 నిమిషాల్లో తెలియజేయబడుతుంది.', // REVIEW(te)
    doneNoAbsence: 'పంపబడింది. ఈరోజు ఎవరూ గైర్హాజరు కాలేదు.', // REVIEW(te)
    doneIncomplete:
      'అసంపూర్తిగా సేవ్ అయింది. కార్యాలయానికి కనిపిస్తుంది. అందరినీ గుర్తించాకే తల్లిదండ్రులకు సమాచారం వెళ్తుంది.', // REVIEW(te)
    doneOffline: 'ఇంకా పంపలేదు. సర్వర్ అందుబాటులోకి వచ్చే వరకు ఈ ఫోన్‌లో సేవ్ అయింది.', // REVIEW(te)
    backHome: 'హోమ్‌కు వెళ్ళండి', // REVIEW(te)
    fixTitle: 'తప్పు సరిదిద్దండి', // REVIEW(te)
    fixChooseStudent: 'విద్యార్థిని ఎంచుకోండి', // REVIEW(te)
    fixChooseStatus: 'కొత్త స్థితి', // REVIEW(te)
    fixChooseReason: 'ఎందుకు మారింది?', // REVIEW(te)
    reasonCameLate: 'ఆలస్యంగా వచ్చారు', // REVIEW(te)
    reasonMistake: 'పొరపాటున గుర్తించాను', // REVIEW(te)
    reasonOther: 'ఇతర కారణం', // REVIEW(te)
    reasonOtherPlaceholder: 'చిన్న కారణం రాయండి', // REVIEW(te)
    saveFix: 'మార్పు సేవ్ చేయి', // REVIEW(te)
    fixSavedMessage: '{{name}} స్థితిని {{status}} గా మార్చాము.', // REVIEW(te)
  },
  family: {
    switchChild: 'బిడ్డను మార్చండి', // REVIEW(te)
    statusPresent: '{{name}} ఈరోజు హాజరయ్యారు', // REVIEW(te)
    statusLate: '{{name}} ఈరోజు ఆలస్యంగా వచ్చారు', // REVIEW(te)
    statusAbsent: '{{name}} ఈరోజు గైర్హాజరు', // REVIEW(te)
    statusLeave: '{{name}} ఆమోదించిన సెలవులో ఉన్నారు', // REVIEW(te)
    statusNotMarked: 'ఇంకా గుర్తించలేదు', // REVIEW(te)
    okIKnow: 'సరే, తెలుసు', // REVIEW(te)
    callMe: 'నాకు కాల్ చేయండి', // REVIEW(te)
    thisIsWrong: 'ఇది తప్పు', // REVIEW(te)
    responseSavedAck: 'ధన్యవాదాలు. మీరు చూసినట్లు పాఠశాల కార్యాలయానికి తెలిసింది.', // REVIEW(te)
    responseSavedCall: 'పూర్తయింది. పాఠశాల కార్యాలయం మీకు కాల్ చేస్తుంది.', // REVIEW(te)
    responseSavedWrong: 'నమోదైంది. పాఠశాల కార్యాలయం సరిచూసి మీకు కాల్ చేస్తుంది.', // REVIEW(te)
    messagesHeading: 'పాఠశాల సందేశాలు', // REVIEW(te)
    noMessages: 'ఈరోజు సందేశాలు ఏవీ లేవు.', // REVIEW(te)
    absenceNoticeText:
      '{{date}} ఉదయం హాజరులో {{school}} {{name}} గైర్హాజరుగా గుర్తించింది. దయచేసి ఇక్కడ నిర్ధారించండి లేదా పాఠశాల కార్యాలయాన్ని సంప్రదించండి.', // REVIEW(te)
    correctionNoticeText:
      '{{school}} {{name}} ఉదయం హాజరును {{status}} గా సరిచేసింది. మునుపటి గైర్హాజరు సందేశాన్ని పట్టించుకోవద్దు.', // REVIEW(te)
    studentGreeting: 'హాయ్ {{name}}', // REVIEW(te)
    studentTodayLabel: 'ఈరోజు హాజరు', // REVIEW(te)
    noLinkedChildren: 'ఈ ఖాతాకు ఇంకా విద్యార్థులు అనుసంధానించబడలేదు.', // REVIEW(te)
  },
  office: {
    title: 'కాల్ చేయవలసినవి', // REVIEW(te)
    empty: 'ఇప్పుడు కాల్ చేయవలసినవి ఏవీ లేవు.', // REVIEW(te)
    incompleteRegisterLabel: 'అసంపూర్తి రిజిస్టర్', // REVIEW(te)
    reasonAwaiting: 'తల్లిదండ్రుల సమాధానం కోసం వేచి ఉంది', // REVIEW(te)
    reasonAcknowledged: 'తల్లిదండ్రులు "సరే, తెలుసు" నొక్కారు', // REVIEW(te)
    reasonCallback: 'తల్లిదండ్రులు "నాకు కాల్ చేయండి" అడిగారు', // REVIEW(te)
    reasonError: 'తల్లిదండ్రులు "ఇది తప్పు" తెలిపారు', // REVIEW(te)
    reasonAssigned: '{{name}} తీసుకున్నారు', // REVIEW(te)
    reasonClosed: 'పూర్తయింది', // REVIEW(te)
    detailTitle: 'ఫాలో-అప్', // REVIEW(te)
    studentLabel: 'విద్యార్థి', // REVIEW(te)
    classLabel: 'తరగతి', // REVIEW(te)
    parentLabel: 'తల్లిదండ్రులు', // REVIEW(te)
    askedLabel: 'స్థితి', // REVIEW(te)
    noteLabel: 'ఏం జరిగింది?', // REVIEW(te)
    notePlaceholder: 'కాల్‌లో ఏం జరిగిందో రాయండి', // REVIEW(te)
    takeThis: 'దీన్ని తీసుకోండి', // REVIEW(te)
    markDone: 'పూర్తయినట్లు గుర్తించండి', // REVIEW(te)
    takenBy: '{{name}} కు కేటాయించారు', // REVIEW(te)
  },
  leadership: {
    overviewTitle: 'ఈరోజు పాఠశాల', // REVIEW(te)
    branchTitle: '{{branch}}', // REVIEW(te)
    sectionTitle: 'తరగతి {{section}}', // REVIEW(te)
    studentTitle: 'విద్యార్థి', // REVIEW(te)
    hereBig: '{{total}} లో {{here}} మంది ఉన్నారు', // REVIEW(te)
    rateOfMarked: '{{marked}} గుర్తించిన వాటిలో {{rate}}', // REVIEW(te)
    noRegistersYet: 'ఇంకా రిజిస్టర్లు పంపలేదు', // REVIEW(te)
    registersSent: '{{total}} లో {{sent}} రిజిస్టర్లు పంపారు', // REVIEW(te)
    branchesHeading: 'శాఖలు', // REVIEW(te)
    sectionsHeading: 'తరగతులు', // REVIEW(te)
    studentsHeading: 'విద్యార్థులు', // REVIEW(te)
    revisionsHeading: 'ఈరోజు మార్పులు', // REVIEW(te)
    noRevisions: 'ఈరోజు ఎలాంటి మార్పులు లేవు.', // REVIEW(te)
    admissionLabel: 'అడ్మిషన్ నంబర్', // REVIEW(te)
  },
  preview: {
    title: 'డిజైన్ ప్రివ్యూ', // REVIEW(te)
    coloursHeading: 'రంగులు', // REVIEW(te)
    typeHeading: 'అక్షర శైలి', // REVIEW(te)
    buttonsHeading: 'బటన్లు', // REVIEW(te)
    statusesHeading: 'హాజరు స్థితులు', // REVIEW(te)
    samplePrimary: 'హాజరు తీసుకోండి', // REVIEW(te)
    sampleSecondary: 'నాకు కాల్ చేయండి', // REVIEW(te)
    sampleQuiet: 'ఇది తప్పు', // REVIEW(te)
  },
};
