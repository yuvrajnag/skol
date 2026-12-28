import { SchoolDataset } from '../fixtures/lakeview';
import {
  Notice,
  Role,
  SchoolDate,
  WorkspaceContext,
} from '../types/index';

export interface ActorContext {
  organisationId: string;
  personId: string;
  activeContext: WorkspaceContext;
  activeRole: Role;
  activeBranchId?: string;
}

export class AccessDeniedError extends Error {
  readonly code = 'ACCESS_DENIED' as const;

  constructor(message = 'You do not have permission to access this record.') {
    super(message);
    this.name = 'AccessDeniedError';
  }
}

/** Checks that the actor currently holds an active matching RoleGrant in the same organisation. */
export function hasActiveGrant(dataset: SchoolDataset, actor: ActorContext): boolean {
  const person = dataset.people.find(
    (p) => p.id === actor.personId && p.organisationId === actor.organisationId && p.active,
  );
  if (!person) return false;

  return dataset.roleGrants.some((grant) => {
    if (!grant.active) return false;
    if (grant.organisationId !== actor.organisationId) return false;
    if (grant.personId !== actor.personId) return false;
    if (grant.role !== actor.activeRole) return false;
    if (grant.context !== actor.activeContext) return false;
    if (grant.role === 'teacher' || grant.role === 'office' || grant.role === 'principal') {
      return Boolean(actor.activeBranchId) && grant.branchId === actor.activeBranchId;
    }
    return true;
  });
}

function isEnrolmentActiveOnDate(
  startDate: SchoolDate,
  endDate: SchoolDate | undefined,
  date?: SchoolDate,
): boolean {
  if (!date) return true;
  if (date < startDate) return false;
  if (endDate && date > endDate) return false;
  return true;
}

export function getAssignedSectionIdsForTeacher(
  dataset: SchoolDataset,
  actor: ActorContext,
  date?: SchoolDate,
): string[] {
  if (actor.activeContext !== 'staff' || actor.activeRole !== 'teacher') {
    return [];
  }
  if (!hasActiveGrant(dataset, actor)) {
    return [];
  }
  return dataset.teachingAssignments
    .filter((ta) => {
      if (!ta.active) return false;
      if (ta.organisationId !== actor.organisationId) return false;
      if (ta.branchId !== actor.activeBranchId) return false;
      if (ta.personId !== actor.personId) return false;
      return isEnrolmentActiveOnDate(ta.startDate, ta.endDate, date);
    })
    .map((ta) => ta.sectionId);
}

export function getLinkedStudentIdsForGuardian(
  dataset: SchoolDataset,
  actor: ActorContext,
): string[] {
  if (actor.activeContext !== 'family' || actor.activeRole !== 'guardian') {
    return [];
  }
  if (!hasActiveGrant(dataset, actor)) {
    return [];
  }
  return dataset.guardianLinks
    .filter(
      (link) =>
        link.active &&
        link.verified &&
        link.organisationId === actor.organisationId &&
        link.guardianPersonId === actor.personId,
    )
    .map((link) => link.studentId);
}

/** Returns the student's own studentId when signed in with the read-only student role. */
export function getOwnStudentIdForStudentActor(
  dataset: SchoolDataset,
  actor: ActorContext,
): string | null {
  if (actor.activeContext !== 'family' || actor.activeRole !== 'student') {
    return null;
  }
  if (!hasActiveGrant(dataset, actor)) {
    return null;
  }
  const own = dataset.students.find(
    (s) =>
      s.active &&
      s.organisationId === actor.organisationId &&
      s.personId === actor.personId,
  );
  return own?.id ?? null;
}

export function canViewOrganisationOverview(dataset: SchoolDataset, actor: ActorContext): boolean {
  if (!hasActiveGrant(dataset, actor)) return false;
  return actor.activeContext === 'staff' && actor.activeRole === 'owner';
}

export function canViewBranch(
  dataset: SchoolDataset,
  actor: ActorContext,
  branchId: string,
): boolean {
  if (!hasActiveGrant(dataset, actor)) return false;
  const branch = dataset.branches.find(
    (b) => b.id === branchId && b.organisationId === actor.organisationId && b.active,
  );
  if (!branch) return false;

  if (actor.activeContext !== 'staff') return false;
  if (actor.activeRole === 'owner') return true;
  if (actor.activeRole === 'principal' || actor.activeRole === 'office') {
    return actor.activeBranchId === branchId;
  }
  return false;
}

export function canViewSection(
  dataset: SchoolDataset,
  actor: ActorContext,
  sectionId: string,
  date?: SchoolDate,
): boolean {
  if (!hasActiveGrant(dataset, actor)) return false;
  const section = dataset.sections.find(
    (s) => s.id === sectionId && s.organisationId === actor.organisationId,
  );
  if (!section) return false;

  if (actor.activeContext !== 'staff') return false;
  if (actor.activeRole === 'owner') return true;
  if (actor.activeRole === 'principal' || actor.activeRole === 'office') {
    return section.branchId === actor.activeBranchId;
  }
  if (actor.activeRole === 'teacher') {
    const assigned = getAssignedSectionIdsForTeacher(dataset, actor, date);
    return assigned.includes(sectionId);
  }
  return false;
}

export function canEditRegister(
  dataset: SchoolDataset,
  actor: ActorContext,
  sectionId: string,
  date?: SchoolDate,
): boolean {
  if (!hasActiveGrant(dataset, actor)) return false;
  if (actor.activeContext !== 'staff' || actor.activeRole !== 'teacher') return false;
  const section = dataset.sections.find(
    (s) => s.id === sectionId && s.organisationId === actor.organisationId,
  );
  if (!section) return false;
  const assigned = getAssignedSectionIdsForTeacher(dataset, actor, date);
  return assigned.includes(sectionId);
}

