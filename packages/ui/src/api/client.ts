import {
  AcknowledgementAction,
  ActorContext,
  AttendanceStatus,
  BranchAttendanceSummary,
  OrganisationAttendanceSummary,
  Register,
  RegisterRevision,
  SchoolDate,
  Section,
  SectionAttendanceSummary,
  Student,
  StudentDayAttendance,
} from '@schoolchapter/domain';
import Constants from 'expo-constants';

export interface DemoPersona {
  personId: string;
  fullName: string;
  preferredLanguage: 'en' | 'te';
  role: 'teacher' | 'office' | 'principal' | 'owner' | 'support' | 'guardian' | 'student';
  context: 'staff' | 'family';
  branchId?: string;
  subtitle: string;
  mustChangePassword?: boolean;
}

export interface ApiErrorInfo {
  status: number;
  code?: string;
  message: string;
  isNetworkError: boolean;
}

export class ApiRequestError extends Error {
  readonly status: number;
  readonly code?: string;
  readonly isNetworkError: boolean;

  constructor(info: ApiErrorInfo) {
    super(info.message);
    this.name = 'ApiRequestError';
    this.status = info.status;
    this.code = info.code;
    this.isNetworkError = info.isNetworkError;
  }
}

/**
 * Automatically detects the laptop LAN IP when running inside Expo Go on a phone
 * over Wi-Fi, falling back to localhost on emulators/web.
 */
export function resolveDefaultApiUrl(port = 4000): string {
  const hostUri =
    Constants.expoConfig?.hostUri ??
    (Constants as unknown as { manifest2?: { extra?: { expoClient?: { hostUri?: string } } } })
      .manifest2?.extra?.expoClient?.hostUri;
  if (typeof hostUri === 'string' && hostUri.length > 0) {
    const host = hostUri.split(':')[0];
    if (host && host !== 'localhost' && host !== '127.0.0.1') {
      return `http://${host}:${port}`;
    }
  }
  return `http://localhost:${port}`;
}

export interface TeacherSectionItem extends SectionAttendanceSummary {
  branchName: string;
  isSingleBranch: boolean;
}

export interface TeacherRegisterResponse {
  section: Section;
  branchName: string;
  gradeName: string;
  isSingleBranch: boolean;
  date: SchoolDate;
  register?: Register;
  roster: Array<{
    student: Student;
    rollNumber: string;
    status: AttendanceStatus;
    entryId?: string;
  }>;
  revisions: RegisterRevision[];
  queuedNoticesCount: number;
}

export interface GuardianChildDayItem {
  student: Student;
  branchName: string;
  sectionName: string;
  gradeName: string;
  rollNumber: string;
  isSingleBranch: boolean;
  attendance: StudentDayAttendance;
  notices: Array<{
    id: string;
    type: 'absence' | 'absence_correction';
    deliveryStatus: string;
    schoolName: string;
    studentDisplayName: string;
    correctedToStatus?: AttendanceStatus;
    date: SchoolDate;
    sentAt?: string;
    linkedNoticeId?: string;
  }>;
  acknowledgements: Array<{
    id: string;
    noticeId: string;
    action: AcknowledgementAction;
    note?: string;
    occurredAt: string;
  }>;
}

export interface StudentOwnDayResponse {
  date: SchoolDate;
  student: {
    id: string;
    fullName: string;
    preferredName?: string;
    admissionId: string;
  };
  branchName: string;
  sectionName: string;
  gradeName: string;
  rollNumber: string;
  isSingleBranch: boolean;
  attendance: StudentDayAttendance;
}

export interface OfficeFollowUpItem {
  id: string;
  branchId: string;
  sectionId: string;
  sectionName: string;
  studentId?: string;
  studentName?: string;
  guardianName?: string;
  registerId: string;
  noticeId?: string;
  date: SchoolDate;
  reason: string;
  status: string;
  assignedToPersonId?: string;
  assignedToName?: string;
  callOutcome?: string;
  updatedAt: string;
}

