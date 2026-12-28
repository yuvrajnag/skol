import { SchoolDataset } from '../fixtures/lakeview.js';
import {
  AttendanceStatus,
  IsoTimestamp,
  Register,
  RegisterStatus,
  SchoolDate,
  SyncStatus,
} from '../types/index.js';

export interface AttendanceCounts {
  enrolled: number;
  present: number;
  late: number;
  absent: number;
  approvedLeave: number;
  unmarked: number;
  /** present + late */
  attending: number;
  /** present + late + absent (rate denominator; excludes approvedLeave and unmarked) */
  markedForRate: number;
  /** null when markedForRate === 0 (display as "—", never "0%"). */
  ratePercent: number | null;
}

export interface SectionAttendanceSummary {
  sectionId: string;
  branchId: string;
  sectionName: string;
  gradeName: string;
  classTeacherPersonId?: string;
  registerId?: string;
  registerStatus: 'not_submitted' | RegisterStatus;
  syncStatus?: SyncStatus;
  counts: AttendanceCounts;
  updatedAt?: IsoTimestamp;
}

export interface BranchAttendanceSummary {
  branchId: string;
  branchName: string;
  branchCode: string;
  sectionsTotal: number;
  registersSubmitted: number;
  registersIncomplete: number;
  registersNotSubmitted: number;
  counts: AttendanceCounts;
  sections: SectionAttendanceSummary[];
}

export interface OrganisationAttendanceSummary {
  organisationId: string;
  organisationName: string;
  date: SchoolDate;
  branches: BranchAttendanceSummary[];
  sectionsTotal: number;
  registersSubmitted: number;
  registersIncomplete: number;
  registersNotSubmitted: number;
  counts: AttendanceCounts;
}

export function buildAttendanceCounts(input: {
  enrolled: number;
  present: number;
  late: number;
  absent: number;
  approvedLeave: number;
  unmarked: number;
}): AttendanceCounts {
  const attending = input.present + input.late;
  const markedForRate = input.present + input.late + input.absent;
  const ratePercent =
    markedForRate === 0 ? null : Number(((attending / markedForRate) * 100).toFixed(2));
  return {
    ...input,
    attending,
    markedForRate,
    ratePercent,
  };
}

export function sumAttendanceCounts(items: readonly AttendanceCounts[]): AttendanceCounts {
  let enrolled = 0;
  let present = 0;
  let late = 0;
  let absent = 0;
  let approvedLeave = 0;
  let unmarked = 0;

  for (const c of items) {
    enrolled += c.enrolled;
    present += c.present;
    late += c.late;
    absent += c.absent;
    approvedLeave += c.approvedLeave;
    unmarked += c.unmarked;
  }

  // Group/branch rates always derive from summed raw counts, never an average of child percentages.
  return buildAttendanceCounts({
    enrolled,
    present,
    late,
    absent,
    approvedLeave,
    unmarked,
  });
}

function isCountedInDashboards(register: Register | undefined): register is Register {
  if (!register) return false;
  if (register.syncStatus !== 'synced') return false;
  if (register.status === 'draft') return false;
  return true;
}

function isActiveEnrolmentOnDate(
  startDate: SchoolDate,
  endDate: SchoolDate | undefined,
  date: SchoolDate,
): boolean {
  if (date < startDate) return false;
  if (endDate && date > endDate) return false;
  return true;
}

export function computeSectionAttendanceSummary(
  dataset: SchoolDataset,
  sectionId: string,
  date: SchoolDate,
): SectionAttendanceSummary {
  const section = dataset.sections.find((s) => s.id === sectionId);
  if (!section) {
    throw new Error(`Section not found: ${sectionId}`);
  }
  const grade = dataset.grades.find((g) => g.id === section.gradeId);

  const activeEnrolments = dataset.enrolments.filter(
    (e) =>
      e.organisationId === section.organisationId &&
      e.sectionId === sectionId &&
      e.status === 'active' &&
      isActiveEnrolmentOnDate(e.startDate, e.endDate, date),
  );

  const register = dataset.registers.find(
    (r) =>
      r.organisationId === section.organisationId &&
      r.sectionId === sectionId &&
      r.date === date,
  );

  if (!isCountedInDashboards(register)) {
    return {
      sectionId: section.id,
      branchId: section.branchId,
      sectionName: section.name,
      gradeName: grade?.name ?? section.name,
      classTeacherPersonId: section.classTeacherPersonId,
      registerStatus: 'not_submitted',
      counts: buildAttendanceCounts({
        enrolled: activeEnrolments.length,
        present: 0,
        late: 0,
        absent: 0,
        approvedLeave: 0,
        unmarked: activeEnrolments.length,
      }),
    };
  }

  const entriesByStudent = new Map(
    dataset.registerEntries
      .filter((entry) => entry.registerId === register.id)
      .map((entry) => [entry.studentId, entry.status]),
  );

  let present = 0;
  let late = 0;
  let absent = 0;
  let approvedLeave = 0;
  let unmarked = 0;

  for (const enrolment of activeEnrolments) {
    const status: AttendanceStatus = entriesByStudent.get(enrolment.studentId) ?? 'unmarked';
    switch (status) {
      case 'present':
        present += 1;
        break;
      case 'late':
        late += 1;
        break;
      case 'absent':
        absent += 1;
        break;
      case 'approved_leave':
        approvedLeave += 1;
        break;
      case 'unmarked':
        unmarked += 1;
        break;
    }
  }

  return {
    sectionId: section.id,
    branchId: section.branchId,
    sectionName: section.name,
    gradeName: grade?.name ?? section.name,
    classTeacherPersonId: section.classTeacherPersonId,
    registerId: register.id,
    registerStatus: register.status,
    syncStatus: register.syncStatus,
    counts: buildAttendanceCounts({
      enrolled: activeEnrolments.length,
      present,
      late,
      absent,
      approvedLeave,
      unmarked,
    }),
    updatedAt: register.updatedAt,
  };
}

