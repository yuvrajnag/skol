import { describe, expect, it } from 'vitest';
import {
  ActorContext,
  DEFAULT_DEMO_DATE,
  LAKEVIEW_IDS,
  buildAttendanceCounts,
  computeBranchAttendanceSummary,
  computeOrganisationAttendanceSummary,
  computeSectionAttendanceSummary,
  computeStudentDayAttendance,
  correctRegisterEntry,
  createLakeviewSeedData,
  dispatchDueNotices,
  formatAttendanceRate,
  formatINR,
  formatIndianNumber,
  formatSchoolDate,
  respondToNotice,
  saveRegisterDraft,
  submitRegister,
  sumAttendanceCounts,
  syncPendingRegisters,
  updateFollowUp,
} from '../index.js';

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

const rDasOfficeActor: ActorContext = {
  organisationId: LAKEVIEW_IDS.org,
  personId: LAKEVIEW_IDS.personRDas,
  activeContext: 'staff',
  activeRole: 'office',
  activeBranchId: LAKEVIEW_IDS.branchMadhapur,
};

function makeMadhapur7AStatuses(overrides: Record<string, 'present' | 'absent' | 'late' | 'approved_leave' | 'unmarked'> = {}) {
  return {
    student_aarav: 'present' as const,
    [LAKEVIEW_IDS.studentDiya]: 'present' as const,
    student_kavya: 'present' as const,
    student_pranav: 'present' as const,
    student_sana: 'present' as const,
    student_vikram: 'present' as const,
    ...overrides,
  };
}