export interface LeadershipSectionDetailResponse {
  date: SchoolDate;
  branchName: string;
  summary: SectionAttendanceSummary;
  students: Array<{
    studentId: string;
    admissionId: string;
    fullName: string;
    rollNumber: string;
    status: AttendanceStatus;
  }>;
}

export interface LeadershipStudentDetailResponse {
  date: SchoolDate;
  student: Student;
  branchName: string;
  sectionName: string;
  rollNumber: string;
  attendance: StudentDayAttendance;
  revisions: RegisterRevision[];
}

export class SchoolChapterApiClient {
  private baseUrl: string;
  private simulateOffline = false;
  private authToken: string | null = null;

  constructor(baseUrl?: string) {
    this.baseUrl = (baseUrl ?? resolveDefaultApiUrl()).replace(/\/+$/, '');
  }

  getBaseUrl(): string {
    return this.baseUrl;
  }

  setBaseUrl(url: string): void {
    this.baseUrl = url.trim().replace(/\/+$/, '');
  }

  setAuthToken(token: string | null): void {
    this.authToken = token;
  }

  getAuthToken(): string | null {
    return this.authToken;
  }

  getAuthHeaders(): Record<string, string> {
    return {
      'Content-Type': 'application/json',
      ...(this.authToken ? { Authorization: `Bearer ${this.authToken}` } : {}),
    };
  }

  setSimulateOffline(offline: boolean): void {
    this.simulateOffline = offline;
  }

  isSimulatedOffline(): boolean {
    return this.simulateOffline;
  }

  private async request<T>(
    path: string,
    options: {
      method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
      actor?: ActorContext;
      body?: unknown;
    } = {},
  ): Promise<T> {
    if (this.simulateOffline) {
      throw new ApiRequestError({
        status: 0,
        code: 'OFFLINE',
        message: 'Server cannot be reached (offline simulation is on).',
        isNetworkError: true,
      });
    }

    // Security: NEVER send x-actor-* headers. Use server-verified Bearer token only.
    const headers = this.getAuthHeaders();

    let response: Response;
    try {
      response = await fetch(`${this.baseUrl}${path}`, {
        method: options.method ?? 'GET',
        headers,
        body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      });
    } catch {
      throw new ApiRequestError({
        status: 0,
        code: 'NETWORK_ERROR',
        message: 'Cannot reach the SchoolChapter server.',
        isNetworkError: true,
      });
    }

    const json = (await response.json().catch(() => ({}))) as Record<string, unknown>;
    if (!response.ok) {
      throw new ApiRequestError({
        status: response.status,
        code: typeof json.code === 'string' ? json.code : undefined,
        message:
          typeof json.error === 'string'
            ? json.error
            : `Request failed (${response.status})`,
        isNetworkError: false,
      });
    }

    return json as T;
  }

  getHealth() {
    return this.request<{
      ok: boolean;
      demoDate: SchoolDate;
      includeFortyStudentSection: boolean;
      noticeWindowMinutes: number;
    }>('/health');
  }

  getDemoPeople(context: 'staff' | 'family') {
    return this.request<{ demoDate: SchoolDate; people: DemoPersona[] }>(
      `/demo/people?context=${context}`,
    );
  }

  // Real authentication endpoints (Part C)
  studentLogin(payload: {
    schoolCode: string;
    admissionId: string;
    password: string;
    deviceId: string;
  }) {
    return this.request<{
      token: string;
      mustChangePassword: boolean;
      session: DemoPersona;
    }>('/auth/student/login', { method: 'POST', body: payload });
  }

  parentRequestOtp(payload: { mobileNumber: string }) {
    return this.request<{
      ok: boolean;
      requiresConsent: boolean;
      devOtpCode?: string;
    }>('/auth/parent/request-otp', { method: 'POST', body: payload });
  }

  parentVerifyOtp(payload: {
    mobileNumber: string;
    otp: string;
    acceptConsent: boolean;
    deviceId: string;
  }) {
    return this.request<{
      token: string;
      session: DemoPersona;
      consentRecorded: boolean;
    }>('/auth/parent/verify-otp', { method: 'POST', body: payload });
  }

