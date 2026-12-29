import { describe, expect, it } from 'vitest';
import {
  DEFAULT_DEMO_DATE,
  EXTRA_STAFF_IDS,
  IncompleteMarkSheetError,
  LAKEVIEW_IDS,
  addDaysToSchoolDate,
  assignSubstituteToPeriod,
  buildPackMyBagChecklist,
  computeFeeBalance,
  createLakeviewModulesSeed,
  createLakeviewSeedData,
  createStaffLeaveRequest,
  formatIstTime,
  formatShortSchoolDate,
  publishExamMarksForSection,
  publishLessonPost,
  recordFeePayment,
  recordStaffPunch,
  reviewStaffLeaveRequest,
  toggleStudentHomeworkDone,
  updatePayslipStatus,
  upsertExamMark,
} from '../index';

describe('Full SchoolChapter modules (BRIEF.md §16 A & B)', () => {
  it('propagates one published lesson to Diary, Homework, Pack My Bag, and student self-report', () => {
    let mod = createLakeviewModulesSeed(DEFAULT_DEMO_DATE);
    const posted = publishLessonPost(mod, {
      organisationId: LAKEVIEW_IDS.org,
      branchId: LAKEVIEW_IDS.branchMadhapur,
      sectionId: LAKEVIEW_IDS.secMadhapur7A,
      date: DEFAULT_DEMO_DATE,
      subject: 'Mathematics',
      chapter: 'Chapter 2 · Fractions',
      topic: 'Fractions · Unlike denominators',
      classwork: 'Solved examples on LCD.',
      homeworkTitle: 'Page 42, questions 1–5',
      homeworkDueDate: '2027-07-13',
      materialsForTomorrow: ['Mathematics textbook', 'Science record'],
      authorPersonId: LAKEVIEW_IDS.personAnita,
      now: '2027-07-12T05:00:00.000Z',
    });
    mod = posted.modules;

    const bag = buildPackMyBagChecklist(mod.lessons, LAKEVIEW_IDS.secMadhapur7A);
    // Deduplicates "Science record" already present from Science lesson!
    expect(bag).toEqual(['Mathematics textbook', 'Science record', 'Pencil & ruler']);

    const done = toggleStudentHomeworkDone(mod, {
      organisationId: LAKEVIEW_IDS.org,
      lessonPostId: posted.lesson.id,
      studentId: LAKEVIEW_IDS.studentDiya,
      done: true,
      now: '2027-07-12T10:00:00.000Z',
    });
    expect(done.completion.status).toBe('self_reported_done');
  });

  it('records Diya ₹1,500 fee payment, issues receipt, and drops group balance from ₹6,000 to ₹4,500', () => {
    const mod = createLakeviewModulesSeed(DEFAULT_DEMO_DATE);
    const totalBefore = mod.feeLedger.reduce((sum, item) => sum + computeFeeBalance(item), 0);
    expect(totalBefore).toBe(6000);

    const paid = recordFeePayment(mod, {
      feeLedgerItemId: 'fee_diya_t1',
      amount: 1500,
      mode: 'upi',
      reference: 'UPI-1500-DEMO',
      recordedByPersonId: LAKEVIEW_IDS.personRDas,
      now: '2027-07-12T06:00:00.000Z',
    });
    expect(paid.receipt.amount).toBe(1500);
    const totalAfter = paid.modules.feeLedger.reduce(
      (sum, item) => sum + computeFeeBalance(item),
      0,
    );
    expect(totalAfter).toBe(4500);
  });

  it('blocks publishing half-entered marks with missing student names and publishes once every student has a mark or absent', () => {
    let mod = createLakeviewModulesSeed(DEFAULT_DEMO_DATE);
    const ds = createLakeviewSeedData(DEFAULT_DEMO_DATE);
    const enrolled7A = ds.enrolments
      .filter((e) => e.sectionId === LAKEVIEW_IDS.secMadhapur7A && e.status === 'active')
      .map((e) => ({
        studentId: e.studentId,
        fullName: ds.students.find((s) => s.id === e.studentId)!.fullName,
        rollNumber: e.rollNumber,
      }));

    // Seed has only 2 of 6 marks submitted (Diya + Aarav) -> MUST block and list the 4 missing students!
    expect(() =>
      publishExamMarksForSection(mod, {
        sectionId: LAKEVIEW_IDS.secMadhapur7A,
        examName: 'Unit Test 1',
        subject: 'Mathematics',
        enrolledStudents: enrolled7A,
        now: '2027-07-12T07:00:00.000Z',
      }),
    ).toThrow(IncompleteMarkSheetError);

    try {
      publishExamMarksForSection(mod, {
        sectionId: LAKEVIEW_IDS.secMadhapur7A,
        examName: 'Unit Test 1',
        subject: 'Mathematics',
        enrolledStudents: enrolled7A,
        now: '2027-07-12T07:00:00.000Z',
      });
    } catch (err) {
      expect(err).toBeInstanceOf(IncompleteMarkSheetError);
      const missing = (err as IncompleteMarkSheetError).missingStudents.map((s) => s.studentId);
      expect(missing).toHaveLength(4);
      expect(missing).toContain('student_kavya');
      expect(missing).toContain('student_pranav');
      expect(missing).toContain('student_sana');
      expect(missing).toContain('student_vikram');
    }

    // Enter 0 (valid score!) for Kavya, scored for Pranav & Sana, and absent for Vikram
    const zeroMark = upsertExamMark(mod, {
      organisationId: LAKEVIEW_IDS.org,
      branchId: LAKEVIEW_IDS.branchMadhapur,
      sectionId: LAKEVIEW_IDS.secMadhapur7A,
      examName: 'Unit Test 1',
      subject: 'Mathematics',
      studentId: 'student_kavya',
      maxMarks: 20,
      marksObtained: 0,
      outcome: 'scored',
      submitForApproval: true,
      actorPersonId: LAKEVIEW_IDS.personAnita,
      now: '2027-07-12T06:00:00.000Z',
    });
    mod = zeroMark.modules;
    expect(zeroMark.entry.marksObtained).toBe(0);
    expect(zeroMark.entry.status).toBe('submitted');

    mod = upsertExamMark(mod, {
      organisationId: LAKEVIEW_IDS.org,
      branchId: LAKEVIEW_IDS.branchMadhapur,
      sectionId: LAKEVIEW_IDS.secMadhapur7A,
      examName: 'Unit Test 1',
      subject: 'Mathematics',
      studentId: 'student_pranav',
      maxMarks: 20,
      marksObtained: 15,
      outcome: 'scored',
      submitForApproval: true,
      actorPersonId: LAKEVIEW_IDS.personAnita,
      now: '2027-07-12T06:01:00.000Z',
    }).modules;

    mod = upsertExamMark(mod, {
      organisationId: LAKEVIEW_IDS.org,
      branchId: LAKEVIEW_IDS.branchMadhapur,
      sectionId: LAKEVIEW_IDS.secMadhapur7A,
      examName: 'Unit Test 1',
      subject: 'Mathematics',
      studentId: 'student_sana',
      maxMarks: 20,
      marksObtained: 19,
      outcome: 'scored',
      submitForApproval: true,
      actorPersonId: LAKEVIEW_IDS.personAnita,
      now: '2027-07-12T06:02:00.000Z',
    }).modules;

    mod = upsertExamMark(mod, {
      organisationId: LAKEVIEW_IDS.org,
      branchId: LAKEVIEW_IDS.branchMadhapur,
      sectionId: LAKEVIEW_IDS.secMadhapur7A,
      examName: 'Unit Test 1',
      subject: 'Mathematics',
      studentId: 'student_vikram',
      maxMarks: 20,
      outcome: 'absent',
      submitForApproval: true,
      actorPersonId: LAKEVIEW_IDS.personAnita,
      now: '2027-07-12T06:03:00.000Z',
    }).modules;

    // Now all 6 students have a mark or absent -> publishing succeeds!
    const released = publishExamMarksForSection(mod, {
      sectionId: LAKEVIEW_IDS.secMadhapur7A,
      examName: 'Unit Test 1',
      subject: 'Mathematics',
      enrolledStudents: enrolled7A,
      now: '2027-07-12T07:00:00.000Z',
    });
    expect(released.publishedCount).toBe(6);
    expect(
      released.modules.examMarks.find((m) => m.id === 'mark_diya_math')?.status,
    ).toBe('published');
  });

  it('formats short dates, IST timestamps, and date offsets deterministically', () => {
    expect(formatShortSchoolDate('2027-07-15', 'en')).toBe('15 Jul');
    expect(formatShortSchoolDate('2027-07-15', 'te')).toBe('15 జూలై');
    expect(formatIstTime('2027-07-12T03:45:00.000Z')).toBe('09:15');
    expect(formatIstTime('2027-07-12T10:35:00.000Z')).toBe('16:05');
    expect(addDaysToSchoolDate('2027-07-12', 1)).toBe('2027-07-13');
  });

  it('handles Anita check-out, paid leave approval (6->5), Naveen substitute cover, and June payroll settlement', () => {
    let mod = createLakeviewModulesSeed(DEFAULT_DEMO_DATE);

    // Check-out at 16:05 still counts as present
    const punched = recordStaffPunch(mod, {
      organisationId: LAKEVIEW_IDS.org,
      branchId: LAKEVIEW_IDS.branchMadhapur,
      personId: LAKEVIEW_IDS.personAnita,
      date: DEFAULT_DEMO_DATE,
      action: 'check_out',
      timeLabel: '16:05',
    });
    mod = punched.modules;
    expect(punched.record.status).toBe('present');
    expect(punched.record.checkOutAt).toBe('16:05');

    // Leave request + approval reduces balance 6 -> 5 and flags 7A Math as needing cover
    const req = createStaffLeaveRequest(mod, {
      organisationId: LAKEVIEW_IDS.org,
      branchId: LAKEVIEW_IDS.branchMadhapur,
      personId: LAKEVIEW_IDS.personAnita,
      leaveType: 'paid',
      date: '2027-07-13',
      reason: 'Family function',
      now: '2027-07-12T06:00:00.000Z',
    });
    mod = req.modules;

    const approved = reviewStaffLeaveRequest(mod, {
      leaveId: req.leave.id,
      approve: true,
      reviewerPersonId: LAKEVIEW_IDS.personPrincipalMadhapur,
    });
    mod = approved.modules;
    expect(
      mod.staffLeaveBalances.find((b) => b.personId === LAKEVIEW_IDS.personAnita)
        ?.paidDaysRemaining,
    ).toBe(5);
    expect(mod.timetable.find((p) => p.id === 'tt_m7a_p1')?.needsCover).toBe(true);

    // Assign Naveen to 7A Math (free at 08:45!)
    const covered = assignSubstituteToPeriod(mod, {
      periodId: 'tt_m7a_p1',
      substitutePersonId: EXTRA_STAFF_IDS.personNaveen,
    });
    mod = covered.modules;
    expect(covered.period.substitutePersonId).toBe(EXTRA_STAFF_IDS.personNaveen);
    expect(covered.period.needsCover).toBe(false);

    // June payslip remains ₹29,500 net and unpaid until settled
    const anitaSlip = mod.payslips.find((p) => p.personId === LAKEVIEW_IDS.personAnita)!;
    expect(anitaSlip.netPay).toBe(29500);
    expect(anitaSlip.paymentStatus).toBe('unpaid');

    const settled = updatePayslipStatus(mod, {
      payslipId: anitaSlip.id,
      action: 'mark_paid',
      paymentReference: 'NEFT-JUN-29500',
      now: '2027-07-12T08:00:00.000Z',
    });
    expect(settled.payslip.paymentStatus).toBe('paid');
  });
});
