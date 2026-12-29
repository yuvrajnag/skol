import { z } from 'zod';
import { IsoTimestampSchema, SchoolDateSchema } from './common';

// 1. Timetable & Substitutions
export const TimetablePeriodSchema = z
  .object({
    id: z.string().min(1),
    organisationId: z.string().min(1),
    branchId: z.string().min(1),
    sectionId: z.string().min(1),
    date: SchoolDateSchema,
    periodNumber: z.number().int().min(1),
    startTime: z.string().min(1), // e.g. "08:45"
    endTime: z.string().min(1), // e.g. "09:30"
    subject: z.string().min(1),
    teacherPersonId: z.string().min(1),
    substitutePersonId: z.string().min(1).optional(),
    room: z.string().min(1).optional(),
    isBreak: z.boolean().default(false),
    needsCover: z.boolean().default(false),
  })
  .strict();
export type TimetablePeriod = z.infer<typeof TimetablePeriodSchema>;

// 2. Teach Once, Use Everywhere (Lessons, Homework, Catch-Up, Pack My Bag)
export const LessonPostSchema = z
  .object({
    id: z.string().min(1),
    organisationId: z.string().min(1),
    branchId: z.string().min(1),
    sectionId: z.string().min(1),
    date: SchoolDateSchema,
    subject: z.string().min(1),
    chapter: z.string().min(1),
    topic: z.string().min(1),
    classwork: z.string().min(1),
    homeworkTitle: z.string().optional(),
    homeworkDueDate: SchoolDateSchema.optional(),
    materialsForTomorrow: z.array(z.string().min(1)).default([]),
    authorPersonId: z.string().min(1),
    publishedAt: IsoTimestampSchema,
  })
  .strict();
export type LessonPost = z.infer<typeof LessonPostSchema>;

export const HomeworkCompletionSchema = z
  .object({
    id: z.string().min(1),
    organisationId: z.string().min(1),
    lessonPostId: z.string().min(1),
    studentId: z.string().min(1),
    status: z.enum(['pending', 'self_reported_done', 'teacher_verified']),
    updatedAt: IsoTimestampSchema,
  })
  .strict();
export type HomeworkCompletion = z.infer<typeof HomeworkCompletionSchema>;

// 3. Exams, Marks & Report Cards (0 is valid; absent/exempt/missing are distinct)
export const MarkOutcomeSchema = z.enum(['scored', 'absent', 'exempt', 'missing']);
export type MarkOutcome = z.infer<typeof MarkOutcomeSchema>;

export const ExamSheetDefinitionSchema = z
  .object({
    id: z.string().min(1),
    organisationId: z.string().min(1),
    branchId: z.string().min(1),
    sectionId: z.string().min(1),
    examName: z.string().min(1),
    subject: z.string().min(1),
    maxMarks: z.number().positive(),
    examDate: SchoolDateSchema,
  })
  .strict();
export type ExamSheetDefinition = z.infer<typeof ExamSheetDefinitionSchema>;

export const ExamMarkEntrySchema = z
  .object({
    id: z.string().min(1),
    organisationId: z.string().min(1),
    branchId: z.string().min(1),
    sectionId: z.string().min(1),
    examName: z.string().min(1),
    subject: z.string().min(1),
    studentId: z.string().min(1),
    maxMarks: z.number().positive(),
    marksObtained: z.number().min(0).optional(),
    outcome: MarkOutcomeSchema,
    remark: z.string().optional(),
    status: z.enum(['draft', 'submitted', 'published']),
    updatedByPersonId: z.string().min(1),
    updatedAt: IsoTimestampSchema,
  })
  .strict();
export type ExamMarkEntry = z.infer<typeof ExamMarkEntrySchema>;

// 4. Fees, Receipts, Already-Paid Disputes & School Expenses
export const FeeLedgerItemSchema = z
  .object({
    id: z.string().min(1),
    organisationId: z.string().min(1),
    branchId: z.string().min(1),
    studentId: z.string().min(1),
    feeHead: z.string().min(1),
    termLabel: z.string().min(1),
    dueDate: SchoolDateSchema,
    billedAmount: z.number().min(0),
    concessionAmount: z.number().min(0).default(0),
    paidAmount: z.number().min(0).default(0),
    disputedReference: z.string().optional(),
    disputedAt: IsoTimestampSchema.optional(),
  })
  .strict();
export type FeeLedgerItem = z.infer<typeof FeeLedgerItemSchema>;

