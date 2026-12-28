import { describe, expect, it } from 'vitest';
import {
  AccessDeniedError,
  ActorContext,
  DEFAULT_DEMO_DATE,
  LAKEVIEW_IDS,
  assertCanEditRegister,
  assertCanViewSection,
  assertCanViewStudent,
  canAcknowledgeNotice,
  canEditRegister,
  canManageFollowUp,
  canViewBranch,
  canViewGuardianNotices,
  canViewOrganisationOverview,
  canViewSection,
  canViewStudent,
  createLakeviewSeedData,
  getOwnStudentIdForStudentActor,
} from '../index';

const anitaTeacher: ActorContext = {
  organisationId: LAKEVIEW_IDS.org,
  personId: LAKEVIEW_IDS.personAnita,
  activeContext: 'staff',
  activeRole: 'teacher',
  activeBranchId: LAKEVIEW_IDS.branchMadhapur,
};

const rDasOffice: ActorContext = {
  organisationId: LAKEVIEW_IDS.org,
  personId: LAKEVIEW_IDS.personRDas,
  activeContext: 'staff',
  activeRole: 'office',
  activeBranchId: LAKEVIEW_IDS.branchMadhapur,
};

const rDasGuardian: ActorContext = {
  organisationId: LAKEVIEW_IDS.org,
  personId: LAKEVIEW_IDS.personRDas,
  activeContext: 'family',
  activeRole: 'guardian',
};

const venkatPrincipal: ActorContext = {
  organisationId: LAKEVIEW_IDS.org,
  personId: LAKEVIEW_IDS.personPrincipalMadhapur,
  activeContext: 'staff',
  activeRole: 'principal',
  activeBranchId: LAKEVIEW_IDS.branchMadhapur,
};

const lakshmiOwner: ActorContext = {
  organisationId: LAKEVIEW_IDS.org,
  personId: LAKEVIEW_IDS.personOwner,
  activeContext: 'staff',
  activeRole: 'owner',
};

const sRaoGuardian: ActorContext = {
  organisationId: LAKEVIEW_IDS.org,
  personId: LAKEVIEW_IDS.personSRao,
  activeContext: 'family',
  activeRole: 'guardian',
};

