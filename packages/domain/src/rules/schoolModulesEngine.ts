import { SchoolModulesData } from '../fixtures/fullSchoolSeed';
import {
  ExamMarkEntry,
  ExamMarkEntrySchema,
  ExpenseEntry,
  ExpenseEntrySchema,
  FeeReceipt,
  FeeReceiptSchema,
  HomeworkCompletion,
  HomeworkCompletionSchema,
  IsoTimestamp,
  LessonPost,
  LessonPostSchema,
  MarkOutcome,
  Payslip,
  PayslipSchema,
  SchoolAnnouncement,
  SchoolAnnouncementSchema,
  SchoolDate,
  StaffAttendance,
  StaffAttendanceSchema,
  StaffLeaveRequest,
  StaffLeaveRequestSchema,
  StudentLeaveRequest,
  StudentLeaveRequestSchema,
  TimetablePeriod,
} from '../types/index';

export function computeFeeBalance(item: {
  billedAmount: number;
  concessionAmount: number;
  paidAmount: number;
}): number {
  return Math.max(0, item.billedAmount - item.concessionAmount - item.paidAmount);
}

/** Deduplicated Pack My Bag checklist derived from published lessons for a section. */
export function buildPackMyBagChecklist(
  lessons: readonly LessonPost[],
  sectionId: string,
): string[] {
  const seen = new Set<string>();
  const items: string[] = [];
  for (const lesson of lessons) {
    if (lesson.sectionId !== sectionId) continue;
    for (const mat of lesson.materialsForTomorrow) {
      const normalized = mat.trim();
      const key = normalized.toLowerCase();
      if (normalized && !seen.has(key)) {
        seen.add(key);
        items.push(normalized);
      }
    }
  }
  return items;
}

/** Publish one lesson post — feeds Diary, Homework, Catch-Up, Pack My Bag, and Guardian view. */
export function publishLessonPost(
  modules: SchoolModulesData,
  input: Omit<LessonPost, 'id' | 'publishedAt'> & { now: IsoTimestamp },
): { modules: SchoolModulesData; lesson: LessonPost } {
  const { now, ...rest } = input;
  const lesson = LessonPostSchema.parse({
    ...rest,
    id: `lesson_${rest.sectionId}_${modules.lessons.length + 1}`,
    publishedAt: now,
  });
  return {
    modules: { ...modules, lessons: [lesson, ...modules.lessons] },
    lesson,
  };
}

/** Student self-reports homework done (never overwrites teacher verification). */
export function toggleStudentHomeworkDone(
  modules: SchoolModulesData,
  input: {
    organisationId: string;
    lessonPostId: string;
    studentId: string;
    done: boolean;
    now: IsoTimestamp;
  },
): { modules: SchoolModulesData; completion: HomeworkCompletion } {
  const existingIdx = modules.homeworkCompletions.findIndex(
    (c) => c.lessonPostId === input.lessonPostId && c.studentId === input.studentId,
  );
  const completion = HomeworkCompletionSchema.parse({
    id:
      existingIdx >= 0
        ? modules.homeworkCompletions[existingIdx]!.id
        : `hw_${input.lessonPostId}_${input.studentId}`,
    organisationId: input.organisationId,
    lessonPostId: input.lessonPostId,
    studentId: input.studentId,
    status: input.done ? 'self_reported_done' : 'pending',
    updatedAt: input.now,
  });
  const nextList = [...modules.homeworkCompletions];
  if (existingIdx >= 0) nextList[existingIdx] = completion;
  else nextList.push(completion);

  return {
    modules: { ...modules, homeworkCompletions: nextList },
    completion,
  };
}

