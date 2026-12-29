import { SchoolDate } from '@schoolchapter/domain';
import { SchoolChapterApiClient } from './client';

export interface SetupOverviewResponse {
  schoolCode: string;
  branches: Array<{ id: string; name: string; code: string; city: string }>;
  sections: Array<{
    id: string;
    branchId: string;
    branchName: string;
    name: string;
    sectionLabel: string;
    teacherPersonId?: string;
    teacherName?: string;
  }>;
  students: Array<{
    id: string;
    admissionId: string;
    fullName: string;
    preferredName?: string;
    active: boolean;
    sectionId?: string;
    sectionName: string;
    rollNumber: string;
    guardians: Array<{
      personId: string;
      fullName: string;
      mobileNumber?: string;
      relationship: string;
      verified: boolean;
    }>;
  }>;
  staff: Array<{
    personId: string;
    fullName: string;
    role: string;
    branchId?: string;
    branchName: string;
    mobileNumber: string;
    designation: string;
    active: boolean;
  }>;
  subjects: string[];
}

export interface WeekTimetableResponse {
  week: Array<{
    day: string;
    dayIndex: number;
    periods: Array<{
      id: string;
      sectionId: string;
      sectionName: string;
      periodNumber: number;
      startTime: string;
      endTime: string;
      subject: string;
      teacherName: string;
      substituteName?: string;
      room?: string;
      isBreak: boolean;
      needsCover: boolean;
    }>;
  }>;
}

export interface MonthlyAttendanceHistoryResponse {
  month: string;
  counts: { present: number; late: number; absent: number; approvedLeave: number };
  days: Array<{ date: SchoolDate; status: string }>;
}

