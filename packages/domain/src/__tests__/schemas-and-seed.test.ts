import { describe, expect, it } from 'vitest';
import {
  DEFAULT_DEMO_DATE,
  LAKEVIEW_IDS,
  StudentSchema,
  createFortyStudentTestSection,
  createLakeviewSeedData,
  isSingleBranchOrganisation,
} from '../index.js';

describe('domain schemas and Lakeview seed data', () => {
  it('seeds Lakeview School with 2 branches, 4 sections, and 22 students', () => {
    const data = createLakeviewSeedData(DEFAULT_DEMO_DATE);

    expect(data.organisations).toHaveLength(1);
    expect(data.organisations[0]?.name).toBe('Lakeview School');
    expect(data.organisations[0]?.timezone).toBe('Asia/Kolkata');
    expect(data.organisations[0]?.currency).toBe('INR');

    expect(data.branches).toHaveLength(2);
    expect(isSingleBranchOrganisation(data.branches)).toBe(false);
    expect(isSingleBranchOrganisation([data.branches[0]!])).toBe(true);

    expect(data.sections).toHaveLength(4);
    expect(data.students).toHaveLength(22);
    expect(data.enrolments).toHaveLength(22);
  });

  it('preserves leading zeros on admission IDs and sets Diya Rao, Jai Das, Anita, and R. Das accurately', () => {
    const data = createLakeviewSeedData();

    const diya = data.students.find((s) => s.id === LAKEVIEW_IDS.studentDiya);
    const diyaEnrolment = data.enrolments.find((e) => e.studentId === LAKEVIEW_IDS.studentDiya);
    const sRao = data.people.find((p) => p.id === LAKEVIEW_IDS.personSRao);
    expect(diya?.admissionId).toBe('00071');
    expect(diyaEnrolment?.sectionId).toBe(LAKEVIEW_IDS.secMadhapur7A);
    expect(diyaEnrolment?.rollNumber).toBe('02');
    expect(sRao?.preferredLanguage).toBe('te');

    const jai = data.students.find((s) => s.id === LAKEVIEW_IDS.studentJai);
    const jaiEnrolment = data.enrolments.find((e) => e.studentId === LAKEVIEW_IDS.studentJai);
    expect(jai?.admissionId).toBe('00072');
    expect(jaiEnrolment?.sectionId).toBe(LAKEVIEW_IDS.secMadhapur7B);
    expect(jaiEnrolment?.rollNumber).toBe('09');

    // R. Das holds both Madhapur Office and Family Guardian roles.
    const rDasGrants = data.roleGrants.filter((g) => g.personId === LAKEVIEW_IDS.personRDas);
    expect(rDasGrants.map((g) => g.role).sort()).toEqual(['guardian', 'office']);
    expect(
      data.guardianLinks.some(
        (l) =>
          l.studentId === LAKEVIEW_IDS.studentJai &&
          l.guardianPersonId === LAKEVIEW_IDS.personRDas &&
          l.verified &&
          l.active,
      ),
    ).toBe(true);

    // Anita teaches Madhapur 7A, which starts with no submitted register.
    const anitaAssignment = data.teachingAssignments.find(
      (ta) => ta.personId === LAKEVIEW_IDS.personAnita,
    );
    expect(anitaAssignment?.sectionId).toBe(LAKEVIEW_IDS.secMadhapur7A);
    expect(
      data.registers.find((r) => r.sectionId === LAKEVIEW_IDS.secMadhapur7A),
    ).toBeUndefined();
  });

  it('keeps Class 7A in Madhapur distinct from Class 7A in Kondapur', () => {
    const data = createLakeviewSeedData();
    const sevenAs = data.sections.filter((s) => s.name === '7A');
    expect(sevenAs).toHaveLength(2);
    expect(sevenAs[0]?.branchId).not.toBe(sevenAs[1]?.branchId);
    expect(sevenAs[0]?.id).not.toBe(sevenAs[1]?.id);
  });

  it('rejects forbidden sensitive fields on StudentSchema', () => {
    const withForbiddenField = {
      id: 'student_x',
      organisationId: LAKEVIEW_IDS.org,
      admissionId: '00999',
      fullName: 'Test Student',
      active: true,
      aadhaar: '1234-5678-9012',
    };
    const result = StudentSchema.safeParse(withForbiddenField);
    expect(result.success).toBe(false);
  });

  it('creates an isolated 40-student test section without changing default Lakeview seed', () => {
    const defaultData = createLakeviewSeedData();
    const speedData = createFortyStudentTestSection();

    expect(defaultData.students).toHaveLength(22);
    const speedStudents = speedData.enrolments.filter((e) => e.sectionId === 'sec_speed_test_8a');
    expect(speedStudents).toHaveLength(40);
  });
});
