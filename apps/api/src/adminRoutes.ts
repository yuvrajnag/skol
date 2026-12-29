import crypto from 'node:crypto';
import {
  AccessDeniedError,
  ActorContext,
  ExamSheetDefinitionSchema,
  FeeLedgerItemSchema,
  LAKEVIEW_IDS,
  SchoolDate,
  SchoolDateSchema,
  TimetablePeriodSchema,
  addStudyResource,
  assertCanViewStudent,
  computeStudentDayAttendance,
  formatINR,
  formatSchoolDate,
  previewStudentCsvImport,
} from '@schoolchapter/domain';
import { z } from 'zod';
import { hashPassword, normalizeMobile } from './auth';
import type { ModuleRouteResult } from './moduleRoutes';
import { assertCanAccessSectionOrBranch } from './routePermissions';
import type { JsonFileStore } from './store';

const CreateStudentBody = z.object({
  admissionId: z.string().trim().min(1),
  fullName: z.string().trim().min(2),
  preferredName: z.string().trim().optional(),
  sectionId: z.string().min(1),
  rollNumber: z.string().trim().min(1),
  guardianName: z.string().trim().min(2).optional(),
  guardianMobile: z.string().trim().min(8).optional(),
  guardianRelationship: z.enum(['parent', 'guardian']).default('parent'),
});

const EditStudentBody = z.object({
  fullName: z.string().trim().min(2).optional(),
  preferredName: z.string().trim().optional(),
  sectionId: z.string().min(1).optional(),
  rollNumber: z.string().trim().min(1).optional(),
  active: z.boolean().optional(),
});

const LinkParentBody = z.object({
  guardianName: z.string().trim().min(2),
  mobileNumber: z.string().trim().min(8),
  relationship: z.enum(['parent', 'guardian']).default('parent'),
  preferredLanguage: z.enum(['en', 'te']).default('en'),
});

const CreateStaffBody = z.object({
  fullName: z.string().trim().min(2),
  mobileNumber: z.string().trim().min(8),
  role: z.enum(['teacher', 'office', 'principal', 'owner']),
  branchId: z.string().min(1).optional(),
  designation: z.string().trim().default('Teacher'),
  department: z.enum(['teaching', 'office', 'leadership', 'support']).default('teaching'),
  password: z.string().min(8).default('Staff@2027'),
});

const EditStaffBody = z.object({
  fullName: z.string().trim().min(2).optional(),
  active: z.boolean().optional(),
});

const CreateSectionBody = z.object({
  branchId: z.string().min(1),
  gradeName: z.string().trim().min(1),
  sectionLabel: z.string().trim().min(1),
  classTeacherPersonId: z.string().min(1).optional(),
});

const AssignTeacherBody = z.object({
  teacherPersonId: z.string().min(1),
});

const CreateSubjectBody = z.object({
  name: z.string().trim().min(2),
  gradeCode: z.string().trim().default('7'),
});

const ImportCommitBody = z.object({
  csvText: z.string().min(1),
  branchId: z.string().min(1).optional(),
});

const CreateTimetablePeriodBody = z.object({
  sectionId: z.string().min(1),
  periodNumber: z.number().int().min(1).max(10),
  startTime: z.string().trim().min(4),
  endTime: z.string().trim().min(4),
  subject: z.string().trim().min(1),
  teacherPersonId: z.string().min(1),
  room: z.string().trim().optional(),
  isBreak: z.boolean().default(false),
});

const CreateExamSheetBody = z.object({
  sectionId: z.string().min(1),
  examName: z.string().trim().min(2),
  subject: z.string().trim().min(2),
  maxMarks: z.number().positive(),
  examDate: SchoolDateSchema,
});

const CreateFeeStructureBody = z.object({
  sectionId: z.string().min(1).optional(),
  studentId: z.string().min(1).optional(),
  feeHead: z.string().trim().min(2),
  termLabel: z.string().trim().min(2),
  billedAmount: z.number().positive(),
  concessionAmount: z.number().min(0).default(0),
  dueDate: SchoolDateSchema,
});

const FileUploadBody = z.object({
  sectionId: z.string().min(1),
  subject: z.string().trim().min(1).default('General'),
  chapterTitle: z.string().trim().min(1).default('Class resource'),
  title: z.string().trim().min(2),
  summary: z.string().trim().min(2),
  kind: z.enum(['note', 'pdf', 'photo']),
  fileName: z.string().trim().min(2),
  mimeType: z.string().trim().min(3),
  contentBase64: z.string().min(2),
});

function assertOfficeOrLeader(actor: ActorContext): void {
  if (
    actor.activeContext !== 'staff' ||
    (actor.activeRole !== 'office' &&
      actor.activeRole !== 'principal' &&
      actor.activeRole !== 'owner')
  ) {
    throw new AccessDeniedError('Only Office, Principal, or Owner can perform this setup action.');
  }
}

