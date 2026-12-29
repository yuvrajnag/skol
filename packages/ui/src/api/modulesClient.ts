import {
  ActorContext,
  ExamMarkEntry,
  ExamSheetDefinition,
  ExpenseEntry,
  FeeLedgerItem,
  FeeReceipt,
  LessonPost,
  MarkOutcome,
  Payslip,
  SchoolAnnouncement,
  SchoolDate,
  StaffAttendance,
  StaffLeaveRequest,
  StudentDayAttendance,
  StudentLeaveRequest,
  TimetablePeriod,
} from '@schoolchapter/domain';
import { SchoolChapterApiClient } from './client';

export interface FamilyStudentHubResponse {
  date: SchoolDate;
  student: {
    id: string;
    fullName: string;
    preferredName?: string;
    admissionId: string;
  };
  branchName: string;
  sectionId: string;
  sectionName: string;
  rollNumber: string;
  attendance: StudentDayAttendance;
  timetable: Array<TimetablePeriod & { teacherName: string; substituteName?: string }>;
  lessons: Array<
    LessonPost & {
      authorName: string;
      homeworkStatus: 'pending' | 'self_reported_done' | 'teacher_verified';
    }
  >;
  catchUpLessons: Array<
    LessonPost & {
      authorName: string;
      homeworkStatus: 'pending' | 'self_reported_done' | 'teacher_verified';
    }
  >;
  packMyBag: string[];
  publishedResults: ExamMarkEntry[];
  announcements: Array<SchoolAnnouncement & { authorName: string; hasRsvped: boolean }>;
  feeItems: Array<FeeLedgerItem & { balance: number }>;
  feeReceipts: FeeReceipt[];
  leaveRequests: StudentLeaveRequest[];
}

export interface TeacherWorkspaceResponse {
  date: SchoolDate;
  timetable: Array<
    TimetablePeriod & { sectionName: string; teacherName: string; substituteName?: string }
  >;
  lessons: Array<LessonPost & { sectionName: string; authorName: string }>;
  examSheets: Array<ExamSheetDefinition & { sectionName: string }>;
  examMarks: Array<ExamMarkEntry & { studentName: string; sectionName: string }>;
  students: Array<{
    studentId: string;
    fullName: string;
    rollNumber: string;
    sectionId: string;
  }>;
  staffAttendance?: StaffAttendance;
  leaveBalance: number;
  myLeaves: StaffLeaveRequest[];
  myPayslips: Payslip[];
}

export interface StaffOperationsResponse {
  date: SchoolDate;
  finance: {
    totalBilled: number;
    totalCollected: number;
    totalOutstanding: number;
    totalExpenses: number;
    feeItems: Array<
      FeeLedgerItem & {
        studentName: string;
        admissionId: string;
        sectionName: string;
        branchName: string;
        balance: number;
      }
    >;
    receipts: FeeReceipt[];
    expenses: Array<ExpenseEntry & { branchName: string }>;
  };
  students: Array<{
    studentId: string;
    admissionId: string;
    fullName: string;
    rollNumber: string;
    sectionId: string;
    sectionName: string;
    branchName: string;
    guardianName?: string;
    status: string;
    feeBalance: number;
  }>;
  announcements: Array<SchoolAnnouncement & { authorName: string; rsvpCount: number }>;
  studentLeaves: Array<StudentLeaveRequest & { studentName: string; sectionName: string }>;
  submittedExamGroups: Array<{
    sectionId: string;
    sectionName: string;
    branchName: string;
    examName: string;
    subject: string;
    maxMarks?: number;
    enrolledCount?: number;
    enteredCount?: number;
    pendingCount: number;
    publishedCount: number;
    missingStudents?: string[];
    canPublish?: boolean;
  }>;
  people: {
    staffAttendance: Array<StaffAttendance & { employeeName: string }>;
    staffLeaves: Array<StaffLeaveRequest & { employeeName: string }>;
    uncoveredPeriods: Array<TimetablePeriod & { sectionName: string; teacherName: string }>;
    substituteCandidates: Array<{ personId: string; fullName: string }>;
    payslips: Payslip[];
  };
}

/**
 * Helper calling the extended full-school module endpoints through SchoolChapterApiClient.
 */
