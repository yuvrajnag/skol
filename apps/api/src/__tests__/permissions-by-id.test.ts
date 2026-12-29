import { AddressInfo } from 'node:net';
import { DEFAULT_DEMO_DATE, LAKEVIEW_IDS } from '@schoolchapter/domain';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApiServer } from '../server';
import { JsonFileStore } from '../store';

let baseUrl = '';
let closeServer: () => Promise<void>;

async function login(personId: string, context: 'staff' | 'family'): Promise<Record<string, string>> {
  const res = await fetch(`${baseUrl}/auth/dev-login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ personId, context, deviceId: 'perm-test-device' }),
  });
  expect(res.status).toBe(200);
  const { token } = (await res.json()) as { token: string };
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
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

describe('Task 2 TDD: Strict server-side permission checks on EVERY read/write by ID', () => {
  it('blocks a 7A parent from opening a 7B file, 7B timetable, 7B receipt, 7B report card, 7B history, 7B homework, and 7B album', async () => {
    const ownerH = await login(LAKEVIEW_IDS.personOwner, 'staff');
    const anitaH = await login(LAKEVIEW_IDS.personAnita, 'staff'); // Madhapur 7A teacher
    const principalH = await login(LAKEVIEW_IDS.personPrincipalMadhapur, 'staff');
    const parent7AH = await login(LAKEVIEW_IDS.personSRao, 'family'); // S. Rao -> Diya (7A)
    const parent7BH = await login(LAKEVIEW_IDS.personRDas, 'family'); // R. Das -> Jai (7B)
    const student7BH = await login(LAKEVIEW_IDS.personStudentJai, 'family'); // Jai (7B)

    // Upload a 7B file and a 7A file and a Kondapur file (as Owner)
    const uploadFile = async (sectionId: string, title: string, kind: 'note' | 'photo' = 'note') => {
      const r = await fetch(`${baseUrl}/extended/files/upload`, {
        method: 'POST',
        headers: ownerH,
        body: JSON.stringify({
          sectionId,
          subject: 'Science',
          chapterTitle: 'Ch 1',
          title,
          summary: 'Private class note',
          kind,
          fileName: `${title}.txt`,
          mimeType: 'text/plain',
          contentBase64: Buffer.from(`Secret for ${sectionId}`, 'utf8').toString('base64'),
        }),
      });
      expect(r.status).toBe(200);
      return ((await r.json()) as { fileId: string }).fileId;
    };

    const file7A = await uploadFile(LAKEVIEW_IDS.secMadhapur7A, '7A-note');
    const file7B = await uploadFile(LAKEVIEW_IDS.secMadhapur7B, '7B-note');
    const fileKondapur = await uploadFile(LAKEVIEW_IDS.secKondapur7A, 'Kondapur-note');
    const photo7B = await uploadFile(LAKEVIEW_IDS.secMadhapur7B, '7B-photo', 'photo');

    // 1. FILES BY ID:
    // 7A parent CAN open 7A file, MUST NOT open 7B file or Kondapur file!
    expect((await fetch(`${baseUrl}/extended/files/${file7A}`, { headers: parent7AH })).status).toBe(200);
    expect((await fetch(`${baseUrl}/extended/files/${file7B}`, { headers: parent7AH })).status).toBe(403);
    expect((await fetch(`${baseUrl}/extended/files/${fileKondapur}`, { headers: parent7AH })).status).toBe(403);

    // 7B parent & 7B student CAN open 7B file, MUST NOT open 7A file!
    expect((await fetch(`${baseUrl}/extended/files/${file7B}`, { headers: parent7BH })).status).toBe(200);
    expect((await fetch(`${baseUrl}/extended/files/${file7B}`, { headers: student7BH })).status).toBe(200);
    expect((await fetch(`${baseUrl}/extended/files/${file7A}`, { headers: student7BH })).status).toBe(403);

    // Madhapur 7A teacher (Anita) CAN open 7A file, MUST NOT open 7B or Kondapur file!
    expect((await fetch(`${baseUrl}/extended/files/${file7A}`, { headers: anitaH })).status).toBe(200);
    expect((await fetch(`${baseUrl}/extended/files/${file7B}`, { headers: anitaH })).status).toBe(403);
    expect((await fetch(`${baseUrl}/extended/files/${fileKondapur}`, { headers: anitaH })).status).toBe(403);

    // Madhapur Principal CAN open 7A & 7B files, MUST NOT open Kondapur file!
    expect((await fetch(`${baseUrl}/extended/files/${file7B}`, { headers: principalH })).status).toBe(200);
    expect((await fetch(`${baseUrl}/extended/files/${fileKondapur}`, { headers: principalH })).status).toBe(403);

    // 2. TIMETABLE BY SECTION ID:
    // 7A parent MUST NOT read 7B timetable; 7B student MUST NOT read 7A timetable!
    expect(
      (
        await fetch(
          `${baseUrl}/timetable/week?sectionId=${LAKEVIEW_IDS.secMadhapur7B}&date=${DEFAULT_DEMO_DATE}`,
          { headers: parent7AH },
        )
      ).status,
    ).toBe(403);
    expect(
      (
        await fetch(
          `${baseUrl}/timetable/week?sectionId=${LAKEVIEW_IDS.secMadhapur7A}&date=${DEFAULT_DEMO_DATE}`,
          { headers: student7BH },
        )
      ).status,
    ).toBe(403);
    expect(
      (
        await fetch(
          `${baseUrl}/timetable/week?sectionId=${LAKEVIEW_IDS.secMadhapur7A}&date=${DEFAULT_DEMO_DATE}`,
          { headers: parent7AH },
        )
      ).status,
    ).toBe(200);

    // 3. RECEIPTS BY ID:
    // Fetch Jai's (7B) receipt as R. Das (7B parent)
    const jaiHubRes = await fetch(
      `${baseUrl}/family/students/${LAKEVIEW_IDS.studentJai}/hub?date=${DEFAULT_DEMO_DATE}`,
      { headers: parent7BH },
    );
    const jaiHub = (await jaiHubRes.json()) as {
      feeReceipts: Array<{ id: string }>;
      lessons: Array<{ id: string }>;
    };
    expect(jaiHub.feeReceipts.length).toBeGreaterThan(0);
    const jaiReceiptId = jaiHub.feeReceipts[0]!.id;

    // R. Das (7B parent) CAN download Jai's receipt; S. Rao (7A parent) MUST get 403; Jai (student) MUST get 403!
    expect(
      (await fetch(`${baseUrl}/family/receipts/${jaiReceiptId}/download`, { headers: parent7BH }))
        .status,
    ).toBe(200);
    expect(
      (await fetch(`${baseUrl}/family/receipts/${jaiReceiptId}/download`, { headers: parent7AH }))
        .status,
    ).toBe(403);
    expect(
      (await fetch(`${baseUrl}/family/receipts/${jaiReceiptId}/download`, { headers: student7BH }))
        .status,
    ).toBe(403);

    // 4. REPORT CARD, ATTENDANCE HISTORY, HUB, EXTENDED FAMILY, STUDENT 360 BY STUDENT ID:
    for (const path of [
      `/family/students/${LAKEVIEW_IDS.studentJai}/report-card/download`,
      `/family/students/${LAKEVIEW_IDS.studentJai}/attendance-history`,
      `/family/students/${LAKEVIEW_IDS.studentJai}/hub`,
      `/extended/family/${LAKEVIEW_IDS.studentJai}`,
      `/extended/student-360/${LAKEVIEW_IDS.studentJai}`,
      `/leadership/students/${LAKEVIEW_IDS.studentJai}`,
    ]) {
      const res = await fetch(`${baseUrl}${path}?date=${DEFAULT_DEMO_DATE}`, {
        headers: parent7AH,
      });
      expect(res.status, `7A parent should be blocked on ${path}`).toBe(403);
    }

    // 5. HOMEWORK TOGGLE & SUBMIT:
    // 7A parent (for Diya) MUST NOT submit/toggle homework against a 7B lesson!
    const lesson7BId = jaiHub.lessons[0]?.id;
    expect(lesson7BId).toBeTruthy();

    const wrongLessonSubmit = await fetch(`${baseUrl}/extended/homework/submit`, {
      method: 'POST',
      headers: parent7AH,
      body: JSON.stringify({
        lessonPostId: lesson7BId,
        studentId: LAKEVIEW_IDS.studentDiya,
        submissionText: 'Cross-section spoof',
      }),
    });
    expect(wrongLessonSubmit.status).toBe(403);

    const wrongLessonToggle = await fetch(`${baseUrl}/family/homework/toggle`, {
      method: 'POST',
      headers: parent7AH,
      body: JSON.stringify({
        lessonPostId: lesson7BId,
        studentId: LAKEVIEW_IDS.studentDiya,
        done: true,
      }),
    });
    expect(wrongLessonToggle.status).toBe(403);

    // 7B student MUST NOT toggle or submit Diya's homework!
    const wrongStudentSubmit = await fetch(`${baseUrl}/extended/homework/submit`, {
      method: 'POST',
      headers: student7BH,
      body: JSON.stringify({
        lessonPostId: lesson7BId,
        studentId: LAKEVIEW_IDS.studentDiya,
        submissionText: 'Wrong student',
      }),
    });
    expect(wrongStudentSubmit.status).toBe(403);

    // 6. PHOTO ALBUM REMOVAL BY ID:
    // 7A parent MUST NOT touch a 7B photo album!
    const wrongAlbum = await fetch(`${baseUrl}/extended/albums/${photo7B}/request-removal`, {
      method: 'POST',
      headers: parent7AH,
      body: JSON.stringify({}),
    });
    expect(wrongAlbum.status).toBe(403);

    // 7. STAFF/TEACHER/BRANCH ISOLATION BY ID:
    expect(
      (
        await fetch(
          `${baseUrl}/teacher/sections/${LAKEVIEW_IDS.secMadhapur7B}/register?date=${DEFAULT_DEMO_DATE}`,
          { headers: anitaH },
        )
      ).status,
    ).toBe(403);
    expect(
      (
        await fetch(
          `${baseUrl}/leadership/branches/${LAKEVIEW_IDS.branchKondapur}?date=${DEFAULT_DEMO_DATE}`,
          { headers: principalH },
        )
      ).status,
    ).toBe(403);
    expect(
      (
        await fetch(
          `${baseUrl}/leadership/sections/${LAKEVIEW_IDS.secKondapur7A}?date=${DEFAULT_DEMO_DATE}`,
          { headers: principalH },
        )
      ).status,
    ).toBe(403);
    expect(
      (await fetch(`${baseUrl}/setup/overview`, { headers: student7BH })).status,
    ).toBe(403);
  });
});
