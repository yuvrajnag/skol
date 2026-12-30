import {
  CalendarEvent,
  CalendarEventSchema,
  HomeworkSubmissionRecord,
  ImportBatchSummary,
  PayrollCloseState,
  PayrollCloseStateSchema,
  PhotoAlbum,
  PhotoAlbumSchema,
  SchoolDate,
  SchoolSettings,
  SchoolSettingsSchema,
  StaffDirectoryEntry,
  StaffDirectoryEntrySchema,
  StudentRemark,
  StudentRemarkSchema,
  StudyResource,
  StudyResourceSchema,
  SyllabusChapter,
  SyllabusChapterSchema,
  WhatsAppDeliveryLog,
  WhatsAppDeliveryLogSchema,
  WhatsAppWallet,
  WhatsAppWalletSchema,
} from '../types/index';
import { EXTRA_STAFF_IDS } from './fullSchoolSeed';
import { DEFAULT_DEMO_DATE, LAKEVIEW_IDS } from './lakeview';

export const NON_TEACHING_STAFF_ID = 'person_srinivas_support';

export interface ExtendedModulesData {
  calendarEvents: CalendarEvent[];
  syllabusChapters: SyllabusChapter[];
  studyResources: StudyResource[];
  homeworkSubmissions: HomeworkSubmissionRecord[];
  studentRemarks: StudentRemark[];
  photoAlbums: PhotoAlbum[];
  importBatches: ImportBatchSummary[];
  staffDirectory: StaffDirectoryEntry[];
  payrollClose: PayrollCloseState;
  payrollCloseByOrg?: Record<string, PayrollCloseState>;
  whatsappWallet: WhatsAppWallet;
  whatsappWalletByOrg?: Record<string, WhatsAppWallet>;
  whatsappLogs: WhatsAppDeliveryLog[];
  settings: SchoolSettings;
  settingsByOrg?: Record<string, SchoolSettings>;
}

