import {
  AcademicYear,
  AcademicYearSchema,
  AuditEvent,
  AuditEventSchema,
  Branch,
  BranchSchema,
  Enrolment,
  EnrolmentSchema,
  FollowUp,
  FollowUpSchema,
  Grade,
  GradeSchema,
  GuardianLink,
  GuardianLinkSchema,
  Notice,
  NoticeSchema,
  Organisation,
  OrganisationSchema,
  Person,
  PersonSchema,
  Register,
  RegisterEntry,
  RegisterEntrySchema,
  RegisterRevision,
  RegisterRevisionSchema,
  RegisterSchema,
  RoleGrant,
  RoleGrantSchema,
  SchoolDate,
  Section,
  SectionSchema,
  Student,
  StudentSchema,
  TeachingAssignment,
  TeachingAssignmentSchema,
  Acknowledgement,
  AcknowledgementSchema,
} from '../types/index';

export const DEFAULT_DEMO_DATE: SchoolDate = '2027-07-12';
export const DEMO_BASE_TIMESTAMP = '2027-07-12T03:45:00.000Z'; // 09:15 IST

export interface SchoolDataset {
  organisations: Organisation[];
  branches: Branch[];
  academicYears: AcademicYear[];
  grades: Grade[];
  sections: Section[];
  people: Person[];
  roleGrants: RoleGrant[];
  teachingAssignments: TeachingAssignment[];
  students: Student[];
  enrolments: Enrolment[];
  guardianLinks: GuardianLink[];
  registers: Register[];
  registerEntries: RegisterEntry[];
  registerRevisions: RegisterRevision[];
  notices: Notice[];
  acknowledgements: Acknowledgement[];
  followUps: FollowUp[];
  auditEvents: AuditEvent[];
}

export const LAKEVIEW_IDS = {
  org: 'org_lakeview',
  branchMadhapur: 'branch_madhapur',
  branchKondapur: 'branch_kondapur',
  ayMadhapur: 'ay_madhapur_2027',
  ayKondapur: 'ay_kondapur_2027',
  gradeMadhapur7: 'grade_madhapur_7',
  gradeKondapur7: 'grade_kondapur_7',
  gradeKondapur6: 'grade_kondapur_6',
  secMadhapur7A: 'sec_madhapur_7a',
  secMadhapur7B: 'sec_madhapur_7b',
  secKondapur7A: 'sec_kondapur_7a',
  secKondapur6A: 'sec_kondapur_6a',
  personAnita: 'person_anita',
  personRDas: 'person_r_das',
  personPrincipalMadhapur: 'person_principal_madhapur',
  personOwner: 'person_owner',
  personSRao: 'person_s_rao',
  personTeacherMadhapur7B: 'person_teacher_madhapur_7b',
  personTeacherKondapur7A: 'person_teacher_kondapur_7a',
  personTeacherKondapur6A: 'person_teacher_kondapur_6a',
  personGuardianNitya: 'person_guardian_nitya',
  personStudentJai: 'person_student_jai',
  personStudentDiya: 'person_student_diya',
  studentDiya: 'student_diya',
  studentJai: 'student_jai',
  studentNitya: 'student_nitya',
} as const;

