import {
  AccessDeniedError,
  ActorContext,
  SchoolDataset,
  SchoolDate,
  SchoolModulesData,
  assertCanViewStudent,
} from '@schoolchapter/domain';

/**
 * Returns true iff `targetOrgId` matches the signed-in session's organisation AND
 * (for branch-scoped roles) `targetBranchId` is either org-wide (undefined) or equals `actor.activeBranchId`.
 */
export function isInActorOrgAndBranch(
  actor: ActorContext,
  targetOrgId: string | undefined,
  targetBranchId?: string,
): boolean {
  if (!targetOrgId || targetOrgId !== actor.organisationId) {
    return false;
  }
  if (actor.activeRole === 'owner') {
    return true;
  }
  const branchScope = actor.activeBranchId ?? null;
  return !branchScope || !targetBranchId || targetBranchId === branchScope;
}

/** Returns the set of branch IDs belonging strictly to `organisationId`. */
export function getOrgBranchIds(ds: SchoolDataset, organisationId: string): Set<string> {
  return new Set(ds.branches.filter((b) => b.organisationId === organisationId).map((b) => b.id));
}

/** Returns the actor's active branch or the first branch belonging to the actor's organisation (never another school's branch). */
export function getDefaultBranchIdForOrg(
  ds: SchoolDataset,
  actor: ActorContext,
): string | undefined {
  if (actor.activeBranchId) {
    const owned = ds.branches.find(
      (b) => b.id === actor.activeBranchId && b.organisationId === actor.organisationId,
    );
    if (owned) return owned.id;
  }
  return ds.branches.find((b) => b.organisationId === actor.organisationId)?.id;
}

/** Enforces that `branchId` belongs to the actor's organisation and (for non-owner) the actor's active branch. */
export function assertBranchInActorScope(
  ds: SchoolDataset,
  actor: ActorContext,
  branchId: string,
): void {
  const branch = ds.branches.find((b) => b.id === branchId);
  if (!branch || branch.organisationId !== actor.organisationId) {
    throw new AccessDeniedError('Branch belongs to a different school organisation.');
  }
  if (actor.activeRole !== 'owner' && actor.activeBranchId && branch.id !== actor.activeBranchId) {
    throw new AccessDeniedError('Access denied for another branch.');
  }
}

/** Enforces that `personId` belongs to the actor's organisation. */
export function assertPersonInActorOrg(
  ds: SchoolDataset,
  actor: ActorContext,
  personId: string,
): void {
  const person = ds.people.find((p) => p.id === personId);
  if (!person || person.organisationId !== actor.organisationId) {
    throw new AccessDeniedError('Person belongs to a different school organisation.');
  }
}

/**
 * Enforces org + branch scoping on a student record (including deactivated students during setup edits).
 */
export function assertStudentInActorOrgAndBranch(
  ds: SchoolDataset,
  actor: ActorContext,
  studentId: string,
): void {
  const student = ds.students.find((s) => s.id === studentId);
  if (!student || student.organisationId !== actor.organisationId) {
    throw new AccessDeniedError('Student belongs to a different school organisation.');
  }
  if (actor.activeRole === 'owner') return;
  const enr =
    ds.enrolments.find(
      (e) => e.studentId === studentId && e.organisationId === actor.organisationId && e.status === 'active',
    ) ??
    ds.enrolments.find(
      (e) => e.studentId === studentId && e.organisationId === actor.organisationId,
    );
  if (enr && actor.activeBranchId && enr.branchId !== actor.activeBranchId) {
    throw new AccessDeniedError('Student belongs to another branch.');
  }
}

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
    (e) =>
      e.studentId === studentId &&
      e.organisationId === actor.organisationId &&
      e.status === 'active',
  );
  const lesson = mod.lessons.find(
    (l) => l.id === lessonPostId && l.organisationId === actor.organisationId,
  );
  if (!enr || !lesson || lesson.sectionId !== enr.sectionId) {
    throw new AccessDeniedError('Lesson does not belong to this student’s class section.');
  }
}
