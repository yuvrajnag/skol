import { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_DEMO_DATE, LAKEVIEW_IDS } from '@schoolchapter/domain';
import { createApiServer } from '../server';
import { JsonFileStore } from '../store';

let baseUrl = '';
let closeServer: () => Promise<void>;
let currentNow = '2027-07-12T03:45:00.000Z';

function headersFor(actor: {
  personId: string;
  role: string;
  context: string;
  branchId?: string;
}): Record<string, string> {
  return {
    'Content-Type': 'application/json',
    'x-org-id': LAKEVIEW_IDS.org,
    'x-actor-person-id': actor.personId,
    'x-actor-role': actor.role,
    'x-actor-context': actor.context,
    ...(actor.branchId ? { 'x-actor-branch-id': actor.branchId } : {}),
  };
}

const anitaHeaders = headersFor({
  personId: LAKEVIEW_IDS.personAnita,
  role: 'teacher',
  context: 'staff',
  branchId: LAKEVIEW_IDS.branchMadhapur,
});

const sRaoHeaders = headersFor({
  personId: LAKEVIEW_IDS.personSRao,
  role: 'guardian',
  context: 'family',
});

const jaiStudentHeaders = headersFor({
  personId: LAKEVIEW_IDS.personStudentJai,
  role: 'student',
  context: 'family',
});

const rDasOfficeHeaders = headersFor({
  personId: LAKEVIEW_IDS.personRDas,
  role: 'office',
  context: 'staff',
  branchId: LAKEVIEW_IDS.branchMadhapur,
});

const ownerHeaders = headersFor({
  personId: LAKEVIEW_IDS.personOwner,
  role: 'owner',
  context: 'staff',
});

beforeEach(async () => {
  currentNow = '2027-07-12T03:45:00.000Z';
  const store = new JsonFileStore(null); // in-memory for isolated tests
  const { server, stopTimer } = createApiServer({
    store,
    now: () => currentNow,
    enableNoticeTimer: false,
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
});
