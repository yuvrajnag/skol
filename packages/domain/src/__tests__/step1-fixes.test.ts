import { describe, expect, it } from 'vitest';
import {
  ActorContext,
  DEFAULT_DEMO_DATE,
  LAKEVIEW_IDS,
  correctRegisterEntry,
  createLakeviewSeedData,
  dispatchDueNotices,
  respondToNotice,
  submitRegister,
} from '../index';

const anitaActor: ActorContext = {
  organisationId: LAKEVIEW_IDS.org,
  personId: LAKEVIEW_IDS.personAnita,
  activeContext: 'staff',
  activeRole: 'teacher',
  activeBranchId: LAKEVIEW_IDS.branchMadhapur,
};

const sRaoActor: ActorContext = {
  organisationId: LAKEVIEW_IDS.org,
  personId: LAKEVIEW_IDS.personSRao,
  activeContext: 'family',
  activeRole: 'guardian',
};

function madhapur7AWithDiyaAbsent() {
  return {
    student_aarav: 'present' as const,
    [LAKEVIEW_IDS.studentDiya]: 'absent' as const,
    student_kavya: 'present' as const,
    student_pranav: 'present' as const,
    student_sana: 'present' as const,
    student_vikram: 'present' as const,
  };
}

describe('Step 1 domain bug fixes', () => {
  it('Fix 1: re-marking absent after a sent correction queues a new linked absence notice and reopens follow-up', () => {
    let data = createLakeviewSeedData(DEFAULT_DEMO_DATE);

    // 1. Submit Diya absent & dispatch initial absence notice
    const sub = submitRegister(data, anitaActor, {
      sectionId: LAKEVIEW_IDS.secMadhapur7A,
      date: DEFAULT_DEMO_DATE,
      statusesByStudentId: madhapur7AWithDiyaAbsent(),
      idempotencyKey: 'fix1-sub-001',
      now: '2027-07-12T03:45:00.000Z',
      offline: false,
    });
    data = sub.dataset;

    const sent1 = dispatchDueNotices(data, '2027-07-12T03:50:00.000Z');
    data = sent1.dataset;
    expect(sent1.sentNotices).toHaveLength(1);
    const firstAbsenceNotice = sent1.sentNotices[0]!;

    // 2. Correct Diya to late (sends correction notice & resolves awaiting_response follow-up)
    const toLate = correctRegisterEntry(data, anitaActor, {
      registerId: sub.register.id,
      studentId: LAKEVIEW_IDS.studentDiya,
      newStatus: 'late',
      reason: 'Came late',
      idempotencyKey: 'fix1-late-001',
      now: '2027-07-12T03:55:00.000Z',
    });
    data = toLate.dataset;
    expect(toLate.correctionNotices).toHaveLength(1);
    const correctionNotice = toLate.correctionNotices[0]!;

    // 3. Correct Diya BACK to absent -> must queue a new linked absence notice
    const backToAbsent = correctRegisterEntry(data, anitaActor, {
      registerId: sub.register.id,
      studentId: LAKEVIEW_IDS.studentDiya,
      newStatus: 'absent',
      reason: 'Marked by mistake',
      idempotencyKey: 'fix1-absent-again-001',
      now: '2027-07-12T04:00:00.000Z',
    });
    data = backToAbsent.dataset;

    const diyaNotices = data.notices.filter((n) => n.studentId === LAKEVIEW_IDS.studentDiya);
    expect(diyaNotices).toHaveLength(3);

    const newAbsenceNotice = diyaNotices[2]!;
    expect(newAbsenceNotice.type).toBe('absence');
    expect(newAbsenceNotice.deliveryStatus).toBe('queued');
    expect(newAbsenceNotice.id).not.toBe(firstAbsenceNotice.id);
    expect(newAbsenceNotice.linkedNoticeId).toBe(correctionNotice.id);

    // 4. Dispatching the new absence notice sends it and reopens/creates an open office follow-up
    const sent2 = dispatchDueNotices(data, '2027-07-12T04:05:00.000Z');
    data = sent2.dataset;
    expect(sent2.sentNotices).toHaveLength(1);
    expect(sent2.sentNotices[0]?.id).toBe(newAbsenceNotice.id);

    const openFollowUps = data.followUps.filter(
      (f) => f.studentId === LAKEVIEW_IDS.studentDiya && f.status !== 'closed',
    );
    expect(openFollowUps).toHaveLength(1);
    expect(openFollowUps[0]?.status).toBe('awaiting_response');
  });

  it('Fix 2a: correcting an absent child after notice was sent resolves an awaiting_response office follow-up', () => {
    let data = createLakeviewSeedData(DEFAULT_DEMO_DATE);

    const sub = submitRegister(data, anitaActor, {
      sectionId: LAKEVIEW_IDS.secMadhapur7A,
      date: DEFAULT_DEMO_DATE,
      statusesByStudentId: madhapur7AWithDiyaAbsent(),
      idempotencyKey: 'fix2a-sub-001',
      now: '2027-07-12T03:45:00.000Z',
      offline: false,
    });
    data = sub.dataset;
    data = dispatchDueNotices(data, '2027-07-12T03:50:00.000Z').dataset;

    const beforeFu = data.followUps.find((f) => f.studentId === LAKEVIEW_IDS.studentDiya);
    expect(beforeFu?.status).toBe('awaiting_response');

    data = correctRegisterEntry(data, anitaActor, {
      registerId: sub.register.id,
      studentId: LAKEVIEW_IDS.studentDiya,
      newStatus: 'late',
      reason: 'Came late',
      idempotencyKey: 'fix2a-late-001',
      now: '2027-07-12T03:55:00.000Z',
    }).dataset;

    const afterFu = data.followUps.find((f) => f.studentId === LAKEVIEW_IDS.studentDiya);
    expect(afterFu?.status).toBe('closed');
    expect(afterFu?.callOutcome).toBe('Corrected to late');
  });

  it('Fix 2b: correcting after guardian asked for callback or reported error keeps follow-up open and shows the correction', () => {
    // Callback requested case
    let data = createLakeviewSeedData(DEFAULT_DEMO_DATE);
    const sub = submitRegister(data, anitaActor, {
      sectionId: LAKEVIEW_IDS.secMadhapur7A,
      date: DEFAULT_DEMO_DATE,
      statusesByStudentId: madhapur7AWithDiyaAbsent(),
      idempotencyKey: 'fix2b-sub-001',
      now: '2027-07-12T03:45:00.000Z',
      offline: false,
    });
    data = sub.dataset;
    const sent = dispatchDueNotices(data, '2027-07-12T03:50:00.000Z');
    data = sent.dataset;

    data = respondToNotice(data, sRaoActor, {
      noticeId: sent.sentNotices[0]!.id,
      action: 'callback_requested',
      idempotencyKey: 'fix2b-cb-001',
      now: '2027-07-12T03:52:00.000Z',
    }).dataset;

    data = correctRegisterEntry(data, anitaActor, {
      registerId: sub.register.id,
      studentId: LAKEVIEW_IDS.studentDiya,
      newStatus: 'late',
      reason: 'Came late',
      idempotencyKey: 'fix2b-late-001',
      now: '2027-07-12T03:55:00.000Z',
    }).dataset;

    const cbFu = data.followUps.find((f) => f.studentId === LAKEVIEW_IDS.studentDiya);
    expect(cbFu?.status).toBe('callback_requested');
    expect(cbFu?.callOutcome).toContain('Corrected to late');

    // Error reported case
    let dataErr = createLakeviewSeedData(DEFAULT_DEMO_DATE);
    const subErr = submitRegister(dataErr, anitaActor, {
      sectionId: LAKEVIEW_IDS.secMadhapur7A,
      date: DEFAULT_DEMO_DATE,
      statusesByStudentId: madhapur7AWithDiyaAbsent(),
      idempotencyKey: 'fix2c-sub-001',
      now: '2027-07-12T03:45:00.000Z',
      offline: false,
    });
    dataErr = subErr.dataset;
    const sentErr = dispatchDueNotices(dataErr, '2027-07-12T03:50:00.000Z');
    dataErr = sentErr.dataset;

    dataErr = respondToNotice(dataErr, sRaoActor, {
      noticeId: sentErr.sentNotices[0]!.id,
      action: 'error_reported',
      idempotencyKey: 'fix2c-err-001',
      now: '2027-07-12T03:52:00.000Z',
    }).dataset;

    dataErr = correctRegisterEntry(dataErr, anitaActor, {
      registerId: subErr.register.id,
      studentId: LAKEVIEW_IDS.studentDiya,
      newStatus: 'present',
      reason: 'Marked by mistake',
      idempotencyKey: 'fix2c-present-001',
      now: '2027-07-12T03:55:00.000Z',
    }).dataset;

    const errFu = dataErr.followUps.find((f) => f.studentId === LAKEVIEW_IDS.studentDiya);
    expect(errFu?.status).toBe('error_reported');
    expect(errFu?.callOutcome).toContain('Corrected to present');
  });

  it('Fix 3: cancelling a queued notice and marking absent again generates a unique notice ID', () => {
    let data = createLakeviewSeedData(DEFAULT_DEMO_DATE);

    const sub = submitRegister(data, anitaActor, {
      sectionId: LAKEVIEW_IDS.secMadhapur7A,
      date: DEFAULT_DEMO_DATE,
      statusesByStudentId: madhapur7AWithDiyaAbsent(),
      idempotencyKey: 'fix3-sub-001',
      now: '2027-07-12T03:45:00.000Z',
      offline: false,
    });
    data = sub.dataset;
    const firstNoticeId = sub.createdNotices[0]!.id;

    // Correct to present before the 5-minute window expires -> cancels queued notice
    data = correctRegisterEntry(data, anitaActor, {
      registerId: sub.register.id,
      studentId: LAKEVIEW_IDS.studentDiya,
      newStatus: 'present',
      reason: 'Marked by mistake',
      idempotencyKey: 'fix3-present-001',
      now: '2027-07-12T03:47:00.000Z',
    }).dataset;

    // Correct back to absent -> must create a new notice with a distinct ID
    data = correctRegisterEntry(data, anitaActor, {
      registerId: sub.register.id,
      studentId: LAKEVIEW_IDS.studentDiya,
      newStatus: 'absent',
      reason: 'Actually absent',
      idempotencyKey: 'fix3-absent-002',
      now: '2027-07-12T03:48:00.000Z',
    }).dataset;

    const diyaNotices = data.notices.filter((n) => n.studentId === LAKEVIEW_IDS.studentDiya);
    expect(diyaNotices).toHaveLength(2);
    expect(diyaNotices[0]?.deliveryStatus).toBe('cancelled');
    expect(diyaNotices[1]?.deliveryStatus).toBe('queued');
    expect(diyaNotices[1]?.id).not.toBe(firstNoticeId);

    const uniqueIds = new Set(data.notices.map((n) => n.id));
    expect(uniqueIds.size).toBe(data.notices.length);
  });
});