  staffLogin(payload: { mobileNumber: string; password: string; deviceId: string }) {
    return this.request<{
      requiresDeviceOtp: boolean;
      devOtpCode?: string;
      token?: string;
      mustChangePassword?: boolean;
      session?: DemoPersona;
    }>('/auth/staff/login', { method: 'POST', body: payload });
  }

  staffVerifyDeviceOtp(payload: { mobileNumber: string; otp: string; deviceId: string }) {
    return this.request<{
      token: string;
      mustChangePassword: boolean;
      session: DemoPersona;
    }>('/auth/staff/verify-device-otp', { method: 'POST', body: payload });
  }

  staffAcceptInvite(payload: {
    inviteCode: string;
    mobileNumber: string;
    password: string;
    deviceId: string;
  }) {
    return this.request<{
      token: string;
      session: DemoPersona;
    }>('/auth/staff/accept-invite', { method: 'POST', body: payload });
  }

  devLogin(payload: { personId: string; context: 'staff' | 'family'; deviceId: string }) {
    return this.request<{
      token: string;
      session: DemoPersona;
    }>('/auth/dev-login', { method: 'POST', body: payload });
  }

  registerSchool(payload: {
    schoolName: string;
    schoolCode?: string;
    branchName: string;
    city: string;
    ownerName: string;
    mobileNumber: string;
    password: string;
    deviceId: string;
  }) {
    return this.request<{
      organisationId: string;
      branchId: string;
      schoolCode: string;
      token: string;
      session: DemoPersona;
    }>('/auth/register-school', { method: 'POST', body: payload });
  }

  switchContext(payload: { targetContext: 'staff' | 'family'; deviceId: string }) {
    return this.request<{
      token: string;
      session: DemoPersona;
    }>('/auth/switch-context', { method: 'POST', body: payload });
  }

  getMe() {
    return this.request<{
      session: DemoPersona;
      availableContexts?: ('staff' | 'family')[];
    }>('/auth/me');
  }

  changePassword(payload: { currentPassword: string; newPassword: string }) {
    return this.request<{ ok: boolean; mustChangePassword: boolean }>('/auth/change-password', {
      method: 'POST',
      body: payload,
    });
  }

  logout() {
    return this.request<{ ok: boolean }>('/auth/logout', { method: 'POST', body: {} });
  }

  logoutAllDevices() {
    return this.request<{ ok: boolean; revokedCount: number }>('/auth/logout-all', {
      method: 'POST',
      body: {},
    });
  }

  requestAccountDeletion(payload: { reason: string }) {
    return this.request<{ request: { id: string; status: string } }>('/auth/deletion-request', {
      method: 'POST',
      body: payload,
    });
  }

  registerPushToken(payload: { token: string; platform: 'android' | 'ios' | 'web' }) {
    return this.request<{ ok: boolean }>('/auth/push-token', {
      method: 'POST',
      body: payload,
    });
  }

  getTeacherSections(actor: ActorContext, date: SchoolDate) {
    return this.request<{ date: SchoolDate; sections: TeacherSectionItem[] }>(
      `/teacher/sections?date=${encodeURIComponent(date)}`,
      { actor },
    );
  }

  getTeacherRegister(actor: ActorContext, sectionId: string, date: SchoolDate) {
    return this.request<TeacherRegisterResponse>(
      `/teacher/sections/${encodeURIComponent(sectionId)}/register?date=${encodeURIComponent(date)}`,
      { actor },
    );
  }

  submitRegister(
    actor: ActorContext,
    sectionId: string,
    payload: {
      date: SchoolDate;
      statusesByStudentId: Record<string, AttendanceStatus>;
      idempotencyKey: string;
      expectedVersion?: number;
    },
  ) {
    return this.request<{
      register: Register;
      createdNoticesCount: number;
      wasDuplicate: boolean;
    }>(`/teacher/sections/${encodeURIComponent(sectionId)}/submit`, {
      method: 'POST',
      actor,
      body: payload,
    });
  }

