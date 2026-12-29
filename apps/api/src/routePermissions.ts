import {
  AccessDeniedError,
  ActorContext,
  SchoolDataset,
  SchoolDate,
  SchoolModulesData,
  assertCanViewStudent,
} from '@schoolchapter/domain';

/**
 * Enforces strict org + branch + section/student scoping on any section- or branch-owned
 * resource (uploaded files, timetables, photo albums, calendar events, study resources).
 */
export function assertCanAccessSectionOrBranch(
  ds: SchoolDataset,
  actor: ActorContext,
  target: {
    organisationId: string;
    branchId?: string;
    sectionId?: string;
  },
  date: SchoolDate,
): void {
  if (target.organisationId !== actor.organisationId) {
    throw new AccessDeniedError('Resource belongs to a different school organisation.');
  }

  const resolvedBranchId =
    target.branchId ??
    (target.sectionId ? ds.sections.find((s) => s.id === target.sectionId)?.branchId : undefined);

  if (actor.activeRole === 'owner') {
    return;
  }

  if (actor.activeRole === 'principal' || actor.activeRole === 'office') {
    if (resolvedBranchId && actor.activeBranchId && resolvedBranchId !== actor.activeBranchId) {
      throw new AccessDeniedError('Access denied for another branch.');
    }
    return;
  }

  if (actor.activeRole === 'teacher') {
    if (target.sectionId) {
      const assigned = ds.teachingAssignments.some(
        (ta) =>
          ta.organisationId === actor.organisationId &&
          ta.personId === actor.personId &&
          ta.sectionId === target.sectionId &&
          ta.active &&
          ta.startDate <= date &&
          (!ta.endDate || ta.endDate >= date),
      );
      if (!assigned) {
        throw new AccessDeniedError('Teacher is not assigned to this class section.');
      }
      return;
    }
    if (resolvedBranchId && actor.activeBranchId && resolvedBranchId !== actor.activeBranchId) {
      throw new AccessDeniedError('Teacher cannot access another branch.');
    }
    return;
  }

  if (actor.activeRole === 'guardian') {
    const linkedStudentIds = ds.guardianLinks
      .filter(
        (l) =>
          l.organisationId === actor.organisationId &&
          l.guardianPersonId === actor.personId &&
          l.active &&
          l.verified,
      )
      .map((l) => l.studentId);

    const allowedEnrolments = ds.enrolments.filter(
      (e) =>
        linkedStudentIds.includes(e.studentId) &&
        e.status === 'active' &&
        e.startDate <= date &&
        (!e.endDate || e.endDate >= date),
    );

    if (target.sectionId) {
      if (!allowedEnrolments.some((e) => e.sectionId === target.sectionId)) {
        throw new AccessDeniedError('Guardian has no linked student in this class section.');
      }
      return;
    }
    if (resolvedBranchId) {
      if (!allowedEnrolments.some((e) => e.branchId === resolvedBranchId)) {
        throw new AccessDeniedError('Guardian has no linked student in this branch.');
      }
      return;
    }
    return;
  }

  if (actor.activeRole === 'student') {
    const ownStudent = ds.students.find(
      (s) => s.organisationId === actor.organisationId && s.personId === actor.personId && s.active,
    );
    if (!ownStudent) throw new AccessDeniedError();
    const enr = ds.enrolments.find(
      (e) =>
        e.studentId === ownStudent.id &&
        e.status === 'active' &&
        e.startDate <= date &&
        (!e.endDate || e.endDate >= date),
    );
    if (!enr) throw new AccessDeniedError();
    if (target.sectionId && enr.sectionId !== target.sectionId) {
      throw new AccessDeniedError('Student cannot access files or schedules of another class.');
    }
    if (resolvedBranchId && enr.branchId !== resolvedBranchId) {
      throw new AccessDeniedError('Student cannot access another branch.');
    }
    return;
  }

  throw new AccessDeniedError();
}

/**
 * Verifies the actor can access `studentId` AND that `lessonPostId` belongs to that student's
 * active enrolled section (blocking cross-section homework submission/toggle spoofing).
 */
export function assertCanAccessStudentLesson(
  ds: SchoolDataset,
  mod: SchoolModulesData,
  actor: ActorContext,
  studentId: string,
  lessonPostId: string,
  date: SchoolDate,
): void {
  assertCanViewStudent(ds, actor, studentId, date);
  const enr = ds.enrolments.find(
    (e) => e.studentId === studentId && e.status === 'active',
  );
  const lesson = mod.lessons.find((l) => l.id === lessonPostId);
  if (!enr || !lesson || lesson.sectionId !== enr.sectionId) {
    throw new AccessDeniedError('Lesson does not belong to this student’s class section.');
  }
}
