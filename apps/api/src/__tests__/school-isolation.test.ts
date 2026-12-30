import { AddressInfo } from 'node:net';
import { DEFAULT_DEMO_DATE, LAKEVIEW_IDS } from '@schoolchapter/domain';
import { afterEach, describe, expect, it } from 'vitest';
import { createApiServer } from '../server';
import { JsonFileStore } from '../store';

const NOW_START = '2027-07-12T03:45:00.000Z';
const NOW_AFTER_WINDOW = '2027-07-12T03:55:00.000Z';

const closers: Array<() => Promise<void>> = [];

afterEach(async () => {
  while (closers.length > 0) {
    const close = closers.pop()!;
    await close();
  }
});

async function startTestServer(opts?: {
  allowDev?: boolean;
  allowPublicSchoolSignup?: boolean;
  clock?: { now: string };
}) {
  const clock = opts?.clock ?? { now: NOW_START };
  const store = new JsonFileStore(null, null, { allowDev: opts?.allowDev ?? true });
  const { server, stopTimer } = createApiServer({
    store,
    now: () => clock.now,
    enableNoticeTimer: false,
    allowDev: opts?.allowDev ?? true,
    allowPublicSchoolSignup: opts?.allowPublicSchoolSignup,
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const port = (server.address() as AddressInfo).port;
  const baseUrl = `http://127.0.0.1:${port}`;
  closers.push(
    () =>
      new Promise((resolve) => {
        stopTimer();
        server.close(() => resolve());
      }),
  );

  const req = async (
    method: 'GET' | 'POST' | 'DELETE',
    path: string,
    token?: string,
    body?: unknown,
  ) => {
    const res = await fetch(`${baseUrl}${path}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const json = (await res.json().catch(() => null)) as Record<string, unknown> | null;
    return { status: res.status, body: json };
  };

  const devLogin = async (personId: string, context: 'staff' | 'family') => {
    const r = await req('POST', '/auth/dev-login', undefined, {
      personId,
      context,
      deviceId: 'iso-test-device',
    });
    expect(r.status).toBe(200);
    return (r.body as { token: string }).token;
  };

  return { store, clock, baseUrl, req, devLogin };
}

describe('SC-001: Public school signup gate and complete two-school isolation', () => {
  it('keeps public school signup OFF by default unless ALLOW_PUBLIC_SCHOOL_SIGNUP=true', async () => {
    const prev = process.env.ALLOW_PUBLIC_SCHOOL_SIGNUP;
    delete process.env.ALLOW_PUBLIC_SCHOOL_SIGNUP;
    try {
      const s = await startTestServer({ allowDev: false });
      const beforeOrgs = s.store.getDataset().organisations.length;
      const res = await s.req('POST', '/auth/register-school', undefined, {
        schoolName: 'Synthetic Gate School',
        schoolCode: 'GATE01',
        branchName: 'North Campus',
        city: 'Hyderabad',
        ownerName: 'Synthetic Gate Owner',
        mobileNumber: '9000000099',
        password: 'Synthetic-Pass-99',
      });
      expect(res.status).toBe(403);
      expect(res.body?.code).toBe('PUBLIC_SIGNUP_DISABLED');
      expect(s.store.getDataset().organisations.length).toBe(beforeOrgs);
    } finally {
      if (prev !== undefined) process.env.ALLOW_PUBLIC_SCHOOL_SIGNUP = prev;
      else delete process.env.ALLOW_PUBLIC_SCHOOL_SIGNUP;
    }
  });

  it('isolates School A and School B across every authenticated route while keeping same-school access working', async () => {
    const clock = { now: NOW_START };
    const s = await startTestServer({ allowDev: true, allowPublicSchoolSignup: true, clock });

    // --- 1. Prepare School A (Lakeview) actors and fixtures (all synthetic) ---
    const aOwner = await s.devLogin(LAKEVIEW_IDS.personOwner, 'staff');
    const aOffice = await s.devLogin(LAKEVIEW_IDS.personRDas, 'staff');
    const aTeacher = await s.devLogin(LAKEVIEW_IDS.personAnita, 'staff');
    const aGuardian = await s.devLogin(LAKEVIEW_IDS.personSRao, 'family');
    const aStudent = await s.devLogin(LAKEVIEW_IDS.personStudentJai, 'family');

    // Submit 7A register in School A with Diya absent so School A has a register, revision, sent notice & follow-up
    const aSub = await s.req(
      'POST',
      `/teacher/sections/${LAKEVIEW_IDS.secMadhapur7A}/submit`,
      aTeacher,
      {
        date: DEFAULT_DEMO_DATE,
        statusesByStudentId: {
          student_aarav: 'present',
          [LAKEVIEW_IDS.studentDiya]: 'absent',
          student_kavya: 'present',
          student_pranav: 'present',
          student_sana: 'present',
          student_vikram: 'present',
        },
        idempotencyKey: 'iso-a-submit-001',
      },
    );
    expect(aSub.status).toBe(200);
    const aRegisterId = (aSub.body as { register: { id: string } }).register.id;

    // Advance clock past 5-min window to dispatch School A's absence notice and create a follow-up
    clock.now = NOW_AFTER_WINDOW;
    const aGuardDay = await s.req('GET', `/guardian/day?date=${DEFAULT_DEMO_DATE}`, aGuardian);
    expect(aGuardDay.status).toBe(200);
    const aNoticeId = (
      aGuardDay.body as { children: Array<{ notices: Array<{ id: string }> }> }
    ).children[0]!.notices[0]!.id;
    const aFollowUpId = s.store
      .getDataset()
      .followUps.find((f) => f.organisationId === LAKEVIEW_IDS.org)!.id;

    // Upload a private file in School A
    const aFileUp = await s.req('POST', '/extended/files/upload', aOwner, {
      sectionId: LAKEVIEW_IDS.secMadhapur7A,
      subject: 'Science',
      chapterTitle: 'Heat',
      title: 'School A Private File',
      summary: 'Synthetic A file',
      kind: 'note',
      fileName: 'a-note.txt',
      mimeType: 'text/plain',
      contentBase64: Buffer.from('Synthetic School A Content', 'utf8').toString('base64'),
    });
    expect(aFileUp.status).toBe(200);
    const aFileId = (aFileUp.body as { fileId: string }).fileId;

    // Create a student leave & staff leave in School A so we have real IDs to probe
    const aStudLeaveRes = await s.req('POST', '/family/leave', aGuardian, {
      studentId: LAKEVIEW_IDS.studentDiya,
      fromDate: '2027-07-15',
      toDate: '2027-07-15',
      reason: 'Synthetic family trip',
    });
    expect(aStudLeaveRes.status).toBe(200);
    const aStudentLeaveId = (aStudLeaveRes.body as { request: { id: string } }).request.id;

    const aStaffLeaveRes = await s.req('POST', '/staff/leave', aTeacher, {
      leaveType: 'paid',
      date: '2027-07-16',
      reason: 'Synthetic teacher leave',
    });
    expect(aStaffLeaveRes.status).toBe(200);
    const aStaffLeaveId = (aStaffLeaveRes.body as { leave: { id: string } }).leave.id;

    // Collect existing School A entity IDs
    const aMod = s.store.getModules();
    const aExt = s.store.getExtended();
    const aFeeItem = aMod.feeLedger.find((f) => f.organisationId === LAKEVIEW_IDS.org)!;
    const aReceipt = aMod.feeReceipts.find((r) => r.organisationId === LAKEVIEW_IDS.org)!;
    const aLesson = aMod.lessons.find((l) => l.organisationId === LAKEVIEW_IDS.org)!;
    const aAnnouncement = aMod.announcements.find((a) => a.organisationId === LAKEVIEW_IDS.org)!;
    const aPeriod = aMod.timetable.find(
      (p) => p.organisationId === LAKEVIEW_IDS.org && !p.isBreak,
    )!;
    const aPayslip = aMod.payslips.find((p) => p.organisationId === LAKEVIEW_IDS.org)!;
    const aCalendarEvent = aExt.calendarEvents.find(
      (e) => e.organisationId === LAKEVIEW_IDS.org,
    )!;
    const aSyllabus = aExt.syllabusChapters.find((c) => c.organisationId === LAKEVIEW_IDS.org)!;
    const aAlbum = aExt.photoAlbums.find((a) => a.organisationId === LAKEVIEW_IDS.org)!;

    // Snapshot School A values that MUST NOT be mutated by School B
    const aSettingsBefore = s.store.getState().extended.settings.absenceWindowMinutes;
    const aAcademicYearBefore = s.store.getState().extended.settings.academicYearLabel;
    const aPayrollStageBefore = s.store.getState().extended.payrollClose.stage;
    const aWalletBefore = s.store.getState().extended.whatsappWallet.creditBalanceInr;
    const aFeePaidBefore = aFeeItem.paidAmount;
    const aReceiptCountBefore = aMod.feeReceipts.filter(
      (r) => r.organisationId === LAKEVIEW_IDS.org,
    ).length;

    // --- 2. Register School B (Brightfield) & populate School B roles (all synthetic) ---
    const regB = await s.req('POST', '/auth/register-school', undefined, {
      schoolName: 'Brightfield Synthetic School',
      schoolCode: 'BRIGHT01',
      branchName: 'Gachibowli',
      city: 'Hyderabad',
      ownerName: 'Synthetic Owner B',
      mobileNumber: '9000000100',
      password: 'Synthetic-Pass-B1',
      deviceId: 'b-owner-device',
    });
    expect(regB.status).toBe(200);
    const {
      token: bOwner,
      organisationId: bOrgId,
      branchId: bBranchId,
    } = regB.body as { token: string; organisationId: string; branchId: string };
    expect(bOrgId).not.toBe(LAKEVIEW_IDS.org);

    const bSetupOverview = await s.req('GET', '/setup/overview', bOwner);
    expect(bSetupOverview.status).toBe(200);
    const bSectionId = (
      bSetupOverview.body as { sections: Array<{ id: string }> }
    ).sections[0]!.id;

    // Add School B teacher, office, support, and student (with same admissionId '00071' as Diya!) + guardian
    const bTeacherCreate = await s.req('POST', '/setup/staff', bOwner, {
      fullName: 'Teacher B Synthetic',
      mobileNumber: '9000000101',
      role: 'teacher',
      branchId: bBranchId,
      designation: 'Class Teacher',
      department: 'teaching',
    });
    expect(bTeacherCreate.status).toBe(200);
    const bTeacherPersonId = (bTeacherCreate.body as { personId: string }).personId;
    expect(
      (
        await s.req('POST', `/setup/sections/${bSectionId}/assign-teacher`, bOwner, {
          teacherPersonId: bTeacherPersonId,
        })
      ).status,
    ).toBe(200);

    const bOfficeCreate = await s.req('POST', '/setup/staff', bOwner, {
      fullName: 'Office B Synthetic',
      mobileNumber: '9000000102',
      role: 'office',
      branchId: bBranchId,
      designation: 'Office Coordinator',
      department: 'office',
    });
    expect(bOfficeCreate.status).toBe(200);
    const bOfficePersonId = (bOfficeCreate.body as { personId: string }).personId;

    const bSupportCreate = await s.req('POST', '/setup/staff', bOwner, {
      fullName: 'Support B Synthetic',
      mobileNumber: '9000000103',
      role: 'support',
      branchId: bBranchId,
      designation: 'Lab Assistant',
      department: 'support',
    });
    expect(bSupportCreate.status).toBe(200);
    const bSupportPersonId = (bSupportCreate.body as { personId: string }).personId;

    // Before adding '00071' to School B, CSV import preview for '00071' MUST treat it as NEW and NEVER reveal Diya Rao!
    const bPreviewRes = await s.req('POST', '/extended/import/preview', bOwner, {
      csvText: 'Admission ID,Name,Grade,Section,Roll,Guardian,Language\n00071,Kiran Bright,1,A,01,Parent Bright,English',
    });
    expect(bPreviewRes.status).toBe(200);
    expect(JSON.stringify(bPreviewRes.body)).not.toMatch(/Diya|Lakeview/i);
    expect((bPreviewRes.body as { counts: { new: number } }).counts.new).toBe(1);

    // Add School B student with admissionId '00071' and linked parent
    const bStudentCreate = await s.req('POST', '/setup/students', bOwner, {
      admissionId: '00071',
      fullName: 'Kiran Bright',
      sectionId: bSectionId,
      rollNumber: '01',
      guardianName: 'Guardian B Synthetic',
      guardianMobile: '9000000104',
      guardianRelationship: 'parent',
    });
    expect(bStudentCreate.status).toBe(200);
    const bStudentId = (bStudentCreate.body as { studentId: string }).studentId;
    const bStudentPersonId = s.store
      .getDataset()
      .students.find((st) => st.id === bStudentId)!.personId!;
    const bGuardianPersonId = s.store
      .getDataset()
      .guardianLinks.find((gl) => gl.studentId === bStudentId)!.guardianPersonId;

    // Sign in School B roles (guardian via real OTP flow to also verify /auth/parent/verify-otp org derivation!)
    const bTeacher = await s.devLogin(bTeacherPersonId, 'staff');
    const bOffice = await s.devLogin(bOfficePersonId, 'staff');
    const bSupport = await s.devLogin(bSupportPersonId, 'staff');
    const bStudent = await s.devLogin(bStudentPersonId, 'family');

    const bOtpReq = await s.req('POST', '/auth/parent/request-otp', undefined, {
      mobileNumber: '9000000104',
    });
    expect(bOtpReq.status).toBe(200);
    const bOtpVerify = await s.req('POST', '/auth/parent/verify-otp', undefined, {
      mobileNumber: '9000000104',
      otp: (bOtpReq.body as { devOtpCode: string }).devOtpCode,
      acceptConsent: true,
      deviceId: 'b-guardian-device',
    });
    expect(bOtpVerify.status).toBe(200);
    const bGuardian = (bOtpVerify.body as { token: string }).token;
    // Verify parent OTP session belongs strictly to School B, NOT Lakeview!
    const bGuardianSession = s.store
      .getAuth()
      .sessions.find((sess) => sess.personId === bGuardianPersonId);
    expect(bGuardianSession?.organisationId).toBe(bOrgId);

    // Create a timetable period & fee item in School B for cross-org substitution / own-school checks
    const bPeriodRes = await s.req('POST', '/timetable/periods', bOwner, {
      sectionId: bSectionId,
      periodNumber: 1,
      startTime: '09:00',
      endTime: '09:45',
      subject: 'English',
      teacherPersonId: bTeacherPersonId,
    });
    expect(bPeriodRes.status).toBe(200);
    const bPeriodId = (bPeriodRes.body as { period: { id: string } }).period.id;

    // --- 3. Call EVERY READ / COUNT / EXPORT route as School B -> ZERO School A data! ---
    const leakPattern = /Lakeview|Diya|Aarav|Madhapur|Kondapur|Jai Das|Anita|R\. Das|LVS-HYD|LV-2027/i;

    for (const [label, path, token] of [
      ['auth/me (B Owner)', '/auth/me', bOwner],
      ['leadership/overview (B Owner)', `/leadership/overview?date=${DEFAULT_DEMO_DATE}`, bOwner],
      ['staff/operations (B Owner)', `/staff/operations?date=${DEFAULT_DEMO_DATE}`, bOwner],
      ['extended/staff (B Owner)', `/extended/staff?date=${DEFAULT_DEMO_DATE}`, bOwner],
      ['setup/overview (B Owner)', '/setup/overview', bOwner],
      ['timetable/week (B Owner)', `/timetable/week?date=${DEFAULT_DEMO_DATE}`, bOwner],
      ['teacher/sections (B Teacher)', `/teacher/sections?date=${DEFAULT_DEMO_DATE}`, bTeacher],
      ['teacher/workspace (B Teacher)', `/teacher/workspace?date=${DEFAULT_DEMO_DATE}`, bTeacher],
      ['office/follow-ups (B Office)', `/office/follow-ups?date=${DEFAULT_DEMO_DATE}`, bOffice],
      ['employee/my-day (B Support)', `/employee/my-day?date=${DEFAULT_DEMO_DATE}`, bSupport],
      ['guardian/day (B Guardian)', `/guardian/day?date=${DEFAULT_DEMO_DATE}`, bGuardian],
      ['student/day (B Student)', `/student/day?date=${DEFAULT_DEMO_DATE}`, bStudent],
      [
        'family/students/:bStudent/hub (B Guardian)',
        `/family/students/${bStudentId}/hub?date=${DEFAULT_DEMO_DATE}`,
        bGuardian,
      ],
      [
        'extended/family/:bStudent (B Guardian)',
        `/extended/family/${bStudentId}?date=${DEFAULT_DEMO_DATE}`,
        bGuardian,
      ],
    ] as const) {
      const r = await s.req('GET', path, token);
      expect(r.status, `${label} should succeed`).toBe(200);
      expect(JSON.stringify(r.body), `${label} must contain zero School A data`).not.toMatch(
        leakPattern,
      );
    }

    // Verify School B's overview counts reflect ONLY School B (1 student, single branch)
    const bOverview = await s.req('GET', `/leadership/overview?date=${DEFAULT_DEMO_DATE}`, bOwner);
    expect(
      (bOverview.body as { isSingleBranch: boolean; summary: { counts: { enrolled: number } } })
        .isSingleBranch,
    ).toBe(true);
    expect(
      (bOverview.body as { summary: { counts: { enrolled: number } } }).summary.counts.enrolled,
    ).toBe(1);

    // Verify School B's extended/staff rolloverPreview & csvReportPreview reflect ONLY School B
    const bExtStaff = await s.req('GET', `/extended/staff?date=${DEFAULT_DEMO_DATE}`, bOwner);
    const bExtBody = bExtStaff.body as {
      settings: { organisationName: string; schoolCode: string };
      rolloverPreview: { activeStudentsToPromote: number; openUnpublishedMarks: number; outstandingFeeAccounts: number };
      csvReportPreview: string;
    };
    expect(bExtBody.settings.organisationName).toBe('Brightfield Synthetic School');
    expect(bExtBody.settings.schoolCode).toBe('BRIGHT01');
    expect(bExtBody.rolloverPreview.activeStudentsToPromote).toBe(1);
    expect(bExtBody.rolloverPreview.openUnpublishedMarks).toBe(0);
    expect(bExtBody.rolloverPreview.outstandingFeeAccounts).toBe(0);
    expect(bExtBody.csvReportPreview).toContain('Kiran Bright');
    expect(bExtBody.csvReportPreview).not.toMatch(leakPattern);

    // --- 4. Call EVERY BY-ID READ & WRITE route against School A resources as School B -> 403! ---
    const crossSchoolDeniedCases: Array<{
      label: string;
      method: 'GET' | 'POST' | 'DELETE';
      path: string;
      token: string;
      body?: unknown;
    }> = [
      // Core server routes
      {
        label: 'GET /teacher/sections/:aSection/register',
        method: 'GET',
        path: `/teacher/sections/${LAKEVIEW_IDS.secMadhapur7A}/register?date=${DEFAULT_DEMO_DATE}`,
        token: bTeacher,
      },
      {
        label: 'POST /teacher/sections/:aSection/submit',
        method: 'POST',
        path: `/teacher/sections/${LAKEVIEW_IDS.secMadhapur7A}/submit`,
        token: bTeacher,
        body: {
          date: DEFAULT_DEMO_DATE,
          statusesByStudentId: { [LAKEVIEW_IDS.studentDiya]: 'present' },
          idempotencyKey: 'iso-a-submit-001',
        },
      },
      {
        label: 'POST /teacher/registers/:aReg/correct',
        method: 'POST',
        path: `/teacher/registers/${aRegisterId}/correct`,
        token: bTeacher,
        body: {
          studentId: LAKEVIEW_IDS.studentDiya,
          newStatus: 'present',
          reason: 'Cross school attempt',
          idempotencyKey: 'iso-b-correct-001',
        },
      },
      {
        label: 'POST /guardian/notices/:aNotice/respond',
        method: 'POST',
        path: `/guardian/notices/${aNoticeId}/respond`,
        token: bGuardian,
        body: { action: 'acknowledged', idempotencyKey: 'iso-b-ack-001' },
      },
      {
        label: 'POST /office/follow-ups/:aFollowUp',
        method: 'POST',
        path: `/office/follow-ups/${aFollowUpId}`,
        token: bOffice,
        body: { callOutcome: 'Cross school', close: true, idempotencyKey: 'iso-b-fu-001' },
      },
      {
        label: 'GET /leadership/branches/:aBranch',
        method: 'GET',
        path: `/leadership/branches/${LAKEVIEW_IDS.branchMadhapur}?date=${DEFAULT_DEMO_DATE}`,
        token: bOwner,
      },
      {
        label: 'GET /leadership/sections/:aSection',
        method: 'GET',
        path: `/leadership/sections/${LAKEVIEW_IDS.secMadhapur7A}?date=${DEFAULT_DEMO_DATE}`,
        token: bOwner,
      },
      {
        label: 'GET /leadership/students/:aStudent',
        method: 'GET',
        path: `/leadership/students/${LAKEVIEW_IDS.studentDiya}?date=${DEFAULT_DEMO_DATE}`,
        token: bOwner,
      },
      {
        label: 'GET /leadership/employees/:aPerson',
        method: 'GET',
        path: `/leadership/employees/${LAKEVIEW_IDS.personAnita}?date=${DEFAULT_DEMO_DATE}`,
        token: bOwner,
      },
      // Auth routes
      {
        label: 'POST /auth/switch-context (B Owner to family)',
        method: 'POST',
        path: '/auth/switch-context',
        token: bOwner,
        body: { targetContext: 'family', deviceId: 'b-owner-device' },
      },
      {
        label: 'POST /staff/invitations with School A branch',
        method: 'POST',
        path: '/staff/invitations',
        token: bOwner,
        body: {
          fullName: 'Cross Invite',
          mobileNumber: '9000000199',
          role: 'teacher',
          branchId: LAKEVIEW_IDS.branchMadhapur,
        },
      },
      {
        label: 'POST /staff/students/:aStudent/reset-password',
        method: 'POST',
        path: `/staff/students/${LAKEVIEW_IDS.studentDiya}/reset-password`,
        token: bOwner,
        body: {},
      },
      // Module routes
      {
        label: 'GET /family/students/:aStudent/hub',
        method: 'GET',
        path: `/family/students/${LAKEVIEW_IDS.studentDiya}/hub?date=${DEFAULT_DEMO_DATE}`,
        token: bOwner,
      },
      {
        label: 'POST /family/homework/toggle (School A lesson/student)',
        method: 'POST',
        path: '/family/homework/toggle',
        token: bGuardian,
        body: { lessonPostId: aLesson.id, studentId: bStudentId, done: true },
      },
      {
        label: 'POST /family/fees/already-paid (School A fee item)',
        method: 'POST',
        path: '/family/fees/already-paid',
        token: bGuardian,
        body: { feeLedgerItemId: aFeeItem.id, reference: 'SYNTH-REF' },
      },
      {
        label: 'POST /family/leave (School A student)',
        method: 'POST',
        path: '/family/leave',
        token: bGuardian,
        body: {
          studentId: LAKEVIEW_IDS.studentDiya,
          fromDate: '2027-07-18',
          toDate: '2027-07-18',
          reason: 'Cross school',
        },
      },
      {
        label: 'POST /family/announcements/:aAnn/rsvp',
        method: 'POST',
        path: `/family/announcements/${aAnnouncement.id}/rsvp`,
        token: bGuardian,
        body: {},
      },
      {
        label: 'POST /teacher/lessons (School A section)',
        method: 'POST',
        path: '/teacher/lessons',
        token: bTeacher,
        body: {
          sectionId: LAKEVIEW_IDS.secMadhapur7A,
          subject: 'Math',
          chapter: 'Ch 1',
          topic: 'Topic',
          classwork: 'Work',
        },
      },
      {
        label: 'POST /teacher/marks (School A section)',
        method: 'POST',
        path: '/teacher/marks',
        token: bTeacher,
        body: {
          sectionId: LAKEVIEW_IDS.secMadhapur7A,
          examName: 'UT1',
          subject: 'Math',
          studentId: LAKEVIEW_IDS.studentDiya,
          maxMarks: 20,
          marksObtained: 15,
          outcome: 'scored',
        },
      },
      {
        label: 'POST /teacher/marks (B section + School A student)',
        method: 'POST',
        path: '/teacher/marks',
        token: bTeacher,
        body: {
          sectionId: bSectionId,
          examName: 'UT1',
          subject: 'Math',
          studentId: LAKEVIEW_IDS.studentDiya,
          maxMarks: 20,
          marksObtained: 15,
          outcome: 'scored',
        },
      },
      {
        label: 'POST /staff/fees/pay (School A fee item)',
        method: 'POST',
        path: '/staff/fees/pay',
        token: bOwner,
        body: { feeLedgerItemId: aFeeItem.id, amount: 100, mode: 'cash' },
      },
      {
        label: 'POST /staff/expenses (School A branch)',
        method: 'POST',
        path: '/staff/expenses',
        token: bOwner,
        body: {
          branchId: LAKEVIEW_IDS.branchMadhapur,
          category: 'Supplies',
          payee: 'Vendor',
          amount: 100,
        },
      },
      {
        label: 'POST /staff/announcements (School A branch)',
        method: 'POST',
        path: '/staff/announcements',
        token: bOwner,
        body: {
          kind: 'circular',
          title: 'Cross Announcement',
          body: 'Should be blocked',
          branchId: LAKEVIEW_IDS.branchMadhapur,
        },
      },
      {
        label: 'POST /staff/exams/publish (School A section)',
        method: 'POST',
        path: '/staff/exams/publish',
        token: bOwner,
        body: {
          sectionId: LAKEVIEW_IDS.secMadhapur7A,
          examName: 'Unit Test 1',
          subject: 'Mathematics',
        },
      },
      {
        label: 'POST /staff/student-leaves/:aLeave',
        method: 'POST',
        path: `/staff/student-leaves/${aStudentLeaveId}`,
        token: bOwner,
        body: { approve: true },
      },
      {
        label: 'POST /staff/leaves/:aStaffLeave',
        method: 'POST',
        path: `/staff/leaves/${aStaffLeaveId}`,
        token: bOwner,
        body: { approve: true },
      },
      {
        label: 'POST /staff/substitutes (School A period)',
        method: 'POST',
        path: '/staff/substitutes',
        token: bOwner,
        body: { periodId: aPeriod.id, substitutePersonId: bTeacherPersonId },
      },
      {
        label: 'POST /staff/substitutes (B period + School A teacher)',
        method: 'POST',
        path: '/staff/substitutes',
        token: bOwner,
        body: { periodId: bPeriodId, substitutePersonId: LAKEVIEW_IDS.personAnita },
      },
      {
        label: 'POST /staff/payslips/:aPayslip',
        method: 'POST',
        path: `/staff/payslips/${aPayslip.id}`,
        token: bOwner,
        body: { action: 'release' },
      },
      // Extended routes
      {
        label: 'GET /extended/family/:aStudent',
        method: 'GET',
        path: `/extended/family/${LAKEVIEW_IDS.studentDiya}?date=${DEFAULT_DEMO_DATE}`,
        token: bOwner,
      },
      {
        label: 'POST /extended/calendar/:aEvent/respond',
        method: 'POST',
        path: `/extended/calendar/${aCalendarEvent.id}/respond`,
        token: bGuardian,
        body: { action: 'rsvp' },
      },
      {
        label: 'POST /extended/homework/submit (School A lesson)',
        method: 'POST',
        path: '/extended/homework/submit',
        token: bGuardian,
        body: {
          lessonPostId: aLesson.id,
          studentId: bStudentId,
          submissionText: 'Cross school submission',
        },
      },
      {
        label: 'POST /extended/albums/:aAlbum/request-removal',
        method: 'POST',
        path: `/extended/albums/${aAlbum.id}/request-removal`,
        token: bGuardian,
        body: {},
      },
      {
        label: 'GET /extended/student-360/:aStudent',
        method: 'GET',
        path: `/extended/student-360/${LAKEVIEW_IDS.studentDiya}?date=${DEFAULT_DEMO_DATE}`,
        token: bOwner,
      },
      {
        label: 'POST /extended/syllabus/:aChapter',
        method: 'POST',
        path: `/extended/syllabus/${aSyllabus.id}`,
        token: bOwner,
        body: { status: 'covered' },
      },
      {
        label: 'POST /extended/resources (School A section)',
        method: 'POST',
        path: '/extended/resources',
        token: bOwner,
        body: {
          sectionId: LAKEVIEW_IDS.secMadhapur7A,
          subject: 'Math',
          chapterTitle: 'Ch 1',
          title: 'Cross Resource',
          fileType: 'note',
          fileSizeLabel: '10 KB',
          summary: 'Cross summary',
        },
      },
      {
        label: 'POST /extended/remarks (School A student)',
        method: 'POST',
        path: '/extended/remarks',
        token: bOwner,
        body: {
          studentId: LAKEVIEW_IDS.studentDiya,
          category: 'appreciation',
          visibility: 'staff_only',
          text: 'Cross remark',
        },
      },
      // Admin / Part D routes
      {
        label: 'POST /setup/students (School A section)',
        method: 'POST',
        path: '/setup/students',
        token: bOwner,
        body: {
          admissionId: 'B999',
          fullName: 'Cross Student',
          sectionId: LAKEVIEW_IDS.secMadhapur7A,
          rollNumber: '99',
        },
      },
      {
        label: 'POST /setup/students/:aStudent (edit School A student)',
        method: 'POST',
        path: `/setup/students/${LAKEVIEW_IDS.studentDiya}`,
        token: bOwner,
        body: { fullName: 'Hijacked Name', active: false },
      },
      {
        label: 'POST /setup/students/:bStudent (move to School A section)',
        method: 'POST',
        path: `/setup/students/${bStudentId}`,
        token: bOwner,
        body: { sectionId: LAKEVIEW_IDS.secMadhapur7A },
      },
      {
        label: 'POST /setup/students/:aStudent/link-parent',
        method: 'POST',
        path: `/setup/students/${LAKEVIEW_IDS.studentDiya}/link-parent`,
        token: bOwner,
        body: { guardianName: 'Cross Parent', mobileNumber: '9000000188' },
      },
      {
        label: 'POST /setup/staff (School A branch)',
        method: 'POST',
        path: '/setup/staff',
        token: bOwner,
        body: {
          fullName: 'Cross Staff',
          mobileNumber: '9000000187',
          role: 'teacher',
          branchId: LAKEVIEW_IDS.branchMadhapur,
        },
      },
      {
        label: 'POST /setup/staff/:aPerson (deactivate School A staff)',
        method: 'POST',
        path: `/setup/staff/${LAKEVIEW_IDS.personAnita}`,
        token: bOwner,
        body: { active: false },
      },
      {
        label: 'POST /setup/sections (School A branch)',
        method: 'POST',
        path: '/setup/sections',
        token: bOwner,
        body: {
          branchId: LAKEVIEW_IDS.branchMadhapur,
          gradeName: 'Grade 9',
          sectionLabel: 'Z',
        },
      },
      {
        label: 'POST /setup/sections/:aSection/assign-teacher',
        method: 'POST',
        path: `/setup/sections/${LAKEVIEW_IDS.secMadhapur7A}/assign-teacher`,
        token: bOwner,
        body: { teacherPersonId: bTeacherPersonId },
      },
      {
        label: 'POST /setup/sections/:bSection/assign-teacher (School A teacher)',
        method: 'POST',
        path: `/setup/sections/${bSectionId}/assign-teacher`,
        token: bOwner,
        body: { teacherPersonId: LAKEVIEW_IDS.personAnita },
      },
      {
        label: 'POST /extended/import/commit (School A branch)',
        method: 'POST',
        path: '/extended/import/commit',
        token: bOwner,
        body: {
          branchId: LAKEVIEW_IDS.branchMadhapur,
          csvText: 'Admission ID,Name,Grade,Section,Roll,Guardian,Language\n00999,Cross,7,A,99,Guard,English',
        },
      },
      {
        label: 'GET /timetable/week?sectionId=:aSection',
        method: 'GET',
        path: `/timetable/week?sectionId=${LAKEVIEW_IDS.secMadhapur7A}&date=${DEFAULT_DEMO_DATE}`,
        token: bOwner,
      },
      {
        label: 'POST /timetable/periods (School A section)',
        method: 'POST',
        path: '/timetable/periods',
        token: bOwner,
        body: {
          sectionId: LAKEVIEW_IDS.secMadhapur7A,
          periodNumber: 8,
          startTime: '15:00',
          endTime: '15:45',
          subject: 'Cross',
          teacherPersonId: bTeacherPersonId,
        },
      },
      {
        label: 'DELETE /timetable/periods/:aPeriod',
        method: 'DELETE',
        path: `/timetable/periods/${aPeriod.id}`,
        token: bOwner,
      },
      {
        label: 'POST /staff/exams/create (School A section)',
        method: 'POST',
        path: '/staff/exams/create',
        token: bOwner,
        body: {
          sectionId: LAKEVIEW_IDS.secMadhapur7A,
          examName: 'Cross Exam',
          subject: 'Math',
          maxMarks: 50,
          examDate: '2027-08-05',
        },
      },
      {
        label: 'POST /staff/fees/create (School A student)',
        method: 'POST',
        path: '/staff/fees/create',
        token: bOwner,
        body: {
          studentId: LAKEVIEW_IDS.studentDiya,
          feeHead: 'Cross Fee',
          termLabel: 'Term 2',
          billedAmount: 1000,
          dueDate: '2027-08-15',
        },
      },
      {
        label: 'POST /staff/fees/create (School A section)',
        method: 'POST',
        path: '/staff/fees/create',
        token: bOwner,
        body: {
          sectionId: LAKEVIEW_IDS.secMadhapur7A,
          feeHead: 'Cross Fee',
          termLabel: 'Term 2',
          billedAmount: 1000,
          dueDate: '2027-08-15',
        },
      },
      {
        label: 'POST /extended/files/upload (School A section)',
        method: 'POST',
        path: '/extended/files/upload',
        token: bOwner,
        body: {
          sectionId: LAKEVIEW_IDS.secMadhapur7A,
          title: 'Cross File',
          summary: 'Cross',
          kind: 'note',
          fileName: 'cross.txt',
          mimeType: 'text/plain',
          contentBase64: Buffer.from('cross', 'utf8').toString('base64'),
        },
      },
      {
        label: 'GET /extended/files/:aFile',
        method: 'GET',
        path: `/extended/files/${aFileId}`,
        token: bOwner,
      },
      {
        label: 'GET /family/students/:aStudent/attendance-history',
        method: 'GET',
        path: `/family/students/${LAKEVIEW_IDS.studentDiya}/attendance-history?date=${DEFAULT_DEMO_DATE}`,
        token: bOwner,
      },
      {
        label: 'GET /family/receipts/:aReceipt/download',
        method: 'GET',
        path: `/family/receipts/${aReceipt.id}/download`,
        token: bOwner,
      },
      {
        label: 'GET /family/students/:aStudent/report-card/download',
        method: 'GET',
        path: `/family/students/${LAKEVIEW_IDS.studentDiya}/report-card/download?date=${DEFAULT_DEMO_DATE}`,
        token: bOwner,
      },
      {
        label: 'POST /staff/fees/receipts/:aReceipt/reverse',
        method: 'POST',
        path: `/staff/fees/receipts/${aReceipt.id}/reverse`,
        token: bOwner,
        body: { reason: 'Cross school reversal attempt' },
      },
    ];

    for (const tc of crossSchoolDeniedCases) {
      const r = await s.req(tc.method, tc.path, tc.token, tc.body);
      expect(r.status, `${tc.label} must return 403 for wrong school`).toBe(403);
    }

    // --- 5. Org-wide mutations by School B (settings, payroll, WhatsApp, rollover, punch, import, invite, subject) MUST NOT affect School A! ---
    expect(
      (
        await s.req('POST', '/extended/settings', bOwner, {
          absenceWindowMinutes: 25,
          allowStudentFeeSummary: true,
        })
      ).status,
    ).toBe(200);
    expect(
      (await s.req('POST', '/extended/payroll/advance', bOwner, { nextStage: 'inputs_closed' }))
        .status,
    ).toBe(200);
    expect(
      (await s.req('POST', '/extended/whatsapp/simulate-reminders', bOwner, {})).status,
    ).toBe(200);
    expect(
      (
        await s.req('POST', '/extended/rollover/execute', bOwner, {
          nextAcademicYearLabel: '2028-29',
        })
      ).status,
    ).toBe(200);
    expect(
      (await s.req('POST', '/staff/attendance/punch', bOwner, { action: 'check_in' })).status,
    ).toBe(200);
    expect(
      (
        await s.req('POST', '/staff/invitations', bOwner, {
          fullName: 'Invited B Teacher',
          mobileNumber: '9000000105',
          role: 'teacher',
        })
      ).status,
    ).toBe(200);
    expect(
      (await s.req('POST', '/setup/subjects', bOwner, { name: 'Brightfield Art', gradeCode: '1' }))
        .status,
    ).toBe(200);

    // Assert School A state is 100% UNCHANGED!
    expect(s.store.getState().extended.settings.absenceWindowMinutes).toBe(aSettingsBefore);
    expect(s.store.getState().extended.settings.academicYearLabel).toBe(aAcademicYearBefore);
    expect(s.store.getState().extended.payrollClose.stage).toBe(aPayrollStageBefore);
    expect(s.store.getState().extended.whatsappWallet.creditBalanceInr).toBe(aWalletBefore);
    expect(
      s.store.getModules().feeLedger.find((f) => f.id === aFeeItem.id)!.paidAmount,
    ).toBe(aFeePaidBefore);
    expect(
      s.store.getModules().feeReceipts.filter((r) => r.organisationId === LAKEVIEW_IDS.org).length,
    ).toBe(aReceiptCountBefore);
    expect(
      s.store.getDataset().people.find((p) => p.id === LAKEVIEW_IDS.personAnita)!.active,
    ).toBe(true);
    expect(
      s.store.getDataset().students.find((st) => st.id === LAKEVIEW_IDS.studentDiya)!.fullName,
    ).toBe('Diya Rao');
    expect(s.store.getModules().timetable.some((p) => p.id === aPeriod.id)).toBe(true);
    expect(
      s.store.getModules().feeReceipts.find((r) => r.id === aReceipt.id)!.reversedAt,
    ).toBeUndefined();

    // Verify School B's own settings persisted independently
    const bExtAfter = await s.req('GET', `/extended/staff?date=${DEFAULT_DEMO_DATE}`, bOwner);
    expect(
      (bExtAfter.body as { settings: { absenceWindowMinutes: number; academicYearLabel: string } })
        .settings,
    ).toMatchObject({
      absenceWindowMinutes: 25,
      academicYearLabel: '2028-29',
    });

    // --- 6. Verify normal SAME-SCHOOL access still works for School A and School B ---
    const aOps = await s.req('GET', `/staff/operations?date=${DEFAULT_DEMO_DATE}`, aOwner);
    expect(aOps.status).toBe(200);
    expect(JSON.stringify(aOps.body)).toContain('Diya Rao');
    expect(JSON.stringify(aOps.body)).not.toContain('Kiran Bright');

    const aExtAfter = await s.req('GET', `/extended/staff?date=${DEFAULT_DEMO_DATE}`, aOwner);
    expect(aExtAfter.status).toBe(200);
    expect(
      (aExtAfter.body as { settings: { organisationName: string; absenceWindowMinutes: number } })
        .settings,
    ).toMatchObject({
      organisationName: 'Lakeview School',
      absenceWindowMinutes: aSettingsBefore,
    });
    expect(JSON.stringify(aExtAfter.body)).not.toContain('Brightfield');

    const aOverview = await s.req('GET', `/leadership/overview?date=${DEFAULT_DEMO_DATE}`, aOwner);
    expect(aOverview.status).toBe(200);
    expect((aOverview.body as { isSingleBranch: boolean }).isSingleBranch).toBe(false);

    expect((await s.req('GET', `/student/day?date=${DEFAULT_DEMO_DATE}`, aStudent)).status).toBe(
      200,
    );
    expect(
      (await s.req('GET', `/office/follow-ups?date=${DEFAULT_DEMO_DATE}`, aOffice)).status,
    ).toBe(200);
    expect((await s.req('GET', `/extended/files/${aFileId}`, aOwner)).status).toBe(200);
  });
});
