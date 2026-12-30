import { SchoolDataset } from '../fixtures/lakeview';
import { addMinutes } from '../formatting/india';
import {
  ActorContext,
  assertCanAcknowledgeNotice,
  assertCanEditRegister,
  assertCanManageFollowUp,
} from '../permissions/guards';
import {
  Acknowledgement,
  AcknowledgementAction,
  AcknowledgementSchema,
  AttendanceStatus,
  AuditEventSchema,
  FollowUp,
  FollowUpSchema,
  IdempotencyKey,
  IdempotencyKeySchema,
  IsoTimestamp,
  Notice,
  NoticeSchema,
  Register,
  RegisterEntry,
  RegisterEntrySchema,
  RegisterRevision,
  RegisterRevisionSchema,
  RegisterSchema,
  SchoolDate,
} from '../types/index';

export const NOTICE_CORRECTION_WINDOW_MINUTES = 5;

export class ConflictError extends Error {
  readonly code = 'CONFLICT' as const;

  constructor(message: string) {
    super(message);
    this.name = 'ConflictError';
  }
}

function cloneDataset(dataset: SchoolDataset): SchoolDataset {
  return {
    organisations: [...dataset.organisations],
    branches: [...dataset.branches],
    academicYears: [...dataset.academicYears],
    grades: [...dataset.grades],
    sections: [...dataset.sections],
    people: [...dataset.people],
    roleGrants: [...dataset.roleGrants],
    teachingAssignments: [...dataset.teachingAssignments],
    students: [...dataset.students],
    enrolments: [...dataset.enrolments],
    guardianLinks: [...dataset.guardianLinks],
    registers: [...dataset.registers],
    registerEntries: [...dataset.registerEntries],
    registerRevisions: [...dataset.registerRevisions],
    notices: [...dataset.notices],
    acknowledgements: [...dataset.acknowledgements],
    followUps: [...dataset.followUps],
    auditEvents: [...dataset.auditEvents],
  };
}

function hasIdempotencyKey(
  dataset: SchoolDataset,
  key: IdempotencyKey,
  organisationId?: string,
): boolean {
  return dataset.auditEvents.some(
    (e) =>
      e.idempotencyKey === key &&
      (!organisationId || e.organisationId === organisationId),
  );
}

function getActiveSectionEnrolments(dataset: SchoolDataset, sectionId: string, date: SchoolDate) {
  return dataset.enrolments
    .filter(
      (e) =>
        e.sectionId === sectionId &&
        e.status === 'active' &&
        e.startDate <= date &&
        (!e.endDate || e.endDate >= date),
    )
    .sort((a, b) => a.rollNumber.localeCompare(b.rollNumber, 'en', { numeric: true }));
}

function getEligibleGuardiansForStudent(dataset: SchoolDataset, studentId: string) {
  return dataset.guardianLinks.filter(
    (link) =>
      link.studentId === studentId &&
      link.verified &&
      link.active &&
      link.canReceiveNotices,
  );
}

function formatAttendanceStatusLabel(status: AttendanceStatus): string {
  switch (status) {
    case 'approved_leave':
      return 'approved leave';
    default:
      return status;
  }
}

function queueAbsenceNoticesForSubmittedRegister(
  next: SchoolDataset,
  register: Register,
  now: IsoTimestamp,
): Notice[] {
  // Incomplete or unsynced or draft registers NEVER queue guardian absence notices.
  if (register.status !== 'submitted' || register.syncStatus !== 'synced') {
    return [];
  }

  const org = next.organisations.find((o) => o.id === register.organisationId);
  const schoolName = org?.displayName ?? 'School';
  const entries = next.registerEntries.filter((e) => e.registerId === register.id);
  const createdNotices: Notice[] = [];

  for (const entry of entries) {
    // Only unplanned absence creates an absence notice (approved_leave creates none).
    if (entry.status !== 'absent') continue;

    const student = next.students.find((s) => s.id === entry.studentId);
    if (!student) continue;

    const guardianLinks = getEligibleGuardiansForStudent(next, student.id);
    for (const link of guardianLinks) {
      const priorForGuardian = next.notices.filter(
        (n) =>
          n.registerEntryId === entry.id &&
          n.guardianPersonId === link.guardianPersonId,
      );

      // Find the latest non-cancelled/non-suppressed notice for this entry + guardian.
      // If the latest active notice is already an absence notice (queued or sent), skip
      // so double-submitting never creates a duplicate notice.
      // If the latest notice was an absence_correction (or all prior notices were cancelled),
      // queue a NEW unique absence notice linked to the earlier sent notice.
      const latestActive = [...priorForGuardian]
        .reverse()
        .find((n) => n.deliveryStatus !== 'cancelled' && n.deliveryStatus !== 'suppressed');

      if (latestActive && latestActive.type === 'absence') {
        continue;
      }

      const latestSent = [...priorForGuardian]
        .reverse()
        .find((n) => n.deliveryStatus === 'sent');

      const seq = priorForGuardian.length + 1;
      const uniqueNoticeId = `notice_absence_${entry.id}_${link.guardianPersonId}_${seq}`;

      const notice = NoticeSchema.parse({
        id: uniqueNoticeId,
        organisationId: register.organisationId,
        branchId: register.branchId,
        studentId: student.id,
        registerId: register.id,
        registerEntryId: entry.id,
        guardianPersonId: link.guardianPersonId,
        date: register.date,
        type: 'absence',
        deliveryStatus: 'queued',
        schoolName,
        studentDisplayName: student.preferredName ?? student.fullName,
        createdAt: now,
        sendAfter: addMinutes(now, NOTICE_CORRECTION_WINDOW_MINUTES),
        linkedNoticeId: latestSent?.id,
        idempotencyKey: uniqueNoticeId,
      });
      next.notices.push(notice);
      createdNotices.push(notice);
    }
  }

  return createdNotices;
}

