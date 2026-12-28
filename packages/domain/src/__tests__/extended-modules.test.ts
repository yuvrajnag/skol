import { describe, expect, it } from 'vitest';
import {
  DEFAULT_DEMO_DATE,
  LAKEVIEW_IDS,
  advancePayrollClose,
  createExtendedModulesSeed,
  createLakeviewSeedData,
  getNextWorkingSchoolDate,
  previewStudentCsvImport,
  simulateWhatsAppFeeReminders,
  updateSyllabusChapter,
} from '../index';

describe('Extended SchoolChapter modules (Calendar, Syllabus, Import, Payroll separation, WhatsApp)', () => {
  it('previews CSV student imports preserving leading zeros, catching repeat rows, and stripping formulas', () => {
    const ds = createLakeviewSeedData(DEFAULT_DEMO_DATE);
    const csv = [
      'Admission ID,Name,Grade,Section,Roll,Guardian,Language',
      '00071,Diya Rao,7,A,02,S. Rao,Telugu',
      '00099,=HYPERLINK("bad"),7,A,07,M. Kumar,English',
      '00100,Meghana Reddy,7,A,08,,Telugu',
      ',Missing ID,7,A,09,Parent,English',
    ].join('\n');

    const preview = previewStudentCsvImport(ds, csv);
    expect(preview.counts.unchanged).toBe(1); // 00071 repeat upload -> unchanged, no duplicate!
    expect(preview.counts.new).toBe(1);
    expect(preview.counts.needs_review).toBe(1); // missing guardian
    expect(preview.counts.rejected).toBe(1); // missing admission ID
    expect(preview.rows[0]?.admissionId).toBe('00071');
    expect(preview.rows[1]?.fullName.startsWith('=')).toBe(false);
  });

  it('enforces independent payroll approver (preparer cannot approve own salary run)', () => {
    const ext = createExtendedModulesSeed(DEFAULT_DEMO_DATE);
    // R. Das prepared the June 2027 run -> cannot approve it
    expect(() =>
      advancePayrollClose(ext, {
        nextStage: 'approved',
        actorPersonId: LAKEVIEW_IDS.personRDas,
        now: '2027-07-12T06:00:00.000Z',
      }),
    ).toThrow(/cannot approve/i);

    // Owner K. Lakshmi CAN approve it
    const approved = advancePayrollClose(ext, {
      nextStage: 'approved',
      actorPersonId: LAKEVIEW_IDS.personOwner,
      now: '2027-07-12T06:00:00.000Z',
    });
    expect(approved.payrollClose.stage).toBe('approved');
    expect(approved.payrollClose.approvedByPersonId).toBe(LAKEVIEW_IDS.personOwner);
  });

  it('skips holidays and non-working Saturdays when computing next working school day', () => {
    const ext = createExtendedModulesSeed(DEFAULT_DEMO_DATE);
    // 2027-07-17 is Sat (non-working), 2027-07-18 is Sun, 2027-07-19 is Bonalu Holiday -> next working day is Tue 2027-07-20!
    expect(getNextWorkingSchoolDate('2027-07-16', ext.calendarEvents)).toBe('2027-07-20');
    // 2027-07-24 is a working_saturday -> Fri 2027-07-23 advances to Sat 2027-07-24!
    expect(getNextWorkingSchoolDate('2027-07-23', ext.calendarEvents)).toBe('2027-07-24');
  });

  it('tracks WhatsApp credit deductions and suppresses opted-out or out-of-credit guardians', () => {
    const ext = createExtendedModulesSeed(DEFAULT_DEMO_DATE);
    const lowWallet = {
      ...ext,
      whatsappWallet: { ...ext.whatsappWallet, creditBalanceInr: 0.15 },
    };
    const res = simulateWhatsAppFeeReminders(lowWallet, {
      organisationId: LAKEVIEW_IDS.org,
      recipients: [
        { studentName: 'Diya Rao', guardianName: 'S. Rao', optedIn: true },
        { studentName: 'Aarav Reddy', guardianName: 'K. Reddy', optedIn: false },
        { studentName: 'Nitya Sree', guardianName: 'P. Sree', optedIn: true },
      ],
      now: '2027-07-12T06:00:00.000Z',
    });
    expect(res.delivered).toBe(1);
    expect(res.suppressed).toBe(2); // 1 opted out + 1 out of credit!
    expect(res.totalCostInr).toBe(0.115);
  });

  it('keeps exam portion selection explicit when marking syllabus chapters covered', () => {
    const ext = createExtendedModulesSeed(DEFAULT_DEMO_DATE);
    const updated = updateSyllabusChapter(ext, {
      chapterId: 'syl_m7_ch3',
      status: 'covered',
      now: '2027-07-12T06:00:00.000Z',
    });
    const ch3 = updated.syllabusChapters.find((c) => c.id === 'syl_m7_ch3')!;
    expect(ch3.status).toBe('covered');
    expect(ch3.includedInNextExam).toBe(false); // Never auto-added to exam!
  });
});
