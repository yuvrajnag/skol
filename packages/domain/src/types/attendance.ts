import { z } from 'zod';
import {
  IdempotencyKeySchema,
  IsoTimestampSchema,
  RoleSchema,
  SchoolDateSchema,
  SyncStatusSchema,
} from './common.js';

export const AttendanceStatusSchema = z.enum([
  'unmarked',
  'present',
  'late',
  'absent',
  'approved_leave',
]);
export type AttendanceStatus = z.infer<typeof AttendanceStatusSchema>;

export const RegisterStatusSchema = z.enum(['draft', 'incomplete', 'submitted']);
export type RegisterStatus = z.infer<typeof RegisterStatusSchema>;

export const RegisterSchema = z
  .object({
    id: z.string().min(1),
    organisationId: z.string().min(1),
    branchId: z.string().min(1),
    academicYearId: z.string().min(1),
    sectionId: z.string().min(1),
    date: SchoolDateSchema,
    status: RegisterStatusSchema,
    syncStatus: SyncStatusSchema,
    /** Optimistic concurrency version to avoid silently overwriting a newer confirmed register. */
    version: z.number().int().min(1),
    submittedByPersonId: z.string().min(1).optional(),
    submittedAt: IsoTimestampSchema.optional(),
    updatedAt: IsoTimestampSchema,
    lastIdempotencyKey: IdempotencyKeySchema,
  })
  .strict();
export type Register = z.infer<typeof RegisterSchema>;

export const RegisterEntrySchema = z
  .object({
    id: z.string().min(1),
    organisationId: z.string().min(1),
    branchId: z.string().min(1),
    registerId: z.string().min(1),
    sectionId: z.string().min(1),
    studentId: z.string().min(1),
    date: SchoolDateSchema,
    status: AttendanceStatusSchema,
    markedByPersonId: z.string().min(1).optional(),
    markedAt: IsoTimestampSchema.optional(),
    updatedAt: IsoTimestampSchema,
  })
  .strict();
export type RegisterEntry = z.infer<typeof RegisterEntrySchema>;

export const RegisterRevisionSchema = z
  .object({
    id: z.string().min(1),
    organisationId: z.string().min(1),
    branchId: z.string().min(1),
    registerId: z.string().min(1),
    registerEntryId: z.string().min(1),
    studentId: z.string().min(1),
    date: SchoolDateSchema,
    previousStatus: AttendanceStatusSchema,
    newStatus: AttendanceStatusSchema,
    actorPersonId: z.string().min(1),
    actorRole: RoleSchema,
    reason: z.string().trim().min(3, 'A clear reason is required for corrections'),
    occurredAt: IsoTimestampSchema,
    idempotencyKey: IdempotencyKeySchema,
  })
  .strict();
export type RegisterRevision = z.infer<typeof RegisterRevisionSchema>;