function upsertIncompleteRegisterFollowUp(
  next: SchoolDataset,
  register: Register,
  now: IsoTimestamp,
): void {
  const existingIdx = next.followUps.findIndex(
    (f) => f.registerId === register.id && f.reason === 'incomplete_register',
  );

  if (register.status === 'incomplete' && register.syncStatus === 'synced') {
    if (existingIdx === -1) {
      next.followUps.push(
        FollowUpSchema.parse({
          id: `followup_incomplete_${register.id}`,
          organisationId: register.organisationId,
          branchId: register.branchId,
          sectionId: register.sectionId,
          registerId: register.id,
          date: register.date,
          reason: 'incomplete_register',
          status: 'awaiting_response',
          createdAt: now,
          updatedAt: now,
        }),
      );
    }
  } else if (register.status === 'submitted' && register.syncStatus === 'synced') {
    if (existingIdx !== -1) {
      const existing = next.followUps[existingIdx]!;
      if (existing.status !== 'closed') {
        next.followUps[existingIdx] = FollowUpSchema.parse({
          ...existing,
          status: 'closed',
          callOutcome: 'Full register submitted',
          updatedAt: now,
          closedAt: now,
        });
      }
    }
  }
}

export interface SaveDraftInput {
  sectionId: string;
  date: SchoolDate;
  statusesByStudentId: Record<string, AttendanceStatus>;
  now: IsoTimestamp;
}

/**
 * Saves an in-progress register draft locally so it survives closing the app.
 * Never counts in dashboards and never sends notices.
 */
export function saveRegisterDraft(
  dataset: SchoolDataset,
  actor: ActorContext,
  input: SaveDraftInput,
): { dataset: SchoolDataset; register: Register } {
  assertCanEditRegister(dataset, actor, input.sectionId, input.date);

  const section = dataset.sections.find(
    (s) => s.id === input.sectionId && s.organisationId === actor.organisationId,
  );
  if (!section) {
    throw new Error(`Section not found: ${input.sectionId}`);
  }

  const next = cloneDataset(dataset);
  const enrolments = getActiveSectionEnrolments(next, input.sectionId, input.date);
  const registerId = `reg_${input.sectionId}_${input.date}`;

  const existingIdx = next.registers.findIndex((r) => r.id === registerId);
  const existing = existingIdx >= 0 ? next.registers[existingIdx] : undefined;

  if (existing && existing.status !== 'draft') {
    throw new ConflictError(
      'This register is already submitted or incomplete. Use a correction with a reason instead.',
    );
  }

  const register = RegisterSchema.parse({
    id: registerId,
    organisationId: section.organisationId,
    branchId: section.branchId,
    academicYearId: section.academicYearId,
    sectionId: section.id,
    date: input.date,
    status: 'draft',
    syncStatus: 'pending_sync',
    version: existing ? existing.version : 1,
    updatedAt: input.now,
    lastIdempotencyKey: `draft_${registerId}_${input.now}`,
  });

  if (existingIdx >= 0) {
    next.registers[existingIdx] = register;
  } else {
    next.registers.push(register);
  }

  for (const enrolment of enrolments) {
    const status = input.statusesByStudentId[enrolment.studentId] ?? 'unmarked';
    const entryId = `entry_${registerId}_${enrolment.studentId}`;
    const entryIdx = next.registerEntries.findIndex((e) => e.id === entryId);
    const entry = RegisterEntrySchema.parse({
      id: entryId,
      organisationId: section.organisationId,
      branchId: section.branchId,
      registerId,
      sectionId: section.id,
      studentId: enrolment.studentId,
      date: input.date,
      status,
      markedByPersonId: status === 'unmarked' ? undefined : actor.personId,
      markedAt: status === 'unmarked' ? undefined : input.now,
      updatedAt: input.now,
    });
    if (entryIdx >= 0) {
      next.registerEntries[entryIdx] = entry;
    } else {
      next.registerEntries.push(entry);
    }
  }

  return { dataset: next, register };
}