export function createLakeviewSeedData(demoDate: SchoolDate = DEFAULT_DEMO_DATE): SchoolDataset {
  const orgId = LAKEVIEW_IDS.org;
  const submittedAt = `${demoDate}T03:30:00.000Z`; // 09:00 IST
  const noticeSentAt = `${demoDate}T03:36:00.000Z`; // 09:06 IST

  const organisations: Organisation[] = [
    OrganisationSchema.parse({
      id: orgId,
      name: 'Lakeview School',
      displayName: 'Lakeview School',
      defaultLanguage: 'en',
      timezone: 'Asia/Kolkata',
      currency: 'INR',
      createdAt: '2027-06-01T04:00:00.000Z',
    }),
  ];

  const branches: Branch[] = [
    BranchSchema.parse({
      id: LAKEVIEW_IDS.branchMadhapur,
      organisationId: orgId,
      name: 'Madhapur',
      code: 'MDP',
      city: 'Hyderabad',
      state: 'Telangana',
      active: true,
    }),
    BranchSchema.parse({
      id: LAKEVIEW_IDS.branchKondapur,
      organisationId: orgId,
      name: 'Kondapur',
      code: 'KDP',
      city: 'Hyderabad',
      state: 'Telangana',
      active: true,
    }),
  ];

  const academicYears: AcademicYear[] = [
    AcademicYearSchema.parse({
      id: LAKEVIEW_IDS.ayMadhapur,
      organisationId: orgId,
      branchId: LAKEVIEW_IDS.branchMadhapur,
      label: '2027-28',
      startDate: '2027-06-01',
      endDate: '2028-04-15',
      isCurrent: true,
    }),
    AcademicYearSchema.parse({
      id: LAKEVIEW_IDS.ayKondapur,
      organisationId: orgId,
      branchId: LAKEVIEW_IDS.branchKondapur,
      label: '2027-28',
      startDate: '2027-06-01',
      endDate: '2028-04-15',
      isCurrent: true,
    }),
  ];

  const grades: Grade[] = [
    GradeSchema.parse({
      id: LAKEVIEW_IDS.gradeMadhapur7,
      organisationId: orgId,
      branchId: LAKEVIEW_IDS.branchMadhapur,
      name: 'Class 7',
      code: '7',
      sortOrder: 7,
    }),
    GradeSchema.parse({
      id: LAKEVIEW_IDS.gradeKondapur7,
      organisationId: orgId,
      branchId: LAKEVIEW_IDS.branchKondapur,
      name: 'Class 7',
      code: '7',
      sortOrder: 7,
    }),
    GradeSchema.parse({
      id: LAKEVIEW_IDS.gradeKondapur6,
      organisationId: orgId,
      branchId: LAKEVIEW_IDS.branchKondapur,
      name: 'Class 6',
      code: '6',
      sortOrder: 6,
    }),
  ];

  const sections: Section[] = [
    SectionSchema.parse({
      id: LAKEVIEW_IDS.secMadhapur7A,
      organisationId: orgId,
      branchId: LAKEVIEW_IDS.branchMadhapur,
      academicYearId: LAKEVIEW_IDS.ayMadhapur,
      gradeId: LAKEVIEW_IDS.gradeMadhapur7,
      name: '7A',
      sectionLabel: 'A',
      classTeacherPersonId: LAKEVIEW_IDS.personAnita,
    }),
    SectionSchema.parse({
      id: LAKEVIEW_IDS.secMadhapur7B,
      organisationId: orgId,
      branchId: LAKEVIEW_IDS.branchMadhapur,
      academicYearId: LAKEVIEW_IDS.ayMadhapur,
      gradeId: LAKEVIEW_IDS.gradeMadhapur7,
      name: '7B',
      sectionLabel: 'B',
      classTeacherPersonId: LAKEVIEW_IDS.personTeacherMadhapur7B,
    }),
    SectionSchema.parse({
      id: LAKEVIEW_IDS.secKondapur7A,
      organisationId: orgId,
      branchId: LAKEVIEW_IDS.branchKondapur,
      academicYearId: LAKEVIEW_IDS.ayKondapur,
      gradeId: LAKEVIEW_IDS.gradeKondapur7,
      name: '7A',
      sectionLabel: 'A',
      classTeacherPersonId: LAKEVIEW_IDS.personTeacherKondapur7A,
    }),
    SectionSchema.parse({
      id: LAKEVIEW_IDS.secKondapur6A,
      organisationId: orgId,
      branchId: LAKEVIEW_IDS.branchKondapur,
      academicYearId: LAKEVIEW_IDS.ayKondapur,
      gradeId: LAKEVIEW_IDS.gradeKondapur6,
      name: '6A',
      sectionLabel: 'A',
      classTeacherPersonId: LAKEVIEW_IDS.personTeacherKondapur6A,
    }),
  ];

  const people: Person[] = [
    PersonSchema.parse({
      id: LAKEVIEW_IDS.personAnita,
      organisationId: orgId,
      fullName: 'Anita',
      preferredLanguage: 'en',
      contactLabel: 'Demo staff',
      active: true,
    }),
    PersonSchema.parse({
      id: LAKEVIEW_IDS.personRDas,
      organisationId: orgId,
      fullName: 'R. Das',
      preferredLanguage: 'en',
      contactLabel: 'Demo only',
      active: true,
    }),
    PersonSchema.parse({
      id: LAKEVIEW_IDS.personPrincipalMadhapur,
      organisationId: orgId,
      fullName: 'M. Venkat',
      preferredLanguage: 'en',
      contactLabel: 'Demo staff',
      active: true,
    }),
    PersonSchema.parse({
      id: LAKEVIEW_IDS.personOwner,
      organisationId: orgId,
      fullName: 'K. Lakshmi',
      preferredLanguage: 'en',
      contactLabel: 'Demo staff',
      active: true,
    }),
    PersonSchema.parse({
      id: LAKEVIEW_IDS.personSRao,
      organisationId: orgId,
      fullName: 'S. Rao',
      preferredLanguage: 'te',
      contactLabel: 'Demo only',
      active: true,
    }),
    PersonSchema.parse({
      id: LAKEVIEW_IDS.personTeacherMadhapur7B,
      organisationId: orgId,
      fullName: 'Suresh',
      preferredLanguage: 'en',
      contactLabel: 'Demo staff',
      active: true,
    }),
    PersonSchema.parse({
      id: LAKEVIEW_IDS.personTeacherKondapur7A,
      organisationId: orgId,
      fullName: 'Padma',
      preferredLanguage: 'te',
      contactLabel: 'Demo staff',
      active: true,
    }),
    PersonSchema.parse({
      id: LAKEVIEW_IDS.personTeacherKondapur6A,
      organisationId: orgId,
      fullName: 'Ramesh',
      preferredLanguage: 'en',
      contactLabel: 'Demo staff',
      active: true,
    }),
    PersonSchema.parse({
      id: LAKEVIEW_IDS.personGuardianNitya,
      organisationId: orgId,
      fullName: 'P. Sree',
      preferredLanguage: 'te',
      contactLabel: 'Demo only',
      active: true,
    }),
    PersonSchema.parse({
      id: LAKEVIEW_IDS.personStudentJai,
      organisationId: orgId,
      fullName: 'Jai Das',
      preferredLanguage: 'en',
      active: true,
    }),
    PersonSchema.parse({
      id: LAKEVIEW_IDS.personStudentDiya,
      organisationId: orgId,
      fullName: 'Diya Rao',
      preferredLanguage: 'te',
      active: true,
    }),
  ];

  const grantedAt = '2027-06-01T04:00:00.000Z';
  const roleGrants: RoleGrant[] = [
    RoleGrantSchema.parse({
      id: 'grant_anita_teacher',
      organisationId: orgId,
      personId: LAKEVIEW_IDS.personAnita,
      role: 'teacher',
      branchId: LAKEVIEW_IDS.branchMadhapur,
      context: 'staff',
      active: true,
      grantedAt,
    }),
    // R. Das is BOTH Madhapur Office coordinator AND Jai Das's guardian.
    RoleGrantSchema.parse({
      id: 'grant_rdas_office',
      organisationId: orgId,
      personId: LAKEVIEW_IDS.personRDas,
      role: 'office',
      branchId: LAKEVIEW_IDS.branchMadhapur,
      context: 'staff',
      active: true,
      grantedAt,
    }),
    RoleGrantSchema.parse({
      id: 'grant_rdas_guardian',
      organisationId: orgId,
      personId: LAKEVIEW_IDS.personRDas,
      role: 'guardian',
      context: 'family',
      active: true,
      grantedAt,
    }),
    RoleGrantSchema.parse({
      id: 'grant_venkat_principal',
      organisationId: orgId,
      personId: LAKEVIEW_IDS.personPrincipalMadhapur,
      role: 'principal',
      branchId: LAKEVIEW_IDS.branchMadhapur,
      context: 'staff',
      active: true,
      grantedAt,
    }),
    RoleGrantSchema.parse({
      id: 'grant_lakshmi_owner',
      organisationId: orgId,
      personId: LAKEVIEW_IDS.personOwner,
      role: 'owner',
      context: 'staff',
      active: true,
      grantedAt,
    }),
    RoleGrantSchema.parse({
      id: 'grant_srao_guardian',
      organisationId: orgId,
      personId: LAKEVIEW_IDS.personSRao,
      role: 'guardian',
      context: 'family',
      active: true,
      grantedAt,
    }),
    RoleGrantSchema.parse({
      id: 'grant_suresh_teacher',
      organisationId: orgId,
      personId: LAKEVIEW_IDS.personTeacherMadhapur7B,
      role: 'teacher',
      branchId: LAKEVIEW_IDS.branchMadhapur,
      context: 'staff',
      active: true,
      grantedAt,
    }),
    RoleGrantSchema.parse({
      id: 'grant_padma_teacher',
      organisationId: orgId,
      personId: LAKEVIEW_IDS.personTeacherKondapur7A,
      role: 'teacher',
      branchId: LAKEVIEW_IDS.branchKondapur,
      context: 'staff',
      active: true,
      grantedAt,
    }),
    RoleGrantSchema.parse({
      id: 'grant_ramesh_teacher',
      organisationId: orgId,
      personId: LAKEVIEW_IDS.personTeacherKondapur6A,
      role: 'teacher',
      branchId: LAKEVIEW_IDS.branchKondapur,
      context: 'staff',
      active: true,
      grantedAt,
    }),
    RoleGrantSchema.parse({
      id: 'grant_psree_guardian',
      organisationId: orgId,
      personId: LAKEVIEW_IDS.personGuardianNitya,
      role: 'guardian',
      context: 'family',
      active: true,
      grantedAt,
    }),
    RoleGrantSchema.parse({
      id: 'grant_jai_student',
      organisationId: orgId,
      personId: LAKEVIEW_IDS.personStudentJai,
      role: 'student',
      context: 'family',
      active: true,
      grantedAt,
    }),
    RoleGrantSchema.parse({
      id: 'grant_diya_student',
      organisationId: orgId,
      personId: LAKEVIEW_IDS.personStudentDiya,
      role: 'student',
      context: 'family',
      active: true,
      grantedAt,
    }),
  ];

  const teachingAssignments: TeachingAssignment[] = [
    TeachingAssignmentSchema.parse({
      id: 'ta_anita_madhapur_7a',
      organisationId: orgId,
      branchId: LAKEVIEW_IDS.branchMadhapur,
      academicYearId: LAKEVIEW_IDS.ayMadhapur,
      sectionId: LAKEVIEW_IDS.secMadhapur7A,
      personId: LAKEVIEW_IDS.personAnita,
      isClassTeacher: true,
      startDate: '2027-06-01',
      active: true,
    }),
    TeachingAssignmentSchema.parse({
      id: 'ta_suresh_madhapur_7b',
      organisationId: orgId,
      branchId: LAKEVIEW_IDS.branchMadhapur,
      academicYearId: LAKEVIEW_IDS.ayMadhapur,
      sectionId: LAKEVIEW_IDS.secMadhapur7B,
      personId: LAKEVIEW_IDS.personTeacherMadhapur7B,
      isClassTeacher: true,
      startDate: '2027-06-01',
      active: true,
    }),
    TeachingAssignmentSchema.parse({
      id: 'ta_padma_kondapur_7a',
      organisationId: orgId,
      branchId: LAKEVIEW_IDS.branchKondapur,
      academicYearId: LAKEVIEW_IDS.ayKondapur,
      sectionId: LAKEVIEW_IDS.secKondapur7A,
      personId: LAKEVIEW_IDS.personTeacherKondapur7A,
      isClassTeacher: true,
      startDate: '2027-06-01',
      active: true,
    }),
    TeachingAssignmentSchema.parse({
      id: 'ta_ramesh_kondapur_6a',
      organisationId: orgId,
      branchId: LAKEVIEW_IDS.branchKondapur,
      academicYearId: LAKEVIEW_IDS.ayKondapur,
      sectionId: LAKEVIEW_IDS.secKondapur6A,
      personId: LAKEVIEW_IDS.personTeacherKondapur6A,
      isClassTeacher: true,
      startDate: '2027-06-01',
      active: true,
    }),
  ];

  interface SeedRosterItem {
    id: string;
    admissionId: string;
    fullName: string;
    branchId: string;
    academicYearId: string;
    gradeId: string;
    sectionId: string;
    rollNumber: string;
  }

  const roster: SeedRosterItem[] = [
    // Madhapur 7A (6 students — register NOT submitted at start)
    {
      id: 'student_aarav',
      admissionId: '00070',
      fullName: 'Aarav Reddy',
      branchId: LAKEVIEW_IDS.branchMadhapur,
      academicYearId: LAKEVIEW_IDS.ayMadhapur,
      gradeId: LAKEVIEW_IDS.gradeMadhapur7,
      sectionId: LAKEVIEW_IDS.secMadhapur7A,
      rollNumber: '01',
    },
    {
      id: LAKEVIEW_IDS.studentDiya,
      admissionId: '00071',
      fullName: 'Diya Rao',
      branchId: LAKEVIEW_IDS.branchMadhapur,
      academicYearId: LAKEVIEW_IDS.ayMadhapur,
      gradeId: LAKEVIEW_IDS.gradeMadhapur7,
      sectionId: LAKEVIEW_IDS.secMadhapur7A,
      rollNumber: '02',
    },
    {
      id: 'student_kavya',
      admissionId: '00073',
      fullName: 'Kavya Nair',
      branchId: LAKEVIEW_IDS.branchMadhapur,
      academicYearId: LAKEVIEW_IDS.ayMadhapur,
      gradeId: LAKEVIEW_IDS.gradeMadhapur7,
      sectionId: LAKEVIEW_IDS.secMadhapur7A,
      rollNumber: '03',
    },
    {
      id: 'student_pranav',
      admissionId: '00074',
      fullName: 'Pranav Sharma',
      branchId: LAKEVIEW_IDS.branchMadhapur,
      academicYearId: LAKEVIEW_IDS.ayMadhapur,
      gradeId: LAKEVIEW_IDS.gradeMadhapur7,
      sectionId: LAKEVIEW_IDS.secMadhapur7A,
      rollNumber: '04',
    },
    {
      id: 'student_sana',
      admissionId: '00075',
      fullName: 'Sana Begum',
      branchId: LAKEVIEW_IDS.branchMadhapur,
      academicYearId: LAKEVIEW_IDS.ayMadhapur,
      gradeId: LAKEVIEW_IDS.gradeMadhapur7,
      sectionId: LAKEVIEW_IDS.secMadhapur7A,
      rollNumber: '05',
    },
    {
      id: 'student_vikram',
      admissionId: '00076',
      fullName: 'Vikram Goud',
      branchId: LAKEVIEW_IDS.branchMadhapur,
      academicYearId: LAKEVIEW_IDS.ayMadhapur,
      gradeId: LAKEVIEW_IDS.gradeMadhapur7,
      sectionId: LAKEVIEW_IDS.secMadhapur7A,
      rollNumber: '06',
    },

    // Madhapur 7B (6 students — all present)
    {
      id: 'student_ananya',
      admissionId: '00077',
      fullName: 'Ananya Verma',
      branchId: LAKEVIEW_IDS.branchMadhapur,
      academicYearId: LAKEVIEW_IDS.ayMadhapur,
      gradeId: LAKEVIEW_IDS.gradeMadhapur7,
      sectionId: LAKEVIEW_IDS.secMadhapur7B,
      rollNumber: '01',
    },
    {
      id: 'student_harsha',
      admissionId: '00078',
      fullName: 'Harsha Vardhan',
      branchId: LAKEVIEW_IDS.branchMadhapur,
      academicYearId: LAKEVIEW_IDS.ayMadhapur,
      gradeId: LAKEVIEW_IDS.gradeMadhapur7,
      sectionId: LAKEVIEW_IDS.secMadhapur7B,
      rollNumber: '04',
    },
    {
      id: 'student_meera',
      admissionId: '00079',
      fullName: 'Meera Krishnan',
      branchId: LAKEVIEW_IDS.branchMadhapur,
      academicYearId: LAKEVIEW_IDS.ayMadhapur,
      gradeId: LAKEVIEW_IDS.gradeMadhapur7,
      sectionId: LAKEVIEW_IDS.secMadhapur7B,
      rollNumber: '06',
    },
    {
      id: 'student_nikhil',
      admissionId: '00080',
      fullName: 'Nikhil Patel',
      branchId: LAKEVIEW_IDS.branchMadhapur,
      academicYearId: LAKEVIEW_IDS.ayMadhapur,
      gradeId: LAKEVIEW_IDS.gradeMadhapur7,
      sectionId: LAKEVIEW_IDS.secMadhapur7B,
      rollNumber: '08',
    },
    {
      id: LAKEVIEW_IDS.studentJai,
      admissionId: '00072',
      fullName: 'Jai Das',
      branchId: LAKEVIEW_IDS.branchMadhapur,
      academicYearId: LAKEVIEW_IDS.ayMadhapur,
      gradeId: LAKEVIEW_IDS.gradeMadhapur7,
      sectionId: LAKEVIEW_IDS.secMadhapur7B,
      rollNumber: '09',
    },
    {
      id: 'student_tanvi',
      admissionId: '00081',
      fullName: 'Tanvi Joshi',
      branchId: LAKEVIEW_IDS.branchMadhapur,
      academicYearId: LAKEVIEW_IDS.ayMadhapur,
      gradeId: LAKEVIEW_IDS.gradeMadhapur7,
      sectionId: LAKEVIEW_IDS.secMadhapur7B,
      rollNumber: '11',
    },

    // Kondapur 7A (5 students — all present)
    {
      id: 'student_aditya',
      admissionId: '00082',
      fullName: 'Aditya Kulkarni',
      branchId: LAKEVIEW_IDS.branchKondapur,
      academicYearId: LAKEVIEW_IDS.ayKondapur,
      gradeId: LAKEVIEW_IDS.gradeKondapur7,
      sectionId: LAKEVIEW_IDS.secKondapur7A,
      rollNumber: '01',
    },
    {
      id: 'student_bhavna',
      admissionId: '00083',
      fullName: 'Bhavna Chowdary',
      branchId: LAKEVIEW_IDS.branchKondapur,
      academicYearId: LAKEVIEW_IDS.ayKondapur,
      gradeId: LAKEVIEW_IDS.gradeKondapur7,
      sectionId: LAKEVIEW_IDS.secKondapur7A,
      rollNumber: '02',
    },
    {
      id: 'student_devansh',
      admissionId: '00084',
      fullName: 'Devansh Gupta',
      branchId: LAKEVIEW_IDS.branchKondapur,
      academicYearId: LAKEVIEW_IDS.ayKondapur,
      gradeId: LAKEVIEW_IDS.gradeKondapur7,
      sectionId: LAKEVIEW_IDS.secKondapur7A,
      rollNumber: '03',
    },
    {
      id: 'student_ishita',
      admissionId: '00085',
      fullName: 'Ishita Menon',
      branchId: LAKEVIEW_IDS.branchKondapur,
      academicYearId: LAKEVIEW_IDS.ayKondapur,
      gradeId: LAKEVIEW_IDS.gradeKondapur7,
      sectionId: LAKEVIEW_IDS.secKondapur7A,
      rollNumber: '04',
    },
    {
      id: 'student_rohan',
      admissionId: '00086',
      fullName: 'Rohan Deshmukh',
      branchId: LAKEVIEW_IDS.branchKondapur,
      academicYearId: LAKEVIEW_IDS.ayKondapur,
      gradeId: LAKEVIEW_IDS.gradeKondapur7,
      sectionId: LAKEVIEW_IDS.secKondapur7A,
      rollNumber: '05',
    },

    // Kondapur 6A (5 students — 4 present, 1 absent)
    {
      id: 'student_charan',
      admissionId: '00087',
      fullName: 'Charan Teja',
      branchId: LAKEVIEW_IDS.branchKondapur,
      academicYearId: LAKEVIEW_IDS.ayKondapur,
      gradeId: LAKEVIEW_IDS.gradeKondapur6,
      sectionId: LAKEVIEW_IDS.secKondapur6A,
      rollNumber: '01',
    },
    {
      id: LAKEVIEW_IDS.studentNitya,
      admissionId: '00088',
      fullName: 'Nitya Sree',
      branchId: LAKEVIEW_IDS.branchKondapur,
      academicYearId: LAKEVIEW_IDS.ayKondapur,
      gradeId: LAKEVIEW_IDS.gradeKondapur6,
      sectionId: LAKEVIEW_IDS.secKondapur6A,
      rollNumber: '02',
    },
    {
      id: 'student_reyansh',
      admissionId: '00089',
      fullName: 'Reyansh Yadav',
      branchId: LAKEVIEW_IDS.branchKondapur,
      academicYearId: LAKEVIEW_IDS.ayKondapur,
      gradeId: LAKEVIEW_IDS.gradeKondapur6,
      sectionId: LAKEVIEW_IDS.secKondapur6A,
      rollNumber: '03',
    },
    {
      id: 'student_shruti',
      admissionId: '00090',
      fullName: 'Shruti Varma',
      branchId: LAKEVIEW_IDS.branchKondapur,
      academicYearId: LAKEVIEW_IDS.ayKondapur,
      gradeId: LAKEVIEW_IDS.gradeKondapur6,
      sectionId: LAKEVIEW_IDS.secKondapur6A,
      rollNumber: '04',
    },
    {
      id: 'student_yashwanth',
      admissionId: '00091',
      fullName: 'Yashwanth Kumar',
      branchId: LAKEVIEW_IDS.branchKondapur,
      academicYearId: LAKEVIEW_IDS.ayKondapur,
      gradeId: LAKEVIEW_IDS.gradeKondapur6,
      sectionId: LAKEVIEW_IDS.secKondapur6A,
      rollNumber: '05',
    },
  ];

  const students: Student[] = roster.map((r) =>
    StudentSchema.parse({
      id: r.id,
      organisationId: orgId,
      admissionId: r.admissionId,
      fullName: r.fullName,
      personId:
        r.id === LAKEVIEW_IDS.studentJai
          ? LAKEVIEW_IDS.personStudentJai
          : r.id === LAKEVIEW_IDS.studentDiya
            ? LAKEVIEW_IDS.personStudentDiya
            : undefined,
      active: true,
    }),
  );

  const enrolments: Enrolment[] = roster.map((r) =>
    EnrolmentSchema.parse({
      id: `enrol_${r.id}`,
      organisationId: orgId,
      branchId: r.branchId,
      academicYearId: r.academicYearId,
      studentId: r.id,
      gradeId: r.gradeId,
      sectionId: r.sectionId,
      rollNumber: r.rollNumber,
      startDate: '2027-06-01',
      status: 'active',
    }),
  );

  const guardianLinks: GuardianLink[] = [
    GuardianLinkSchema.parse({
      id: 'glink_diya_srao',
      organisationId: orgId,
      studentId: LAKEVIEW_IDS.studentDiya,
      guardianPersonId: LAKEVIEW_IDS.personSRao,
      relationship: 'parent',
      verified: true,
      active: true,
      canReceiveNotices: true,
      linkedAt: grantedAt,
    }),
    GuardianLinkSchema.parse({
      id: 'glink_jai_rdas',
      organisationId: orgId,
      studentId: LAKEVIEW_IDS.studentJai,
      guardianPersonId: LAKEVIEW_IDS.personRDas,
      relationship: 'parent',
      verified: true,
      active: true,
      canReceiveNotices: true,
      linkedAt: grantedAt,
    }),
    GuardianLinkSchema.parse({
      id: 'glink_nitya_psree',
      organisationId: orgId,
      studentId: LAKEVIEW_IDS.studentNitya,
      guardianPersonId: LAKEVIEW_IDS.personGuardianNitya,
      relationship: 'parent',
      verified: true,
      active: true,
      canReceiveNotices: true,
      linkedAt: grantedAt,
    }),
  ];

  // Pre-submitted synced registers for Madhapur 7B, Kondapur 7A, and Kondapur 6A.
  // Madhapur 7A intentionally has NO register at start.
  const registers: Register[] = [
    RegisterSchema.parse({
      id: `reg_${LAKEVIEW_IDS.secMadhapur7B}_${demoDate}`,
      organisationId: orgId,
      branchId: LAKEVIEW_IDS.branchMadhapur,
      academicYearId: LAKEVIEW_IDS.ayMadhapur,
      sectionId: LAKEVIEW_IDS.secMadhapur7B,
      date: demoDate,
      status: 'submitted',
      syncStatus: 'synced',
      version: 1,
      submittedByPersonId: LAKEVIEW_IDS.personTeacherMadhapur7B,
      submittedAt,
      updatedAt: submittedAt,
      lastIdempotencyKey: `seed_reg_${LAKEVIEW_IDS.secMadhapur7B}_${demoDate}`,
    }),
    RegisterSchema.parse({
      id: `reg_${LAKEVIEW_IDS.secKondapur7A}_${demoDate}`,
      organisationId: orgId,
      branchId: LAKEVIEW_IDS.branchKondapur,
      academicYearId: LAKEVIEW_IDS.ayKondapur,
      sectionId: LAKEVIEW_IDS.secKondapur7A,
      date: demoDate,
      status: 'submitted',
      syncStatus: 'synced',
      version: 1,
      submittedByPersonId: LAKEVIEW_IDS.personTeacherKondapur7A,
      submittedAt,
      updatedAt: submittedAt,
      lastIdempotencyKey: `seed_reg_${LAKEVIEW_IDS.secKondapur7A}_${demoDate}`,
    }),
    RegisterSchema.parse({
      id: `reg_${LAKEVIEW_IDS.secKondapur6A}_${demoDate}`,
      organisationId: orgId,
      branchId: LAKEVIEW_IDS.branchKondapur,
      academicYearId: LAKEVIEW_IDS.ayKondapur,
      sectionId: LAKEVIEW_IDS.secKondapur6A,
      date: demoDate,
      status: 'submitted',
      syncStatus: 'synced',
      version: 1,
      submittedByPersonId: LAKEVIEW_IDS.personTeacherKondapur6A,
      submittedAt,
      updatedAt: submittedAt,
      lastIdempotencyKey: `seed_reg_${LAKEVIEW_IDS.secKondapur6A}_${demoDate}`,
    }),
  ];

  const registerBySection = new Map(registers.map((r) => [r.sectionId, r]));
  const registerEntries: RegisterEntry[] = [];

  for (const item of roster) {
    const reg = registerBySection.get(item.sectionId);
    if (!reg) continue; // Madhapur 7A has no register at start

    const isNityaAbsent = item.id === LAKEVIEW_IDS.studentNitya;
    registerEntries.push(
      RegisterEntrySchema.parse({
        id: `entry_${reg.id}_${item.id}`,
        organisationId: orgId,
        branchId: item.branchId,
        registerId: reg.id,
        sectionId: item.sectionId,
        studentId: item.id,
        date: demoDate,
        status: isNityaAbsent ? 'absent' : 'present',
        markedByPersonId: reg.submittedByPersonId,
        markedAt: submittedAt,
        updatedAt: submittedAt,
      }),
    );
  }

  const nityaRegId = `reg_${LAKEVIEW_IDS.secKondapur6A}_${demoDate}`;
  const nityaEntryId = `entry_${nityaRegId}_${LAKEVIEW_IDS.studentNitya}`;
  const nityaNoticeId = `notice_absence_${nityaEntryId}`;

  const notices: Notice[] = [
    NoticeSchema.parse({
      id: nityaNoticeId,
      organisationId: orgId,
      branchId: LAKEVIEW_IDS.branchKondapur,
      studentId: LAKEVIEW_IDS.studentNitya,
      registerId: nityaRegId,
      registerEntryId: nityaEntryId,
      guardianPersonId: LAKEVIEW_IDS.personGuardianNitya,
      date: demoDate,
      type: 'absence',
      deliveryStatus: 'sent',
      schoolName: 'Lakeview School',
      studentDisplayName: 'Nitya Sree',
      createdAt: submittedAt,
      sendAfter: `${demoDate}T03:35:00.000Z`,
      sentAt: noticeSentAt,
      idempotencyKey: `seed_notice_${nityaEntryId}`,
    }),
  ];

  const followUps: FollowUp[] = [
    FollowUpSchema.parse({
      id: `followup_${nityaEntryId}`,
      organisationId: orgId,
      branchId: LAKEVIEW_IDS.branchKondapur,
      sectionId: LAKEVIEW_IDS.secKondapur6A,
      studentId: LAKEVIEW_IDS.studentNitya,
      registerId: nityaRegId,
      noticeId: nityaNoticeId,
      date: demoDate,
      reason: 'absence_unanswered',
      status: 'awaiting_response',
      createdAt: noticeSentAt,
      updatedAt: noticeSentAt,
    }),
  ];

  const registerRevisions: RegisterRevision[] = [].map((x) => RegisterRevisionSchema.parse(x));
  const acknowledgements: Acknowledgement[] = [].map((x) => AcknowledgementSchema.parse(x));
  const auditEvents: AuditEvent[] = registers.map((reg) =>
    AuditEventSchema.parse({
      id: `audit_${reg.id}`,
      organisationId: orgId,
      branchId: reg.branchId,
      actorPersonId: reg.submittedByPersonId ?? LAKEVIEW_IDS.personOwner,
      actorRole: 'teacher',
      action: 'register.submitted',
      entityType: 'Register',
      entityId: reg.id,
      summary: `Seeded submitted register for ${reg.sectionId} on ${reg.date}`,
      occurredAt: submittedAt,
      idempotencyKey: reg.lastIdempotencyKey,
    }),
  );

  return {
    organisations,
    branches,
    academicYears,
    grades,
    sections,
    people,
    roleGrants,
    teachingAssignments,
    students,
    enrolments,
    guardianLinks,
    registers,
    registerEntries,
    registerRevisions,
    notices,
    acknowledgements,
    followUps,
    auditEvents,
  };
}