describe('Lakeview School connected attendance day', () => {
  it('reproduces the full Milestone 1 acceptance scenario end to end', () => {
    let data = createLakeviewSeedData(DEFAULT_DEMO_DATE);

    // 1. Start state: 15 attending, 1 absent, 6 unmarked, 93.75% of 16 marked.
    const startOrg = computeOrganisationAttendanceSummary(data, LAKEVIEW_IDS.org, DEFAULT_DEMO_DATE);
    expect(startOrg.counts.enrolled).toBe(22);
    expect(startOrg.counts.attending).toBe(15);
    expect(startOrg.counts.absent).toBe(1);
    expect(startOrg.counts.unmarked).toBe(6);
    expect(startOrg.counts.markedForRate).toBe(16);
    expect(startOrg.counts.ratePercent).toBe(93.75);
    expect(formatAttendanceRate(startOrg.counts.ratePercent)).toBe('93.75%');
    expect(startOrg.registersSubmitted).toBe(3);

    const kondapurBefore = computeBranchAttendanceSummary(
      data,
      LAKEVIEW_IDS.branchKondapur,
      DEFAULT_DEMO_DATE,
    );

    // 2. Anita marks Diya absent and the other five present.
    const submitted = submitRegister(data, anitaActor, {
      sectionId: LAKEVIEW_IDS.secMadhapur7A,
      date: DEFAULT_DEMO_DATE,
      statusesByStudentId: makeMadhapur7AStatuses({ [LAKEVIEW_IDS.studentDiya]: 'absent' }),
      idempotencyKey: 'submit-madhapur-7a-001',
      now: '2027-07-12T03:45:00.000Z',
      offline: false,
    });
    data = submitted.dataset;

    expect(submitted.register.status).toBe('submitted');
    expect(submitted.createdNotices).toHaveLength(1);
    expect(submitted.createdNotices[0]?.deliveryStatus).toBe('queued');
    expect(submitted.createdNotices[0]?.sendAfter).toBe('2027-07-12T03:50:00.000Z');

    const afterSubmitOrg = computeOrganisationAttendanceSummary(
      data,
      LAKEVIEW_IDS.org,
      DEFAULT_DEMO_DATE,
    );
    expect(afterSubmitOrg.counts.attending).toBe(20);
    expect(afterSubmitOrg.counts.absent).toBe(2);
    expect(afterSubmitOrg.counts.unmarked).toBe(0);
    expect(afterSubmitOrg.registersSubmitted).toBe(4);

    // Kondapur is completely unchanged.
    const kondapurAfter = computeBranchAttendanceSummary(
      data,
      LAKEVIEW_IDS.branchKondapur,
      DEFAULT_DEMO_DATE,
    );
    expect(kondapurAfter.counts).toEqual(kondapurBefore.counts);

    // 3. Before 5 minutes elapse, notice stays queued; after 5 minutes (or force), it sends.
    const tooEarly = dispatchDueNotices(data, '2027-07-12T03:49:00.000Z');
    expect(tooEarly.sentNotices).toHaveLength(0);

    const sentResult = dispatchDueNotices(data, '2027-07-12T03:50:00.000Z');
    data = sentResult.dataset;
    expect(sentResult.sentNotices).toHaveLength(1);
    const diyaNotice = sentResult.sentNotices[0]!;
    expect(diyaNotice.deliveryStatus).toBe('sent');

    // 4. Diya's guardian S. Rao acknowledges the notice; Office task updates to acknowledged (not auto-closed); Diya stays absent.
    const ackResult = respondToNotice(data, sRaoActor, {
      noticeId: diyaNotice.id,
      action: 'acknowledged',
      idempotencyKey: 'ack-diya-001',
      now: '2027-07-12T03:55:00.000Z',
    });
    data = ackResult.dataset;

    const diyaFollowUp = data.followUps.find((f) => f.studentId === LAKEVIEW_IDS.studentDiya);
    expect(diyaFollowUp?.status).toBe('acknowledged');
    expect(
      computeStudentDayAttendance(data, LAKEVIEW_IDS.studentDiya, DEFAULT_DEMO_DATE)?.status,
    ).toBe('absent');

    // Office (R. Das) records call outcome and closes the follow-up.
    const closedFu = updateFollowUp(data, rDasOfficeActor, {
      followUpId: diyaFollowUp!.id,
      assignedToPersonId: LAKEVIEW_IDS.personRDas,
      callOutcome: 'Parent confirmed in app',
      close: true,
      idempotencyKey: 'close-fu-diya-001',
      now: '2027-07-12T03:58:00.000Z',
    });
    data = closedFu.dataset;
    expect(closedFu.followUp.status).toBe('closed');

    // 5. Anita corrects Diya to late with a reason. Group shows 21 attending and 1 absent.
    // Guardian gets a linked correction notice while original absence notice is preserved.
    const corrected = correctRegisterEntry(data, anitaActor, {
      registerId: submitted.register.id,
      studentId: LAKEVIEW_IDS.studentDiya,
      newStatus: 'late',
      reason: 'Arrived at 9:25 AM with parent note',
      idempotencyKey: 'correct-diya-late-001',
      now: '2027-07-12T04:00:00.000Z',
    });
    data = corrected.dataset;

    expect(corrected.revision.previousStatus).toBe('absent');
    expect(corrected.revision.newStatus).toBe('late');
    expect(corrected.correctionNotices).toHaveLength(1);
    expect(corrected.correctionNotices[0]?.type).toBe('absence_correction');
    expect(corrected.correctionNotices[0]?.linkedNoticeId).toBe(diyaNotice.id);

    const diyaNotices = data.notices.filter((n) => n.studentId === LAKEVIEW_IDS.studentDiya);
    expect(diyaNotices).toHaveLength(2);

    const finalOrg = computeOrganisationAttendanceSummary(data, LAKEVIEW_IDS.org, DEFAULT_DEMO_DATE);
    expect(finalOrg.counts.attending).toBe(21);
    expect(finalOrg.counts.absent).toBe(1);
    expect(finalOrg.counts.late).toBe(1);
    expect(finalOrg.counts.unmarked).toBe(0);
  });

  it('cancels a queued absence notice when corrected before the 5-minute window expires', () => {
    let data = createLakeviewSeedData(DEFAULT_DEMO_DATE);
    const sub = submitRegister(data, anitaActor, {
      sectionId: LAKEVIEW_IDS.secMadhapur7A,
      date: DEFAULT_DEMO_DATE,
      statusesByStudentId: makeMadhapur7AStatuses({ [LAKEVIEW_IDS.studentDiya]: 'absent' }),
      idempotencyKey: 'submit-cancel-test-001',
      now: '2027-07-12T03:45:00.000Z',
      offline: false,
    });
    data = sub.dataset;

    const corrected = correctRegisterEntry(data, anitaActor, {
      registerId: sub.register.id,
      studentId: LAKEVIEW_IDS.studentDiya,
      newStatus: 'present',
      reason: 'Marked absent by mistake during roll call',
      idempotencyKey: 'correct-before-send-001',
      now: '2027-07-12T03:47:00.000Z',
    });
    data = corrected.dataset;

    expect(corrected.cancelledNotices).toHaveLength(1);
    expect(corrected.correctionNotices).toHaveLength(0);

    const dispatched = dispatchDueNotices(data, '2027-07-12T04:00:00.000Z', { forceImmediate: true });
    expect(dispatched.sentNotices).toHaveLength(0);
  });

  it('suppresses a queued notice at send time if the guardian link was revoked', () => {
    let data = createLakeviewSeedData(DEFAULT_DEMO_DATE);
    const sub = submitRegister(data, anitaActor, {
      sectionId: LAKEVIEW_IDS.secMadhapur7A,
      date: DEFAULT_DEMO_DATE,
      statusesByStudentId: makeMadhapur7AStatuses({ [LAKEVIEW_IDS.studentDiya]: 'absent' }),
      idempotencyKey: 'submit-revoke-test-001',
      now: '2027-07-12T03:45:00.000Z',
      offline: false,
    });
    data = sub.dataset;

    // Revoke S. Rao's link before dispatch.
    data = {
      ...data,
      guardianLinks: data.guardianLinks.map((l) =>
        l.studentId === LAKEVIEW_IDS.studentDiya ? { ...l, active: false } : l,
      ),
    };

    const dispatched = dispatchDueNotices(data, '2027-07-12T03:55:00.000Z');
    expect(dispatched.sentNotices).toHaveLength(0);
    expect(dispatched.suppressedNotices).toHaveLength(1);
    expect(dispatched.suppressedNotices[0]?.deliveryStatus).toBe('suppressed');
  });

  it('creates no absence notice for approved leave, drafts, or incomplete registers (while Office sees incomplete)', () => {
    let data = createLakeviewSeedData(DEFAULT_DEMO_DATE);

    // 1. Draft does not count in dashboards or create notices.
    const draft = saveRegisterDraft(data, anitaActor, {
      sectionId: LAKEVIEW_IDS.secMadhapur7A,
      date: DEFAULT_DEMO_DATE,
      statusesByStudentId: makeMadhapur7AStatuses({ [LAKEVIEW_IDS.studentDiya]: 'absent' }),
      now: '2027-07-12T03:40:00.000Z',
    });
    data = draft.dataset;
    expect(
      computeSectionAttendanceSummary(data, LAKEVIEW_IDS.secMadhapur7A, DEFAULT_DEMO_DATE)
        .registerStatus,
    ).toBe('not_submitted');
    expect(data.notices.filter((n) => n.studentId === LAKEVIEW_IDS.studentDiya)).toHaveLength(0);

    // 2. Partial submission saves as incomplete, shows marked & unmarked counts, creates Office incomplete follow-up,
    //    and queues NO guardian absence notices.
    const partial = submitRegister(data, anitaActor, {
      sectionId: LAKEVIEW_IDS.secMadhapur7A,
      date: DEFAULT_DEMO_DATE,
      statusesByStudentId: makeMadhapur7AStatuses({
        [LAKEVIEW_IDS.studentDiya]: 'absent',
        student_vikram: 'unmarked',
      }),
      idempotencyKey: 'submit-partial-001',
      now: '2027-07-12T03:45:00.000Z',
      offline: false,
    });
    data = partial.dataset;
    expect(partial.register.status).toBe('incomplete');
    expect(partial.createdNotices).toHaveLength(0);

    const partialSummary = computeSectionAttendanceSummary(
      data,
      LAKEVIEW_IDS.secMadhapur7A,
      DEFAULT_DEMO_DATE,
    );
    expect(partialSummary.registerStatus).toBe('incomplete');
    expect(partialSummary.counts.present).toBe(4);
    expect(partialSummary.counts.absent).toBe(1);
    expect(partialSummary.counts.unmarked).toBe(1);

    const incompleteFollowUp = data.followUps.find(
      (f) => f.registerId === partial.register.id && f.reason === 'incomplete_register',
    );
    expect(incompleteFollowUp).toBeDefined();

    // 3. Approved leave creates zero absence notices and is excluded from rate denominator.
    const leaveData = createLakeviewSeedData(DEFAULT_DEMO_DATE);
    const leaveSub = submitRegister(leaveData, anitaActor, {
      sectionId: LAKEVIEW_IDS.secMadhapur7A,
      date: DEFAULT_DEMO_DATE,
      statusesByStudentId: makeMadhapur7AStatuses({
        [LAKEVIEW_IDS.studentDiya]: 'approved_leave',
      }),
      idempotencyKey: 'submit-leave-001',
      now: '2027-07-12T03:45:00.000Z',
      offline: false,
    });
    expect(leaveSub.createdNotices).toHaveLength(0);
    const leaveSummary = computeSectionAttendanceSummary(
      leaveSub.dataset,
      LAKEVIEW_IDS.secMadhapur7A,
      DEFAULT_DEMO_DATE,
    );
    expect(leaveSummary.counts.approvedLeave).toBe(1);
    expect(leaveSummary.counts.markedForRate).toBe(5);
    expect(leaveSummary.counts.ratePercent).toBe(100);
  });

  it('excludes offline pending_sync registers from dashboards and notices until synced', () => {
    let data = createLakeviewSeedData(DEFAULT_DEMO_DATE);
    const offlineSub = submitRegister(data, anitaActor, {
      sectionId: LAKEVIEW_IDS.secMadhapur7A,
      date: DEFAULT_DEMO_DATE,
      statusesByStudentId: makeMadhapur7AStatuses({ [LAKEVIEW_IDS.studentDiya]: 'absent' }),
      idempotencyKey: 'submit-offline-001',
      now: '2027-07-12T03:45:00.000Z',
      offline: true,
    });
    data = offlineSub.dataset;
    expect(offlineSub.register.syncStatus).toBe('pending_sync');
    expect(offlineSub.createdNotices).toHaveLength(0);

    // Dashboard still shows baseline 15 attending, 6 unmarked.
    const duringOffline = computeOrganisationAttendanceSummary(
      data,
      LAKEVIEW_IDS.org,
      DEFAULT_DEMO_DATE,
    );
    expect(duringOffline.counts.attending).toBe(15);
    expect(duringOffline.counts.unmarked).toBe(6);

    // Syncing brings it online and queues Diya's notice once.
    const synced = syncPendingRegisters(data, anitaActor, '2027-07-12T03:46:00.000Z');
    data = synced.dataset;
    expect(synced.syncedRegisterIds).toEqual([offlineSub.register.id]);
    expect(synced.createdNotices).toHaveLength(1);

    const afterSync = computeOrganisationAttendanceSummary(
      data,
      LAKEVIEW_IDS.org,
      DEFAULT_DEMO_DATE,
    );
    expect(afterSync.counts.attending).toBe(20);
    expect(afterSync.counts.absent).toBe(2);
    expect(afterSync.counts.unmarked).toBe(0);
  });

  it('is idempotent when submitting the same register twice', () => {
    let data = createLakeviewSeedData(DEFAULT_DEMO_DATE);
    const first = submitRegister(data, anitaActor, {
      sectionId: LAKEVIEW_IDS.secMadhapur7A,
      date: DEFAULT_DEMO_DATE,
      statusesByStudentId: makeMadhapur7AStatuses({ [LAKEVIEW_IDS.studentDiya]: 'absent' }),
      idempotencyKey: 'submit-idempotent-001',
      now: '2027-07-12T03:45:00.000Z',
      offline: false,
    });
    data = first.dataset;

    // Exact same key retry
    const secondSameKey = submitRegister(data, anitaActor, {
      sectionId: LAKEVIEW_IDS.secMadhapur7A,
      date: DEFAULT_DEMO_DATE,
      statusesByStudentId: makeMadhapur7AStatuses({ [LAKEVIEW_IDS.studentDiya]: 'absent' }),
      idempotencyKey: 'submit-idempotent-001',
      now: '2027-07-12T03:45:01.000Z',
      offline: false,
    });
    expect(secondSameKey.wasDuplicate).toBe(true);

    // Different key with identical submitted payload
    const secondNewKey = submitRegister(data, anitaActor, {
      sectionId: LAKEVIEW_IDS.secMadhapur7A,
      date: DEFAULT_DEMO_DATE,
      statusesByStudentId: makeMadhapur7AStatuses({ [LAKEVIEW_IDS.studentDiya]: 'absent' }),
      idempotencyKey: 'submit-idempotent-002',
      now: '2027-07-12T03:45:02.000Z',
      offline: false,
    });
    expect(secondNewKey.wasDuplicate).toBe(true);

    const regsFor7A = secondNewKey.dataset.registers.filter(
      (r) => r.sectionId === LAKEVIEW_IDS.secMadhapur7A && r.date === DEFAULT_DEMO_DATE,
    );
    const noticesForDiya = secondNewKey.dataset.notices.filter(
      (n) => n.studentId === LAKEVIEW_IDS.studentDiya,
    );
    expect(regsFor7A).toHaveLength(1);
    expect(noticesForDiya).toHaveLength(1);
  });

  it('computes group rates from raw counts (never average of branch percentages) and shows a dash for zero marked', () => {
    const emptyCounts = buildAttendanceCounts({
      enrolled: 6,
      present: 0,
      late: 0,
      absent: 0,
      approvedLeave: 0,
      unmarked: 6,
    });
    expect(emptyCounts.ratePercent).toBeNull();
    expect(formatAttendanceRate(emptyCounts.ratePercent)).toBe('—');

    // Branch A: 1/2 = 50%, Branch B: 98/100 = 98%.
    // Average of percentages would be 74%, but raw total is 99/102 = 97.06%.
    const branchA = buildAttendanceCounts({
      enrolled: 2,
      present: 1,
      late: 0,
      absent: 1,
      approvedLeave: 0,
      unmarked: 0,
    });
    const branchB = buildAttendanceCounts({
      enrolled: 100,
      present: 98,
      late: 0,
      absent: 2,
      approvedLeave: 0,
      unmarked: 0,
    });
    const group = sumAttendanceCounts([branchA, branchB]);
    expect(group.ratePercent).toBe(97.06);
  });

  it('formats Indian numbers, INR, and local school dates cleanly', () => {
    expect(formatIndianNumber(10008000)).toBe('1,00,08,000');
    expect(formatINR(1500)).toBe('₹1,500');
    expect(formatSchoolDate('2027-07-12', 'en')).toBe('Mon, 12 Jul 2027');
    expect(formatSchoolDate('2027-07-12', 'te')).toContain('12');
    expect(formatSchoolDate('2027-07-12', 'te')).toContain('2027');
  });
});