export interface SubmitRegisterInput {
  sectionId: string;
  date: SchoolDate;
  statusesByStudentId: Record<string, AttendanceStatus>;
  idempotencyKey: IdempotencyKey;
  now: IsoTimestamp;
  offline: boolean;
  expectedVersion?: number;
}

export interface SubmitRegisterResult {
  dataset: SchoolDataset;
  register: Register;
  createdNotices: Notice[];
  wasDuplicate: boolean;
}

/**
 * Submits (or saves as incomplete) a section register.
 * - Idempotent by idempotencyKey AND by existing register identity.
 * - If offline: stores as pending_sync; excluded from dashboards and queues no notices.
 * - If partial (any student unmarked): saves as incomplete; visible to Office, queues no guardian notices.
 * - If complete and online: saves as submitted + synced and queues absence notices (5-min window).
 */
export function submitRegister(
  dataset: SchoolDataset,
  actor: ActorContext,
  input: SubmitRegisterInput,
): SubmitRegisterResult {
  assertCanEditRegister(dataset, actor, input.sectionId, input.date);
  IdempotencyKeySchema.parse(input.idempotencyKey);

  const registerId = `reg_${input.sectionId}_${input.date}`;

  // Replay protection via idempotency key (scoped to the actor's organisation).
  if (hasIdempotencyKey(dataset, input.idempotencyKey, actor.organisationId)) {
    const existingReg = dataset.registers.find(
      (r) => r.id === registerId && r.organisationId === actor.organisationId,
    );
    if (existingReg) {
      return {
        dataset,
        register: existingReg,
        createdNotices: [],
        wasDuplicate: true,
      };
    }
  }

  const section = dataset.sections.find(
    (s) => s.id === input.sectionId && s.organisationId === actor.organisationId,
  );
  if (!section) {
    throw new Error(`Section not found: ${input.sectionId}`);
  }

  const next = cloneDataset(dataset);
  const existingIdx = next.registers.findIndex((r) => r.id === registerId);
  const existing = existingIdx >= 0 ? next.registers[existingIdx] : undefined;

  // Prevent silently overwriting a newer confirmed register (Brief §6).
  if (
    existing &&
    input.expectedVersion !== undefined &&
    existing.syncStatus === 'synced' &&
    existing.version > input.expectedVersion
  ) {
    throw new ConflictError(
      'A newer confirmed version of this register exists. Review the latest register before updating.',
    );
  }

  // If already submitted and synced with identical statuses, treat double-submit as idempotent no-op.
  if (existing && existing.status === 'submitted' && existing.syncStatus === 'synced') {
    const enrolmentsCheck = getActiveSectionEnrolments(next, input.sectionId, input.date);
    const sameStatuses = enrolmentsCheck.every((enr) => {
      const currentEntry = next.registerEntries.find(
        (e) => e.registerId === registerId && e.studentId === enr.studentId,
      );
      const incoming = input.statusesByStudentId[enr.studentId] ?? 'unmarked';
      return currentEntry?.status === incoming;
    });
    if (sameStatuses) {
      return {
        dataset,
        register: existing,
        createdNotices: [],
        wasDuplicate: true,
      };
    }
    throw new ConflictError(
      'This register is already submitted. To change an entry, record a correction with a reason.',
    );
  }

  const enrolments = getActiveSectionEnrolments(next, input.sectionId, input.date);
  const hasUnmarked = enrolments.some(
    (e) => (input.statusesByStudentId[e.studentId] ?? 'unmarked') === 'unmarked',
  );

  const registerStatus: Register['status'] = hasUnmarked ? 'incomplete' : 'submitted';
  const syncStatus: Register['syncStatus'] = input.offline ? 'pending_sync' : 'synced';
  const nextVersion = existing ? existing.version + 1 : 1;

  const register = RegisterSchema.parse({
    id: registerId,
    organisationId: section.organisationId,
    branchId: section.branchId,
    academicYearId: section.academicYearId,
    sectionId: section.id,
    date: input.date,
    status: registerStatus,
    syncStatus,
    version: nextVersion,
    submittedByPersonId: actor.personId,
    submittedAt: input.now,
    updatedAt: input.now,
    lastIdempotencyKey: input.idempotencyKey,
  });

  if (existingIdx >= 0) {
    next.registers[existingIdx] = register;
  } else {
    next.registers.push(register);
  }

  for (const enrolment of enrolments) {
    const status = input.statusesByStudentId[enrolment.studentId] ?? 'unmarked';
    const entryId = `entry_${registerId}_${enrolment.studentId}`;
    const entryIdx = next.registerEntries.findIndex((e) => e.id === entryId);
    const entry = RegisterEntrySchema.parse({
      id: entryId,
      organisationId: section.organisationId,
      branchId: section.branchId,
      registerId,
      sectionId: section.id,
      studentId: enrolment.studentId,
      date: input.date,
      status,
      markedByPersonId: status === 'unmarked' ? undefined : actor.personId,
      markedAt: status === 'unmarked' ? undefined : input.now,
      updatedAt: input.now,
    });
    if (entryIdx >= 0) {
      next.registerEntries[entryIdx] = entry;
    } else {
      next.registerEntries.push(entry);
    }
  }

  const createdNotices = queueAbsenceNoticesForSubmittedRegister(next, register, input.now);
  upsertIncompleteRegisterFollowUp(next, register, input.now);

  next.auditEvents.push(
    AuditEventSchema.parse({
      id: `audit_${register.id}_${next.auditEvents.length + 1}`,
      organisationId: register.organisationId,
      branchId: register.branchId,
      actorPersonId: actor.personId,
      actorRole: actor.activeRole,
      action: input.offline
        ? 'register.saved_offline'
        : register.status === 'incomplete'
          ? 'register.saved_incomplete'
          : 'register.submitted',
      entityType: 'Register',
      entityId: register.id,
      summary: `Register ${register.status} (${register.syncStatus}) for ${section.name} on ${register.date}`,
      occurredAt: input.now,
      idempotencyKey: input.idempotencyKey,
    }),
  );

  return {
    dataset: next,
    register,
    createdNotices,
    wasDuplicate: false,
  };
}