export function computeBranchAttendanceSummary(
  dataset: SchoolDataset,
  branchId: string,
  date: SchoolDate,
): BranchAttendanceSummary {
  const branch = dataset.branches.find((b) => b.id === branchId);
  if (!branch) {
    throw new Error(`Branch not found: ${branchId}`);
  }

  const branchSections = dataset.sections.filter(
    (s) => s.organisationId === branch.organisationId && s.branchId === branchId,
  );

  const sections = branchSections.map((s) => computeSectionAttendanceSummary(dataset, s.id, date));
  const registersSubmitted = sections.filter((s) => s.registerStatus === 'submitted').length;
  const registersIncomplete = sections.filter((s) => s.registerStatus === 'incomplete').length;
  const registersNotSubmitted = sections.filter((s) => s.registerStatus === 'not_submitted').length;

  return {
    branchId: branch.id,
    branchName: branch.name,
    branchCode: branch.code,
    sectionsTotal: sections.length,
    registersSubmitted,
    registersIncomplete,
    registersNotSubmitted,
    counts: sumAttendanceCounts(sections.map((s) => s.counts)),
    sections,
  };
}

export function computeOrganisationAttendanceSummary(
  dataset: SchoolDataset,
  organisationId: string,
  date: SchoolDate,
): OrganisationAttendanceSummary {
  const org = dataset.organisations.find((o) => o.id === organisationId);
  if (!org) {
    throw new Error(`Organisation not found: ${organisationId}`);
  }

  const activeBranches = dataset.branches.filter(
    (b) => b.organisationId === organisationId && b.active,
  );

  const branches = activeBranches.map((b) => computeBranchAttendanceSummary(dataset, b.id, date));

  return {
    organisationId: org.id,
    organisationName: org.displayName,
    date,
    branches,
    sectionsTotal: branches.reduce((acc, b) => acc + b.sectionsTotal, 0),
    registersSubmitted: branches.reduce((acc, b) => acc + b.registersSubmitted, 0),
    registersIncomplete: branches.reduce((acc, b) => acc + b.registersIncomplete, 0),
    registersNotSubmitted: branches.reduce((acc, b) => acc + b.registersNotSubmitted, 0),
    counts: sumAttendanceCounts(branches.map((b) => b.counts)),
  };
}

export interface StudentDayAttendance {
  studentId: string;
  sectionId: string;
  branchId: string;
  date: SchoolDate;
  status: AttendanceStatus;
  registerStatus: 'not_submitted' | RegisterStatus;
  isRegisterSynced: boolean;
  updatedAt?: IsoTimestamp;
}

/**
 * Returns a student's effective day attendance for guardian/leadership views.
 * Unsynced registers and drafts are never exposed as confirmed attendance.
 */
export function computeStudentDayAttendance(
  dataset: SchoolDataset,
  studentId: string,
  date: SchoolDate,
): StudentDayAttendance | null {
  const enrolment = dataset.enrolments.find(
    (e) =>
      e.studentId === studentId &&
      e.status === 'active' &&
      isActiveEnrolmentOnDate(e.startDate, e.endDate, date),
  );
  if (!enrolment) return null;

  const register = dataset.registers.find(
    (r) =>
      r.organisationId === enrolment.organisationId &&
      r.sectionId === enrolment.sectionId &&
      r.date === date,
  );

  if (!isCountedInDashboards(register)) {
    return {
      studentId,
      sectionId: enrolment.sectionId,
      branchId: enrolment.branchId,
      date,
      status: 'unmarked',
      registerStatus: 'not_submitted',
      isRegisterSynced: false,
    };
  }

  const entry = dataset.registerEntries.find(
    (e) => e.registerId === register.id && e.studentId === studentId,
  );

  return {
    studentId,
    sectionId: enrolment.sectionId,
    branchId: enrolment.branchId,
    date,
    status: entry?.status ?? 'unmarked',
    registerStatus: register.status,
    isRegisterSynced: true,
    updatedAt: entry?.updatedAt ?? register.updatedAt,
  };
}
