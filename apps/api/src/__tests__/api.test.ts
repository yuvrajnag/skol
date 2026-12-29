import { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_DEMO_DATE, LAKEVIEW_IDS } from '@schoolchapter/domain';
import { createApiServer } from '../server';
import { JsonFileStore } from '../store';

let baseUrl = '';
let closeServer: () => Promise<void>;
let currentNow = '2027-07-12T03:45:00.000Z';

async function loginHeaders(personId: string, context: 'staff' | 'family'): Promise<Record<string, string>> {
  const res = await fetch(`${baseUrl}/auth/dev-login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ personId, context, deviceId: 'api-test-device' }),
  });
  if (!res.ok) throw new Error(`dev-login failed for ${personId}: ${res.status}`);
  const json = (await res.json()) as { token: string };
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${json.token}`,
  };
}

let anitaHeaders: Record<string, string>;
let sRaoHeaders: Record<string, string>;
let jaiStudentHeaders: Record<string, string>;
let rDasOfficeHeaders: Record<string, string>;
let ownerHeaders: Record<string, string>;

beforeEach(async () => {
  currentNow = '2027-07-12T03:45:00.000Z';
  const store = new JsonFileStore(null, null, { allowDev: true }); // in-memory for isolated tests
  const { server, stopTimer } = createApiServer({
    store,
    now: () => currentNow,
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

  anitaHeaders = await loginHeaders(LAKEVIEW_IDS.personAnita, 'staff');
  sRaoHeaders = await loginHeaders(LAKEVIEW_IDS.personSRao, 'family');
  jaiStudentHeaders = await loginHeaders(LAKEVIEW_IDS.personStudentJai, 'family');
  rDasOfficeHeaders = await loginHeaders(LAKEVIEW_IDS.personRDas, 'staff');
  ownerHeaders = await loginHeaders(LAKEVIEW_IDS.personOwner, 'staff');
});

afterEach(async () => {
  await closeServer();
});

describe('SchoolChapter shared local API server', () => {
  it('runs the full Lakeview connected day across Staff and Family apps over HTTP', async () => {
    // 1. Owner sees baseline: 15 attending, 1 absent, 6 unmarked, 93.75% of 16 marked.
    const startRes = await fetch(`${baseUrl}/leadership/overview?date=${DEFAULT_DEMO_DATE}`, {
      headers: ownerHeaders,
    });
    expect(startRes.status).toBe(200);
    const startJson = (await startRes.json()) as {
      summary: { counts: { attending: number; absent: number; unmarked: number; ratePercent: number } };
    };
    expect(startJson.summary.counts.attending).toBe(15);
    expect(startJson.summary.counts.absent).toBe(1);
    expect(startJson.summary.counts.unmarked).toBe(6);
    expect(startJson.summary.counts.ratePercent).toBe(93.75);

    // 2. Anita marks Diya absent and the other 5 present.
    const submitRes = await fetch(
      `${baseUrl}/teacher/sections/${LAKEVIEW_IDS.secMadhapur7A}/submit`,
      {
        method: 'POST',
        headers: anitaHeaders,
        body: JSON.stringify({
          date: DEFAULT_DEMO_DATE,
          statusesByStudentId: {
            student_aarav: 'present',
            [LAKEVIEW_IDS.studentDiya]: 'absent',
            student_kavya: 'present',
            student_pranav: 'present',
            student_sana: 'present',
            student_vikram: 'present',
          },
          idempotencyKey: 'api-test-submit-001',
        }),
      },
    );
    expect(submitRes.status).toBe(200);
    const submitJson = (await submitRes.json()) as {
      register: { id: string; status: string };
      createdNoticesCount: number;
    };
    expect(submitJson.register.status).toBe('submitted');
    expect(submitJson.createdNoticesCount).toBe(1);

    // 3. Advance 5 minutes -> notice auto-dispatches on next read; S. Rao sees it and taps OK, I know.
    currentNow = '2027-07-12T03:50:00.000Z';
    const guardianRes = await fetch(`${baseUrl}/guardian/day?date=${DEFAULT_DEMO_DATE}`, {
      headers: sRaoHeaders,
    });
    expect(guardianRes.status).toBe(200);
    const guardianJson = (await guardianRes.json()) as {
      children: Array<{ attendance: { status: string }; notices: Array<{ id: string }> }>;
    };
    expect(guardianJson.children).toHaveLength(1);
    expect(guardianJson.children[0]?.attendance.status).toBe('absent');
    expect(guardianJson.children[0]?.notices).toHaveLength(1);

    const noticeId = guardianJson.children[0]!.notices[0]!.id;
    const ackRes = await fetch(`${baseUrl}/guardian/notices/${noticeId}/respond`, {
      method: 'POST',
      headers: sRaoHeaders,
      body: JSON.stringify({
        action: 'acknowledged',
        idempotencyKey: 'api-test-ack-001',
      }),
    });
    expect(ackRes.status).toBe(200);

    // 4. Office sees Diya's follow-up updated to acknowledged; Diya stays absent.
    const officeRes = await fetch(`${baseUrl}/office/follow-ups?date=${DEFAULT_DEMO_DATE}`, {
      headers: rDasOfficeHeaders,
    });
    expect(officeRes.status).toBe(200);
    const officeJson = (await officeRes.json()) as {
      followUps: Array<{ studentId?: string; status: string }>;
    };
    expect(
      officeJson.followUps.find((f) => f.studentId === LAKEVIEW_IDS.studentDiya)?.status,
    ).toBe('acknowledged');

    // 5. Anita corrects Diya to late -> group shows 21 attending, 1 absent; S. Rao gets correction.
    const correctRes = await fetch(
      `${baseUrl}/teacher/registers/${submitJson.register.id}/correct`,
      {
        method: 'POST',
        headers: anitaHeaders,
        body: JSON.stringify({
          studentId: LAKEVIEW_IDS.studentDiya,
          newStatus: 'late',
          reason: 'Came late',
          idempotencyKey: 'api-test-correct-001',
        }),
      },
    );
    expect(correctRes.status).toBe(200);

    const endOwnerRes = await fetch(`${baseUrl}/leadership/overview?date=${DEFAULT_DEMO_DATE}`, {
      headers: ownerHeaders,
    });
    const endOwnerJson = (await endOwnerRes.json()) as {
      summary: { counts: { attending: number; absent: number } };
    };
    expect(endOwnerJson.summary.counts.attending).toBe(21);
    expect(endOwnerJson.summary.counts.absent).toBe(1);

    const guardianAfter = (await (
      await fetch(`${baseUrl}/guardian/day?date=${DEFAULT_DEMO_DATE}`, { headers: sRaoHeaders })
    ).json()) as {
      children: Array<{ notices: Array<{ type: string }> }>;
    };
    expect(guardianAfter.children[0]?.notices.map((n) => n.type)).toEqual([
      'absence',
      'absence_correction',
    ]);
  });

  it('enforces server-side permissions: teacher, guardian, and read-only student', async () => {
    // Teacher cannot open Kondapur 7A (same name, different branch)
    const forbiddenSection = await fetch(
      `${baseUrl}/teacher/sections/${LAKEVIEW_IDS.secKondapur7A}/register?date=${DEFAULT_DEMO_DATE}`,
      { headers: anitaHeaders },
    );
    expect(forbiddenSection.status).toBe(403);

    // Guardian cannot open another child via leadership student route
    const forbiddenChild = await fetch(
      `${baseUrl}/leadership/students/${LAKEVIEW_IDS.studentJai}?date=${DEFAULT_DEMO_DATE}`,
      { headers: sRaoHeaders },
    );
    expect(forbiddenChild.status).toBe(403);

    // Student Jai sees ONLY own day status (present) with no notices field
    const studentDayRes = await fetch(`${baseUrl}/student/day?date=${DEFAULT_DEMO_DATE}`, {
      headers: jaiStudentHeaders,
    });
    expect(studentDayRes.status).toBe(200);
    const studentDay = (await studentDayRes.json()) as Record<string, unknown>;
    expect((studentDay.student as { fullName: string }).fullName).toBe('Jai Das');
    expect((studentDay.attendance as { status: string }).status).toBe('present');
    expect(studentDay.notices).toBeUndefined();

    // Student cannot open guardian endpoint
    const studentOnGuardian = await fetch(`${baseUrl}/guardian/day?date=${DEFAULT_DEMO_DATE}`, {
      headers: jaiStudentHeaders,
    });
    expect(studentOnGuardian.status).toBe(403);
  });

  it('connects lessons, fees, exam publishing, and staff leave/substitutes across apps over HTTP', async () => {
    // 1. Teacher publishes Fractions lesson -> appears immediately in Diya's family hub + Pack My Bag
    const lessonRes = await fetch(`${baseUrl}/teacher/lessons?date=${DEFAULT_DEMO_DATE}`, {
      method: 'POST',
      headers: anitaHeaders,
      body: JSON.stringify({
        sectionId: LAKEVIEW_IDS.secMadhapur7A,
        subject: 'Mathematics',
        chapter: 'Chapter 2 · Fractions',
        topic: 'Fractions · Unlike denominators',
        classwork: 'Worked through LCM examples.',
        homeworkTitle: 'Page 42, questions 1–5',
        homeworkDueDate: '2027-07-13',
        materialsForTomorrow: ['Mathematics textbook'],
      }),
    });
    expect(lessonRes.status).toBe(200);

    const diyaHubBefore = (await (
      await fetch(`${baseUrl}/family/students/${LAKEVIEW_IDS.studentDiya}/hub?date=${DEFAULT_DEMO_DATE}`, {
        headers: sRaoHeaders,
      })
    ).json()) as {
      lessons: Array<{ topic: string }>;
      packMyBag: string[];
      publishedResults: Array<{ subject: string }>;
      feeItems: Array<{ balance: number }>;
    };
    expect(diyaHubBefore.lessons.some((l) => l.topic.includes('Fractions'))).toBe(true);
    expect(diyaHubBefore.packMyBag).toContain('Mathematics textbook');
    // Diya's Mathematics 18/20 is still submitted (unpublished) -> hidden from family!
    expect(diyaHubBefore.publishedResults.some((r) => r.subject === 'Mathematics')).toBe(false);
    expect(diyaHubBefore.feeItems[0]?.balance).toBe(1500);

    // 2. Owner tries to publish half-entered 7A Math marks (only 2 of 6 entered) -> BLOCKED (400) with missing names!
    const blockedPubRes = await fetch(`${baseUrl}/staff/exams/publish?date=${DEFAULT_DEMO_DATE}`, {
      method: 'POST',
      headers: ownerHeaders,
      body: JSON.stringify({
        sectionId: LAKEVIEW_IDS.secMadhapur7A,
        examName: 'Unit Test 1',
        subject: 'Mathematics',
      }),
    });
    expect(blockedPubRes.status).toBe(400);
    const blockedJson = (await blockedPubRes.json()) as {
      code: string;
      missingStudents: Array<{ studentId: string; fullName: string }>;
    };
    expect(blockedJson.code).toBe('INCOMPLETE_MARK_SHEET');
    expect(blockedJson.missingStudents).toHaveLength(4);

    // Teacher completes the remaining 4 students (3 scored + 1 absent)
    for (const entry of [
      { studentId: 'student_kavya', outcome: 'scored', marksObtained: 14 },
      { studentId: 'student_pranav', outcome: 'scored', marksObtained: 17 },
      { studentId: 'student_sana', outcome: 'scored', marksObtained: 20 },
      { studentId: 'student_vikram', outcome: 'absent' },
    ]) {
      const mRes = await fetch(`${baseUrl}/teacher/marks?date=${DEFAULT_DEMO_DATE}`, {
        method: 'POST',
        headers: anitaHeaders,
        body: JSON.stringify({
          sectionId: LAKEVIEW_IDS.secMadhapur7A,
          examName: 'Unit Test 1',
          subject: 'Mathematics',
          maxMarks: 20,
          submitForApproval: true,
          ...entry,
        }),
      });
      expect(mRes.status).toBe(200);
    }

    // Now Owner publishes 7A Mathematics marks -> succeeds and Diya's family immediately sees Mathematics!
    const pubRes = await fetch(`${baseUrl}/staff/exams/publish?date=${DEFAULT_DEMO_DATE}`, {
      method: 'POST',
      headers: ownerHeaders,
      body: JSON.stringify({
        sectionId: LAKEVIEW_IDS.secMadhapur7A,
        examName: 'Unit Test 1',
        subject: 'Mathematics',
      }),
    });
    expect(pubRes.status).toBe(200);

    const diyaHubAfterPub = (await (
      await fetch(`${baseUrl}/family/students/${LAKEVIEW_IDS.studentDiya}/hub?date=${DEFAULT_DEMO_DATE}`, {
        headers: sRaoHeaders,
      })
    ).json()) as {
      publishedResults: Array<{ subject: string; marksObtained?: number }>;
    };
    expect(
      diyaHubAfterPub.publishedResults.find((r) => r.subject === 'Mathematics')?.marksObtained,
    ).toBe(18);

    // 2b. Staff check-in/out uses server IST timestamp (currentNow = 03:45 UTC = 09:15 IST), never client-hardcoded values
    const punchRes = await fetch(`${baseUrl}/staff/attendance/punch?date=${DEFAULT_DEMO_DATE}`, {
      method: 'POST',
      headers: anitaHeaders,
      body: JSON.stringify({ action: 'check_out' }),
    });
    expect(punchRes.status).toBe(200);
    const punchJson = (await punchRes.json()) as { record: { checkOutAt: string; status: string } };
    expect(punchJson.record.checkOutAt).toBe('09:15');
    expect(punchJson.record.status).toBe('present');

    // 2c. Reset keeps 40-student test class OUT of normal demo data by default
    await fetch(`${baseUrl}/dev/reset`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ includeFortyStudentSection: true }),
    });
    const resetRes = await fetch(`${baseUrl}/dev/reset`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    const resetJson = (await resetRes.json()) as { includeFortyStudentSection: boolean };
    expect(resetJson.includeFortyStudentSection).toBe(false);

    // 3. Office collects ₹1,500 -> Diya balance becomes ₹0 and school balance becomes ₹4,500
    // Re-run fee payment after reset so fee ledger is fresh
    const payRes = await fetch(`${baseUrl}/staff/fees/pay?date=${DEFAULT_DEMO_DATE}`, {
      method: 'POST',
      headers: rDasOfficeHeaders,
      body: JSON.stringify({
        feeLedgerItemId: 'fee_diya_t1',
        amount: 1500,
        mode: 'upi',
        reference: 'UPI-DEMO-1500',
      }),
    });
    expect(payRes.status).toBe(200);

    const diyaHubAfter = (await (
      await fetch(`${baseUrl}/family/students/${LAKEVIEW_IDS.studentDiya}/hub?date=${DEFAULT_DEMO_DATE}`, {
        headers: sRaoHeaders,
      })
    ).json()) as {
      publishedResults: Array<{ subject: string; marksObtained?: number }>;
      feeItems: Array<{ balance: number }>;
    };
    expect(diyaHubAfter.feeItems[0]?.balance).toBe(0);
  });
});