/** Syncs all non-draft registers with syncStatus === 'pending_sync' when connectivity returns. */
export function syncPendingRegisters(
  dataset: SchoolDataset,
  actor: ActorContext,
  now: IsoTimestamp,
): { dataset: SchoolDataset; syncedRegisterIds: string[]; createdNotices: Notice[] } {
  const next = cloneDataset(dataset);
  const syncedRegisterIds: string[] = [];
  const createdNotices: Notice[] = [];

  for (let i = 0; i < next.registers.length; i += 1) {
    const reg = next.registers[i]!;
    if (reg.organisationId !== actor.organisationId) continue;
    if (reg.status === 'draft') continue;
    if (reg.syncStatus !== 'pending_sync') continue;

    const syncedReg = RegisterSchema.parse({
      ...reg,
      syncStatus: 'synced',
      updatedAt: now,
    });
    next.registers[i] = syncedReg;
    syncedRegisterIds.push(syncedReg.id);

    const notices = queueAbsenceNoticesForSubmittedRegister(next, syncedReg, now);
    createdNotices.push(...notices);
    upsertIncompleteRegisterFollowUp(next, syncedReg, now);

    next.auditEvents.push(
      AuditEventSchema.parse({
        id: `audit_sync_${syncedReg.id}_${next.auditEvents.length + 1}`,
        organisationId: syncedReg.organisationId,
        branchId: syncedReg.branchId,
        actorPersonId: actor.personId,
        actorRole: actor.activeRole,
        action: 'register.synced',
        entityType: 'Register',
        entityId: syncedReg.id,
        summary: `Synced pending register ${syncedReg.id} (${syncedReg.status})`,
        occurredAt: now,
        idempotencyKey: `sync_${syncedReg.id}_${syncedReg.lastIdempotencyKey}`,
      }),
    );
  }

  return { dataset: next, syncedRegisterIds, createdNotices };
}

export interface CorrectRegisterEntryInput {
  registerId: string;
  studentId: string;
  newStatus: Exclude<AttendanceStatus, 'unmarked'>;
  reason: string;
  idempotencyKey: IdempotencyKey;
  now: IsoTimestamp;
}

export interface CorrectRegisterEntryResult {
  dataset: SchoolDataset;
  entry: RegisterEntry;
  revision: RegisterRevision;
  cancelledNotices: Notice[];
  correctionNotices: Notice[];
  wasDuplicate: boolean;
}

/**
 * Corrects an attendance entry after submission.
 * - Requires a reason and appends a RegisterRevision (never overwrites history).
 * - If correcting away from absent:
 *   - Cancels any queued (unsent) absence notice.
 *   - Creates a linked correction notice for any already-sent absence notice and preserves both.
 */