  correctRegisterEntry(
    actor: ActorContext,
    registerId: string,
    payload: {
      studentId: string;
      newStatus: Exclude<AttendanceStatus, 'unmarked'>;
      reason: string;
      idempotencyKey: string;
    },
  ) {
    return this.request<{
      entry: { status: AttendanceStatus };
      revision: RegisterRevision;
      cancelledNoticesCount: number;
      correctionNoticesCount: number;
      wasDuplicate: boolean;
    }>(`/teacher/registers/${encodeURIComponent(registerId)}/correct`, {
      method: 'POST',
      actor,
      body: payload,
    });
  }

  getGuardianDay(actor: ActorContext, date: SchoolDate) {
    return this.request<{ date: SchoolDate; children: GuardianChildDayItem[] }>(
      `/guardian/day?date=${encodeURIComponent(date)}`,
      { actor },
    );
  }

  respondToNotice(
    actor: ActorContext,
    noticeId: string,
    payload: {
      action: AcknowledgementAction;
      note?: string;
      idempotencyKey: string;
    },
  ) {
    return this.request<{ acknowledgement: { id: string; action: AcknowledgementAction } }>(
      `/guardian/notices/${encodeURIComponent(noticeId)}/respond`,
      { method: 'POST', actor, body: payload },
    );
  }

  getStudentDay(actor: ActorContext, date: SchoolDate) {
    return this.request<StudentOwnDayResponse>(
      `/student/day?date=${encodeURIComponent(date)}`,
      { actor },
    );
  }

  getOfficeFollowUps(actor: ActorContext, date: SchoolDate) {
    return this.request<{
      date: SchoolDate;
      branchName: string;
      followUps: OfficeFollowUpItem[];
    }>(`/office/follow-ups?date=${encodeURIComponent(date)}`, { actor });
  }

  updateFollowUp(
    actor: ActorContext,
    followUpId: string,
    payload: {
      assignedToPersonId?: string;
      callOutcome?: string;
      close?: boolean;
      idempotencyKey: string;
    },
  ) {
    return this.request<{ followUp: { id: string; status: string } }>(
      `/office/follow-ups/${encodeURIComponent(followUpId)}`,
      { method: 'POST', actor, body: payload },
    );
  }

  getLeadershipOverview(actor: ActorContext, date: SchoolDate) {
    return this.request<{
      summary: OrganisationAttendanceSummary;
      isSingleBranch: boolean;
    }>(`/leadership/overview?date=${encodeURIComponent(date)}`, { actor });
  }

  getLeadershipBranch(actor: ActorContext, branchId: string, date: SchoolDate) {
    return this.request<{
      date: SchoolDate;
      summary: BranchAttendanceSummary;
      isSingleBranch: boolean;
    }>(`/leadership/branches/${encodeURIComponent(branchId)}?date=${encodeURIComponent(date)}`, {
      actor,
    });
  }

  getLeadershipSection(actor: ActorContext, sectionId: string, date: SchoolDate) {
    return this.request<LeadershipSectionDetailResponse>(
      `/leadership/sections/${encodeURIComponent(sectionId)}?date=${encodeURIComponent(date)}`,
      { actor },
    );
  }

  getLeadershipStudent(actor: ActorContext, studentId: string, date: SchoolDate) {
    return this.request<LeadershipStudentDetailResponse>(
      `/leadership/students/${encodeURIComponent(studentId)}?date=${encodeURIComponent(date)}`,
      { actor },
    );
  }

  // Dev-only server controls
  devReset(options?: { demoDate?: SchoolDate; includeFortyStudentSection?: boolean }) {
    return this.request<{
      ok: boolean;
      demoDate: SchoolDate;
      includeFortyStudentSection: boolean;
    }>('/dev/reset', { method: 'POST', body: options ?? {} });
  }

  devDispatchNoticesNow() {
    return this.request<{ ok: boolean; sentCount: number; suppressedCount: number }>(
      '/dev/dispatch-notices',
      { method: 'POST', body: {} },
    );
  }

  devSetDemoDate(demoDate: SchoolDate) {
    return this.request<{ ok: boolean; demoDate: SchoolDate }>('/dev/demo-date', {
      method: 'POST',
      body: { demoDate },
    });
  }
}