export function createModulesApi(api: SchoolChapterApiClient) {
  const call = async <T,>(
    path: string,
    opts: { method?: 'GET' | 'POST'; actor: ActorContext; body?: unknown },
  ): Promise<T> => {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'x-org-id': opts.actor.organisationId,
      'x-actor-person-id': opts.actor.personId,
      'x-actor-role': opts.actor.activeRole,
      'x-actor-context': opts.actor.activeContext,
      ...(opts.actor.activeBranchId ? { 'x-actor-branch-id': opts.actor.activeBranchId } : {}),
    };
    const res = await fetch(`${api.getBaseUrl()}${path}`, {
      method: opts.method ?? 'GET',
      headers,
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    });
    const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) {
      throw new Error(typeof json.error === 'string' ? json.error : `Error ${res.status}`);
    }
    return json as T;
  };

  return {
    getFamilyStudentHub: (actor: ActorContext, studentId: string, date: SchoolDate) =>
      call<FamilyStudentHubResponse>(
        `/family/students/${encodeURIComponent(studentId)}/hub?date=${encodeURIComponent(date)}`,
        { actor },
      ),
    toggleHomeworkDone: (
      actor: ActorContext,
      payload: { lessonPostId: string; studentId: string; done: boolean },
    ) => call('/family/homework/toggle', { method: 'POST', actor, body: payload }),
    reportAlreadyPaid: (
      actor: ActorContext,
      payload: { feeLedgerItemId: string; reference: string },
    ) => call('/family/fees/already-paid', { method: 'POST', actor, body: payload }),
    submitStudentLeave: (
      actor: ActorContext,
      payload: { studentId: string; fromDate: SchoolDate; toDate: SchoolDate; reason: string },
    ) => call('/family/leave', { method: 'POST', actor, body: payload }),
    toggleAnnouncementRsvp: (actor: ActorContext, announcementId: string) =>
      call(`/family/announcements/${encodeURIComponent(announcementId)}/rsvp`, {
        method: 'POST',
        actor,
        body: {},
      }),

    getTeacherWorkspace: (actor: ActorContext, date: SchoolDate) =>
      call<TeacherWorkspaceResponse>(`/teacher/workspace?date=${encodeURIComponent(date)}`, {
        actor,
      }),
    publishLesson: (
      actor: ActorContext,
      date: SchoolDate,
      payload: {
        sectionId: string;
        subject: string;
        chapter: string;
        topic: string;
        classwork: string;
        homeworkTitle?: string;
        homeworkDueDate?: SchoolDate;
        materialsForTomorrow: string[];
      },
    ) =>
      call(`/teacher/lessons?date=${encodeURIComponent(date)}`, {
        method: 'POST',
        actor,
        body: payload,
      }),
    upsertExamMark: (
      actor: ActorContext,
      payload: {
        sectionId: string;
        examName: string;
        subject: string;
        studentId: string;
        maxMarks: number;
        marksObtained?: number;
        outcome: MarkOutcome;
        remark?: string;
        submitForApproval: boolean;
      },
    ) => call('/teacher/marks', { method: 'POST', actor, body: payload }),
    recordStaffPunch: (
      actor: ActorContext,
      date: SchoolDate,
      payload: { action: 'check_in' | 'check_out' },
    ) =>
      call<{ record: StaffAttendance }>(`/staff/attendance/punch?date=${encodeURIComponent(date)}`, {
        method: 'POST',
        actor,
        body: payload,
      }),
    submitStaffLeave: (
      actor: ActorContext,
      payload: { leaveType: 'paid' | 'unpaid' | 'casual'; date: SchoolDate; reason: string },
    ) => call('/staff/leave', { method: 'POST', actor, body: payload }),

    getStaffOperations: (actor: ActorContext, date: SchoolDate) =>
      call<StaffOperationsResponse>(`/staff/operations?date=${encodeURIComponent(date)}`, {
        actor,
      }),
    recordFeePayment: (
      actor: ActorContext,
      payload: { feeLedgerItemId: string; amount: number; mode: 'cash' | 'upi' | 'bank'; reference?: string },
    ) => call('/staff/fees/pay', { method: 'POST', actor, body: payload }),
    recordExpense: (
      actor: ActorContext,
      date: SchoolDate,
      payload: { branchId: string; category: string; payee: string; amount: number },
    ) =>
      call(`/staff/expenses?date=${encodeURIComponent(date)}`, {
        method: 'POST',
        actor,
        body: payload,
      }),
    publishAnnouncement: (
      actor: ActorContext,
      payload: { kind: 'circular' | 'event'; title: string; body: string; eventDate?: SchoolDate },
    ) => call('/staff/announcements', { method: 'POST', actor, body: payload }),
    publishExamMarks: (
      actor: ActorContext,
      payload: { sectionId: string; examName: string; subject: string },
    ) => call('/staff/exams/publish', { method: 'POST', actor, body: payload }),
    reviewStudentLeave: (actor: ActorContext, requestId: string, approve: boolean) =>
      call(`/staff/student-leaves/${encodeURIComponent(requestId)}`, {
        method: 'POST',
        actor,
        body: { approve },
      }),
    reviewStaffLeave: (actor: ActorContext, leaveId: string, approve: boolean) =>
      call(`/staff/leaves/${encodeURIComponent(leaveId)}`, {
        method: 'POST',
        actor,
        body: { approve },
      }),
    assignSubstitute: (
      actor: ActorContext,
      payload: { periodId: string; substitutePersonId: string },
    ) => call('/staff/substitutes', { method: 'POST', actor, body: payload }),
    updatePayslip: (
      actor: ActorContext,
      payslipId: string,
      payload: { action: 'release' | 'mark_paid'; paymentReference?: string },
    ) =>
      call(`/staff/payslips/${encodeURIComponent(payslipId)}`, {
        method: 'POST',
        actor,
        body: payload,
      }),
  };
}