export function correctRegisterEntry(
  dataset: SchoolDataset,
  actor: ActorContext,
  input: CorrectRegisterEntryInput,
): CorrectRegisterEntryResult {
  IdempotencyKeySchema.parse(input.idempotencyKey);

  const existingRevision = dataset.registerRevisions.find(
    (rev) =>
      rev.idempotencyKey === input.idempotencyKey &&
      rev.organisationId === actor.organisationId &&
      rev.registerId === input.registerId,
  );
  if (existingRevision) {
    const existingEntry = dataset.registerEntries.find(
      (e) => e.id === existingRevision.registerEntryId,
    )!;
    return {
      dataset,
      entry: existingEntry,
      revision: existingRevision,
      cancelledNotices: [],
      correctionNotices: [],
      wasDuplicate: true,
    };
  }

  const registerIdx = dataset.registers.findIndex((r) => r.id === input.registerId);
  const register = registerIdx >= 0 ? dataset.registers[registerIdx] : undefined;
  if (!register) {
    throw new Error(`Register not found: ${input.registerId}`);
  }
  if (register.organisationId !== actor.organisationId) {
    assertCanEditRegister(dataset, actor, register.sectionId, register.date);
  }
  if (register.status === 'draft') {
    throw new ConflictError('Cannot record a post-submission correction on a draft register.');
  }

  assertCanEditRegister(dataset, actor, register.sectionId, register.date);

  const entryIdx = dataset.registerEntries.findIndex(
    (e) => e.registerId === register.id && e.studentId === input.studentId,
  );
  const entry = entryIdx >= 0 ? dataset.registerEntries[entryIdx] : undefined;
  if (!entry) {
    throw new Error(`Register entry not found for student ${input.studentId}`);
  }

  const revision = RegisterRevisionSchema.parse({
    id: `rev_${entry.id}_${dataset.registerRevisions.length + 1}`,
    organisationId: register.organisationId,
    branchId: register.branchId,
    registerId: register.id,
    registerEntryId: entry.id,
    studentId: entry.studentId,
    date: register.date,
    previousStatus: entry.status,
    newStatus: input.newStatus,
    actorPersonId: actor.personId,
    actorRole: actor.activeRole,
    reason: input.reason,
    occurredAt: input.now,
    idempotencyKey: input.idempotencyKey,
  });

  const next = cloneDataset(dataset);
  const updatedEntry = RegisterEntrySchema.parse({
    ...entry,
    status: input.newStatus,
    markedByPersonId: actor.personId,
    markedAt: input.now,
    updatedAt: input.now,
  });
  next.registerEntries[entryIdx] = updatedEntry;
  next.registerRevisions.push(revision);

  // Check whether an incomplete register is now completely marked.
  const allEntries = next.registerEntries.filter((e) => e.registerId === register.id);
  const stillHasUnmarked = allEntries.some((e) => e.status === 'unmarked');
  const nextRegisterStatus: Register['status'] = stillHasUnmarked ? 'incomplete' : 'submitted';

  const updatedRegister = RegisterSchema.parse({
    ...register,
    status: nextRegisterStatus,
    version: register.version + 1,
    updatedAt: input.now,
    lastIdempotencyKey: input.idempotencyKey,
  });
  next.registers[registerIdx] = updatedRegister;

  const cancelledNotices: Notice[] = [];
  const correctionNotices: Notice[] = [];

  if (updatedRegister.syncStatus === 'synced') {
    const org = next.organisations.find((o) => o.id === register.organisationId);
    const schoolName = org?.displayName ?? 'School';
    const student = next.students.find((s) => s.id === entry.studentId);

    if (entry.status === 'absent' && input.newStatus !== 'absent') {
      const existingCount = next.notices.length;
      let hadSentAbsenceNotice = false;

      for (let i = 0; i < existingCount; i += 1) {
        const notice = next.notices[i]!;
        if (notice.registerEntryId !== entry.id || notice.type !== 'absence') continue;

        if (notice.deliveryStatus === 'queued') {
          // Correction before sending cancels the queued absence notice.
          const cancelled = NoticeSchema.parse({
            ...notice,
            deliveryStatus: 'cancelled',
            cancelledAt: input.now,
            cancelReason: `Corrected to ${formatAttendanceStatusLabel(input.newStatus)}: ${revision.reason}`,
          });
          next.notices[i] = cancelled;
          cancelledNotices.push(cancelled);
        } else if (notice.deliveryStatus === 'sent') {
          // Skip sent absence notices that already have a linked correction notice.
          const alreadyCorrected = next.notices.some(
            (n) => n.type === 'absence_correction' && n.linkedNoticeId === notice.id,
          );
          if (alreadyCorrected) continue;

          hadSentAbsenceNotice = true;
          // Correction after sending keeps the original and creates a linked correction notice
          // if the guardian still has an active verified link.
          const stillEligible = next.guardianLinks.some(
            (l) =>
              l.studentId === entry.studentId &&
              l.guardianPersonId === notice.guardianPersonId &&
              l.verified &&
              l.active &&
              l.canReceiveNotices,
          );
          if (stillEligible) {
            const seq =
              next.notices.filter(
                (n) =>
                  n.registerEntryId === entry.id &&
                  n.guardianPersonId === notice.guardianPersonId,
              ).length + 1;
            const correctionId = `notice_correction_${revision.id}_${notice.guardianPersonId}_${seq}`;
            const correctionNotice = NoticeSchema.parse({
              id: correctionId,
              organisationId: register.organisationId,
              branchId: register.branchId,
              studentId: entry.studentId,
              registerId: register.id,
              registerEntryId: entry.id,
              guardianPersonId: notice.guardianPersonId,
              date: register.date,
              type: 'absence_correction',
              deliveryStatus: 'sent',
              schoolName,
              studentDisplayName:
                student?.preferredName ?? student?.fullName ?? notice.studentDisplayName,
              correctedToStatus: input.newStatus,
              createdAt: input.now,
              sendAfter: input.now,
              sentAt: input.now,
              linkedNoticeId: notice.id,
              idempotencyKey: correctionId,
            });
            next.notices.push(correctionNotice);
            correctionNotices.push(correctionNotice);
          }
        }
      }

      // Resolve or annotate open Office follow-ups when correcting an absent child after notice was sent.
      if (hadSentAbsenceNotice) {
        const correctionNote = `Corrected to ${formatAttendanceStatusLabel(input.newStatus)}`;
        for (let i = 0; i < next.followUps.length; i += 1) {
          const fu = next.followUps[i]!;
          if (
            fu.registerId !== register.id ||
            fu.studentId !== entry.studentId ||
            fu.reason === 'incomplete_register' ||
            fu.status === 'closed'
          ) {
            continue;
          }

          if (fu.status === 'callback_requested' || fu.status === 'error_reported') {
            // Keep callback/error follow-ups open so Office still calls, and show the correction note.
            const mergedOutcome = fu.callOutcome
              ? fu.callOutcome.includes(correctionNote)
                ? fu.callOutcome
                : `${fu.callOutcome}; ${correctionNote}`
              : correctionNote;
            next.followUps[i] = FollowUpSchema.parse({
              ...fu,
              callOutcome: mergedOutcome,
              updatedAt: input.now,
            });
          } else {
            // Auto-resolve awaiting_response / acknowledged / assigned follow-ups.
            next.followUps[i] = FollowUpSchema.parse({
              ...fu,
              status: 'closed',
              callOutcome: correctionNote,
              updatedAt: input.now,
              closedAt: input.now,
              closedByPersonId: actor.personId,
            });
          }
        }
      }
    } else if (entry.status !== 'absent' && input.newStatus === 'absent') {
      // Newly marked absent (or re-marked absent) on a submitted register queues a unique linked absence notice.
      queueAbsenceNoticesForSubmittedRegister(next, updatedRegister, input.now);
    }

    upsertIncompleteRegisterFollowUp(next, updatedRegister, input.now);
  }

  next.auditEvents.push(
    AuditEventSchema.parse({
      id: `audit_rev_${revision.id}`,
      organisationId: register.organisationId,
      branchId: register.branchId,
      actorPersonId: actor.personId,
      actorRole: actor.activeRole,
      action: 'register.entry_corrected',
      entityType: 'RegisterRevision',
      entityId: revision.id,
      summary: `Corrected ${entry.studentId} from ${entry.status} to ${input.newStatus}`,
      reason: revision.reason,
      occurredAt: input.now,
      idempotencyKey: input.idempotencyKey,
    }),
  );

  return {
    dataset: next,
    entry: updatedEntry,
    revision,
    cancelledNotices,
    correctionNotices,
    wasDuplicate: false,
  };
}