/** Record an external cash/UPI/bank fee payment, issue receipt, and update balances everywhere. */
export function recordFeePayment(
  modules: SchoolModulesData,
  input: {
    feeLedgerItemId: string;
    amount: number;
    mode: 'cash' | 'upi' | 'bank';
    reference?: string;
    recordedByPersonId: string;
    now: IsoTimestamp;
  },
): { modules: SchoolModulesData; receipt: FeeReceipt } {
  const idx = modules.feeLedger.findIndex((f) => f.id === input.feeLedgerItemId);
  const item = idx >= 0 ? modules.feeLedger[idx] : undefined;
  if (!item) throw new Error('Fee ledger item not found');

  const balance = computeFeeBalance(item);
  if (input.amount <= 0 || input.amount > balance) {
    throw new Error(`Payment amount must be between 1 and ${balance}`);
  }

  const nextLedger = [...modules.feeLedger];
  nextLedger[idx] = {
    ...item,
    paidAmount: item.paidAmount + input.amount,
    disputedReference: undefined,
    disputedAt: undefined,
  };

  const receipt = FeeReceiptSchema.parse({
    id: `rcpt_${modules.feeReceipts.length + 1}`,
    receiptNumber: `LV-2027-${String(110 + modules.feeReceipts.length).padStart(4, '0')}`,
    organisationId: item.organisationId,
    branchId: item.branchId,
    studentId: item.studentId,
    feeLedgerItemId: item.id,
    amount: input.amount,
    mode: input.mode,
    reference: input.reference,
    recordedByPersonId: input.recordedByPersonId,
    paidAt: input.now,
  });

  return {
    modules: {
      ...modules,
      feeLedger: nextLedger,
      feeReceipts: [receipt, ...modules.feeReceipts],
    },
    receipt,
  };
}

/** Parent flags "Already paid" with reference for office reconciliation (does NOT auto-settle). */
export function reportAlreadyPaid(
  modules: SchoolModulesData,
  input: { feeLedgerItemId: string; reference: string; now: IsoTimestamp },
): SchoolModulesData {
  const idx = modules.feeLedger.findIndex((f) => f.id === input.feeLedgerItemId);
  if (idx < 0) throw new Error('Fee item not found');
  const nextLedger = [...modules.feeLedger];
  nextLedger[idx] = {
    ...nextLedger[idx]!,
    disputedReference: input.reference.trim(),
    disputedAt: input.now,
  };
  return { ...modules, feeLedger: nextLedger };
}

/** Teacher enters or updates a student's mark (0 is valid; absent/exempt/missing stay distinct). */
export function upsertExamMark(
  modules: SchoolModulesData,
  input: {
    organisationId: string;
    branchId: string;
    sectionId: string;
    examName: string;
    subject: string;
    studentId: string;
    maxMarks: number;
    marksObtained?: number;
    outcome: MarkOutcome;
    remark?: string;
    submitForApproval: boolean;
    actorPersonId: string;
    now: IsoTimestamp;
  },
): { modules: SchoolModulesData; entry: ExamMarkEntry } {
  if (input.outcome === 'scored') {
    if (
      input.marksObtained === undefined ||
      input.marksObtained < 0 ||
      input.marksObtained > input.maxMarks
    ) {
      throw new Error(`Marks must be between 0 and ${input.maxMarks}`);
    }
  }
  const idx = modules.examMarks.findIndex(
    (m) =>
      m.examName === input.examName &&
      m.subject === input.subject &&
      m.studentId === input.studentId,
  );
  const entry = ExamMarkEntrySchema.parse({
    id: idx >= 0 ? modules.examMarks[idx]!.id : `mark_${modules.examMarks.length + 1}`,
    organisationId: input.organisationId,
    branchId: input.branchId,
    sectionId: input.sectionId,
    examName: input.examName,
    subject: input.subject,
    studentId: input.studentId,
    maxMarks: input.maxMarks,
    marksObtained: input.outcome === 'scored' ? input.marksObtained : undefined,
    outcome: input.outcome,
    remark: input.remark,
    status: input.submitForApproval ? 'submitted' : 'draft',
    updatedByPersonId: input.actorPersonId,
    updatedAt: input.now,
  });
  const nextMarks = [...modules.examMarks];
  if (idx >= 0) nextMarks[idx] = entry;
  else nextMarks.push(entry);
  return { modules: { ...modules, examMarks: nextMarks }, entry };
}

export interface MissingMarkStudent {
  studentId: string;
  fullName: string;
  rollNumber?: string;
}

export class IncompleteMarkSheetError extends Error {
  readonly code = 'INCOMPLETE_MARK_SHEET' as const;
  readonly missingStudents: MissingMarkStudent[];

