import { AddressInfo } from 'node:net';
import { DEFAULT_DEMO_DATE, LAKEVIEW_IDS } from '@schoolchapter/domain';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApiServer } from '../server';
import { JsonFileStore } from '../store';

let baseUrl = '';
let closeServer: () => Promise<void>;

async function loginStaff(mobileNumber: string): Promise<string> {
  const res = await fetch(`${baseUrl}/auth/staff/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      mobileNumber,
      password: 'Staff@2027',
      deviceId: 'dev-seeded-device',
    }),
  });
  expect(res.status).toBe(200);
  return ((await res.json()) as { token: string }).token;
}

async function loginParent(mobileNumber: string): Promise<string> {
  const req = await fetch(`${baseUrl}/auth/parent/request-otp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ mobileNumber }),
  });
  const reqJson = (await req.json()) as { devOtpCode: string };
  const ver = await fetch(`${baseUrl}/auth/parent/verify-otp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      mobileNumber,
      otp: reqJson.devOtpCode,
      acceptConsent: true,
      deviceId: 'parent-test-device',
    }),
  });
  expect(ver.status).toBe(200);
  return ((await ver.json()) as { token: string }).token;
}

beforeEach(async () => {
  const store = new JsonFileStore(null, null, { allowDev: true });
  const { server, stopTimer } = createApiServer({
    store,
    now: () => '2027-07-12T04:00:00.000Z',
    enableNoticeTimer: false,
    allowDev: true,
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address() as AddressInfo;
  baseUrl = `http://127.0.0.1:${addr.port}`;
  closeServer = () =>
    new Promise((resolve) => {
      stopTimer();
      server.close(() => resolve());
    });
});

afterEach(async () => {
  await closeServer();
});