/**
 * Dispatches queued notices whose 5-minute correction window has elapsed (or immediately in dev mode).
 * Rechecks current attendance status and guardian link permission at send time (Brief §6, §15, §18).
 */
export function dispatchDueNotices(
  dataset: SchoolDataset,
  now: IsoTimestamp,
  options: { forceImmediate?: boolean } = {},
): { dataset: SchoolDataset; sentNotices: Notice[]; suppressedNotices: Notice[] } {
  const next = cloneDataset(dataset);
  const sentNotices: Notice[] = [];
  const suppressedNotices: Notice[] = [];
  const nowMs = Date.parse(now);

  for (let i = 0; i < next.notices.length; i += 1) {
    const notice = next.notices[i]!;
    if (notice.deliveryStatus !== 'queued') continue;

    const sendAfterMs = Date.parse(notice.sendAfter);
    if (!options.forceImmediate && nowMs < sendAfterMs) continue;

    const register = next.registers.find((r) => r.id === notice.registerId);
    const entry = next.registerEntries.find((e) => e.id === notice.registerEntryId);
    const guardianLink = next.guardianLinks.find(
      (l) =>
        l.studentId === notice.studentId &&
        l.guardianPersonId === notice.guardianPersonId &&
        l.verified &&
        l.active &&
        l.canReceiveNotices,
    );

    if (
      !register ||
      register.status !== 'submitted' ||
      register.syncStatus !== 'synced' ||
      !entry ||
      entry.status !== 'absent'
    ) {
      const suppressed = NoticeSchema.parse({
        ...notice,
        deliveryStatus: 'cancelled',
        cancelledAt: now,
        cancelReason: 'Attendance status is no longer a confirmed absence at send time',
      });
      next.notices[i] = suppressed;
      suppressedNotices.push(suppressed);
      continue;
    }

    if (!guardianLink) {
      const suppressed = NoticeSchema.parse({
        ...notice,
        deliveryStatus: 'suppressed',
        cancelledAt: now,
        cancelReason: 'Guardian link is no longer active or eligible at send time',
      });
      next.notices[i] = suppressed;
      suppressedNotices.push(suppressed);
      continue;
    }

    const sent = NoticeSchema.parse({
      ...notice,
      deliveryStatus: 'sent',
      sentAt: now,
    });
    next.notices[i] = sent;
    sentNotices.push(sent);

    // Ensure an open Office follow-up exists for every sent absence notice.
    // Reopen a previously closed follow-up if the child was marked absent again.
    const exactMatchIdx = next.followUps.findIndex((f) => f.noticeId === sent.id);
    if (exactMatchIdx === -1) {
      const studentFollowUpIdx = next.followUps.findIndex(
        (f) =>
          f.registerId === sent.registerId &&
          f.studentId === sent.studentId &&
          f.reason !== 'incomplete_register',
      );
      if (studentFollowUpIdx >= 0) {
        const existingFu = next.followUps[studentFollowUpIdx]!;
        if (existingFu.status === 'closed') {
          next.followUps[studentFollowUpIdx] = FollowUpSchema.parse({
            ...existingFu,
            noticeId: sent.id,
            reason: 'absence_unanswered',
            status: 'awaiting_response',
            callOutcome: undefined,
            closedAt: undefined,
            closedByPersonId: undefined,
            updatedAt: now,
          });
        } else {
          next.followUps[studentFollowUpIdx] = FollowUpSchema.parse({
            ...existingFu,
            noticeId: sent.id,
            updatedAt: now,
          });
        }
      } else {
        next.followUps.push(
          FollowUpSchema.parse({
            id: `followup_${sent.registerEntryId}`,
            organisationId: sent.organisationId,
            branchId: sent.branchId,
            sectionId: entry.sectionId,
            studentId: sent.studentId,
            registerId: sent.registerId,
            noticeId: sent.id,
            date: sent.date,
            reason: 'absence_unanswered',
            status: 'awaiting_response',
            createdAt: now,
            updatedAt: now,
          }),
        );
      }
    }
  }

  return { dataset: next, sentNotices, suppressedNotices };
}

