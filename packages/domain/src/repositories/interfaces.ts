import {
  BranchAttendanceSummary,
  OrganisationAttendanceSummary,
  SectionAttendanceSummary,
  StudentDayAttendance,
} from '../calculations/attendance';
import { SchoolDataset } from '../fixtures/lakeview';
import { ActorContext } from '../permissions/guards';
import {
  CorrectRegisterEntryInput,
  CorrectRegisterEntryResult,
  RespondToNoticeInput,
  SaveDraftInput,
  SubmitRegisterInput,
  SubmitRegisterResult,
  UpdateFollowUpInput,
} from '../rules/attendanceEngine';
import {
  Acknowledgement,
  FollowUp,
  IsoTimestamp,
  Notice,
  Person,
  Register,
  RegisterEntry,
  RegisterRevision,
  SchoolDate,
  Section,
  Student,
} from '../types/index';

export interface SectionRosterRow {
  student: Student;
  rollNumber: string;
  status: RegisterEntry['status'];
  entryId?: string;
}

export interface SectionRegisterDetail {
  section: Section;
  branchName: string;
  gradeName: string;
  date: SchoolDate;
  register?: Register;
  roster: SectionRosterRow[];
  revisions: RegisterRevision[];
}

export interface GuardianChildDayView {
  student: Student;
  branchName: string;
  sectionName: string;
  gradeName: string;
  rollNumber: string;
  attendance: StudentDayAttendance;
  notices: Notice[];
  acknowledgements: Acknowledgement[];
}

/** Read-only student home view — intentionally excludes guardian notices and acknowledgements. */
export interface StudentOwnDayView {
  student: Student;
  branchName: string;
  sectionName: string;
  gradeName: string;
  rollNumber: string;
  attendance: StudentDayAttendance;
}

export interface StudentDetailView {
  student: Student;
  branchName: string;
  sectionName: string;
  gradeName: string;
  rollNumber: string;
  attendance: StudentDayAttendance;
  revisions: RegisterRevision[];
  notices: Notice[];
  acknowledgements: Acknowledgement[];
  followUps: FollowUp[];
}

/**
 * Data access contract used by mobile screens.
 * Milestone 1 provides a local on-device implementation; Milestone 2 swaps in the HTTP API.
 */
export interface SchoolChapterRepository {
  // Teacher
  getTeacherSections(actor: ActorContext, date: SchoolDate): Promise<SectionAttendanceSummary[]>;
  getSectionRegister(
    actor: ActorContext,
    sectionId: string,
    date: SchoolDate,
  ): Promise<SectionRegisterDetail>;
  saveDraft(actor: ActorContext, input: SaveDraftInput): Promise<Register>;
  submitRegister(actor: ActorContext, input: SubmitRegisterInput): Promise<SubmitRegisterResult>;
  correctEntry(
    actor: ActorContext,
    input: CorrectRegisterEntryInput,
  ): Promise<CorrectRegisterEntryResult>;

  // Guardian & Student
  getGuardianChildrenDay(actor: ActorContext, date: SchoolDate): Promise<GuardianChildDayView[]>;
  getStudentOwnDay(actor: ActorContext, date: SchoolDate): Promise<StudentOwnDayView>;
  respondToNotice(
    actor: ActorContext,
    input: RespondToNoticeInput,
  ): Promise<{ acknowledgement: Acknowledgement; wasDuplicate: boolean }>;

  // Office
  getBranchFollowUps(actor: ActorContext, date: SchoolDate): Promise<FollowUp[]>;
  updateFollowUp(actor: ActorContext, input: UpdateFollowUpInput): Promise<FollowUp>;

  // Leadership (Principal & Owner — read only)
  getOrganisationSummary(
    actor: ActorContext,
    date: SchoolDate,
  ): Promise<OrganisationAttendanceSummary>;
  getBranchSummary(
    actor: ActorContext,
    branchId: string,
    date: SchoolDate,
  ): Promise<BranchAttendanceSummary>;
  getSectionSummary(
    actor: ActorContext,
    sectionId: string,
    date: SchoolDate,
  ): Promise<SectionAttendanceSummary>;
  getStudentDetail(
    actor: ActorContext,
    studentId: string,
    date: SchoolDate,
  ): Promise<StudentDetailView>;

  // Sync & notice window
  syncPending(actor: ActorContext, now: IsoTimestamp): Promise<{ syncedRegisterIds: string[] }>;
  dispatchDueNotices(
    now: IsoTimestamp,
    options?: { forceImmediate?: boolean },
  ): Promise<{ sentCount: number; suppressedCount: number }>;

  // Demo helpers (used only by Milestone 1 demo sign-in and __DEV__ menu)
  listDemoPeople(): Promise<Person[]>;
  getSnapshot(): Promise<SchoolDataset>;
  resetDemoData(options?: { demoDate?: SchoolDate; includeFortyStudentSection?: boolean }): Promise<void>;
}
