import { z } from 'zod';
import {
  IsoTimestampSchema,
  LanguageCodeSchema,
  RoleSchema,
  SchoolDateSchema,
  WorkspaceContextSchema,
} from './common';

export const PersonSchema = z
  .object({
    id: z.string().min(1),
    organisationId: z.string().min(1),
    fullName: z.string().min(1),
    preferredLanguage: LanguageCodeSchema,
    /** Placeholder label only in Milestone 1 (never real phone numbers). */
    contactLabel: z.string().min(1).optional(),
    active: z.boolean(),
  })
  .strict();
export type Person = z.infer<typeof PersonSchema>;

export const RoleGrantSchema = z
  .object({
    id: z.string().min(1),
    organisationId: z.string().min(1),
    personId: z.string().min(1),
    role: RoleSchema,
    /** Present for branch-scoped roles (teacher, office, principal). Omitted for org-wide owner or guardian. */
    branchId: z.string().min(1).optional(),
    context: WorkspaceContextSchema,
    active: z.boolean(),
    grantedAt: IsoTimestampSchema,
    revokedAt: IsoTimestampSchema.optional(),
  })
  .strict();
export type RoleGrant = z.infer<typeof RoleGrantSchema>;

export const TeachingAssignmentSchema = z
  .object({
    id: z.string().min(1),
    organisationId: z.string().min(1),
    branchId: z.string().min(1),
    academicYearId: z.string().min(1),
    sectionId: z.string().min(1),
    personId: z.string().min(1),
    isClassTeacher: z.boolean(),
    startDate: SchoolDateSchema,
    endDate: SchoolDateSchema.optional(),
    active: z.boolean(),
  })
  .strict();
export type TeachingAssignment = z.infer<typeof TeachingAssignmentSchema>;

/**
 * Minimal student identity record.
 * Strictly forbids Aadhaar, religion, caste, biometrics, location, or medical fields.
 */
export const StudentSchema = z
  .object({
    id: z.string().min(1),
    organisationId: z.string().min(1),
    /** Stored as text so leading zeros (e.g. "00071") are preserved. */
    admissionId: z.string().min(1),
    fullName: z.string().min(1),
    preferredName: z.string().min(1).optional(),
    /** Optional link to the student's own login Person (when student sign-in is active). */
    personId: z.string().min(1).optional(),
    active: z.boolean(),
  })
  .strict();
export type Student = z.infer<typeof StudentSchema>;

export const EnrolmentStatusSchema = z.enum(['active', 'transferred', 'withdrawn']);
export type EnrolmentStatus = z.infer<typeof EnrolmentStatusSchema>;

export const EnrolmentSchema = z
  .object({
    id: z.string().min(1),
    organisationId: z.string().min(1),
    branchId: z.string().min(1),
    academicYearId: z.string().min(1),
    studentId: z.string().min(1),
    gradeId: z.string().min(1),
    sectionId: z.string().min(1),
    /** Stored as text (e.g. "02", "09") for consistent display and sorting. */
    rollNumber: z.string().min(1),
    startDate: SchoolDateSchema,
    endDate: SchoolDateSchema.optional(),
    status: EnrolmentStatusSchema,
  })
  .strict();
export type Enrolment = z.infer<typeof EnrolmentSchema>;

export const GuardianLinkSchema = z
  .object({
    id: z.string().min(1),
    organisationId: z.string().min(1),
    studentId: z.string().min(1),
    guardianPersonId: z.string().min(1),
    relationship: z.enum(['parent', 'guardian']),
    verified: z.boolean(),
    active: z.boolean(),
    canReceiveNotices: z.boolean(),
    linkedAt: IsoTimestampSchema,
    revokedAt: IsoTimestampSchema.optional(),
  })
  .strict();
export type GuardianLink = z.infer<typeof GuardianLinkSchema>;