describe('domain permission boundaries', () => {
  it('restricts a teacher strictly to their own assigned section', () => {
    const data = createLakeviewSeedData();

    expect(canViewSection(data, anitaTeacher, LAKEVIEW_IDS.secMadhapur7A)).toBe(true);
    expect(canEditRegister(data, anitaTeacher, LAKEVIEW_IDS.secMadhapur7A)).toBe(true);
    expect(canViewStudent(data, anitaTeacher, LAKEVIEW_IDS.studentDiya)).toBe(true);

    // Cannot open Madhapur 7B or Kondapur 7A (same name, different branch)
    expect(canViewSection(data, anitaTeacher, LAKEVIEW_IDS.secMadhapur7B)).toBe(false);
    expect(canEditRegister(data, anitaTeacher, LAKEVIEW_IDS.secMadhapur7B)).toBe(false);
    expect(canViewSection(data, anitaTeacher, LAKEVIEW_IDS.secKondapur7A)).toBe(false);
    expect(canViewStudent(data, anitaTeacher, LAKEVIEW_IDS.studentJai)).toBe(false);
    expect(() => assertCanViewSection(data, anitaTeacher, LAKEVIEW_IDS.secKondapur7A)).toThrow(
      AccessDeniedError,
    );
  });

  it('restricts a guardian strictly to their linked children', () => {
    const data = createLakeviewSeedData();

    expect(canViewStudent(data, sRaoGuardian, LAKEVIEW_IDS.studentDiya)).toBe(true);
    expect(canViewStudent(data, sRaoGuardian, LAKEVIEW_IDS.studentJai)).toBe(false);
    expect(canViewSection(data, sRaoGuardian, LAKEVIEW_IDS.secMadhapur7A)).toBe(false);
    expect(canViewOrganisationOverview(data, sRaoGuardian)).toBe(false);
    expect(() => assertCanViewStudent(data, sRaoGuardian, LAKEVIEW_IDS.studentJai)).toThrow(
      AccessDeniedError,
    );
  });

  it('isolates dual-role person R. Das between Staff (Office) and Family (Guardian) contexts', () => {
    const data = createLakeviewSeedData();

    // Staff context: Office at Madhapur
    expect(canManageFollowUp(data, rDasOffice, LAKEVIEW_IDS.branchMadhapur)).toBe(true);
    expect(canManageFollowUp(data, rDasOffice, LAKEVIEW_IDS.branchKondapur)).toBe(false);
    expect(canViewSection(data, rDasOffice, LAKEVIEW_IDS.secMadhapur7A)).toBe(true);
    expect(canEditRegister(data, rDasOffice, LAKEVIEW_IDS.secMadhapur7A)).toBe(false);

    // Family context: Guardian of Jai Das ONLY — zero staff/office access!
    expect(canViewStudent(data, rDasGuardian, LAKEVIEW_IDS.studentJai)).toBe(true);
    expect(canViewStudent(data, rDasGuardian, LAKEVIEW_IDS.studentDiya)).toBe(false);
    expect(canViewSection(data, rDasGuardian, LAKEVIEW_IDS.secMadhapur7B)).toBe(false);
    expect(canManageFollowUp(data, rDasGuardian, LAKEVIEW_IDS.branchMadhapur)).toBe(false);
  });

  it('keeps Principal branch-scoped and Owner org-wide, both read-only', () => {
    const data = createLakeviewSeedData();

    // Principal: Madhapur only, read-only
    expect(canViewOrganisationOverview(data, venkatPrincipal)).toBe(false);
    expect(canViewBranch(data, venkatPrincipal, LAKEVIEW_IDS.branchMadhapur)).toBe(true);
    expect(canViewBranch(data, venkatPrincipal, LAKEVIEW_IDS.branchKondapur)).toBe(false);
    expect(canEditRegister(data, venkatPrincipal, LAKEVIEW_IDS.secMadhapur7A)).toBe(false);
    expect(() => assertCanEditRegister(data, venkatPrincipal, LAKEVIEW_IDS.secMadhapur7A)).toThrow(
      AccessDeniedError,
    );

    // Owner: all branches, read-only
    expect(canViewOrganisationOverview(data, lakshmiOwner)).toBe(true);
    expect(canViewBranch(data, lakshmiOwner, LAKEVIEW_IDS.branchMadhapur)).toBe(true);
    expect(canViewBranch(data, lakshmiOwner, LAKEVIEW_IDS.branchKondapur)).toBe(true);
    expect(canEditRegister(data, lakshmiOwner, LAKEVIEW_IDS.secMadhapur7A)).toBe(false);
  });

  it('prevents cross-organisation access even when two schools share admission ID 00071', () => {
    const data = createLakeviewSeedData(DEFAULT_DEMO_DATE);
    // Add a second school with its own student using admissionId "00071".
    data.students.push({
      id: 'student_other_school_00071',
      organisationId: 'org_other_school',
      admissionId: '00071',
      fullName: 'Other School Student',
      active: true,
    });

    expect(canViewStudent(data, lakshmiOwner, 'student_other_school_00071')).toBe(false);
    expect(canViewStudent(data, sRaoGuardian, 'student_other_school_00071')).toBe(false);
  });

  it('allows only the addressed verified guardian in family context to acknowledge a sent notice', () => {
    const data = createLakeviewSeedData();
    const nityaNotice = data.notices[0]!;
    const pSreeActor: ActorContext = {
      organisationId: LAKEVIEW_IDS.org,
      personId: LAKEVIEW_IDS.personGuardianNitya,
      activeContext: 'family',
      activeRole: 'guardian',
    };

    expect(canAcknowledgeNotice(data, pSreeActor, nityaNotice)).toBe(true);
    expect(canAcknowledgeNotice(data, sRaoGuardian, nityaNotice)).toBe(false);
    expect(canAcknowledgeNotice(data, rDasOffice, nityaNotice)).toBe(false);
  });

  it('restricts the student role to own record only (read-only) with no access to guardian notices', () => {
    const data = createLakeviewSeedData();
    const jaiStudentActor: ActorContext = {
      organisationId: LAKEVIEW_IDS.org,
      personId: LAKEVIEW_IDS.personStudentJai,
      activeContext: 'family',
      activeRole: 'student',
    };
    const nityaNotice = data.notices[0]!;

    expect(getOwnStudentIdForStudentActor(data, jaiStudentActor)).toBe(LAKEVIEW_IDS.studentJai);
    expect(canViewStudent(data, jaiStudentActor, LAKEVIEW_IDS.studentJai)).toBe(true);
    expect(canViewStudent(data, jaiStudentActor, LAKEVIEW_IDS.studentDiya)).toBe(false);
    expect(canViewSection(data, jaiStudentActor, LAKEVIEW_IDS.secMadhapur7B)).toBe(false);
    expect(canEditRegister(data, jaiStudentActor, LAKEVIEW_IDS.secMadhapur7B)).toBe(false);
    expect(canManageFollowUp(data, jaiStudentActor, LAKEVIEW_IDS.branchMadhapur)).toBe(false);
    expect(canViewBranch(data, jaiStudentActor, LAKEVIEW_IDS.branchMadhapur)).toBe(false);
    expect(canViewOrganisationOverview(data, jaiStudentActor)).toBe(false);

    // Students NEVER see guardian notices and CANNOT acknowledge them.
    expect(canViewGuardianNotices(data, jaiStudentActor, LAKEVIEW_IDS.studentJai)).toBe(false);
    expect(canAcknowledgeNotice(data, jaiStudentActor, nityaNotice)).toBe(false);

    // Guardians CAN see guardian notices for their linked children only.
    expect(canViewGuardianNotices(data, sRaoGuardian, LAKEVIEW_IDS.studentDiya)).toBe(true);
    expect(canViewGuardianNotices(data, sRaoGuardian, LAKEVIEW_IDS.studentJai)).toBe(false);
  });
});