export async function handlePartDRoute(args: {
  method: string;
  pathname: string;
  searchParams: URLSearchParams;
  date: SchoolDate;
  actor: ActorContext;
  store: JsonFileStore;
  now: string;
  readBody: () => Promise<unknown>;
}): Promise<ModuleRouteResult> {
  const { method, pathname, searchParams, date, actor, store, now, readBody } = args;
  const ds = store.getDataset();
  const mod = store.getModules();
  const ext = store.getExtended();
  const auth = store.getAuth();

  // =========================================================================
  // 1. SCHOOL SETUP CRUD (Students, Staff, Sections, Subjects, Teacher Assign, Parent Link)
  // =========================================================================
  if (method === 'GET' && pathname === '/setup/overview') {
    assertOfficeOrLeader(actor);
    const branchScope = actor.activeRole === 'owner' ? null : actor.activeBranchId ?? null;
    const inScope = (branchId?: string) => !branchScope || !branchId || branchId === branchScope;

    const branches = ds.branches.filter((b) => inScope(b.id));
    const sections = ds.sections
      .filter((s) => inScope(s.branchId))
      .map((sec) => {
        const ta = ds.teachingAssignments.find((t) => t.sectionId === sec.id && t.active);
        const teacher = ta ? ds.people.find((p) => p.id === ta.personId) : undefined;
        return {
          ...sec,
          branchName: ds.branches.find((b) => b.id === sec.branchId)?.name ?? '',
          teacherPersonId: ta?.personId,
          teacherName: teacher?.fullName,
        };
      });

    const students = ds.students.map((st) => {
      const enr =
        ds.enrolments.find((e) => e.studentId === st.id && e.status === 'active') ??
        ds.enrolments.find((e) => e.studentId === st.id);
      const sec = enr ? ds.sections.find((s) => s.id === enr.sectionId) : undefined;
      const links = ds.guardianLinks
        .filter((l) => l.studentId === st.id && l.active)
        .map((l) => {
          const gp = ds.people.find((p) => p.id === l.guardianPersonId);
          const cred = auth.credentials.find((c) => c.personId === l.guardianPersonId);
          return {
            personId: l.guardianPersonId,
            fullName: gp?.fullName ?? 'Parent',
            mobileNumber: cred?.mobileNumber,
            relationship: l.relationship,
            verified: l.verified,
          };
        });
      return {
        id: st.id,
        admissionId: st.admissionId,
        fullName: st.fullName,
        preferredName: st.preferredName,
        active: st.active,
        branchId: enr?.branchId,
        sectionId: enr?.sectionId,
        sectionName: sec?.name ?? '',
        rollNumber: enr?.rollNumber ?? '',
        guardians: links,
      };
    }).filter((st) => inScope(st.branchId));

    const staff = ds.roleGrants
      .filter((rg) => rg.context === 'staff' && inScope(rg.branchId))
      .map((rg) => {
        const person = ds.people.find((p) => p.id === rg.personId);
        const cred = auth.credentials.find((c) => c.personId === rg.personId);
        const dir = ext.staffDirectory.find((d) => d.personId === rg.personId);
        return {
          personId: rg.personId,
          fullName: person?.fullName ?? 'Staff',
          role: rg.role,
          branchId: rg.branchId,
          branchName: ds.branches.find((b) => b.id === rg.branchId)?.name ?? 'All branches',
          mobileNumber: cred?.mobileNumber ?? '',
          designation: dir?.designation ?? rg.role,
          active: Boolean(person?.active && rg.active),
        };
      });

    const subjects = Array.from(
      new Set([
        ...mod.timetable.filter((p) => !p.isBreak).map((p) => p.subject),
        ...ext.syllabusChapters.map((c) => c.subject),
        ...mod.examSheets.map((e) => e.subject),
      ]),
    );

    return {
      handled: true,
      status: 200,
      payload: {
        schoolCode: auth.schoolCode,
        branches,
        sections,
        students,
        staff,
        subjects,
      },
    };
  }

  // Add student
  if (method === 'POST' && pathname === '/setup/students') {
    assertOfficeOrLeader(actor);
    const body = CreateStudentBody.parse(await readBody());
    const section = ds.sections.find((s) => s.id === body.sectionId);
    if (!section) return { handled: true, status: 404, payload: { error: 'Section not found' } };
    if (ds.students.some((s) => s.admissionId === body.admissionId)) {
      return {
        handled: true,
        status: 409,
        payload: { error: `Admission ID ${body.admissionId} already exists.` },
      };
    }

    const studentId = `student_${crypto.randomBytes(4).toString('hex')}`;
    const studentPersonId = `person_st_${crypto.randomBytes(4).toString('hex')}`;
    const tempPassword = `Temp@${crypto.randomInt(1000, 9999)}`;

    const nextPeople = [
      ...ds.people,
      {
        id: studentPersonId,
        organisationId: actor.organisationId,
        fullName: body.fullName,
        preferredLanguage: 'en' as const,
        active: true,
      },
    ];
    const nextRoleGrants = [
      ...ds.roleGrants,
      {
        id: `rg_${studentPersonId}`,
        organisationId: actor.organisationId,
        personId: studentPersonId,
        role: 'student' as const,
        branchId: section.branchId,
        context: 'family' as const,
        active: true,
        grantedAt: now,
      },
    ];
    const nextGuardianLinks = [...ds.guardianLinks];
    const nextCreds = [
      ...auth.credentials,
      {
        personId: studentPersonId,
        passwordHash: hashPassword(tempPassword),
        mustChangePassword: true,
        failedAttempts: 0,
        trustedDeviceIds: [],
      },
    ];

    if (body.guardianName && body.guardianMobile) {
      const mobile = normalizeMobile(body.guardianMobile);
      let gPersonId = auth.credentials.find((c) => c.mobileNumber === mobile)?.personId;
      if (!gPersonId) {
        gPersonId = `person_g_${crypto.randomBytes(4).toString('hex')}`;
        nextPeople.push({
          id: gPersonId,
          organisationId: actor.organisationId,
          fullName: body.guardianName,
          preferredLanguage: 'en',
          active: true,
        });
        nextRoleGrants.push({
          id: `rg_${gPersonId}`,
          organisationId: actor.organisationId,
          personId: gPersonId,
          role: 'guardian',
          context: 'family',
          active: true,
          grantedAt: now,
        });
        nextCreds.push({
          personId: gPersonId,
          mobileNumber: mobile,
          mustChangePassword: false,
          failedAttempts: 0,
          trustedDeviceIds: [],
        });
      }
      nextGuardianLinks.push({
        id: `gl_${crypto.randomBytes(4).toString('hex')}`,
        organisationId: actor.organisationId,
        studentId,
        guardianPersonId: gPersonId,
        relationship: body.guardianRelationship,
        verified: true,
        active: true,
        canReceiveNotices: true,
        linkedAt: now,
      });
    }

    await store.updateDataset({
      ...ds,
      people: nextPeople,
      roleGrants: nextRoleGrants,
      guardianLinks: nextGuardianLinks,
      students: [
        ...ds.students,
        {
          id: studentId,
          organisationId: actor.organisationId,
          admissionId: body.admissionId,
          fullName: body.fullName,
          preferredName: body.preferredName,
          personId: studentPersonId,
          active: true,
        },
      ],
      enrolments: [
        ...ds.enrolments,
        {
          id: `enr_${studentId}`,
          organisationId: actor.organisationId,
          branchId: section.branchId,
          academicYearId: section.academicYearId,
          gradeId: section.gradeId,
          sectionId: section.id,
          studentId,
          rollNumber: body.rollNumber,
          startDate: date,
          status: 'active',
        },
      ],
    });
    await store.updateAuth({ ...auth, credentials: nextCreds });

    return {
      handled: true,
      status: 200,
      payload: {
        studentId,
        admissionId: body.admissionId,
        temporaryPassword: tempPassword,
      },
    };
  }

  // Edit / deactivate student
  const editStudMatch = /^\/setup\/students\/([^/]+)$/.exec(pathname);
  if (method === 'POST' && editStudMatch) {
    assertOfficeOrLeader(actor);
    const studentId = decodeURIComponent(editStudMatch[1]!);
    const body = EditStudentBody.parse(await readBody());
    const idx = ds.students.findIndex((s) => s.id === studentId);
    if (idx < 0) return { handled: true, status: 404, payload: { error: 'Student not found' } };

    const nextStudents = ds.students.map((s) =>
      s.id === studentId
        ? {
            ...s,
            fullName: body.fullName ?? s.fullName,
            preferredName: body.preferredName ?? s.preferredName,
            active: body.active ?? s.active,
          }
        : s,
    );
    const nextEnrolments = ds.enrolments.map((e) => {
      if (e.studentId !== studentId) return e;
      const targetSec = body.sectionId
        ? ds.sections.find((sec) => sec.id === body.sectionId)
        : undefined;
      return {
        ...e,
        sectionId: targetSec?.id ?? e.sectionId,
        branchId: targetSec?.branchId ?? e.branchId,
        gradeId: targetSec?.gradeId ?? e.gradeId,
        rollNumber: body.rollNumber ?? e.rollNumber,
        status: body.active === false ? ('withdrawn' as const) : body.active === true ? ('active' as const) : e.status,
      };
    });
    await store.updateDataset({ ...ds, students: nextStudents, enrolments: nextEnrolments });
    return { handled: true, status: 200, payload: { ok: true } };
  }

  // Link parent to student
  const linkParentMatch = /^\/setup\/students\/([^/]+)\/link-parent$/.exec(pathname);
  if (method === 'POST' && linkParentMatch) {
    assertOfficeOrLeader(actor);
    const studentId = decodeURIComponent(linkParentMatch[1]!);
    const body = LinkParentBody.parse(await readBody());
    const student = ds.students.find((s) => s.id === studentId);
    if (!student) return { handled: true, status: 404, payload: { error: 'Student not found' } };

    const mobile = normalizeMobile(body.mobileNumber);
    let gPersonId = auth.credentials.find((c) => c.mobileNumber === mobile)?.personId;
    const nextPeople = [...ds.people];
    const nextGrants = [...ds.roleGrants];
    const nextCreds = [...auth.credentials];

    if (!gPersonId) {
      gPersonId = `person_g_${crypto.randomBytes(4).toString('hex')}`;
      nextPeople.push({
        id: gPersonId,
        organisationId: actor.organisationId,
        fullName: body.guardianName,
        preferredLanguage: body.preferredLanguage,
        active: true,
      });
      nextGrants.push({
        id: `rg_${gPersonId}`,
        organisationId: actor.organisationId,
        personId: gPersonId,
        role: 'guardian',
        context: 'family',
        active: true,
        grantedAt: now,
      });
      nextCreds.push({
        personId: gPersonId,
        mobileNumber: mobile,
        mustChangePassword: false,
        failedAttempts: 0,
        trustedDeviceIds: [],
      });
    }

    const link = {
      id: `gl_${crypto.randomBytes(4).toString('hex')}`,
      organisationId: actor.organisationId,
      studentId,
      guardianPersonId: gPersonId,
      relationship: body.relationship,
      verified: true,
      active: true,
      canReceiveNotices: true,
      linkedAt: now,
    };

    await store.updateDataset({
      ...ds,
      people: nextPeople,
      roleGrants: nextGrants,
      guardianLinks: [...ds.guardianLinks, link],
    });
    await store.updateAuth({ ...auth, credentials: nextCreds });
    return { handled: true, status: 200, payload: { link } };
  }

  // Add staff
  if (method === 'POST' && pathname === '/setup/staff') {
    assertOfficeOrLeader(actor);
    const body = CreateStaffBody.parse(await readBody());
    const mobile = normalizeMobile(body.mobileNumber);
    const personId = `person_stf_${crypto.randomBytes(4).toString('hex')}`;
    const branchId = body.branchId ?? actor.activeBranchId ?? LAKEVIEW_IDS.branchMadhapur;

    await store.updateDataset({
      ...ds,
      people: [
        ...ds.people,
        {
          id: personId,
          organisationId: actor.organisationId,
          fullName: body.fullName,
          preferredLanguage: 'en',
          active: true,
        },
      ],
      roleGrants: [
        ...ds.roleGrants,
        {
          id: `rg_${personId}`,
          organisationId: actor.organisationId,
          personId,
          role: body.role,
          branchId: body.role === 'owner' ? undefined : branchId,
          context: 'staff',
          active: true,
          grantedAt: now,
        },
      ],
    });
    await store.updateAuth({
      ...auth,
      credentials: [
        ...auth.credentials,
        {
          personId,
          mobileNumber: mobile,
          passwordHash: hashPassword(body.password),
          mustChangePassword: true,
          failedAttempts: 0,
          trustedDeviceIds: [],
        },
      ],
    });
    await store.updateExtended({
      ...ext,
      staffDirectory: [
        ...ext.staffDirectory,
        {
          personId,
          branchId,
          fullName: body.fullName,
          staffCode: `LV-${crypto.randomInt(100, 999)}`,
          department: body.department,
          designation: body.designation,
          employmentType: 'full_time',
          shiftLabel: '08:30 – 16:00',
          joiningDate: date,
          status: 'active',
          assignedClasses: [],
          openIssuesCount: 0,
        },
      ],
    });
    return { handled: true, status: 200, payload: { personId } };
  }

  // Edit / deactivate staff
  const editStaffMatch = /^\/setup\/staff\/([^/]+)$/.exec(pathname);
  if (method === 'POST' && editStaffMatch) {
    assertOfficeOrLeader(actor);
    const personId = decodeURIComponent(editStaffMatch[1]!);
    const body = EditStaffBody.parse(await readBody());
    await store.updateDataset({
      ...ds,
      people: ds.people.map((p) =>
        p.id === personId
          ? { ...p, fullName: body.fullName ?? p.fullName, active: body.active ?? p.active }
          : p,
      ),
      roleGrants: ds.roleGrants.map((g) =>
        g.personId === personId && g.context === 'staff'
          ? { ...g, active: body.active ?? g.active }
          : g,
      ),
    });
    return { handled: true, status: 200, payload: { ok: true } };
  }

  // Add class / section
  if (method === 'POST' && pathname === '/setup/sections') {
    assertOfficeOrLeader(actor);
    const body = CreateSectionBody.parse(await readBody());
    const ay = ds.academicYears.find((y) => y.branchId === body.branchId) ?? ds.academicYears[0]!;
    let grade = ds.grades.find(
      (g) => g.branchId === body.branchId && g.name.toLowerCase() === body.gradeName.toLowerCase(),
    );
    const nextGrades = [...ds.grades];
    if (!grade) {
      const code = body.gradeName.replace(/\D/g, '') || body.gradeName.slice(0, 2).toUpperCase();
      grade = {
        id: `grade_${crypto.randomBytes(4).toString('hex')}`,
        organisationId: actor.organisationId,
        branchId: body.branchId,
        name: body.gradeName,
        code,
        sortOrder: ds.grades.length + 1,
      };
      nextGrades.push(grade);
    }
    const resolvedGrade = grade;
    const sectionName = `${resolvedGrade.code}${body.sectionLabel.toUpperCase()}`;
    const section = {
      id: `sec_${crypto.randomBytes(4).toString('hex')}`,
      organisationId: actor.organisationId,
      branchId: body.branchId,
      academicYearId: ay.id,
      gradeId: resolvedGrade.id,
      name: sectionName,
      sectionLabel: body.sectionLabel.toUpperCase(),
    };
    const nextAssignments = [...ds.teachingAssignments];
    if (body.classTeacherPersonId) {
      nextAssignments.push({
        id: `ta_${crypto.randomBytes(4).toString('hex')}`,
        organisationId: actor.organisationId,
        branchId: body.branchId,
        academicYearId: ay.id,
        sectionId: section.id,
        personId: body.classTeacherPersonId,
        isClassTeacher: true,
        startDate: date,
        active: true,
      });
    }
    await store.updateDataset({
      ...ds,
      grades: nextGrades,
      sections: [...ds.sections, section],
      teachingAssignments: nextAssignments,
    });
    return { handled: true, status: 200, payload: { section } };
  }

  // Assign teacher to section
  const assignSecMatch = /^\/setup\/sections\/([^/]+)\/assign-teacher$/.exec(pathname);
  if (method === 'POST' && assignSecMatch) {
    assertOfficeOrLeader(actor);
    const sectionId = decodeURIComponent(assignSecMatch[1]!);
    const body = AssignTeacherBody.parse(await readBody());
    const section = ds.sections.find((s) => s.id === sectionId);
    if (!section) return { handled: true, status: 404, payload: { error: 'Section not found' } };

    const nextAssignments = ds.teachingAssignments.map((ta) =>
      ta.sectionId === sectionId && ta.isClassTeacher ? { ...ta, active: false } : ta,
    );
    nextAssignments.push({
      id: `ta_${crypto.randomBytes(4).toString('hex')}`,
      organisationId: actor.organisationId,
      branchId: section.branchId,
      academicYearId: section.academicYearId,
      sectionId,
      personId: body.teacherPersonId,
      isClassTeacher: true,
      startDate: date,
      active: true,
    });
    await store.updateDataset({ ...ds, teachingAssignments: nextAssignments });
    return { handled: true, status: 200, payload: { ok: true } };
  }

  // Add subject (adds starter syllabus chapter so subject appears across school immediately)
  if (method === 'POST' && pathname === '/setup/subjects') {
    assertOfficeOrLeader(actor);
    const body = CreateSubjectBody.parse(await readBody());
    const branchId = actor.activeBranchId ?? LAKEVIEW_IDS.branchMadhapur;
    const chapter = {
      id: `syl_${crypto.randomBytes(4).toString('hex')}`,
      organisationId: actor.organisationId,
      branchId,
      gradeCode: body.gradeCode,
      subject: body.name,
      chapterNumber: 1,
      title: `Unit 1 · ${body.name}`,
      status: 'planned' as const,
      includedInNextExam: false,
      updatedAt: now,
    };
    await store.updateExtended({
      ...ext,
      syllabusChapters: [...ext.syllabusChapters, chapter],
    });
    return { handled: true, status: 200, payload: { subject: body.name, chapter } };
  }

  // =========================================================================
  // 2. BULK CSV IMPORT COMMIT (Saves valid rows + returns structured error list)
  // =========================================================================
  if (method === 'POST' && pathname === '/extended/import/commit') {
    assertOfficeOrLeader(actor);
    const body = ImportCommitBody.parse(await readBody());
    const preview = previewStudentCsvImport(ds, body.csvText);
    const targetBranchId = body.branchId ?? actor.activeBranchId ?? LAKEVIEW_IDS.branchMadhapur;

    const nextStudents = [...ds.students];
    const nextEnrolments = [...ds.enrolments];
    const nextPeople = [...ds.people];
    const nextGrants = [...ds.roleGrants];
    const nextLinks = [...ds.guardianLinks];
    const nextCreds = [...auth.credentials];

    let importedCount = 0;
    let updatedCount = 0;
    let skippedCount = 0;
    const errors: Array<{ rowNumber: number; admissionId: string; fullName: string; issue: string }> =
      [];

    for (const row of preview.rows) {
      if (row.status === 'rejected' || row.status === 'needs_review') {
        errors.push({
          rowNumber: row.rowNumber,
          admissionId: row.admissionId,
          fullName: row.fullName,
          issue: row.issue ?? 'Requires review before import',
        });
        continue;
      }
      if (row.status === 'unchanged') {
        skippedCount += 1;
        continue;
      }
      if (row.status === 'changed') {
        const idx = nextStudents.findIndex((s) => s.admissionId === row.admissionId);
        if (idx >= 0) {
          nextStudents[idx] = { ...nextStudents[idx]!, fullName: row.fullName };
          updatedCount += 1;
        }
        continue;
      }
      if (row.status === 'new') {
        const sectionName = `${row.grade}${row.section}`.toUpperCase();
        const section =
          ds.sections.find(
            (s) => s.branchId === targetBranchId && s.name.toUpperCase() === sectionName,
          ) ?? ds.sections.find((s) => s.branchId === targetBranchId) ?? ds.sections[0]!;
        const studentId = `student_imp_${crypto.randomBytes(4).toString('hex')}`;
        const studentPersonId = `person_st_${crypto.randomBytes(4).toString('hex')}`;
        nextPeople.push({
          id: studentPersonId,
          organisationId: actor.organisationId,
          fullName: row.fullName,
          preferredLanguage: row.language === 'te' ? 'te' : 'en',
          active: true,
        });
        nextGrants.push({
          id: `rg_${studentPersonId}`,
          organisationId: actor.organisationId,
          personId: studentPersonId,
          role: 'student',
          branchId: section.branchId,
          context: 'family',
          active: true,
          grantedAt: now,
        });
        nextCreds.push({
          personId: studentPersonId,
          passwordHash: hashPassword(`Temp@${row.admissionId}`),
          mustChangePassword: true,
          failedAttempts: 0,
          trustedDeviceIds: [],
        });
        nextStudents.push({
          id: studentId,
          organisationId: actor.organisationId,
          admissionId: row.admissionId,
          fullName: row.fullName,
          personId: studentPersonId,
          active: true,
        });
        nextEnrolments.push({
          id: `enr_${studentId}`,
          organisationId: actor.organisationId,
          branchId: section.branchId,
          academicYearId: section.academicYearId,
          gradeId: section.gradeId,
          sectionId: section.id,
          studentId,
          rollNumber: row.rollNumber || String(nextEnrolments.length + 1).padStart(2, '0'),
          startDate: date,
          status: 'active',
        });

        if (row.guardianName) {
          const gPersonId = `person_g_${crypto.randomBytes(4).toString('hex')}`;
          nextPeople.push({
            id: gPersonId,
            organisationId: actor.organisationId,
            fullName: row.guardianName,
            preferredLanguage: row.language === 'te' ? 'te' : 'en',
            active: true,
          });
          nextGrants.push({
            id: `rg_${gPersonId}`,
            organisationId: actor.organisationId,
            personId: gPersonId,
            role: 'guardian',
            context: 'family',
            active: true,
            grantedAt: now,
          });
          nextLinks.push({
            id: `gl_${crypto.randomBytes(4).toString('hex')}`,
            organisationId: actor.organisationId,
            studentId,
            guardianPersonId: gPersonId,
            relationship: 'parent',
            verified: false,
            active: true,
            canReceiveNotices: true,
            linkedAt: now,
          });
        }
        importedCount += 1;
      }
    }

    await store.updateDataset({
      ...ds,
      students: nextStudents,
      enrolments: nextEnrolments,
      people: nextPeople,
      roleGrants: nextGrants,
      guardianLinks: nextLinks,
    });
    await store.updateAuth({ ...auth, credentials: nextCreds });

    return {
      handled: true,
      status: 200,
      payload: {
        importedCount,
        updatedCount,
        skippedCount,
        errors,
      },
    };
  }

  // =========================================================================
  // 3. TIMETABLE EDITOR (Office) + WEEK VIEW (Teachers, Students, Parents)
  // =========================================================================
  if (method === 'GET' && pathname === '/timetable/week') {
    const requestedSectionId = searchParams.get('sectionId');
    const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

    let basePeriods = mod.timetable;
    if (requestedSectionId) {
      const targetSec = ds.sections.find((s) => s.id === requestedSectionId);
      if (!targetSec) return { handled: true, status: 404, payload: { error: 'Section not found' } };
      assertCanAccessSectionOrBranch(
        ds,
        actor,
        {
          organisationId: targetSec.organisationId,
          branchId: targetSec.branchId,
          sectionId: targetSec.id,
        },
        date,
      );
      basePeriods = mod.timetable.filter((p) => p.sectionId === requestedSectionId);
    } else if (actor.activeRole === 'teacher') {
      basePeriods = mod.timetable.filter(
        (p) => p.teacherPersonId === actor.personId || p.substitutePersonId === actor.personId,
      );
    } else if (actor.activeRole === 'student') {
      const st = ds.students.find((s) => s.personId === actor.personId);
      const enr = st
        ? ds.enrolments.find((e) => e.studentId === st.id && e.status === 'active')
        : undefined;
      basePeriods = enr ? mod.timetable.filter((p) => p.sectionId === enr.sectionId) : [];
    } else if (actor.activeRole === 'guardian') {
      const linkedIds = ds.guardianLinks
        .filter((l) => l.guardianPersonId === actor.personId && l.active && l.verified)
        .map((l) => l.studentId);
      const allowedSecs = new Set(
        ds.enrolments
          .filter((e) => linkedIds.includes(e.studentId) && e.status === 'active')
          .map((e) => e.sectionId),
      );
      basePeriods = mod.timetable.filter((p) => allowedSecs.has(p.sectionId));
    } else if (actor.activeRole === 'office' || actor.activeRole === 'principal') {
      basePeriods = mod.timetable.filter(
        (p) => !actor.activeBranchId || p.branchId === actor.activeBranchId,
      );
    }

    const sorted = [...basePeriods].sort((a, b) => a.periodNumber - b.periodNumber);
    const week = days.map((day, idx) => ({
      day,
      dayIndex: idx + 1,
      periods: sorted.map((p) => ({
        ...p,
        sectionName: ds.sections.find((s) => s.id === p.sectionId)?.name ?? '',
        teacherName: ds.people.find((x) => x.id === p.teacherPersonId)?.fullName ?? 'Staff',
        substituteName: p.substitutePersonId
          ? ds.people.find((x) => x.id === p.substitutePersonId)?.fullName
          : undefined,
      })),
    }));
    return { handled: true, status: 200, payload: { week } };
  }

  if (method === 'POST' && pathname === '/timetable/periods') {
    assertOfficeOrLeader(actor);
    const body = CreateTimetablePeriodBody.parse(await readBody());
    const section = ds.sections.find((s) => s.id === body.sectionId);
    if (!section) return { handled: true, status: 404, payload: { error: 'Section not found' } };

    // Teacher double-booking clash check
    const clash = mod.timetable.some(
      (p) =>
        !body.isBreak &&
        !p.isBreak &&
        p.startTime === body.startTime &&
        p.sectionId !== body.sectionId &&
        p.teacherPersonId === body.teacherPersonId,
    );
    if (clash) {
      return {
        handled: true,
        status: 409,
        payload: { error: 'Teacher is already assigned to another class at this start time.' },
      };
    }

    const period = TimetablePeriodSchema.parse({
      id: `tt_${crypto.randomBytes(4).toString('hex')}`,
      organisationId: actor.organisationId,
      branchId: section.branchId,
      sectionId: section.id,
      date,
      periodNumber: body.periodNumber,
      startTime: body.startTime,
      endTime: body.endTime,
      subject: body.subject,
      teacherPersonId: body.teacherPersonId,
      room: body.room,
      isBreak: body.isBreak,
      needsCover: false,
    });
    await store.updateModules({ ...mod, timetable: [...mod.timetable, period] });
    return { handled: true, status: 200, payload: { period } };
  }

  const delPeriodMatch = /^\/timetable\/periods\/([^/]+)$/.exec(pathname);
  if (method === 'DELETE' && delPeriodMatch) {
    assertOfficeOrLeader(actor);
    const periodId = decodeURIComponent(delPeriodMatch[1]!);
    await store.updateModules({
      ...mod,
      timetable: mod.timetable.filter((p) => p.id !== periodId),
    });
    return { handled: true, status: 200, payload: { ok: true } };
  }

  // =========================================================================
  // 4. CREATE EXAMS & CREATE FEE STRUCTURES / DISCOUNTS / DUE DATES
  // =========================================================================
  if (method === 'POST' && pathname === '/staff/exams/create') {
    if (actor.activeContext !== 'staff') throw new AccessDeniedError();
    const body = CreateExamSheetBody.parse(await readBody());
    const section = ds.sections.find((s) => s.id === body.sectionId);
    if (!section) return { handled: true, status: 404, payload: { error: 'Section not found' } };

    const sheet = ExamSheetDefinitionSchema.parse({
      id: `exam_${crypto.randomBytes(4).toString('hex')}`,
      organisationId: actor.organisationId,
      branchId: section.branchId,
      sectionId: section.id,
      examName: body.examName,
      subject: body.subject,
      maxMarks: body.maxMarks,
      examDate: body.examDate,
    });
    await store.updateModules({ ...mod, examSheets: [sheet, ...mod.examSheets] });
    return { handled: true, status: 200, payload: { examSheet: sheet } };
  }

  if (method === 'POST' && pathname === '/staff/fees/create') {
    assertOfficeOrLeader(actor);
    const body = CreateFeeStructureBody.parse(await readBody());
    const targetStudentIds = body.studentId
      ? [body.studentId]
      : body.sectionId
        ? ds.enrolments
            .filter((e) => e.sectionId === body.sectionId && e.status === 'active')
            .map((e) => e.studentId)
        : [];
    if (targetStudentIds.length === 0) {
      return {
        handled: true,
        status: 400,
        payload: { error: 'Choose a student or a class section with active students.' },
      };
    }

    const created = targetStudentIds.map((sid) => {
      const enr = ds.enrolments.find((e) => e.studentId === sid && e.status === 'active');
      return FeeLedgerItemSchema.parse({
        id: `fee_${crypto.randomBytes(4).toString('hex')}`,
        organisationId: actor.organisationId,
        branchId: enr?.branchId ?? actor.activeBranchId ?? LAKEVIEW_IDS.branchMadhapur,
        studentId: sid,
        feeHead: body.feeHead,
        termLabel: body.termLabel,
        dueDate: body.dueDate,
        billedAmount: body.billedAmount,
        concessionAmount: Math.min(body.concessionAmount, body.billedAmount),
        paidAmount: 0,
      });
    });

    await store.updateModules({ ...mod, feeLedger: [...created, ...mod.feeLedger] });
    return { handled: true, status: 200, payload: { createdCount: created.length, items: created } };
  }

  // =========================================================================
  // 5. REAL FILE / NOTE / PDF / PHOTO UPLOADS & RETRIEVAL
  // =========================================================================
  if (method === 'POST' && pathname === '/extended/files/upload') {
    if (actor.activeContext !== 'staff') throw new AccessDeniedError();
    const body = FileUploadBody.parse(await readBody());
    const section = ds.sections.find((s) => s.id === body.sectionId);
    if (!section) return { handled: true, status: 404, payload: { error: 'Section not found' } };
    assertCanAccessSectionOrBranch(
      ds,
      actor,
      { organisationId: section.organisationId, branchId: section.branchId, sectionId: section.id },
      date,
    );

    const byteSize = Buffer.byteLength(body.contentBase64, 'base64');
    if (byteSize > 5 * 1024 * 1024) {
      return { handled: true, status: 400, payload: { error: 'File exceeds 5 MB limit.' } };
    }
    const sizeLabel =
      byteSize >= 1024 * 1024
        ? `${(byteSize / (1024 * 1024)).toFixed(1)} MB`
        : `${Math.max(1, Math.round(byteSize / 1024))} KB`;

    const uploaded = await store.addUploadedFile({
      organisationId: actor.organisationId,
      branchId: section.branchId,
      sectionId: section.id,
      kind: body.kind,
      fileName: body.fileName,
      mimeType: body.mimeType,
      sizeBytes: byteSize,
      contentBase64: body.contentBase64,
      uploadedByPersonId: actor.personId,
      createdAt: now,
    });

    if (body.kind === 'photo') {
      await store.updateExtended({
        ...ext,
        photoAlbums: [
          {
            id: uploaded.id,
            organisationId: actor.organisationId,
            branchId: section.branchId,
            sectionId: section.id,
            title: body.title,
            eventDate: date,
            photoCount: 1,
            storageMb: Math.max(0.1, Number((byteSize / (1024 * 1024)).toFixed(2))),
            mediaConsentVerified: true,
            removalRequestedBy: [],
          },
          ...ext.photoAlbums,
        ],
      });
    } else {
      const res = addStudyResource(ext, {
        organisationId: actor.organisationId,
        branchId: section.branchId,
        sectionId: section.id,
        subject: body.subject,
        chapterTitle: body.chapterTitle,
        title: body.title,
        fileType: body.kind === 'pdf' ? 'pdf' : 'note',
        fileSizeLabel: `${sizeLabel} · ${uploaded.id}`,
        summary: body.summary,
        uploadedByPersonId: actor.personId,
        now,
      });
      await store.updateExtended(res.ext);
    }

    return {
      handled: true,
      status: 200,
      payload: {
        fileId: uploaded.id,
        fileName: uploaded.fileName,
        sizeBytes: uploaded.sizeBytes,
      },
    };
  }

  const fileGetMatch = /^\/extended\/files\/([^/]+)$/.exec(pathname);
  if (method === 'GET' && fileGetMatch) {
    const fileId = decodeURIComponent(fileGetMatch[1]!);
    const file = store.getUploadedFiles().find((f) => f.id === fileId);
    if (!file) {
      return { handled: true, status: 404, payload: { error: 'File not found' } };
    }
    assertCanAccessSectionOrBranch(
      ds,
      actor,
      {
        organisationId: file.organisationId,
        branchId: file.branchId,
        sectionId: file.sectionId,
      },
      date,
    );
    const textPreview = file.mimeType.startsWith('text/')
      ? Buffer.from(file.contentBase64, 'base64').toString('utf8')
      : undefined;
    return {
      handled: true,
      status: 200,
      payload: {
        id: file.id,
        fileName: file.fileName,
        mimeType: file.mimeType,
        kind: file.kind,
        sizeBytes: file.sizeBytes,
        contentBase64: file.contentBase64,
        textPreview,
      },
    };
  }

  // =========================================================================
  // 6. FAMILY MONTHLY ATTENDANCE HISTORY + RECEIPT & REPORT CARD DOWNLOADS
  // =========================================================================
  const attHistMatch = /^\/family\/students\/([^/]+)\/attendance-history$/.exec(pathname);
  if (method === 'GET' && attHistMatch) {
    const studentId = decodeURIComponent(attHistMatch[1]!);
    assertCanViewStudent(ds, actor, studentId, date);
    const monthPrefix = searchParams.get('month') ?? date.slice(0, 7);

    const entries = ds.registerEntries
      .filter((e) => e.studentId === studentId && e.date.startsWith(monthPrefix))
      .sort((a, b) => b.date.localeCompare(a.date));

    // Always include the current day's computed attendance if in the requested month
    const todayAtt = computeStudentDayAttendance(ds, studentId, date);
    const byDate = new Map(entries.map((e) => [e.date, e.status]));
    if (todayAtt && date.startsWith(monthPrefix) && !byDate.has(date)) {
      byDate.set(date, todayAtt.status);
    }

    const days = Array.from(byDate.entries())
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([dayDate, status]) => ({ date: dayDate, status }));

    const counts = {
      present: days.filter((d) => d.status === 'present').length,
      late: days.filter((d) => d.status === 'late').length,
      absent: days.filter((d) => d.status === 'absent').length,
      approvedLeave: days.filter((d) => d.status === 'approved_leave').length,
    };

    return {
      handled: true,
      status: 200,
      payload: { month: monthPrefix, counts, days },
    };
  }

  const rcptDownMatch = /^\/family\/receipts\/([^/]+)\/download$/.exec(pathname);
  if (method === 'GET' && rcptDownMatch) {
    if (actor.activeRole === 'student') {
      throw new AccessDeniedError('Fee receipts are visible only to guardians and authorized staff.');
    }
    const receiptId = decodeURIComponent(rcptDownMatch[1]!);
    const receipt = mod.feeReceipts.find((r) => r.id === receiptId);
    if (!receipt) return { handled: true, status: 404, payload: { error: 'Receipt not found' } };
    assertCanViewStudent(ds, actor, receipt.studentId, date);

    const student = ds.students.find((s) => s.id === receipt.studentId);
    const branch = ds.branches.find((b) => b.id === receipt.branchId);
    const org = ds.organisations.find((o) => o.id === actor.organisationId) ?? ds.organisations[0];
    const textContent = [
      `${org?.displayName ?? 'SchoolChapter'} — OFFICIAL FEE RECEIPT`,
      `Receipt No: ${receipt.receiptNumber}`,
      `Branch: ${branch?.name ?? ''}`,
      `Student: ${student?.fullName ?? ''} (Admission ID: ${student?.admissionId ?? ''})`,
      `Amount Paid: ${formatINR(receipt.amount)}`,
      `Mode: ${receipt.mode.toUpperCase()}${receipt.reference ? ` · Ref: ${receipt.reference}` : ''}`,
      `Paid On: ${receipt.paidAt.slice(0, 10)}`,
    ].join('\n');

    return {
      handled: true,
      status: 200,
      payload: {
        fileName: `${receipt.receiptNumber}.txt`,
        mimeType: 'text/plain',
        textContent,
      },
    };
  }

  const rcDownMatch = /^\/family\/students\/([^/]+)\/report-card\/download$/.exec(pathname);
  if (method === 'GET' && rcDownMatch) {
    const studentId = decodeURIComponent(rcDownMatch[1]!);
    assertCanViewStudent(ds, actor, studentId, date);
    const student = ds.students.find((s) => s.id === studentId)!;
    const enr = ds.enrolments.find((e) => e.studentId === studentId && e.status === 'active');
    const sec = enr ? ds.sections.find((s) => s.id === enr.sectionId) : undefined;
    const published = mod.examMarks.filter(
      (m) => m.studentId === studentId && m.status === 'published',
    );
    const org = ds.organisations.find((o) => o.id === actor.organisationId) ?? ds.organisations[0];
    const lines = [
      `${org?.displayName ?? 'SchoolChapter'} — PUBLISHED REPORT CARD`,
      `Student: ${student.fullName} (Admission ID: ${student.admissionId})`,
      `Class: ${sec?.name ?? ''} · Generated: ${formatSchoolDate(date, 'en')}`,
      '----------------------------------------',
      ...(published.length === 0
        ? ['No published exam marks yet.']
        : published.map((m) =>
            `${m.examName} · ${m.subject}: ${
              m.outcome === 'scored' ? `${m.marksObtained}/${m.maxMarks}` : m.outcome.toUpperCase()
            }${m.remark ? ` (${m.remark})` : ''}`,
          )),
    ];
    return {
      handled: true,
      status: 200,
      payload: {
        fileName: `ReportCard-${student.admissionId}.txt`,
        mimeType: 'text/plain',
        textContent: lines.join('\n'),
        publishedCount: published.length,
      },
    };
  }

  return { handled: false };
}