/**
 * Separate 40-student test dataset for the <60s register speed check.
 * Kept isolated from Lakeview's 22-student default so baseline metrics remain exact.
 */
export function createFortyStudentTestSection(demoDate: SchoolDate = DEFAULT_DEMO_DATE): SchoolDataset {
  const base = createLakeviewSeedData(demoDate);
  const orgId = LAKEVIEW_IDS.org;
  const sectionId = 'sec_speed_test_8a';
  const gradeId = 'grade_madhapur_8';

  const firstNames = [
    'Aadhya', 'Aarush', 'Abhinav', 'Aditi', 'Akshay', 'Amulya', 'Anirudh', 'Anjali',
    'Arjun', 'Bhargav', 'Chaitanya', 'Deepika', 'Eshwar', 'Gayatri', 'Gowtham', 'Harini',
    'Hemant', 'Jahnavi', 'Karthik', 'Keerthi', 'Likhith', 'Madhuri', 'Manoj', 'Navya',
    'Neha', 'Nithin', 'Pavan', 'Pooja', 'Pradeep', 'Priya', 'Rahul', 'Rakshitha',
    'Rishitha', 'Sai', 'Sandeep', 'Shravya', 'Siddharth', 'Sneha', 'Tejaswi', 'Varun',
  ];
  const lastNames = [
    'Reddy', 'Rao', 'Naidu', 'Goud', 'Sharma', 'Verma', 'Patel', 'Nair',
    'Desai', 'Kulkarni', 'Menon', 'Joshi', 'Gupta', 'Varma', 'Chowdary', 'Prasad',
  ];

  base.grades.push(
    GradeSchema.parse({
      id: gradeId,
      organisationId: orgId,
      branchId: LAKEVIEW_IDS.branchMadhapur,
      name: 'Class 8',
      code: '8',
      sortOrder: 8,
    }),
  );

  base.sections.push(
    SectionSchema.parse({
      id: sectionId,
      organisationId: orgId,
      branchId: LAKEVIEW_IDS.branchMadhapur,
      academicYearId: LAKEVIEW_IDS.ayMadhapur,
      gradeId,
      name: '8A (40-student test)',
      sectionLabel: 'A',
      classTeacherPersonId: LAKEVIEW_IDS.personAnita,
    }),
  );

  base.teachingAssignments.push(
    TeachingAssignmentSchema.parse({
      id: 'ta_anita_speed_8a',
      organisationId: orgId,
      branchId: LAKEVIEW_IDS.branchMadhapur,
      academicYearId: LAKEVIEW_IDS.ayMadhapur,
      sectionId,
      personId: LAKEVIEW_IDS.personAnita,
      isClassTeacher: true,
      startDate: '2027-06-01',
      active: true,
    }),
  );

  for (let i = 0; i < 40; i += 1) {
    const num = i + 1;
    const roll = String(num).padStart(2, '0');
    const admissionId = `010${roll}`;
    const studentId = `student_speed_${roll}`;
    const fullName = `${firstNames[i] ?? 'Student'} ${lastNames[i % lastNames.length] ?? 'Rao'}`;

    base.students.push(
      StudentSchema.parse({
        id: studentId,
        organisationId: orgId,
        admissionId,
        fullName,
        active: true,
      }),
    );

    base.enrolments.push(
      EnrolmentSchema.parse({
        id: `enrol_${studentId}`,
        organisationId: orgId,
        branchId: LAKEVIEW_IDS.branchMadhapur,
        academicYearId: LAKEVIEW_IDS.ayMadhapur,
        studentId,
        gradeId,
        sectionId,
        rollNumber: roll,
        startDate: '2027-06-01',
        status: 'active',
      }),
    );
  }

  return base;
}