export interface RespondToNoticeInput {
  noticeId: string;
  action: AcknowledgementAction;
  note?: string;
  idempotencyKey: IdempotencyKey;
  now: IsoTimestamp;
}

/**
 * Guardian responds to a sent notice (Acknowledge, Request a callback, or Report an error).
 * NEVER changes attendance. Updates the linked Office follow-up (stays visible until Office closes it).
 */
export function respondToNotice(
  dataset: SchoolDataset,
  actor: ActorContext,
  input: RespondToNoticeInput,
): { dataset: SchoolDataset; acknowledgement: Acknowledgement; wasDuplicate: boolean } {
  IdempotencyKeySchema.parse(input.idempotencyKey);

  const existingAck = dataset.acknowledgements.find(
    (a) =>
      a.idempotencyKey === input.idempotencyKey &&
      a.organisationId === actor.organisationId &&
      a.guardianPersonId === actor.personId,
  );
  if (existingAck) {
    return { dataset, acknowledgement: existingAck, wasDuplicate: true };
  }

  const notice = dataset.notices.find((n) => n.id === input.noticeId);
  if (!notice) {
    throw new Error(`Notice not found: ${input.noticeId}`);
  }
  assertCanAcknowledgeNotice(dataset, actor, notice);

  const next = cloneDataset(dataset);
  const acknowledgement = AcknowledgementSchema.parse({
    id: `ack_${notice.id}_${next.acknowledgements.length + 1}`,
    organisationId: notice.organisationId,
    branchId: notice.branchId,
    noticeId: notice.id,
    studentId: notice.studentId,
    guardianPersonId: actor.personId,
    action: input.action,
    note: input.note,
    occurredAt: input.now,
    idempotencyKey: input.idempotencyKey,
  });
  next.acknowledgements.push(acknowledgement);

  // Update linked Office follow-up; Acknowledged stays visible until Office explicitly closes it.
  const followUpIdx = next.followUps.findIndex(
    (f) => f.noticeId === notice.id || (f.registerId === notice.registerId && f.studentId === notice.studentId),
  );
  if (followUpIdx >= 0) {
    const existing = next.followUps[followUpIdx]!;
    const nextStatus: FollowUp['status'] =
      input.action === 'callback_requested'
        ? 'callback_requested'
        : input.action === 'error_reported'
          ? 'error_reported'
          : 'acknowledged';
    const nextReason: FollowUp['reason'] =
      input.action === 'callback_requested'
        ? 'callback_requested'
        : input.action === 'error_reported'
          ? 'error_reported'
          : existing.reason;

    next.followUps[followUpIdx] = FollowUpSchema.parse({
      ...existing,
      reason: nextReason,
      status: nextStatus,
      updatedAt: input.now,
    });
  }

  next.auditEvents.push(
    AuditEventSchema.parse({
      id: `audit_${acknowledgement.id}`,
      organisationId: notice.organisationId,
      branchId: notice.branchId,
      actorPersonId: actor.personId,
      actorRole: actor.activeRole,
      action: `notice.${input.action}`,
      entityType: 'Acknowledgement',
      entityId: acknowledgement.id,
      summary: `Guardian recorded ${input.action} on notice ${notice.id}`,
      occurredAt: input.now,
      idempotencyKey: input.idempotencyKey,
    }),
  );

  return { dataset: next, acknowledgement, wasDuplicate: false };
}