export function createAdminApi(api: SchoolChapterApiClient) {
  const call = async <T,>(
    path: string,
    opts: { method?: 'GET' | 'POST' | 'DELETE'; body?: unknown } = {},
  ): Promise<T> => {
    const res = await fetch(`${api.getBaseUrl()}${path}`, {
      method: opts.method ?? 'GET',
      headers: api.getAuthHeaders(),
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    });
    const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) {
      throw new Error(typeof json.error === 'string' ? json.error : `Error ${res.status}`);
    }
    return json as T;
  };

  return {
    getSetupOverview: () => call<SetupOverviewResponse>('/setup/overview'),
    createStudent: (payload: {
      admissionId: string;
      fullName: string;
      sectionId: string;
      rollNumber: string;
      guardianName?: string;
      guardianMobile?: string;
      guardianRelationship?: string;
    }) =>
      call<{ studentId: string; admissionId: string; temporaryPassword: string }>(
        '/setup/students',
        { method: 'POST', body: payload },
      ),
    editStudent: (
      studentId: string,
      payload: { fullName?: string; sectionId?: string; rollNumber?: string; active?: boolean },
    ) =>
      call<{ ok: boolean }>(`/setup/students/${encodeURIComponent(studentId)}`, {
        method: 'POST',
        body: payload,
      }),
    linkParentToStudent: (
      studentId: string,
      payload: {
        guardianName: string;
        mobileNumber: string;
        relationship?: string;
        preferredLanguage?: 'en' | 'te';
      },
    ) =>
      call(`/setup/students/${encodeURIComponent(studentId)}/link-parent`, {
        method: 'POST',
        body: payload,
      }),
    resetStudentPassword: (studentId: string) =>
      call<{
        studentId: string;
        admissionId: string;
        temporaryPassword: string;
        mustChangePassword: boolean;
      }>(`/staff/students/${encodeURIComponent(studentId)}/reset-password`, {
        method: 'POST',
        body: {},
      }),
    createStaff: (payload: {
      fullName: string;
      mobileNumber: string;
      role: 'teacher' | 'office' | 'principal' | 'owner' | 'support';
      branchId?: string;
      designation?: string;
      department?: 'teaching' | 'office' | 'leadership' | 'support';
    }) => call<{ personId: string }>('/setup/staff', { method: 'POST', body: payload }),
    editStaff: (personId: string, payload: { fullName?: string; active?: boolean }) =>
      call<{ ok: boolean }>(`/setup/staff/${encodeURIComponent(personId)}`, {
        method: 'POST',
        body: payload,
      }),
    createStaffInvite: (payload: {
      fullName: string;
      mobileNumber: string;
      role: 'teacher' | 'office' | 'principal' | 'owner' | 'support';
      branchId?: string;
    }) =>
      call<{ invitation: { id: string; inviteCode: string; mobileNumber: string } }>(
        '/staff/invitations',
        { method: 'POST', body: payload },
      ),
    createSection: (payload: {
      branchId: string;
      gradeName: string;
      sectionLabel: string;
      classTeacherPersonId?: string;
    }) => call('/setup/sections', { method: 'POST', body: payload }),
    assignTeacherToSection: (sectionId: string, teacherPersonId: string) =>
      call(`/setup/sections/${encodeURIComponent(sectionId)}/assign-teacher`, {
        method: 'POST',
        body: { teacherPersonId },
      }),
    createSubject: (payload: { name: string; gradeCode?: string }) =>
      call('/setup/subjects', { method: 'POST', body: payload }),

    commitCsvImport: (csvText: string, branchId?: string) =>
      call<{
        importedCount: number;
        updatedCount: number;
        skippedCount: number;
        errors: Array<{ rowNumber: number; admissionId: string; fullName: string; issue: string }>;
      }>('/extended/import/commit', { method: 'POST', body: { csvText, branchId } }),

    getWeekTimetable: (sectionId?: string) =>
      call<WeekTimetableResponse>(
        sectionId
          ? `/timetable/week?sectionId=${encodeURIComponent(sectionId)}`
          : '/timetable/week',
      ),
    createTimetablePeriod: (payload: {
      sectionId: string;
      periodNumber: number;
      startTime: string;
      endTime: string;
      subject: string;
      teacherPersonId: string;
      room?: string;
      isBreak?: boolean;
    }) => call('/timetable/periods', { method: 'POST', body: payload }),
    deleteTimetablePeriod: (periodId: string) =>
      call(`/timetable/periods/${encodeURIComponent(periodId)}`, { method: 'DELETE' }),

    createExamSheet: (payload: {
      sectionId: string;
      examName: string;
      subject: string;
      maxMarks: number;
      examDate: SchoolDate;
    }) => call('/staff/exams/create', { method: 'POST', body: payload }),
    createFeeStructure: (payload: {
      sectionId?: string;
      studentId?: string;
      feeHead: string;
      termLabel: string;
      billedAmount: number;
      concessionAmount?: number;
      dueDate: SchoolDate;
    }) =>
      call<{ createdCount: number }>('/staff/fees/create', { method: 'POST', body: payload }),

    uploadFile: (payload: {
      sectionId: string;
      subject: string;
      chapterTitle: string;
      title: string;
      summary: string;
      kind: 'note' | 'pdf' | 'photo';
      fileName: string;
      mimeType: string;
      contentBase64: string;
    }) =>
      call<{ fileId: string; fileName: string; sizeBytes: number }>('/extended/files/upload', {
        method: 'POST',
        body: payload,
      }),
    getUploadedFile: (fileId: string) =>
      call<{
        id: string;
        fileName: string;
        mimeType: string;
        kind: string;
        sizeBytes: number;
        contentBase64: string;
        textPreview?: string;
      }>(`/extended/files/${encodeURIComponent(fileId)}`),

    getMonthlyAttendanceHistory: (studentId: string, month?: string) =>
      call<MonthlyAttendanceHistoryResponse>(
        `/family/students/${encodeURIComponent(studentId)}/attendance-history${
          month ? `?month=${encodeURIComponent(month)}` : ''
        }`,
      ),
    downloadReceipt: (receiptId: string) =>
      call<{ fileName: string; mimeType: string; textContent: string; htmlContent?: string }>(
        `/family/receipts/${encodeURIComponent(receiptId)}/download`,
      ),
    downloadReportCard: (studentId: string) =>
      call<{
        fileName: string;
        mimeType: string;
        textContent: string;
        htmlContent?: string;
        publishedCount: number;
      }>(`/family/students/${encodeURIComponent(studentId)}/report-card/download`),

    getEmployee360: (personId: string, date: SchoolDate) =>
      call<{
        employee: {
          personId: string;
          fullName: string;
          role: string;
          branchName: string;
          staffCode: string;
          department: string;
          designation: string;
          shiftLabel: string;
          joiningDate: SchoolDate;
          status: string;
          assignedClasses: string[];
          paidDaysRemaining: number;
        };
        timetable: Array<{
          id: string;
          sectionName: string;
          startTime: string;
          endTime: string;
          subject: string;
          room?: string;
        }>;
        attendance: Array<{
          id: string;
          date: SchoolDate;
          checkInAt?: string;
          checkOutAt?: string;
          status: string;
        }>;
        leaves: Array<{
          id: string;
          date: SchoolDate;
          leaveType: string;
          reason: string;
          status: string;
        }>;
        payslips: Array<{
          id: string;
          periodLabel: string;
          netPay: number;
          approvalStatus: string;
          paymentStatus: string;
        }>;
      }>(`/leadership/employees/${encodeURIComponent(personId)}?date=${encodeURIComponent(date)}`),

    getEmployeeMyDay: (date: SchoolDate) =>
      call<{
        date: SchoolDate;
        employee: {
          personId: string;
          fullName: string;
          branchName: string;
          designation: string;
          department: string;
          shiftLabel: string;
          paidDaysRemaining: number;
        };
        attendance: {
          id: string;
          date: SchoolDate;
          checkInAt?: string;
          checkOutAt?: string;
          status: string;
        } | null;
        leaves: Array<{
          id: string;
          date: SchoolDate;
          leaveType: string;
          reason: string;
          status: string;
        }>;
        payslips: Array<{
          id: string;
          periodLabel: string;
          netPay: number;
          approvalStatus: string;
          paymentStatus: string;
        }>;
      }>(`/employee/my-day?date=${encodeURIComponent(date)}`),

    reverseFeeReceipt: (receiptId: string, reason: string) =>
      call<{ ok: boolean; receiptId: string; reopenedAmount: number }>(
        `/staff/fees/receipts/${encodeURIComponent(receiptId)}/reverse`,
        { method: 'POST', body: { reason } },
      ),

    executeYearRollover: (nextAcademicYearLabel: string) =>
      call<{ ok: boolean; newAcademicYearLabel: string; promotedCount: number }>(
        '/extended/rollover/execute',
        { method: 'POST', body: { nextAcademicYearLabel } },
      ),
  };
}