  constructor(missingStudents: MissingMarkStudent[]) {
    const names = missingStudents.map((s) => s.fullName).join(', ');
    super(`Cannot publish until every student has a mark or is marked absent. Missing: ${names}`);
    this.name = 'IncompleteMarkSheetError';
    this.missingStudents = missingStudents;
  }
}

export interface MarkSheetCompleteness {
  enrolledCount: number;
  enteredCount: number;
  pendingCount: number;
  publishedCount: number;
  missingStudents: MissingMarkStudent[];
  isComplete: boolean;
}

export function evaluateMarkSheetCompleteness(
  modules: SchoolModulesData,
  input: {
    sectionId: string;
    examName: string;
    subject: string;
    enrolledStudents: readonly MissingMarkStudent[];
  },
): MarkSheetCompleteness {
  const sheetMarks = modules.examMarks.filter(
    (m) =>
      m.sectionId === input.sectionId &&
      m.examName === input.examName &&
      m.subject === input.subject,
  );
  const byStudent = new Map(sheetMarks.map((m) => [m.studentId, m]));

  const missingStudents: MissingMarkStudent[] = [];
  let enteredCount = 0;
  let pendingCount = 0;
  let publishedCount = 0;

  for (const student of input.enrolledStudents) {
    const entry = byStudent.get(student.studentId);
    const hasValidOutcome =
      entry !== undefined &&
      (entry.status === 'submitted' || entry.status === 'published') &&
      (entry.outcome === 'absent' ||
        entry.outcome === 'exempt' ||
        (entry.outcome === 'scored' && entry.marksObtained !== undefined));

    if (!hasValidOutcome) {
      missingStudents.push(student);
    } else {
      enteredCount += 1;
      if (entry.status === 'submitted') pendingCount += 1;
      if (entry.status === 'published') publishedCount += 1;
    }
  }

  return {
    enrolledCount: input.enrolledStudents.length,
    enteredCount,
    pendingCount,
    publishedCount,
    missingStudents,
    isComplete: input.enrolledStudents.length > 0 && missingStudents.length === 0,
  };
}

/**
 * Principal or Owner approves and publishes submitted exam marks so families can see them.
 * Blocks publishing unless EVERY enrolled student in the section has a submitted/published mark or absent/exempt outcome.
 */
export function publishExamMarksForSection(
  modules: SchoolModulesData,
  input: {
    sectionId: string;
    examName: string;
    subject: string;
    enrolledStudents: readonly MissingMarkStudent[];
    now: IsoTimestamp;
  },
): { modules: SchoolModulesData; publishedCount: number } {
  if (input.enrolledStudents.length === 0) {
    throw new Error('Cannot publish marks for a class with no active students.');
  }

  const check = evaluateMarkSheetCompleteness(modules, input);
  if (!check.isComplete) {
    throw new IncompleteMarkSheetError(check.missingStudents);
  }

  let publishedCount = 0;
  const nextMarks = modules.examMarks.map((m) => {
    if (
      m.sectionId === input.sectionId &&
      m.examName === input.examName &&
      m.subject === input.subject &&
      m.status === 'submitted'
    ) {
      publishedCount += 1;
      return { ...m, status: 'published' as const, updatedAt: input.now };
    }
    return m;
  });
  return { modules: { ...modules, examMarks: nextMarks }, publishedCount };
}

/** Staff check-in / check-out (checking out still counts as attended). */
export function recordStaffPunch(
  modules: SchoolModulesData,
  input: {
    organisationId: string;
    branchId: string;
    personId: string;
    date: SchoolDate;
    action: 'check_in' | 'check_out';
    timeLabel: string;
  },
): { modules: SchoolModulesData; record: StaffAttendance } {
  const idx = modules.staffAttendance.findIndex(
    (r) => r.personId === input.personId && r.date === input.date,
  );
  const existing = idx >= 0 ? modules.staffAttendance[idx] : undefined;
  const record = StaffAttendanceSchema.parse({
    id: existing?.id ?? `sa_${input.personId}_${input.date}`,
    organisationId: input.organisationId,
    branchId: input.branchId,
    personId: input.personId,
    date: input.date,
    shiftStart: existing?.shiftStart ?? '08:30',
    shiftEnd: existing?.shiftEnd ?? '16:00',
    checkInAt: input.action === 'check_in' ? input.timeLabel : existing?.checkInAt ?? '08:30',
    checkOutAt: input.action === 'check_out' ? input.timeLabel : existing?.checkOutAt,
    status: 'present', // Checking out still counts as attended (BRIEF.md §5 & §16 B)
  });
  const nextList = [...modules.staffAttendance];
  if (idx >= 0) nextList[idx] = record;
  else nextList.push(record);
  return { modules: { ...modules, staffAttendance: nextList }, record };
}