export interface UpdateFollowUpInput {
  followUpId: string;
  assignedToPersonId?: string;
  callOutcome?: string;
  close?: boolean;
  idempotencyKey: IdempotencyKey;
  now: IsoTimestamp;
}

/** Office assigns a follow-up, records the call outcome, and/or closes it. */
export function updateFollowUp(
  dataset: SchoolDataset,
  actor: ActorContext,
  input: UpdateFollowUpInput,
): { dataset: SchoolDataset; followUp: FollowUp } {
  IdempotencyKeySchema.parse(input.idempotencyKey);

  const idx = dataset.followUps.findIndex((f) => f.id === input.followUpId);
  const existing = idx >= 0 ? dataset.followUps[idx] : undefined;
  if (!existing) {
    throw new Error(`Follow-up not found: ${input.followUpId}`);
  }
  assertCanManageFollowUp(dataset, actor, existing.branchId);

  const next = cloneDataset(dataset);
  const nextStatus: FollowUp['status'] = input.close
    ? 'closed'
    : input.assignedToPersonId && existing.status === 'awaiting_response'
      ? 'assigned'
      : existing.status;

  const updated = FollowUpSchema.parse({
    ...existing,
    assignedToPersonId: input.assignedToPersonId ?? existing.assignedToPersonId,
    callOutcome: input.callOutcome !== undefined ? input.callOutcome : existing.callOutcome,
    status: nextStatus,
    updatedAt: input.now,
    closedAt: input.close ? input.now : existing.closedAt,
    closedByPersonId: input.close ? actor.personId : existing.closedByPersonId,
  });

  next.followUps[idx] = updated;
  next.auditEvents.push(
    AuditEventSchema.parse({
      id: `audit_fu_${updated.id}_${next.auditEvents.length + 1}`,
      organisationId: updated.organisationId,
      branchId: updated.branchId,
      actorPersonId: actor.personId,
      actorRole: actor.activeRole,
      action: input.close ? 'followup.closed' : 'followup.updated',
      entityType: 'FollowUp',
      entityId: updated.id,
      summary: `Office updated follow-up ${updated.id} -> ${updated.status}`,
      occurredAt: input.now,
      idempotencyKey: input.idempotencyKey,
    }),
  );

  return { dataset: next, followUp: updated };
}