describe('Part D backend: setup CRUD, CSV commit, timetable, exams/fees builders, uploads & downloads', () => {
  it('supports school setup CRUD (students, parent links, staff, sections, teacher assign, subjects) and blocks non-office roles', async () => {
    const teacherToken = await loginStaff('9876500101');
    const officeToken = await loginStaff('9876500102');

    // Teacher cannot access /setup/overview
    const forbidden = await fetch(`${baseUrl}/setup/overview`, {
      headers: { Authorization: `Bearer ${teacherToken}` },
    });
    expect(forbidden.status).toBe(403);

    // 1. Add a new student with linked parent
    const addStudentRes = await fetch(`${baseUrl}/setup/students`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${officeToken}` },
      body: JSON.stringify({
        admissionId: '00901',
        fullName: 'Meera Nair',
        sectionId: LAKEVIEW_IDS.secMadhapur7A,
        rollNumber: '19',
        guardianName: 'Priya Nair',
        guardianMobile: '9876599901',
        guardianRelationship: 'parent',
      }),
    });
    expect(addStudentRes.status).toBe(200);
    const createdStudent = (await addStudentRes.json()) as {
      studentId: string;
      admissionId: string;
      temporaryPassword: string;
    };
    expect(createdStudent.temporaryPassword).toMatch(/^Temp@\d{4}$/);

    // 2. Link a second parent & edit student
    const linkRes = await fetch(
      `${baseUrl}/setup/students/${createdStudent.studentId}/link-parent`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${officeToken}` },
        body: JSON.stringify({
          guardianName: 'Arun Nair',
          mobileNumber: '9876599902',
          relationship: 'guardian',
          preferredLanguage: 'te',
        }),
      },
    );
    expect(linkRes.status).toBe(200);

    const editStudentRes = await fetch(`${baseUrl}/setup/students/${createdStudent.studentId}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${officeToken}` },
      body: JSON.stringify({ rollNumber: '20', active: false }),
    });
    expect(editStudentRes.status).toBe(200);

    // 3. Add staff + deactivate staff
    const addStaffRes = await fetch(`${baseUrl}/setup/staff`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${officeToken}` },
      body: JSON.stringify({
        fullName: 'Kiran Rao',
        mobileNumber: '9876599911',
        role: 'teacher',
        branchId: LAKEVIEW_IDS.branchMadhapur,
        designation: 'Science Teacher',
      }),
    });
    expect(addStaffRes.status).toBe(200);
    const createdStaff = (await addStaffRes.json()) as { personId: string };

    const editStaffRes = await fetch(`${baseUrl}/setup/staff/${createdStaff.personId}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${officeToken}` },
      body: JSON.stringify({ active: false }),
    });
    expect(editStaffRes.status).toBe(200);

    // 4. Add section, assign teacher, add subject
    const addSecRes = await fetch(`${baseUrl}/setup/sections`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${officeToken}` },
      body: JSON.stringify({
        branchId: LAKEVIEW_IDS.branchMadhapur,
        gradeName: 'Grade 8',
        sectionLabel: 'C',
      }),
    });
    expect(addSecRes.status).toBe(200);
    const createdSec = (await addSecRes.json()) as { section: { id: string; name: string } };
    expect(createdSec.section.name).toBe('8C');

    const assignRes = await fetch(
      `${baseUrl}/setup/sections/${createdSec.section.id}/assign-teacher`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${officeToken}` },
        body: JSON.stringify({ teacherPersonId: LAKEVIEW_IDS.personAnita }),
      },
    );
    expect(assignRes.status).toBe(200);

    const addSubjRes = await fetch(`${baseUrl}/setup/subjects`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${officeToken}` },
      body: JSON.stringify({ name: 'Computer Science', gradeCode: '7' }),
    });
    expect(addSubjRes.status).toBe(200);

    // 5. Verify all persisted in /setup/overview
    const overviewRes = await fetch(`${baseUrl}/setup/overview`, {
      headers: { Authorization: `Bearer ${officeToken}` },
    });
    expect(overviewRes.status).toBe(200);
    const overview = (await overviewRes.json()) as {
      students: Array<{ id: string; rollNumber: string; active: boolean; guardians: unknown[] }>;
      staff: Array<{ personId: string; active: boolean }>;
      sections: Array<{ id: string; teacherPersonId?: string }>;
      subjects: string[];
    };
    const meera = overview.students.find((s) => s.id === createdStudent.studentId);
    expect(meera?.rollNumber).toBe('20');
    expect(meera?.active).toBe(false);
    expect(meera?.guardians.length).toBe(2);
    expect(overview.staff.find((s) => s.personId === createdStaff.personId)?.active).toBe(false);
    expect(overview.sections.find((s) => s.id === createdSec.section.id)?.teacherPersonId).toBe(
      LAKEVIEW_IDS.personAnita,
    );
    expect(overview.subjects).toContain('Computer Science');
  });

  it('commits valid CSV import rows, saves new students, and reports invalid rows in error list', async () => {
    const officeToken = await loginStaff('9876500102');
    const csvText = [
      'admissionId,fullName,grade,section,rollNumber,guardianName,language',
      '00950,Rohan Verma,7,A,21,Suresh Verma,en',
      ',Missing ID Student,7,A,22,Bad Row,en',
    ].join('\n');

    const commitRes = await fetch(`${baseUrl}/extended/import/commit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${officeToken}` },
      body: JSON.stringify({ csvText }),
    });
    expect(commitRes.status).toBe(200);
    const commitJson = (await commitRes.json()) as {
      importedCount: number;
      errors: Array<{ rowNumber: number; issue: string }>;
    };
    expect(commitJson.importedCount).toBe(1);
    expect(commitJson.errors.length).toBe(1);

    const overviewRes = await fetch(`${baseUrl}/setup/overview`, {
      headers: { Authorization: `Bearer ${officeToken}` },
    });
    const overview = (await overviewRes.json()) as {
      students: Array<{ admissionId: string; fullName: string }>;
    };
    expect(overview.students.some((s) => s.admissionId === '00950' && s.fullName === 'Rohan Verma')).toBe(
      true,
    );
  });

  it('manages timetable periods with teacher double-booking clash detection and serves Mon-Sat week view', async () => {
    const officeToken = await loginStaff('9876500102');
    const teacherToken = await loginStaff('9876500101');

    // Create a new period for 7A at 15:00 with Anita
    const addPeriodRes = await fetch(`${baseUrl}/timetable/periods`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${officeToken}` },
      body: JSON.stringify({
        sectionId: LAKEVIEW_IDS.secMadhapur7A,
        periodNumber: 8,
        startTime: '15:00',
        endTime: '15:45',
        subject: 'Robotics',
        teacherPersonId: LAKEVIEW_IDS.personAnita,
        room: 'Lab 2',
      }),
    });
    expect(addPeriodRes.status).toBe(200);
    const created = (await addPeriodRes.json()) as { period: { id: string } };

    // Double-booking Anita at 15:00 in another section -> 409 clash
    const clashRes = await fetch(`${baseUrl}/timetable/periods`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${officeToken}` },
      body: JSON.stringify({
        sectionId: LAKEVIEW_IDS.secMadhapur7B,
        periodNumber: 8,
        startTime: '15:00',
        endTime: '15:45',
        subject: 'Science',
        teacherPersonId: LAKEVIEW_IDS.personAnita,
      }),
    });
    expect(clashRes.status).toBe(409);

    // Teacher fetches Mon-Sat week view and sees Robotics
    const weekRes = await fetch(`${baseUrl}/timetable/week`, {
      headers: { Authorization: `Bearer ${teacherToken}` },
    });
    expect(weekRes.status).toBe(200);
    const weekJson = (await weekRes.json()) as {
      week: Array<{ day: string; periods: Array<{ id: string; subject: string }> }>;
    };
    expect(weekJson.week.map((d) => d.day)).toEqual(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']);
    expect(weekJson.week[0]!.periods.some((p) => p.subject === 'Robotics')).toBe(true);

    // Delete period
    const delRes = await fetch(`${baseUrl}/timetable/periods/${created.period.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${officeToken}` },
    });
    expect(delRes.status).toBe(200);
  });

  it('creates exams, fee structures with discounts, uploads/retrieves files, and serves family history & downloads', async () => {
    const officeToken = await loginStaff('9876500102');
    const teacherToken = await loginStaff('9876500101');
    const parentToken = await loginParent('9876500001'); // S. Rao (Diya's parent)

    // 1. Create Exam Sheet
    const examRes = await fetch(`${baseUrl}/staff/exams/create`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${officeToken}` },
      body: JSON.stringify({
        sectionId: LAKEVIEW_IDS.secMadhapur7A,
        examName: 'Unit Test 2',
        subject: 'Telugu',
        maxMarks: 50,
        examDate: '2027-07-22',
      }),
    });
    expect(examRes.status).toBe(200);

    const wsRes = await fetch(`${baseUrl}/teacher/workspace?date=${DEFAULT_DEMO_DATE}`, {
      headers: { Authorization: `Bearer ${teacherToken}` },
    });
    const ws = (await wsRes.json()) as { examSheets: Array<{ examName: string; subject: string }> };
    expect(ws.examSheets.some((e) => e.examName === 'Unit Test 2' && e.subject === 'Telugu')).toBe(
      true,
    );

    // 2. Create Fee Structure with discount for section 7A
    const feeRes = await fetch(`${baseUrl}/staff/fees/create`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${officeToken}` },
      body: JSON.stringify({
        sectionId: LAKEVIEW_IDS.secMadhapur7A,
        feeHead: 'Science Lab Fee',
        termLabel: 'Term 2',
        billedAmount: 2500,
        concessionAmount: 500,
        dueDate: '2027-08-15',
      }),
    });
    expect(feeRes.status).toBe(200);
    expect(((await feeRes.json()) as { createdCount: number }).createdCount).toBeGreaterThanOrEqual(
      1,
    );

    // 3. Upload a study note file and a photo, then retrieve both
    const noteBase64 = Buffer.from('Chapter 4: Photosynthesis summary notes', 'utf8').toString(
      'base64',
    );
    const upNoteRes = await fetch(`${baseUrl}/extended/files/upload`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${teacherToken}` },
      body: JSON.stringify({
        sectionId: LAKEVIEW_IDS.secMadhapur7A,
        subject: 'Science',
        chapterTitle: 'Photosynthesis',
        title: 'Quick Revision Note',
        summary: 'Key diagrams and definitions',
        kind: 'note',
        fileName: 'photosynthesis.txt',
        mimeType: 'text/plain',
        contentBase64: noteBase64,
      }),
    });
    expect(upNoteRes.status).toBe(200);
    const upNote = (await upNoteRes.json()) as { fileId: string };

    const getNoteRes = await fetch(`${baseUrl}/extended/files/${upNote.fileId}`, {
      headers: { Authorization: `Bearer ${parentToken}` },
    });
    expect(getNoteRes.status).toBe(200);
    const getNote = (await getNoteRes.json()) as { textPreview?: string };
    expect(getNote.textPreview).toContain('Photosynthesis summary notes');

    const upPhotoRes = await fetch(`${baseUrl}/extended/files/upload`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${teacherToken}` },
      body: JSON.stringify({
        sectionId: LAKEVIEW_IDS.secMadhapur7A,
        subject: 'Events',
        chapterTitle: 'Science Fair',
        title: '7A Science Fair Models',
        summary: 'Student exhibition table',
        kind: 'photo',
        fileName: 'fair.png',
        mimeType: 'image/png',
        contentBase64: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=',
      }),
    });
    expect(upPhotoRes.status).toBe(200);

    // 4. Family monthly attendance history
    const histRes = await fetch(
      `${baseUrl}/family/students/${LAKEVIEW_IDS.studentDiya}/attendance-history?date=${DEFAULT_DEMO_DATE}`,
      { headers: { Authorization: `Bearer ${parentToken}` } },
    );
    expect(histRes.status).toBe(200);
    const hist = (await histRes.json()) as {
      month: string;
      counts: { present: number; late: number; absent: number; approvedLeave: number };
      days: Array<{ date: string; status: string }>;
    };
    expect(hist.month).toBe('2027-07');
    expect(Array.isArray(hist.days)).toBe(true);

    // 5. Family report card download (only published marks)
    const rcRes = await fetch(
      `${baseUrl}/family/students/${LAKEVIEW_IDS.studentDiya}/report-card/download?date=${DEFAULT_DEMO_DATE}`,
      { headers: { Authorization: `Bearer ${parentToken}` } },
    );
    expect(rcRes.status).toBe(200);
    const rc = (await rcRes.json()) as { fileName: string; textContent: string };
    expect(rc.fileName).toContain('00071');
    expect(rc.textContent).toContain('PUBLISHED REPORT CARD');

    // 6. Family receipt download (from /family/students/:id/hub receipts for Diya)
    const modRes = await fetch(
      `${baseUrl}/family/students/${LAKEVIEW_IDS.studentDiya}/hub?date=${DEFAULT_DEMO_DATE}`,
      { headers: { Authorization: `Bearer ${parentToken}` } },
    );
    expect(modRes.status).toBe(200);
    const modJson = (await modRes.json()) as {
      feeReceipts: Array<{ id: string }>;
    };
    const receipts = modJson.feeReceipts ?? [];
    expect(receipts.length).toBeGreaterThan(0);
    const dlRes = await fetch(
      `${baseUrl}/family/receipts/${receipts[0]!.id}/download?date=${DEFAULT_DEMO_DATE}`,
      { headers: { Authorization: `Bearer ${parentToken}` } },
    );
    expect(dlRes.status).toBe(200);
    const dl = (await dlRes.json()) as { textContent: string };
    expect(dl.textContent).toContain('OFFICIAL FEE RECEIPT');
  });
});