export function canViewStudent(
  dataset: SchoolDataset,
  actor: ActorContext,
  studentId: string,
  date?: SchoolDate,
): boolean {
  if (!hasActiveGrant(dataset, actor)) return false;
  const student = dataset.students.find(
    (s) => s.id === studentId && s.organisationId === actor.organisationId && s.active,
  );
  if (!student) return false;

  if (actor.activeContext === 'family' && actor.activeRole === 'guardian') {
    return getLinkedStudentIdsForGuardian(dataset, actor).includes(studentId);
  }
  if (actor.activeContext === 'family' && actor.activeRole === 'student') {
    return getOwnStudentIdForStudentActor(dataset, actor) === studentId;
  }

  if (actor.activeContext !== 'staff') return false;
  if (actor.activeRole === 'owner') return true;

  const activeEnrolments = dataset.enrolments.filter(
    (e) =>
      e.organisationId === actor.organisationId &&
      e.studentId === studentId &&
      e.status === 'active' &&
      isEnrolmentActiveOnDate(e.startDate, e.endDate, date),
  );

  if (actor.activeRole === 'principal' || actor.activeRole === 'office') {
    return activeEnrolments.some((e) => e.branchId === actor.activeBranchId);
  }
  if (actor.activeRole === 'teacher') {
    const assigned = getAssignedSectionIdsForTeacher(dataset, actor, date);
    return activeEnrolments.some((e) => assigned.includes(e.sectionId));
  }
  return false;
}

export function canManageFollowUp(
  dataset: SchoolDataset,
  actor: ActorContext,
  branchId: string,
): boolean {
  if (!hasActiveGrant(dataset, actor)) return false;
  const branch = dataset.branches.find(
    (b) => b.id === branchId && b.organisationId === actor.organisationId,
  );
  if (!branch) return false;
  return (
    actor.activeContext === 'staff' &&
    actor.activeRole === 'office' &&
    actor.activeBranchId === branchId
  );
}

export function canAcknowledgeNotice(
  dataset: SchoolDataset,
  actor: ActorContext,
  notice: Notice,
): boolean {
  if (!hasActiveGrant(dataset, actor)) return false;
  if (actor.activeContext !== 'family' || actor.activeRole !== 'guardian') return false;
  if (notice.organisationId !== actor.organisationId) return false;
  if (notice.guardianPersonId !== actor.personId) return false;
  if (notice.deliveryStatus !== 'sent') return false;
  return getLinkedStudentIdsForGuardian(dataset, actor).includes(notice.studentId);
}

/**
 * Students NEVER see guardian notices.
 * Guardians see notices only for their linked children; staff see them only for students they may view.
 */
export function canViewGuardianNotices(
  dataset: SchoolDataset,
  actor: ActorContext,
  studentId: string,
  date?: SchoolDate,
): boolean {
  if (!hasActiveGrant(dataset, actor)) return false;
  if (actor.activeRole === 'student') return false;
  return canViewStudent(dataset, actor, studentId, date);
}

export function assertCanViewOrganisationOverview(
  dataset: SchoolDataset,
  actor: ActorContext,
): void {
  if (!canViewOrganisationOverview(dataset, actor)) {
    throw new AccessDeniedError('Only the school owner can view organisation-wide totals.');
  }
}

export function assertCanViewBranch(
  dataset: SchoolDataset,
  actor: ActorContext,
  branchId: string,
): void {
  if (!canViewBranch(dataset, actor, branchId)) {
    throw new AccessDeniedError('You do not have access to this branch.');
  }
}

export function assertCanViewSection(
  dataset: SchoolDataset,
  actor: ActorContext,
  sectionId: string,
  date?: SchoolDate,
): void {
  if (!canViewSection(dataset, actor, sectionId, date)) {
    throw new AccessDeniedError('You do not have access to this class section.');
  }
}

export function assertCanEditRegister(
  dataset: SchoolDataset,
  actor: ActorContext,
  sectionId: string,
  date?: SchoolDate,
): void {
  if (!canEditRegister(dataset, actor, sectionId, date)) {
    throw new AccessDeniedError('Only the assigned teacher can edit this register.');
  }
}

export function assertCanViewStudent(
  dataset: SchoolDataset,
  actor: ActorContext,
  studentId: string,
  date?: SchoolDate,
): void {
  if (!canViewStudent(dataset, actor, studentId, date)) {
    throw new AccessDeniedError('You do not have access to this student record.');
  }
}

export function assertCanManageFollowUp(
  dataset: SchoolDataset,
  actor: ActorContext,
  branchId: string,
): void {
  if (!canManageFollowUp(dataset, actor, branchId)) {
    throw new AccessDeniedError('Only branch office staff can manage this follow-up.');
  }
}

export function assertCanAcknowledgeNotice(
  dataset: SchoolDataset,
  actor: ActorContext,
  notice: Notice,
): void {
  if (!canAcknowledgeNotice(dataset, actor, notice)) {
    throw new AccessDeniedError('You cannot respond to this notice.');
  }
}

export function assertCanViewGuardianNotices(
  dataset: SchoolDataset,
  actor: ActorContext,
  studentId: string,
  date?: SchoolDate,
): void {
  if (!canViewGuardianNotices(dataset, actor, studentId, date)) {
    throw new AccessDeniedError('You do not have access to guardian notices for this student.');
  }
}