export function createExtendedModulesSeed(
  demoDate: SchoolDate = DEFAULT_DEMO_DATE,
): ExtendedModulesData {
  const orgId = LAKEVIEW_IDS.org;
  const ts = `${demoDate}T04:00:00.000Z`;

  const calendarEvents: CalendarEvent[] = [
    CalendarEventSchema.parse({
      id: 'cal_ptm_17jul',
      organisationId: orgId,
      branchId: LAKEVIEW_IDS.branchMadhapur,
      date: '2027-07-17',
      title: 'Parent–Teacher Meeting (Classes 6–7)',
      category: 'event',
      location: 'Classrooms · Madhapur Campus',
      requiredItems: ['Signed school diary', 'Unit Test 1 notebook'],
      requiresConsent: false,
      requiresRsvp: true,
      acknowledgedBy: [],
      rsvpBy: [],
      consentedBy: [],
    }),
    CalendarEventSchema.parse({
      id: 'cal_bonalu_holiday',
      organisationId: orgId,
      date: '2027-07-19',
      title: 'Bonalu Holiday (Campus closed)',
      category: 'holiday',
      requiredItems: [],
      requiresConsent: false,
      requiresRsvp: false,
      acknowledgedBy: [],
      rsvpBy: [],
      consentedBy: [],
    }),
    CalendarEventSchema.parse({
      id: 'cal_science_fair',
      organisationId: orgId,
      branchId: LAKEVIEW_IDS.branchMadhapur,
      date: '2027-07-24',
      title: 'Working Saturday · Science Exhibition & Field Visit',
      category: 'working_saturday',
      location: 'Madhapur Auditorium & Planetarium',
      requiredItems: ['ID card', 'Lab coat', 'Water bottle'],
      requiresConsent: true,
      requiresRsvp: true,
      acknowledgedBy: [],
      rsvpBy: [],
      consentedBy: [],
    }),
    CalendarEventSchema.parse({
      id: 'cal_ut2_start',
      organisationId: orgId,
      date: '2027-08-02',
      title: 'Unit Test 2 Begins',
      category: 'exam',
      requiredItems: ['Geometry box', 'Hall ticket'],
      requiresConsent: false,
      requiresRsvp: false,
      acknowledgedBy: [],
      rsvpBy: [],
      consentedBy: [],
    }),
  ];

  const syllabusChapters: SyllabusChapter[] = [
    SyllabusChapterSchema.parse({
      id: 'syl_m7_ch1',
      organisationId: orgId,
      branchId: LAKEVIEW_IDS.branchMadhapur,
      gradeCode: '7',
      subject: 'Mathematics',
      chapterNumber: 1,
      title: 'Integers & Number Line',
      status: 'covered',
      includedInNextExam: true,
      updatedAt: ts,
    }),
    SyllabusChapterSchema.parse({
      id: 'syl_m7_ch2',
      organisationId: orgId,
      branchId: LAKEVIEW_IDS.branchMadhapur,
      gradeCode: '7',
      subject: 'Mathematics',
      chapterNumber: 2,
      title: 'Fractions & Decimals',
      status: 'in_progress',
      includedInNextExam: true,
      updatedAt: ts,
    }),
    SyllabusChapterSchema.parse({
      id: 'syl_m7_ch3',
      organisationId: orgId,
      branchId: LAKEVIEW_IDS.branchMadhapur,
      gradeCode: '7',
      subject: 'Mathematics',
      chapterNumber: 3,
      title: 'Simple Equations',
      status: 'planned',
      includedInNextExam: false,
      updatedAt: ts,
    }),
    SyllabusChapterSchema.parse({
      id: 'syl_s7_ch3',
      organisationId: orgId,
      branchId: LAKEVIEW_IDS.branchMadhapur,
      gradeCode: '7',
      subject: 'Science',
      chapterNumber: 3,
      title: 'Heat & Temperature',
      status: 'covered',
      includedInNextExam: true,
      updatedAt: ts,
    }),
    SyllabusChapterSchema.parse({
      id: 'syl_s7_ch4',
      organisationId: orgId,
      branchId: LAKEVIEW_IDS.branchMadhapur,
      gradeCode: '7',
      subject: 'Science',
      chapterNumber: 4,
      title: 'Acids, Bases & Salts',
      status: 'needs_revision',
      includedInNextExam: false,
      updatedAt: ts,
    }),
  ];

  const studyResources: StudyResource[] = [
    StudyResourceSchema.parse({
      id: 'res_math_frac_pdf',
      organisationId: orgId,
      branchId: LAKEVIEW_IDS.branchMadhapur,
      sectionId: LAKEVIEW_IDS.secMadhapur7A,
      subject: 'Mathematics',
      chapterTitle: 'Chapter 2 · Fractions & Decimals',
      title: 'Fractions Practice Worksheet (Unlike Denominators)',
      fileType: 'worksheet',
      fileSizeLabel: '185 KB · PDF',
      summary: '12 step-by-step practice problems with worked LCM examples.',
      uploadedByPersonId: LAKEVIEW_IDS.personAnita,
      uploadedAt: ts,
    }),
    StudyResourceSchema.parse({
      id: 'res_sci_heat_note',
      organisationId: orgId,
      branchId: LAKEVIEW_IDS.branchMadhapur,
      sectionId: LAKEVIEW_IDS.secMadhapur7A,
      subject: 'Science',
      chapterTitle: 'Chapter 3 · Heat & Temperature',
      title: 'Thermometer Diagram & Lab Notes',
      fileType: 'note',
      fileSizeLabel: '120 KB · Note',
      summary: 'Key differences between clinical (35°C–42°C) and lab (−10°C–110°C) thermometers.',
      uploadedByPersonId: LAKEVIEW_IDS.personTeacherMadhapur7B,
      uploadedAt: ts,
    }),
    StudyResourceSchema.parse({
      id: 'res_math_7b_pdf',
      organisationId: orgId,
      branchId: LAKEVIEW_IDS.branchMadhapur,
      sectionId: LAKEVIEW_IDS.secMadhapur7B,
      subject: 'Mathematics',
      chapterTitle: 'Chapter 2 · Fractions & Decimals',
      title: 'Fractions Quick Revision Sheet',
      fileType: 'pdf',
      fileSizeLabel: '210 KB · PDF',
      summary: 'Summary sheet for Unit Test 2 preparation.',
      uploadedByPersonId: LAKEVIEW_IDS.personAnita,
      uploadedAt: ts,
    }),
  ];

  const studentRemarks: StudentRemark[] = [
    StudentRemarkSchema.parse({
      id: 'rem_diya_1',
      organisationId: orgId,
      branchId: LAKEVIEW_IDS.branchMadhapur,
      studentId: LAKEVIEW_IDS.studentDiya,
      category: 'appreciation',
      visibility: 'student_visible',
      text: 'Explained the thermometer reading clearly during lab demonstration.',
      authorPersonId: LAKEVIEW_IDS.personTeacherMadhapur7B,
      createdAt: '2027-07-10T06:00:00.000Z',
    }),
    StudentRemarkSchema.parse({
      id: 'rem_diya_staff',
      organisationId: orgId,
      branchId: LAKEVIEW_IDS.branchMadhapur,
      studentId: LAKEVIEW_IDS.studentDiya,
      category: 'improvement',
      visibility: 'staff_only',
      text: 'Internal note: check notebook neatness in Math this week.',
      authorPersonId: LAKEVIEW_IDS.personAnita,
      createdAt: '2027-07-11T06:00:00.000Z',
    }),
    StudentRemarkSchema.parse({
      id: 'rem_jai_1',
      organisationId: orgId,
      branchId: LAKEVIEW_IDS.branchMadhapur,
      studentId: LAKEVIEW_IDS.studentJai,
      category: 'achievement',
      visibility: 'student_visible',
      text: 'First place in inter-house Telugu poetry recitation.',
      authorPersonId: LAKEVIEW_IDS.personTeacherMadhapur7B,
      createdAt: '2027-07-08T06:00:00.000Z',
    }),
  ];

  const photoAlbums: PhotoAlbum[] = [
    PhotoAlbumSchema.parse({
      id: 'alb_sci_day',
      organisationId: orgId,
      branchId: LAKEVIEW_IDS.branchMadhapur,
      sectionId: LAKEVIEW_IDS.secMadhapur7A,
      title: 'Class 7 Science Lab Demonstration',
      eventDate: '2027-07-10',
      photoCount: 8,
      storageMb: 12.4,
      mediaConsentVerified: true,
      removalRequestedBy: [],
    }),
    PhotoAlbumSchema.parse({
      id: 'alb_yoga_day',
      organisationId: orgId,
      branchId: LAKEVIEW_IDS.branchMadhapur,
      title: 'Morning Assembly & Yoga Day',
      eventDate: '2027-06-21',
      photoCount: 14,
      storageMb: 21.8,
      mediaConsentVerified: true,
      removalRequestedBy: [],
    }),
  ];

  const staffDirectory: StaffDirectoryEntry[] = [
    StaffDirectoryEntrySchema.parse({
      personId: LAKEVIEW_IDS.personAnita,
      staffCode: 'LV-STF-004',
      fullName: 'Anita',
      branchId: LAKEVIEW_IDS.branchMadhapur,
      department: 'teaching',
      designation: 'Class Teacher · Mathematics',
      employmentType: 'full_time',
      joiningDate: '2024-06-01',
      shiftLabel: '08:30 – 16:00',
      status: 'active',
      assignedClasses: ['Madhapur 7A', 'Madhapur 7B (Math)'],
      openIssuesCount: 0,
    }),
    StaffDirectoryEntrySchema.parse({
      personId: LAKEVIEW_IDS.personRDas,
      staffCode: 'LV-STF-002',
      fullName: 'R. Das',
      branchId: LAKEVIEW_IDS.branchMadhapur,
      department: 'office',
      designation: 'Office & Fee Coordinator',
      employmentType: 'full_time',
      joiningDate: '2023-05-15',
      shiftLabel: '08:30 – 16:30',
      status: 'active',
      assignedClasses: [],
      openIssuesCount: 1,
    }),
    StaffDirectoryEntrySchema.parse({
      personId: EXTRA_STAFF_IDS.personNaveen,
      staffCode: 'LV-STF-011',
      fullName: 'Naveen',
      branchId: LAKEVIEW_IDS.branchMadhapur,
      department: 'teaching',
      designation: 'Subject Teacher · English & Social',
      employmentType: 'full_time',
      joiningDate: '2025-06-02',
      shiftLabel: '08:30 – 16:00',
      status: 'active',
      assignedClasses: ['Madhapur 7A (English)', 'Madhapur 7B (Social)'],
      openIssuesCount: 0,
    }),
    StaffDirectoryEntrySchema.parse({
      personId: NON_TEACHING_STAFF_ID,
      staffCode: 'LV-STF-019',
      fullName: 'Srinivas',
      branchId: LAKEVIEW_IDS.branchMadhapur,
      department: 'support',
      designation: 'Lab Assistant & Bus Duty',
      employmentType: 'full_time',
      joiningDate: '2024-07-01',
      shiftLabel: '07:45 – 15:45',
      status: 'active',
      assignedClasses: [],
      openIssuesCount: 0,
    }),
    StaffDirectoryEntrySchema.parse({
      personId: LAKEVIEW_IDS.personPrincipalMadhapur,
      staffCode: 'LV-STF-001',
      fullName: 'M. Venkat',
      branchId: LAKEVIEW_IDS.branchMadhapur,
      department: 'leadership',
      designation: 'Branch Principal',
      employmentType: 'full_time',
      joiningDate: '2022-04-01',
      shiftLabel: '08:00 – 16:30',
      status: 'active',
      assignedClasses: [],
      openIssuesCount: 0,
    }),
  ];

  const payrollClose = PayrollCloseStateSchema.parse({
    periodLabel: 'June 2027',
    stage: 'prepared',
    preparedByPersonId: LAKEVIEW_IDS.personRDas,
    updatedAt: '2027-07-01T05:00:00.000Z',
  });

  const whatsappWallet = WhatsAppWalletSchema.parse({
    creditBalanceInr: 420.5,
    ratePerMessageInr: 0.115,
    monthlyCapInr: 500,
    spentThisMonthInr: 79.5,
    optedInGuardians: 19,
    optedOutGuardians: 3,
  });

  const whatsappLogs: WhatsAppDeliveryLog[] = [
    WhatsAppDeliveryLogSchema.parse({
      id: 'wa_log_1',
      organisationId: orgId,
      studentName: 'Nitya Sree',
      guardianName: 'P. Sree',
      templateType: 'absence_alert',
      deliveryStatus: 'delivered',
      acknowledged: false,
      costInr: 0.115,
      occurredAt: `${demoDate}T03:36:00.000Z`,
    }),
    WhatsAppDeliveryLogSchema.parse({
      id: 'wa_log_2',
      organisationId: orgId,
      studentName: 'Aarav Reddy',
      guardianName: 'K. Reddy',
      templateType: 'fee_reminder',
      deliveryStatus: 'suppressed_opted_out',
      acknowledged: false,
      costInr: 0,
      occurredAt: '2027-07-11T04:00:00.000Z',
    }),
  ];

  const settings = SchoolSettingsSchema.parse({
    organisationName: 'Lakeview School',
    schoolCode: 'LVS-HYD-27',
    board: 'Telangana State Board (SSC)',
    medium: 'English (Telugu UI enabled)',
    academicYearLabel: '2027-28',
    absenceWindowMinutes: 5,
    lateCountsAsAttending: true,
    allowStudentFeeSummary: false,
    requireSeparatePayrollApprover: true,
    storageUsedMb: 34.2,
    storageQuotaMb: 2048,
    onboardingStepCompleted: 10,
    activeStudentSnapshotCount: 22,
    monthlyPlanInr: 500,
    planTierLabel: '1–150 students · ₹500/month (₹6,000/yr)',
    renewalDate: '2028-06-01',
  });

  return {
    calendarEvents,
    syllabusChapters,
    studyResources,
    homeworkSubmissions: [],
    studentRemarks,
    photoAlbums,
    importBatches: [],
    staffDirectory,
    payrollClose,
    payrollCloseByOrg: { [orgId]: payrollClose },
    whatsappWallet,
    whatsappWalletByOrg: { [orgId]: whatsappWallet },
    whatsappLogs,
    settings,
    settingsByOrg: { [orgId]: settings },
  };
}