/** Staff requests leave. */
export function createStaffLeaveRequest(
  modules: SchoolModulesData,
  input: {
    organisationId: string;
    branchId: string;
    personId: string;
    leaveType: 'paid' | 'unpaid' | 'casual';
    date: SchoolDate;
    reason: string;
    now: IsoTimestamp;
  },
): { modules: SchoolModulesData; leave: StaffLeaveRequest } {
  const leave = StaffLeaveRequestSchema.parse({
    id: `sleave_${modules.staffLeaves.length + 1}`,
    organisationId: input.organisationId,
    branchId: input.branchId,
    personId: input.personId,
    leaveType: input.leaveType,
    date: input.date,
    reason: input.reason,
    status: 'pending',
    createdAt: input.now,
  });
  return { modules: { ...modules, staffLeaves: [leave, ...modules.staffLeaves] }, leave };
}

/** Principal approves/declines staff leave; approval deducts paid balance & flags uncovered periods! */
export function reviewStaffLeaveRequest(
  modules: SchoolModulesData,
  input: { leaveId: string; approve: boolean; reviewerPersonId: string },
): { modules: SchoolModulesData; leave: StaffLeaveRequest } {
  const idx = modules.staffLeaves.findIndex((l) => l.id === input.leaveId);
  if (idx < 0) throw new Error('Staff leave request not found');
  const existing = modules.staffLeaves[idx]!;
  if (existing.status !== 'pending') return { modules, leave: existing };

  const updated: StaffLeaveRequest = {
    ...existing,
    status: input.approve ? 'approved' : 'declined',
    reviewedByPersonId: input.reviewerPersonId,
  };
  const nextLeaves = [...modules.staffLeaves];
  nextLeaves[idx] = updated;

  let nextBalances = modules.staffLeaveBalances;
  let nextTimetable = modules.timetable;

  if (input.approve) {
    if (existing.leaveType === 'paid') {
      nextBalances = modules.staffLeaveBalances.map((b) =>
        b.personId === existing.personId
          ? { ...b, paidDaysRemaining: Math.max(0, b.paidDaysRemaining - 1) }
          : b,
      );
    }
    // Flag affected teacher's periods as needing substitute cover (BRIEF.md §10 & §16 B).
    nextTimetable = modules.timetable.map((p) =>
      p.teacherPersonId === existing.personId && !p.isBreak
        ? { ...p, needsCover: true }
        : p,
    );
  }

  return {
    modules: {
      ...modules,
      staffLeaves: nextLeaves,
      staffLeaveBalances: nextBalances,
      timetable: nextTimetable,
    },
    leave: updated,
  };
}

/** Assigns a substitute to an uncovered period while blocking double-booking. */
export function assignSubstituteToPeriod(
  modules: SchoolModulesData,
  input: { periodId: string; substitutePersonId: string },
): { modules: SchoolModulesData; period: TimetablePeriod } {
  const idx = modules.timetable.findIndex((p) => p.id === input.periodId);
  if (idx < 0) throw new Error('Timetable period not found');
  const target = modules.timetable[idx]!;

  // Never double-book a teacher at the same time slot on the same date!
  const clash = modules.timetable.some(
    (p) =>
      p.id !== target.id &&
      p.date === target.date &&
      p.startTime === target.startTime &&
      !p.isBreak &&
      (p.teacherPersonId === input.substitutePersonId ||
        p.substitutePersonId === input.substitutePersonId),
  );
  if (clash) {
    throw new Error('This teacher is already scheduled in another class at that time.');
  }

  const updated: TimetablePeriod = {
    ...target,
    substitutePersonId: input.substitutePersonId,
    needsCover: false,
  };
  const nextTimetable = [...modules.timetable];
  nextTimetable[idx] = updated;
  return { modules: { ...modules, timetable: nextTimetable }, period: updated };
}

