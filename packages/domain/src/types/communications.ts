import { z } from 'zod';
import {
  AttendanceStatusSchema,
} from './attendance.js';
import {
  IdempotencyKeySchema,
  IsoTimestampSchema,
  RoleSchema,
  SchoolDateSchema,
} from './common.js';

export const NoticeTypeSchema = z.enum(['absence', 'absence_correction']);
export type NoticeType = z.infer<typeof NoticeTypeSchema>;

export const NoticeDeliveryStatusSchema = z.enum([
  'queued',
  'sent',
  'cancelled',
  'failed',
  'suppressed',
]);
export type NoticeDeliveryStatus = z.infer<typeof NoticeDeliveryStatusSchema>;

export const NoticeSchema = z
  .object({
    id: z.string().min(1),
    organisationId: z.string().min(1),
    branchId: z.string().min(1),
    studentId: z.string().min(1),
    registerId: z.string().min(1),
    registerEntryId: z.string().min(1),
    guardianPersonId: z.string().min(1),
    date: SchoolDateSchema,
    type: NoticeTypeSchema,
    deliveryStatus: NoticeDeliveryStatusSchema,
    schoolName: z.string().min(1),
    studentDisplayName: z.string().min(1),
    /** Populated for absence_correction notices (e.g. "late", "present"). */
    correctedToStatus: AttendanceStatusSchema.optional(),
    createdAt: IsoTimestampSchema,
    /** Earliest timestamp the notice may be sent (createdAt + 5 minutes for absence notices). */
    sendAfter: IsoTimestampSchema,
    sentAt: IsoTimestampSchema.optional(),
    cancelledAt: IsoTimestampSchema.optional(),
    cancelReason: z.string().min(1).optional(),
    /** Links a correction notice to the original delivered absence notice. */
    linkedNoticeId: z.string().min(1).optional(),
    idempotencyKey: IdempotencyKeySchema,
  })
  .strict();
export type Notice = z.infer<typeof NoticeSchema>;

export const AcknowledgementActionSchema = z.enum([
  'acknowledged',
  'callback_requested',
  'error_reported',
]);
export type AcknowledgementAction = z.infer<typeof AcknowledgementActionSchema>;

export const AcknowledgementSchema = z
  .object({
    id: z.string().min(1),
    organisationId: z.string().min(1),
    branchId: z.string().min(1),
    noticeId: z.string().min(1),
    studentId: z.string().min(1),
    guardianPersonId: z.string().min(1),
    action: AcknowledgementActionSchema,
    note: z.string().trim().max(500).optional(),
    occurredAt: IsoTimestampSchema,
    idempotencyKey: IdempotencyKeySchema,
  })
  .strict();
export type Acknowledgement = z.infer<typeof AcknowledgementSchema>;

export const FollowUpReasonSchema = z.enum([
  'absence_unanswered',
  'callback_requested',
  'error_reported',
  'incomplete_register',
]);
export type FollowUpReason = z.infer<typeof FollowUpReasonSchema>;

export const FollowUpStatusSchema = z.enum([
  'awaiting_response',
  'acknowledged',
  'callback_requested',
  'error_reported',
  'assigned',
  'closed',
]);
export type FollowUpStatus = z.infer<typeof FollowUpStatusSchema>;

export const FollowUpSchema = z
  .object({
    id: z.string().min(1),
    organisationId: z.string().min(1),
    branchId: z.string().min(1),
    sectionId: z.string().min(1),
    studentId: z.string().min(1).optional(),
    registerId: z.string().min(1),
    noticeId: z.string().min(1).optional(),
    date: SchoolDateSchema,
    reason: FollowUpReasonSchema,
    status: FollowUpStatusSchema,
    assignedToPersonId: z.string().min(1).optional(),
    callOutcome: z.string().trim().max(500).optional(),
    createdAt: IsoTimestampSchema,
    updatedAt: IsoTimestampSchema,
    closedAt: IsoTimestampSchema.optional(),
    closedByPersonId: z.string().min(1).optional(),
  })
  .strict();
export type FollowUp = z.infer<typeof FollowUpSchema>;

export const AuditEventSchema = z
  .object({
    id: z.string().min(1),
    organisationId: z.string().min(1),
    branchId: z.string().min(1).optional(),
    actorPersonId: z.string().min(1),
    actorRole: RoleSchema,
    action: z.string().min(1),
    entityType: z.string().min(1),
    entityId: z.string().min(1),
    summary: z.string().min(1),
    reason: z.string().min(1).optional(),
    occurredAt: IsoTimestampSchema,
    idempotencyKey: IdempotencyKeySchema,
  })
  .strict();
export type AuditEvent = z.infer<typeof AuditEventSchema>;
