import {
  ActorContext,
  CalendarEvent,
  HomeworkSubmissionRecord,
  PayrollCloseState,
  PhotoAlbum,
  SchoolDate,
  SchoolSettings,
  StaffDirectoryEntry,
  StudentImportPreviewRow,
  StudentRemark,
  StudyResource,
  SyllabusChapter,
  WhatsAppDeliveryLog,
  WhatsAppWallet,
} from '@schoolchapter/domain';
import { SchoolChapterApiClient } from './client';

export interface FamilyExtendedResponse {
  date: SchoolDate;
  nextWorkingDate: SchoolDate;
  calendarEvents: Array<
    CalendarEvent & { acknowledged: boolean; rsvped: boolean; consented: boolean }
  >;
  syllabusChapters: SyllabusChapter[];
  studyResources: StudyResource[];
  homeworkSubmissions: HomeworkSubmissionRecord[];
  remarks: StudentRemark[];
  photoAlbums: Array<PhotoAlbum & { removalRequested: boolean }>;
}

export interface StaffExtendedResponse {
  date: SchoolDate;
  nextWorkingDate: SchoolDate;
  calendarEvents: CalendarEvent[];
  syllabusChapters: SyllabusChapter[];
  studyResources: StudyResource[];
  homeworkSubmissions: HomeworkSubmissionRecord[];
  studentRemarks: StudentRemark[];
  photoAlbums: PhotoAlbum[];
  staffDirectory: StaffDirectoryEntry[];
  payrollClose: PayrollCloseState;
  whatsappWallet: WhatsAppWallet;
  whatsappLogs: WhatsAppDeliveryLog[];
  settings: SchoolSettings;
  rolloverPreview: {
    currentYear: string;
    nextYear: string;
    activeStudentsToPromote: number;
    openUnpublishedMarks: number;
    outstandingFeeAccounts: number;
  };
  csvReportPreview: string;
}

export interface Student360Response {
  date: SchoolDate;
  student: { id: string; admissionId: string; fullName: string };
  branchName: string;
  gradeName: string;
  sectionName: string;
  rollNumber: string;
  enrolmentStartDate: SchoolDate;
  guardians: Array<{ name: string; relationship: string; verified: boolean; language: string }>;
  attendance: { status: string; registerStatus: string } | null;
  revisions: Array<{ id: string; previousStatus: string; newStatus: string; reason: string }>;
  lessons: Array<{ id: string; subject: string; topic: string; homeworkTitle?: string }>;
  homeworkSubmissions: HomeworkSubmissionRecord[];
  results: Array<{
    id: string;
    examName: string;
    subject: string;
    marksObtained?: number;
    maxMarks: number;
    outcome: string;
    status: string;
  }>;
  finance: {
    items: Array<{ id: string; feeHead: string; balance: number; dueDate: string }>;
    receipts: Array<{ id: string; receiptNumber: string; amount: number; mode: string }>;
  } | null;
  notices: Array<{ id: string; type: string; deliveryStatus: string; date: string }>;
  followUps: Array<{ id: string; status: string; callOutcome?: string }>;
  remarks: StudentRemark[];
}

export function createExtendedApi(api: SchoolChapterApiClient) {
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
    getFamilyExtended: (actor: ActorContext, studentId: string, date: SchoolDate) =>
      call<FamilyExtendedResponse>(
        `/extended/family/${encodeURIComponent(studentId)}?date=${encodeURIComponent(date)}`,
        { actor },
      ),
    respondToCalendarEvent: (
      actor: ActorContext,
      eventId: string,
      action: 'acknowledge' | 'rsvp' | 'consent',
    ) =>
      call(`/extended/calendar/${encodeURIComponent(eventId)}/respond`, {
        method: 'POST',
        actor,
        body: { action },
      }),
    submitHomeworkWork: (
      actor: ActorContext,
      payload: {
        lessonPostId: string;
        studentId: string;
        submissionText: string;
        attachmentLabel?: string;
        status?: 'submitted' | 'returned' | 'verified' | 'excused';
        teacherFeedback?: string;
      },
    ) => call('/extended/homework/submit', { method: 'POST', actor, body: payload }),
    requestPhotoRemoval: (actor: ActorContext, albumId: string) =>
      call(`/extended/albums/${encodeURIComponent(albumId)}/request-removal`, {
        method: 'POST',
        actor,
        body: {},
      }),

    getStaffExtended: (actor: ActorContext, date: SchoolDate) =>
      call<StaffExtendedResponse>(`/extended/staff?date=${encodeURIComponent(date)}`, { actor }),
    getStudent360: (actor: ActorContext, studentId: string, date: SchoolDate) =>
      call<Student360Response>(
        `/extended/student-360/${encodeURIComponent(studentId)}?date=${encodeURIComponent(date)}`,
        { actor },
      ),
    updateSyllabusChapter: (
      actor: ActorContext,
      chapterId: string,
      patch: { status?: SyllabusChapter['status']; includedInNextExam?: boolean },
    ) =>
      call(`/extended/syllabus/${encodeURIComponent(chapterId)}`, {
        method: 'POST',
        actor,
        body: patch,
      }),
    addStudyResource: (
      actor: ActorContext,
      payload: {
        sectionId: string;
        subject: string;
        chapterTitle: string;
        title: string;
        fileType: StudyResource['fileType'];
        fileSizeLabel: string;
        summary: string;
      },
    ) => call('/extended/resources', { method: 'POST', actor, body: payload }),
    addStudentRemark: (
      actor: ActorContext,
      payload: {
        studentId: string;
        category: StudentRemark['category'];
        visibility: StudentRemark['visibility'];
        text: string;
      },
    ) => call('/extended/remarks', { method: 'POST', actor, body: payload }),
    addCalendarEvent: (
      actor: ActorContext,
      payload: {
        date: SchoolDate;
        title: string;
        category: CalendarEvent['category'];
        location?: string;
        requiresConsent?: boolean;
        requiresRsvp?: boolean;
      },
    ) => call('/extended/calendar', { method: 'POST', actor, body: payload }),
    previewCsvImport: (actor: ActorContext, csvText: string) =>
      call<{
        rows: StudentImportPreviewRow[];
        counts: Record<StudentImportPreviewRow['status'], number>;
      }>('/extended/import/preview', { method: 'POST', actor, body: { csvText } }),
    advancePayrollClose: (actor: ActorContext, nextStage: PayrollCloseState['stage']) =>
      call('/extended/payroll/advance', { method: 'POST', actor, body: { nextStage } }),
    simulateWhatsAppReminders: (actor: ActorContext) =>
      call<{ delivered: number; suppressed: number; totalCostInr: number }>(
        '/extended/whatsapp/simulate-reminders',
        { method: 'POST', actor, body: {} },
      ),
    updateSettings: (actor: ActorContext, patch: Partial<SchoolSettings>) =>
      call('/extended/settings', { method: 'POST', actor, body: patch }),
  };
}
