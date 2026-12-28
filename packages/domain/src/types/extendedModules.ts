import { z } from 'zod';
import { IsoTimestampSchema, SchoolDateSchema } from './common';

// 1. School Calendar (holidays, working Saturdays, exams, events, revised schedules)
export const CalendarEventSchema = z
  .object({
    id: z.string().min(1),
    organisationId: z.string().min(1),
    branchId: z.string().min(1).optional(),
    date: SchoolDateSchema,
    title: z.string().min(1),
    category: z.enum(['holiday', 'exam', 'event', 'working_saturday', 'assembly']),
    location: z.string().optional(),
    requiredItems: z.array(z.string()).default([]),
    requiresConsent: z.boolean().default(false),
    requiresRsvp: z.boolean().default(false),
    acknowledgedBy: z.array(z.string()).default([]),
    rsvpBy: z.array(z.string()).default([]),
    consentedBy: z.array(z.string()).default([]),
  })
  .strict();
export type CalendarEvent = z.infer<typeof CalendarEventSchema>;

// 2. Syllabus, Exam Portions & Digital Study Library
export const SyllabusChapterSchema = z
  .object({
    id: z.string().min(1),
    organisationId: z.string().min(1),
    branchId: z.string().min(1),
    gradeCode: z.string().min(1),
    subject: z.string().min(1),
    chapterNumber: z.number().int().min(1),
    title: z.string().min(1),
    status: z.enum(['planned', 'in_progress', 'covered', 'needs_revision']),
    includedInNextExam: z.boolean().default(false),
    updatedAt: IsoTimestampSchema,
  })
  .strict();
export type SyllabusChapter = z.infer<typeof SyllabusChapterSchema>;

export const StudyResourceSchema = z
  .object({
    id: z.string().min(1),
    organisationId: z.string().min(1),
    branchId: z.string().min(1),
    sectionId: z.string().min(1),
    subject: z.string().min(1),
    chapterTitle: z.string().min(1),
    title: z.string().min(1),
    fileType: z.enum(['pdf', 'note', 'worksheet', 'image', 'audio', 'link']),
    fileSizeLabel: z.string().min(1), // e.g. "240 KB"
    summary: z.string().min(1),
    uploadedByPersonId: z.string().min(1),
    uploadedAt: IsoTimestampSchema,
  })
  .strict();
export type StudyResource = z.infer<typeof StudyResourceSchema>;

// 3. Homework digital submissions & teacher feedback
export const HomeworkSubmissionRecordSchema = z
  .object({
    id: z.string().min(1),
    organisationId: z.string().min(1),
    lessonPostId: z.string().min(1),
    studentId: z.string().min(1),
    submissionText: z.string().min(1),
    attachmentLabel: z.string().optional(),
    status: z.enum(['submitted', 'returned', 'verified', 'excused']),
    teacherFeedback: z.string().optional(),
    submittedAt: IsoTimestampSchema,
  })
  .strict();
export type HomeworkSubmissionRecord = z.infer<typeof HomeworkSubmissionRecordSchema>;

// 4. Teacher Remarks, Achievements & Controlled Photo Albums
export const StudentRemarkSchema = z
  .object({
    id: z.string().min(1),
    organisationId: z.string().min(1),
    branchId: z.string().min(1),
    studentId: z.string().min(1),
    category: z.enum(['appreciation', 'achievement', 'improvement', 'concern']),
    visibility: z.enum(['staff_only', 'guardian_only', 'student_visible']),
    text: z.string().trim().min(3),
    authorPersonId: z.string().min(1),
    createdAt: IsoTimestampSchema,
  })
  .strict();
export type StudentRemark = z.infer<typeof StudentRemarkSchema>;

export const PhotoAlbumSchema = z
  .object({
    id: z.string().min(1),
    organisationId: z.string().min(1),
    branchId: z.string().min(1),
    sectionId: z.string().min(1).optional(),
    title: z.string().min(1),
    eventDate: SchoolDateSchema,
    photoCount: z.number().int().min(0),
    storageMb: z.number().min(0),
    mediaConsentVerified: z.boolean(),
    removalRequestedBy: z.array(z.string()).default([]),
  })
  .strict();
export type PhotoAlbum = z.infer<typeof PhotoAlbumSchema>;

// 5. Bulk Student Import Preview (New / Changed / Unchanged / Needs review / Rejected)
export const ImportRowStatusSchema = z.enum([
  'new',
  'changed',
  'unchanged',
  'needs_review',
  'rejected',
]);
export type ImportRowStatus = z.infer<typeof ImportRowStatusSchema>;

