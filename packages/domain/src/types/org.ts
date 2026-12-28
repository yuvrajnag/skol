import { z } from 'zod';
import { IsoTimestampSchema, LanguageCodeSchema, SchoolDateSchema } from './common.js';

export const OrganisationSchema = z
  .object({
    id: z.string().min(1),
    name: z.string().min(1),
    displayName: z.string().min(1),
    defaultLanguage: LanguageCodeSchema,
    timezone: z.literal('Asia/Kolkata'),
    currency: z.literal('INR'),
    createdAt: IsoTimestampSchema,
  })
  .strict();
export type Organisation = z.infer<typeof OrganisationSchema>;

export const BranchSchema = z
  .object({
    id: z.string().min(1),
    organisationId: z.string().min(1),
    name: z.string().min(1),
    code: z.string().min(1),
    city: z.string().min(1),
    state: z.string().min(1),
    active: z.boolean(),
  })
  .strict();
export type Branch = z.infer<typeof BranchSchema>;

export const AcademicYearSchema = z
  .object({
    id: z.string().min(1),
    organisationId: z.string().min(1),
    branchId: z.string().min(1),
    label: z.string().min(1),
    startDate: SchoolDateSchema,
    endDate: SchoolDateSchema,
    isCurrent: z.boolean(),
  })
  .strict();
export type AcademicYear = z.infer<typeof AcademicYearSchema>;

export const GradeSchema = z
  .object({
    id: z.string().min(1),
    organisationId: z.string().min(1),
    branchId: z.string().min(1),
    name: z.string().min(1),
    code: z.string().min(1),
    sortOrder: z.number().int(),
  })
  .strict();
export type Grade = z.infer<typeof GradeSchema>;

export const SectionSchema = z
  .object({
    id: z.string().min(1),
    organisationId: z.string().min(1),
    branchId: z.string().min(1),
    academicYearId: z.string().min(1),
    gradeId: z.string().min(1),
    name: z.string().min(1),
    sectionLabel: z.string().min(1),
    classTeacherPersonId: z.string().min(1).optional(),
  })
  .strict();
export type Section = z.infer<typeof SectionSchema>;

/** Single-branch schools hide the extra branch layer. */
export function isSingleBranchOrganisation(branches: readonly Branch[]): boolean {
  return branches.filter((b) => b.active).length <= 1;
}
