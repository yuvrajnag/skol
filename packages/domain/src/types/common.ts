import { z } from 'zod';

/** Local school date in YYYY-MM-DD (Asia/Kolkata calendar date). */
export const SchoolDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected YYYY-MM-DD local school date');
export type SchoolDate = z.infer<typeof SchoolDateSchema>;

/** ISO-8601 UTC or offset timestamp string. */
export const IsoTimestampSchema = z.string().datetime({ offset: true });
export type IsoTimestamp = z.infer<typeof IsoTimestampSchema>;

/** Non-empty idempotency key so retries produce a single effect. */
export const IdempotencyKeySchema = z.string().min(8).max(160);
export type IdempotencyKey = z.infer<typeof IdempotencyKeySchema>;

export const LanguageCodeSchema = z.enum(['en', 'te']);
export type LanguageCode = z.infer<typeof LanguageCodeSchema>;

export const RoleSchema = z.enum([
  'teacher',
  'office',
  'principal',
  'owner',
  'support',
  'guardian',
  'student',
]);
export type Role = z.infer<typeof RoleSchema>;

export const WorkspaceContextSchema = z.enum(['staff', 'family']);
export type WorkspaceContext = z.infer<typeof WorkspaceContextSchema>;

export const SyncStatusSchema = z.enum(['synced', 'pending_sync', 'failed']);
export type SyncStatus = z.infer<typeof SyncStatusSchema>;

export const DEFAULT_TIMEZONE = 'Asia/Kolkata' as const;
export const DEFAULT_CURRENCY = 'INR' as const;