export const StudentImportPreviewRowSchema = z
  .object({
    rowNumber: z.number().int().min(1),
    admissionId: z.string(),
    fullName: z.string(),
    grade: z.string(),
    section: z.string(),
    rollNumber: z.string(),
    guardianName: z.string(),
    language: z.string(),
    status: ImportRowStatusSchema,
    issue: z.string().optional(),
  })
  .strict();
export type StudentImportPreviewRow = z.infer<typeof StudentImportPreviewRowSchema>;

export const ImportBatchSummarySchema = z
  .object({
    id: z.string().min(1),
    createdAt: IsoTimestampSchema,
    actorPersonId: z.string().min(1),
    totalRows: z.number().int(),
    importedCount: z.number().int(),
    undone: z.boolean().default(false),
  })
  .strict();
export type ImportBatchSummary = z.infer<typeof ImportBatchSummarySchema>;

// 6. Staff Directory (including non-teaching staff) & Payroll Close
export const StaffDirectoryEntrySchema = z
  .object({
    personId: z.string().min(1),
    staffCode: z.string().min(1),
    fullName: z.string().min(1),
    branchId: z.string().min(1),
    department: z.enum(['teaching', 'office', 'leadership', 'support']),
    designation: z.string().min(1),
    employmentType: z.enum(['full_time', 'part_time', 'contract']),
    joiningDate: SchoolDateSchema,
    shiftLabel: z.string().min(1),
    status: z.enum(['active', 'invited', 'on_leave', 'departed']),
    assignedClasses: z.array(z.string()).default([]),
    openIssuesCount: z.number().int().min(0).default(0),
  })
  .strict();
export type StaffDirectoryEntry = z.infer<typeof StaffDirectoryEntrySchema>;

export const PayrollCloseStateSchema = z
  .object({
    periodLabel: z.string().min(1),
    stage: z.enum([
      'attendance_review',
      'inputs_closed',
      'prepared',
      'validated',
      'approved',
      'released',
      'settled',
    ]),
    preparedByPersonId: z.string().min(1),
    approvedByPersonId: z.string().min(1).optional(),
    updatedAt: IsoTimestampSchema,
  })
  .strict();
export type PayrollCloseState = z.infer<typeof PayrollCloseStateSchema>;

// 7. WhatsApp Credit Wallet & Delivery Log (Simulator in demo — sends nothing externally)
export const WhatsAppDeliveryLogSchema = z
  .object({
    id: z.string().min(1),
    organisationId: z.string().min(1),
    studentName: z.string().min(1),
    guardianName: z.string().min(1),
    templateType: z.enum(['absence_alert', 'absence_correction', 'fee_reminder']),
    deliveryStatus: z.enum([
      'queued',
      'delivered',
      'failed',
      'suppressed_opted_out',
      'suppressed_no_credit',
    ]),
    acknowledged: z.boolean(),
    costInr: z.number().min(0),
    occurredAt: IsoTimestampSchema,
  })
  .strict();
export type WhatsAppDeliveryLog = z.infer<typeof WhatsAppDeliveryLogSchema>;

export const WhatsAppWalletSchema = z
  .object({
    creditBalanceInr: z.number().min(0),
    ratePerMessageInr: z.number().positive(),
    monthlyCapInr: z.number().positive(),
    spentThisMonthInr: z.number().min(0),
    optedInGuardians: z.number().int().min(0),
    optedOutGuardians: z.number().int().min(0),
  })
  .strict();
export type WhatsAppWallet = z.infer<typeof WhatsAppWalletSchema>;

// 8. School Policies, Onboarding Progress, Year Rollover & Subscription
export const SchoolSettingsSchema = z
  .object({
    organisationName: z.string().min(1),
    schoolCode: z.string().min(1),
    board: z.string().min(1),
    medium: z.string().min(1),
    academicYearLabel: z.string().min(1),
    absenceWindowMinutes: z.number().int().min(0).max(30),
    lateCountsAsAttending: z.boolean(),
    allowStudentFeeSummary: z.boolean(),
    requireSeparatePayrollApprover: z.boolean(),
    storageUsedMb: z.number().min(0),
    storageQuotaMb: z.number().positive(),
    onboardingStepCompleted: z.number().int().min(1).max(10),
    activeStudentSnapshotCount: z.number().int().min(0),
    monthlyPlanInr: z.number().positive(),
    planTierLabel: z.string().min(1),
    renewalDate: SchoolDateSchema,
  })
  .strict();
export type SchoolSettings = z.infer<typeof SchoolSettingsSchema>;