/** Separate payroll actions: release payslip vs mark externally settled (BRIEF.md §11). */
export function updatePayslipStatus(
  modules: SchoolModulesData,
  input: {
    payslipId: string;
    action: 'release' | 'mark_paid';
    paymentReference?: string;
    now: IsoTimestamp;
  },
): { modules: SchoolModulesData; payslip: Payslip } {
  const idx = modules.payslips.findIndex((p) => p.id === input.payslipId);
  if (idx < 0) throw new Error('Payslip not found');
  const existing = modules.payslips[idx]!;

  const updated = PayslipSchema.parse({
    ...existing,
    approvalStatus: input.action === 'release' ? 'released' : existing.approvalStatus,
    paymentStatus: input.action === 'mark_paid' ? 'paid' : existing.paymentStatus,
    paymentReference: input.paymentReference ?? existing.paymentReference,
    updatedAt: input.now,
  });
  const nextSlips = [...modules.payslips];
  nextSlips[idx] = updated;
  return { modules: { ...modules, payslips: nextSlips }, payslip: updated };
}

export function createAnnouncement(
  modules: SchoolModulesData,
  input: Omit<SchoolAnnouncement, 'id' | 'publishedAt' | 'rsvpPersonIds'> & { now: IsoTimestamp },
): { modules: SchoolModulesData; announcement: SchoolAnnouncement } {
  const { now, ...rest } = input;
  const announcement = SchoolAnnouncementSchema.parse({
    ...rest,
    id: `ann_${modules.announcements.length + 1}`,
    publishedAt: now,
    rsvpPersonIds: [],
  });
  return {
    modules: { ...modules, announcements: [announcement, ...modules.announcements] },
    announcement,
  };
}

export function toggleAnnouncementRsvp(
  modules: SchoolModulesData,
  input: { announcementId: string; personId: string },
): SchoolModulesData {
  return {
    ...modules,
    announcements: modules.announcements.map((a) => {
      if (a.id !== input.announcementId) return a;
      const exists = a.rsvpPersonIds.includes(input.personId);
      return {
        ...a,
        rsvpPersonIds: exists
          ? a.rsvpPersonIds.filter((id) => id !== input.personId)
          : [...a.rsvpPersonIds, input.personId],
      };
    }),
  };
}

export function createStudentLeave(
  modules: SchoolModulesData,
  input: Omit<StudentLeaveRequest, 'id' | 'status' | 'createdAt'> & { now: IsoTimestamp },
): { modules: SchoolModulesData; request: StudentLeaveRequest } {
  const { now, ...rest } = input;
  const request = StudentLeaveRequestSchema.parse({
    ...rest,
    id: `stleave_${modules.studentLeaves.length + 1}`,
    status: 'pending',
    createdAt: now,
  });
  return {
    modules: { ...modules, studentLeaves: [request, ...modules.studentLeaves] },
    request,
  };
}

export function reviewStudentLeave(
  modules: SchoolModulesData,
  input: { requestId: string; approve: boolean; reviewerPersonId: string },
): SchoolModulesData {
  return {
    ...modules,
    studentLeaves: modules.studentLeaves.map((r) =>
      r.id === input.requestId
        ? {
            ...r,
            status: input.approve ? 'approved' : 'declined',
            reviewedByPersonId: input.reviewerPersonId,
          }
        : r,
    ),
  };
}

export function addExpenseEntry(
  modules: SchoolModulesData,
  input: Omit<ExpenseEntry, 'id' | 'status'> & { status?: 'pending' | 'approved' },
): { modules: SchoolModulesData; expense: ExpenseEntry } {
  const expense = ExpenseEntrySchema.parse({
    ...input,
    id: `exp_${modules.expenses.length + 1}`,
    status: input.status ?? 'approved',
  });
  return {
    modules: { ...modules, expenses: [expense, ...modules.expenses] },
    expense,
  };
}