export const FeeReceiptSchema = z
  .object({
    id: z.string().min(1),
    receiptNumber: z.string().min(1),
    organisationId: z.string().min(1),
    branchId: z.string().min(1),
    studentId: z.string().min(1),
    feeLedgerItemId: z.string().min(1),
    amount: z.number().positive(),
    mode: z.enum(['cash', 'upi', 'bank']),
    reference: z.string().optional(),
    recordedByPersonId: z.string().min(1),
    paidAt: IsoTimestampSchema,
    reversedAt: IsoTimestampSchema.optional(),
    reversalReason: z.string().optional(),
    reversedByPersonId: z.string().optional(),
  })
  .strict();
export type FeeReceipt = z.infer<typeof FeeReceiptSchema>;

export const ExpenseEntrySchema = z
  .object({
    id: z.string().min(1),
    organisationId: z.string().min(1),
    branchId: z.string().min(1),
    category: z.string().min(1),
    payee: z.string().min(1),
    amount: z.number().positive(),
    date: SchoolDateSchema,
    status: z.enum(['pending', 'approved']),
    recordedByPersonId: z.string().min(1),
  })
  .strict();
export type ExpenseEntry = z.infer<typeof ExpenseEntrySchema>;

// 5. Announcements, Events & Student Leave
export const SchoolAnnouncementSchema = z
  .object({
    id: z.string().min(1),
    organisationId: z.string().min(1),
    branchId: z.string().min(1).optional(),
    sectionId: z.string().min(1).optional(),
    kind: z.enum(['circular', 'event']),
    title: z.string().min(1),
    body: z.string().min(1),
    eventDate: SchoolDateSchema.optional(),
    authorPersonId: z.string().min(1),
    publishedAt: IsoTimestampSchema,
    rsvpPersonIds: z.array(z.string()).default([]),
  })
  .strict();
export type SchoolAnnouncement = z.infer<typeof SchoolAnnouncementSchema>;

export const StudentLeaveRequestSchema = z
  .object({
    id: z.string().min(1),
    organisationId: z.string().min(1),
    branchId: z.string().min(1),
    sectionId: z.string().min(1),
    studentId: z.string().min(1),
    guardianPersonId: z.string().min(1),
    fromDate: SchoolDateSchema,
    toDate: SchoolDateSchema,
    reason: z.string().trim().min(3),
    status: z.enum(['pending', 'approved', 'declined']),
    reviewedByPersonId: z.string().min(1).optional(),
    createdAt: IsoTimestampSchema,
  })
  .strict();
export type StudentLeaveRequest = z.infer<typeof StudentLeaveRequestSchema>;

// 6. Staff Attendance, Staff Leave & Monthly Payroll / Payslips
export const StaffAttendanceSchema = z
  .object({
    id: z.string().min(1),
    organisationId: z.string().min(1),
    branchId: z.string().min(1),
    personId: z.string().min(1),
    date: SchoolDateSchema,
    shiftStart: z.string().min(1),
    shiftEnd: z.string().min(1),
    checkInAt: z.string().optional(), // e.g. "08:25"
    checkOutAt: z.string().optional(), // e.g. "16:05"
    status: z.enum(['pending', 'present', 'late', 'approved_leave', 'absent']),
  })
  .strict();
export type StaffAttendance = z.infer<typeof StaffAttendanceSchema>;

export const StaffLeaveRequestSchema = z
  .object({
    id: z.string().min(1),
    organisationId: z.string().min(1),
    branchId: z.string().min(1),
    personId: z.string().min(1),
    leaveType: z.enum(['paid', 'unpaid', 'casual']),
    date: SchoolDateSchema,
    reason: z.string().trim().min(3),
    status: z.enum(['pending', 'approved', 'declined']),
    reviewedByPersonId: z.string().min(1).optional(),
    createdAt: IsoTimestampSchema,
  })
  .strict();
export type StaffLeaveRequest = z.infer<typeof StaffLeaveRequestSchema>;

export const StaffLeaveBalanceSchema = z
  .object({
    personId: z.string().min(1),
    paidDaysRemaining: z.number().min(0),
  })
  .strict();
export type StaffLeaveBalance = z.infer<typeof StaffLeaveBalanceSchema>;

export const PayslipSchema = z
  .object({
    id: z.string().min(1),
    organisationId: z.string().min(1),
    branchId: z.string().min(1),
    personId: z.string().min(1),
    employeeName: z.string().min(1),
    designation: z.string().min(1),
    periodLabel: z.string().min(1), // e.g. "June 2027"
    basePay: z.number().min(0),
    allowances: z.number().min(0),
    extraDuty: z.number().min(0),
    deductions: z.number().min(0),
    netPay: z.number().min(0),
    approvalStatus: z.enum(['draft', 'reviewed', 'released']),
    paymentStatus: z.enum(['unpaid', 'paid']),
    paymentReference: z.string().optional(),
    updatedAt: IsoTimestampSchema,
  })
  .strict();
export type Payslip = z.infer<typeof PayslipSchema>;
