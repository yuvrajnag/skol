import {
  AccessDeniedError,
  ActorContext,
  EXTRA_STAFF_IDS,
  LAKEVIEW_IDS,
  MarkOutcomeSchema,
  SchoolDate,
  addExpenseEntry,
  assertCanEditRegister,
  assertCanViewSection,
  assertCanViewStudent,
  assignSubstituteToPeriod,
  buildPackMyBagChecklist,
  computeFeeBalance,
  computeStudentDayAttendance,
  createAnnouncement,
  createStaffLeaveRequest,
  createStudentLeave,
  evaluateMarkSheetCompleteness,
  formatIstTime,
  getAssignedSectionIdsForTeacher,
  getLinkedStudentIdsForGuardian,
  getOwnStudentIdForStudentActor,
  publishExamMarksForSection,
  publishLessonPost,
  recordFeePayment,
  recordStaffPunch,
  reportAlreadyPaid,
  reviewStaffLeaveRequest,
  reviewStudentLeave,
  toggleAnnouncementRsvp,
  toggleStudentHomeworkDone,
  updatePayslipStatus,
  upsertExamMark,
} from '@schoolchapter/domain';
import { z } from 'zod';
import {
  assertBranchInActorScope,
  assertCanAccessSectionOrBranch,
  assertCanAccessStudentLesson,
  getDefaultBranchIdForOrg,
  getOrgBranchIds,
  isInActorOrgAndBranch,
} from './routePermissions';
import { JsonFileStore } from './store';

const PublishLessonBody = z.object({
  sectionId: z.string().min(1),
  subject: z.string().trim().min(1),
  chapter: z.string().trim().min(1),
  topic: z.string().trim().min(1),
  classwork: z.string().trim().min(1),
  homeworkTitle: z.string().trim().optional(),
  homeworkDueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  materialsForTomorrow: z.array(z.string().trim().min(1)).default([]),
});

const HomeworkToggleBody = z.object({
  lessonPostId: z.string().min(1),
  studentId: z.string().min(1),
  done: z.boolean(),
});

const FeePaymentBody = z.object({
  feeLedgerItemId: z.string().min(1),
  amount: z.number().positive(),
  mode: z.enum(['cash', 'upi', 'bank']),
  reference: z.string().trim().optional(),
});

const AlreadyPaidBody = z.object({
  feeLedgerItemId: z.string().min(1),
  reference: z.string().trim().min(2),
});

const ExpenseBody = z.object({
  branchId: z.string().min(1),
  category: z.string().trim().min(2),
  payee: z.string().trim().min(2),
  amount: z.number().positive(),
});

const UpsertMarkBody = z.object({
  sectionId: z.string().min(1),
  examName: z.string().trim().min(1),
  subject: z.string().trim().min(1),
  studentId: z.string().min(1),
  maxMarks: z.number().positive(),
  marksObtained: z.number().min(0).optional(),
  outcome: MarkOutcomeSchema,
  remark: z.string().trim().optional(),
  submitForApproval: z.boolean().default(true),
});

const PublishMarksBody = z.object({
  sectionId: z.string().min(1),
  examName: z.string().trim().min(1),
  subject: z.string().trim().min(1),
});

const StaffPunchBody = z.object({
  action: z.enum(['check_in', 'check_out']),
  timeLabel: z.string().min(4).optional(),
});

const StaffLeaveBody = z.object({
  leaveType: z.enum(['paid', 'unpaid', 'casual']),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  reason: z.string().trim().min(3),
});

const ReviewLeaveBody = z.object({
  approve: z.boolean(),
});

const AssignSubstituteBody = z.object({
  periodId: z.string().min(1),
  substitutePersonId: z.string().min(1),
});

const PayslipActionBody = z.object({
  action: z.enum(['release', 'mark_paid']),
  paymentReference: z.string().trim().optional(),
});

const AnnouncementBody = z.object({
  kind: z.enum(['circular', 'event']),
  title: z.string().trim().min(2),
  body: z.string().trim().min(3),
  branchId: z.string().optional(),
  eventDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

const StudentLeaveBody = z.object({
  studentId: z.string().min(1),
  fromDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  toDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  reason: z.string().trim().min(3),
});

function resolvePersonName(
  store: JsonFileStore,
  personId: string,
  organisationId?: string,
): string {
  if (
    personId === EXTRA_STAFF_IDS.personNaveen &&
    (!organisationId || organisationId === LAKEVIEW_IDS.org)
  ) {
    return 'Naveen';
  }
  const person = store
    .getDataset()
    .people.find((p) => p.id === personId && (!organisationId || p.organisationId === organisationId));
  return person?.fullName ?? 'Staff';
}

function getActiveEnrolledStudentsForSection(
  store: JsonFileStore,
  sectionId: string,
  date: SchoolDate,
  organisationId?: string,
): Array<{ studentId: string; fullName: string; rollNumber: string }> {
  const ds = store.getDataset();
  return ds.enrolments
    .filter(
      (e) =>
        (!organisationId || e.organisationId === organisationId) &&
        e.sectionId === sectionId &&
        e.status === 'active' &&
        e.startDate <= date &&
        (!e.endDate || e.endDate >= date),
    )
    .sort((a, b) => a.rollNumber.localeCompare(b.rollNumber, 'en', { numeric: true }))
    .map((e) => {
      const student = ds.students.find(
        (s) => s.id === e.studentId && (!organisationId || s.organisationId === organisationId),
      );
      return {
        studentId: e.studentId,
        fullName: student?.fullName ?? 'Student',
        rollNumber: e.rollNumber,
      };
    });
}

export interface ModuleRouteResult {
  handled: boolean;
  status?: number;
  payload?: unknown;
}

export async function handleSchoolModuleRoute(args: {
  method: string;
  pathname: string;
  date: SchoolDate;
  actor: ActorContext;
  store: JsonFileStore;
  now: string;
  readBody: () => Promise<unknown>;
}): Promise<ModuleRouteResult> {
  const { method, pathname, date, actor, store, now, readBody } = args;
  const ds = store.getDataset();
  const mod = store.getModules();

  // --- FAMILY HUB (Parent & Student: Timetable, Diary, Homework, Catch-Up, Pack My Bag, Fees, Results, Announcements, Leave) ---
  const familyHubMatch = /^\/family\/students\/([^/]+)\/hub$/.exec(pathname);
  if (method === 'GET' && familyHubMatch) {
    const studentId = decodeURIComponent(familyHubMatch[1]!);
    assertCanViewStudent(ds, actor, studentId, date);

    const student = ds.students.find(
      (s) => s.id === studentId && s.organisationId === actor.organisationId,
    )!;
    const enr = ds.enrolments.find(
      (e) =>
        e.studentId === studentId &&
        e.organisationId === actor.organisationId &&
        e.status === 'active',
    )!;
    const branch = ds.branches.find(
      (b) => b.id === enr.branchId && b.organisationId === actor.organisationId,
    );
    const section = ds.sections.find(
      (s) => s.id === enr.sectionId && s.organisationId === actor.organisationId,
    );
    const attendance = computeStudentDayAttendance(ds, studentId, date)!;

    const timetable = mod.timetable
      .filter((p) => p.organisationId === actor.organisationId && p.sectionId === enr.sectionId)
      .sort((a, b) => a.periodNumber - b.periodNumber)
      .map((p) => ({
        ...p,
        teacherName: resolvePersonName(store, p.teacherPersonId, actor.organisationId),
        substituteName: p.substitutePersonId
          ? resolvePersonName(store, p.substitutePersonId, actor.organisationId)
          : undefined,
      }));

    const lessons = mod.lessons
      .filter((l) => l.organisationId === actor.organisationId && l.sectionId === enr.sectionId)
      .map((l) => {
        const comp = mod.homeworkCompletions.find(
          (c) =>
            c.organisationId === actor.organisationId &&
            c.lessonPostId === l.id &&
            c.studentId === studentId,
        );
        return {
          ...l,
          authorName: resolvePersonName(store, l.authorPersonId, actor.organisationId),
          homeworkStatus: comp?.status ?? 'pending',
        };
      });

    const catchUpLessons = attendance.status === 'absent' ? lessons : [];
    const packMyBag = buildPackMyBagChecklist(
      mod.lessons.filter((l) => l.organisationId === actor.organisationId),
      enr.sectionId,
    );

    // Only PUBLISHED marks are visible to families and students (never drafts/submitted!)
    const publishedResults = mod.examMarks.filter(
      (m) =>
        m.organisationId === actor.organisationId &&
        m.studentId === studentId &&
        m.status === 'published',
    );

    // Announcements relevant to whole org or student's branch/section (STRICTLY same organisation!)
    const announcements = mod.announcements
      .filter(
        (a) =>
          a.organisationId === actor.organisationId &&
          (!a.branchId || a.branchId === enr.branchId) &&
          (!a.sectionId || a.sectionId === enr.sectionId),
      )
      .map((a) => ({
        ...a,
        authorName: resolvePersonName(store, a.authorPersonId, actor.organisationId),
        hasRsvped: a.rsvpPersonIds.includes(actor.personId),
      }));

    // Fees & student leave are Guardian/Staff only (students never see payment actions or guardian notices)
    const isGuardianOrStaff = actor.activeRole !== 'student';
    const feeItems = isGuardianOrStaff
      ? mod.feeLedger
          .filter((f) => f.organisationId === actor.organisationId && f.studentId === studentId)
          .map((f) => ({ ...f, balance: computeFeeBalance(f) }))
      : [];
    const feeReceipts = isGuardianOrStaff
      ? mod.feeReceipts.filter(
          (r) => r.organisationId === actor.organisationId && r.studentId === studentId,
        )
      : [];
    const leaveRequests = isGuardianOrStaff
      ? mod.studentLeaves.filter(
          (l) => l.organisationId === actor.organisationId && l.studentId === studentId,
        )
      : [];

    return {
      handled: true,
      status: 200,
      payload: {
        date,
        student: {
          id: student.id,
          fullName: student.fullName,
          preferredName: student.preferredName,
          admissionId: student.admissionId,
        },
        branchName: branch?.name ?? '',
        sectionId: enr.sectionId,
        sectionName: section?.name ?? '',
        rollNumber: enr.rollNumber,
        attendance,
        timetable,
        lessons,
        catchUpLessons,
        packMyBag,
        publishedResults,
        announcements,
        feeItems,
        feeReceipts,
        leaveRequests,
      },
    };
  }

  // Student or guardian toggles homework self-reported done
  if (method === 'POST' && pathname === '/family/homework/toggle') {
    const body = HomeworkToggleBody.parse(await readBody());
    assertCanAccessStudentLesson(ds, mod, actor, body.studentId, body.lessonPostId, date);
    if (actor.activeRole === 'student') {
      const own = getOwnStudentIdForStudentActor(ds, actor);
      if (own !== body.studentId) throw new AccessDeniedError();
    }
    const res = toggleStudentHomeworkDone(mod, {
      organisationId: actor.organisationId,
      lessonPostId: body.lessonPostId,
      studentId: body.studentId,
      done: body.done,
      now,
    });
    await store.updateModules(res.modules);
    return { handled: true, status: 200, payload: { completion: res.completion } };
  }

  // Guardian flags "Already paid" on a fee item
  if (method === 'POST' && pathname === '/family/fees/already-paid') {
    if (actor.activeRole !== 'guardian') {
      throw new AccessDeniedError('Only a parent or guardian can submit payment references.');
    }
    const body = AlreadyPaidBody.parse(await readBody());
    const item = mod.feeLedger.find(
      (f) => f.id === body.feeLedgerItemId && f.organisationId === actor.organisationId,
    );
    if (!item || !getLinkedStudentIdsForGuardian(ds, actor).includes(item.studentId)) {
      throw new AccessDeniedError();
    }
    const nextMod = reportAlreadyPaid(mod, {
      feeLedgerItemId: body.feeLedgerItemId,
      reference: body.reference,
      now,
    });
    await store.updateModules(nextMod);
    return { handled: true, status: 200, payload: { ok: true } };
  }

  // Guardian submits student leave request
  if (method === 'POST' && pathname === '/family/leave') {
    if (actor.activeRole !== 'guardian') {
      throw new AccessDeniedError('Only a parent or guardian can submit a leave request.');
    }
    const body = StudentLeaveBody.parse(await readBody());
    if (!getLinkedStudentIdsForGuardian(ds, actor).includes(body.studentId)) {
      throw new AccessDeniedError();
    }
    const enr = ds.enrolments.find(
      (e) =>
        e.studentId === body.studentId &&
        e.organisationId === actor.organisationId &&
        e.status === 'active',
    )!;
    const res = createStudentLeave(mod, {
      organisationId: actor.organisationId,
      branchId: enr.branchId,
      sectionId: enr.sectionId,
      studentId: body.studentId,
      guardianPersonId: actor.personId,
      fromDate: body.fromDate,
      toDate: body.toDate,
      reason: body.reason,
      now,
    });
    await store.updateModules(res.modules);
    return { handled: true, status: 200, payload: { request: res.request } };
  }

  // Guardian RSVPs to an event
  const rsvpMatch = /^\/family\/announcements\/([^/]+)\/rsvp$/.exec(pathname);
  if (method === 'POST' && rsvpMatch) {
    if (actor.activeRole !== 'guardian') {
      throw new AccessDeniedError('Only a parent or guardian can RSVP.');
    }
    const announcementId = decodeURIComponent(rsvpMatch[1]!);
    const announcement = mod.announcements.find((a) => a.id === announcementId);
    if (!announcement) {
      return { handled: true, status: 404, payload: { error: 'Announcement not found' } };
    }
    assertCanAccessSectionOrBranch(
      ds,
      actor,
      {
        organisationId: announcement.organisationId,
        branchId: announcement.branchId,
        sectionId: announcement.sectionId,
      },
      date,
    );
    const nextMod = toggleAnnouncementRsvp(mod, { announcementId, personId: actor.personId });
    await store.updateModules(nextMod);
    return { handled: true, status: 200, payload: { ok: true } };
  }

  // --- TEACHER WORKSPACE (Timetable, Lessons, Exams, Staff Check-in, Leave, Payslips) ---
  if (method === 'GET' && pathname === '/teacher/workspace') {
    if (actor.activeContext !== 'staff' || actor.activeRole !== 'teacher') {
      throw new AccessDeniedError();
    }
    const sectionIds = getAssignedSectionIdsForTeacher(ds, actor, date);
    const timetable = mod.timetable
      .filter(
        (p) =>
          p.organisationId === actor.organisationId &&
          (p.teacherPersonId === actor.personId ||
            p.substitutePersonId === actor.personId ||
            sectionIds.includes(p.sectionId)),
      )
      .sort((a, b) => a.periodNumber - b.periodNumber)
      .map((p) => ({
        ...p,
        sectionName: ds.sections.find((s) => s.id === p.sectionId)?.name ?? '',
        teacherName: resolvePersonName(store, p.teacherPersonId, actor.organisationId),
        substituteName: p.substitutePersonId
          ? resolvePersonName(store, p.substitutePersonId, actor.organisationId)
          : undefined,
      }));

    const lessons = mod.lessons
      .filter((l) => l.organisationId === actor.organisationId && sectionIds.includes(l.sectionId))
      .map((l) => ({
        ...l,
        sectionName: ds.sections.find((s) => s.id === l.sectionId)?.name ?? '',
        authorName: resolvePersonName(store, l.authorPersonId, actor.organisationId),
      }));

    const examSheets = mod.examSheets
      .filter((s) => s.organisationId === actor.organisationId && sectionIds.includes(s.sectionId))
      .map((s) => ({
        ...s,
        sectionName: ds.sections.find((sec) => sec.id === s.sectionId)?.name ?? '',
      }));

    const examMarks = mod.examMarks
      .filter((m) => m.organisationId === actor.organisationId && sectionIds.includes(m.sectionId))
      .map((m) => ({
        ...m,
        studentName:
          ds.students.find(
            (s) => s.id === m.studentId && s.organisationId === actor.organisationId,
          )?.fullName ?? '',
        sectionName: ds.sections.find((s) => s.id === m.sectionId)?.name ?? '',
      }));

    const staffAttendance = mod.staffAttendance.find(
      (a) =>
        a.organisationId === actor.organisationId &&
        a.personId === actor.personId &&
        a.date === date,
    );
    const leaveBalance =
      mod.staffLeaveBalances.find((b) => b.personId === actor.personId)?.paidDaysRemaining ?? 0;
    const myLeaves = mod.staffLeaves.filter(
      (l) => l.organisationId === actor.organisationId && l.personId === actor.personId,
    );
    const myPayslips = mod.payslips.filter(
      (p) =>
        p.organisationId === actor.organisationId &&
        p.personId === actor.personId &&
        p.approvalStatus === 'released',
    );

    const students = ds.enrolments
      .filter(
        (e) =>
          e.organisationId === actor.organisationId &&
          sectionIds.includes(e.sectionId) &&
          e.status === 'active',
      )
      .sort((a, b) => a.rollNumber.localeCompare(b.rollNumber, 'en', { numeric: true }))
      .map((e) => {
        const st = ds.students.find(
          (s) => s.id === e.studentId && s.organisationId === actor.organisationId,
        )!;
        return {
          studentId: st.id,
          fullName: st.fullName,
          rollNumber: e.rollNumber,
          sectionId: e.sectionId,
        };
      });

    const ext = store.getExtended();
    const lessonIdSet = new Set(lessons.map((l) => l.id));
    const homeworkSubmissions = ext.homeworkSubmissions
      .filter(
        (hs) => hs.organisationId === actor.organisationId && lessonIdSet.has(hs.lessonPostId),
      )
      .map((hs) => ({
        ...hs,
        studentName:
          ds.students.find(
            (s) => s.id === hs.studentId && s.organisationId === actor.organisationId,
          )?.fullName ?? '',
        lessonTopic: lessons.find((l) => l.id === hs.lessonPostId)?.topic ?? '',
      }));

    return {
      handled: true,
      status: 200,
      payload: {
        date,
        timetable,
        lessons,
        homeworkSubmissions,
        examSheets,
        examMarks,
        students,
        staffAttendance,
        leaveBalance,
        myLeaves,
        myPayslips,
      },
    };
  }

  // Teacher publishes one lesson post ("Teach once, use everywhere")
  if (method === 'POST' && pathname === '/teacher/lessons') {
    const body = PublishLessonBody.parse(await readBody());
    assertCanEditRegister(ds, actor, body.sectionId, date);
    const section = ds.sections.find((s) => s.id === body.sectionId)!;
    const res = publishLessonPost(mod, {
      organisationId: actor.organisationId,
      branchId: section.branchId,
      sectionId: section.id,
      date,
      subject: body.subject,
      chapter: body.chapter,
      topic: body.topic,
      classwork: body.classwork,
      homeworkTitle: body.homeworkTitle || undefined,
      homeworkDueDate: body.homeworkDueDate,
      materialsForTomorrow: body.materialsForTomorrow,
      authorPersonId: actor.personId,
      now,
    });
    await store.updateModules(res.modules);
    return { handled: true, status: 200, payload: { lesson: res.lesson } };
  }

  // Teacher saves/submits exam marks
  if (method === 'POST' && pathname === '/teacher/marks') {
    const body = UpsertMarkBody.parse(await readBody());
    assertCanViewSection(ds, actor, body.sectionId, date);
    assertCanViewStudent(ds, actor, body.studentId, date);
    const section = ds.sections.find(
      (s) => s.id === body.sectionId && s.organisationId === actor.organisationId,
    )!;
    const enrolledInSection = ds.enrolments.some(
      (e) =>
        e.organisationId === actor.organisationId &&
        e.sectionId === section.id &&
        e.studentId === body.studentId &&
        e.status === 'active',
    );
    if (!enrolledInSection) {
      throw new AccessDeniedError('Student is not actively enrolled in this class section.');
    }
    const res = upsertExamMark(mod, {
      organisationId: actor.organisationId,
      branchId: section.branchId,
      sectionId: section.id,
      examName: body.examName,
      subject: body.subject,
      studentId: body.studentId,
      maxMarks: body.maxMarks,
      marksObtained: body.marksObtained,
      outcome: body.outcome,
      remark: body.remark,
      submitForApproval: body.submitForApproval,
      actorPersonId: actor.personId,
      now,
    });
    await store.updateModules(res.modules);
    return { handled: true, status: 200, payload: { entry: res.entry } };
  }

  // Staff self check-in / check-out (server-authoritative IST timestamp)
  if (method === 'POST' && pathname === '/staff/attendance/punch') {
    if (actor.activeContext !== 'staff') throw new AccessDeniedError();
    const body = StaffPunchBody.parse(await readBody());
    const serverTimeLabel = formatIstTime(now);
    const branchId = getDefaultBranchIdForOrg(ds, actor);
    if (!branchId) {
      return { handled: true, status: 400, payload: { error: 'No branch found for organisation.' } };
    }
    const res = recordStaffPunch(mod, {
      organisationId: actor.organisationId,
      branchId,
      personId: actor.personId,
      date,
      action: body.action,
      timeLabel: serverTimeLabel,
    });
    await store.updateModules(res.modules);
    return { handled: true, status: 200, payload: { record: res.record } };
  }

  // Staff submits leave request
  if (method === 'POST' && pathname === '/staff/leave') {
    if (actor.activeContext !== 'staff') throw new AccessDeniedError();
    const body = StaffLeaveBody.parse(await readBody());
    const branchId = getDefaultBranchIdForOrg(ds, actor);
    if (!branchId) {
      return { handled: true, status: 400, payload: { error: 'No branch found for organisation.' } };
    }
    const res = createStaffLeaveRequest(mod, {
      organisationId: actor.organisationId,
      branchId,
      personId: actor.personId,
      leaveType: body.leaveType,
      date: body.date,
      reason: body.reason,
      now,
    });
    await store.updateModules(res.modules);
    return { handled: true, status: 200, payload: { leave: res.leave } };
  }

  // --- OFFICE & LEADERSHIP MODULES (Fees, Expenses, Students, Announcements, Leaves, Substitutes, Payroll) ---
  if (method === 'GET' && pathname === '/staff/operations') {
    if (
      actor.activeContext !== 'staff' ||
      (actor.activeRole !== 'office' &&
        actor.activeRole !== 'principal' &&
        actor.activeRole !== 'owner')
    ) {
      throw new AccessDeniedError();
    }

    const inScope = (orgId: string, branchId?: string) =>
      isInActorOrgAndBranch(actor, orgId, branchId);

    const feeItems = mod.feeLedger
      .filter((f) => inScope(f.organisationId, f.branchId))
      .map((f) => {
        const st = ds.students.find(
          (s) => s.id === f.studentId && s.organisationId === actor.organisationId,
        );
        const enr = ds.enrolments.find(
          (e) =>
            e.studentId === f.studentId &&
            e.organisationId === actor.organisationId &&
            e.status === 'active',
        );
        const sec = ds.sections.find(
          (s) => s.id === enr?.sectionId && s.organisationId === actor.organisationId,
        );
        const br = ds.branches.find(
          (b) => b.id === f.branchId && b.organisationId === actor.organisationId,
        );
        return {
          ...f,
          studentName: st?.fullName ?? '',
          admissionId: st?.admissionId ?? '',
          sectionName: sec?.name ?? '',
          branchName: br?.name ?? '',
          balance: computeFeeBalance(f),
        };
      });

    const totalBilled = feeItems.reduce((s, f) => s + f.billedAmount - f.concessionAmount, 0);
    const totalCollected = feeItems.reduce((s, f) => s + f.paidAmount, 0);
    const totalOutstanding = feeItems.reduce((s, f) => s + f.balance, 0);

    const expenses = mod.expenses
      .filter((e) => inScope(e.organisationId, e.branchId))
      .map((e) => ({
        ...e,
        branchName:
          ds.branches.find((b) => b.id === e.branchId && b.organisationId === actor.organisationId)
            ?.name ?? '',
      }));
    const totalExpenses = expenses.reduce((s, e) => s + e.amount, 0);

    const students = ds.enrolments
      .filter((e) => e.status === 'active' && inScope(e.organisationId, e.branchId))
      .map((e) => {
        const st = ds.students.find(
          (s) => s.id === e.studentId && s.organisationId === actor.organisationId,
        )!;
        const sec = ds.sections.find(
          (s) => s.id === e.sectionId && s.organisationId === actor.organisationId,
        );
        const br = ds.branches.find(
          (b) => b.id === e.branchId && b.organisationId === actor.organisationId,
        );
        const link = ds.guardianLinks.find(
          (l) => l.organisationId === actor.organisationId && l.studentId === st.id && l.active,
        );
        const guardian = link
          ? ds.people.find(
              (p) => p.id === link.guardianPersonId && p.organisationId === actor.organisationId,
            )
          : undefined;
        const att = computeStudentDayAttendance(ds, st.id, date);
        const bal = mod.feeLedger
          .filter((f) => f.organisationId === actor.organisationId && f.studentId === st.id)
          .reduce((s, f) => s + computeFeeBalance(f), 0);
        return {
          studentId: st.id,
          admissionId: st.admissionId,
          fullName: st.fullName,
          rollNumber: e.rollNumber,
          sectionId: e.sectionId,
          sectionName: sec?.name ?? '',
          branchName: br?.name ?? '',
          guardianName: guardian?.fullName,
          status: att?.status ?? 'unmarked',
          feeBalance: bal,
        };
      });

    const announcements = mod.announcements
      .filter((a) => inScope(a.organisationId, a.branchId))
      .map((a) => ({
        ...a,
        authorName: resolvePersonName(store, a.authorPersonId, actor.organisationId),
        rsvpCount: a.rsvpPersonIds.length,
      }));

    const studentLeaves = mod.studentLeaves
      .filter((l) => inScope(l.organisationId, l.branchId))
      .map((l) => ({
        ...l,
        studentName:
          ds.students.find(
            (s) => s.id === l.studentId && s.organisationId === actor.organisationId,
          )?.fullName ?? '',
        sectionName:
          ds.sections.find(
            (s) => s.id === l.sectionId && s.organisationId === actor.organisationId,
          )?.name ?? '',
      }));

    const examGroupKeys = new Map<
      string,
      { sectionId: string; branchId: string; examName: string; subject: string; maxMarks: number }
    >();
    for (const s of mod.examSheets) {
      if (!inScope(s.organisationId, s.branchId)) continue;
      examGroupKeys.set(`${s.sectionId}::${s.examName}::${s.subject}`, {
        sectionId: s.sectionId,
        branchId: s.branchId,
        examName: s.examName,
        subject: s.subject,
        maxMarks: s.maxMarks,
      });
    }
    for (const m of mod.examMarks) {
      if (!inScope(m.organisationId, m.branchId)) continue;
      const key = `${m.sectionId}::${m.examName}::${m.subject}`;
      if (!examGroupKeys.has(key)) {
        examGroupKeys.set(key, {
          sectionId: m.sectionId,
          branchId: m.branchId,
          examName: m.examName,
          subject: m.subject,
          maxMarks: m.maxMarks,
        });
      }
    }

    const submittedExamGroups = Array.from(examGroupKeys.values())
      .map((meta) => {
        const enrolled = getActiveEnrolledStudentsForSection(
          store,
          meta.sectionId,
          date,
          actor.organisationId,
        );
        const completeness = evaluateMarkSheetCompleteness(mod, {
          sectionId: meta.sectionId,
          examName: meta.examName,
          subject: meta.subject,
          enrolledStudents: enrolled,
        });
        return {
          sectionId: meta.sectionId,
          sectionName:
            ds.sections.find(
              (s) => s.id === meta.sectionId && s.organisationId === actor.organisationId,
            )?.name ?? '',
          branchName:
            ds.branches.find(
              (b) => b.id === meta.branchId && b.organisationId === actor.organisationId,
            )?.name ?? '',
          examName: meta.examName,
          subject: meta.subject,
          maxMarks: meta.maxMarks,
          enrolledCount: completeness.enrolledCount,
          enteredCount: completeness.enteredCount,
          pendingCount: completeness.pendingCount,
          publishedCount: completeness.publishedCount,
          missingStudents: completeness.missingStudents.map((s) => s.fullName),
          canPublish: completeness.isComplete && completeness.pendingCount > 0,
        };
      })
      .filter((g) => g.enteredCount > 0 || g.pendingCount > 0 || g.publishedCount > 0);

    const staffAttendance = mod.staffAttendance
      .filter((a) => inScope(a.organisationId, a.branchId))
      .map((a) => ({
        ...a,
        employeeName: resolvePersonName(store, a.personId, actor.organisationId),
      }));

    const staffLeaves = mod.staffLeaves
      .filter((l) => inScope(l.organisationId, l.branchId))
      .map((l) => ({
        ...l,
        employeeName: resolvePersonName(store, l.personId, actor.organisationId),
      }));

    const uncoveredPeriods = mod.timetable
      .filter((p) => inScope(p.organisationId, p.branchId) && p.needsCover)
      .map((p) => ({
        ...p,
        sectionName:
          ds.sections.find(
            (s) => s.id === p.sectionId && s.organisationId === actor.organisationId,
          )?.name ?? '',
        teacherName: resolvePersonName(store, p.teacherPersonId, actor.organisationId),
      }));

    const orgBranchIds = getOrgBranchIds(ds, actor.organisationId);
    const substituteCandidates =
      actor.organisationId === LAKEVIEW_IDS.org
        ? [
            { personId: EXTRA_STAFF_IDS.personNaveen, fullName: 'Naveen (Eligible · Free)' },
            { personId: LAKEVIEW_IDS.personTeacherMadhapur7B, fullName: 'Suresh' },
          ]
        : ds.roleGrants
            .filter(
              (rg) =>
                rg.organisationId === actor.organisationId &&
                rg.role === 'teacher' &&
                rg.active &&
                (!rg.branchId || orgBranchIds.has(rg.branchId)) &&
                inScope(rg.organisationId, rg.branchId),
            )
            .map((rg) => ({
              personId: rg.personId,
              fullName: resolvePersonName(store, rg.personId, actor.organisationId),
            }));

    const payslips =
      actor.activeRole === 'owner' || actor.activeRole === 'principal'
        ? mod.payslips.filter((p) => inScope(p.organisationId, p.branchId))
        : [];

    return {
      handled: true,
      status: 200,
      payload: {
        date,
        finance: {
          totalBilled,
          totalCollected,
          totalOutstanding,
          totalExpenses,
          feeItems,
          receipts: mod.feeReceipts.filter((r) => inScope(r.organisationId, r.branchId)),
          expenses,
        },
        students,
        announcements,
        studentLeaves,
        submittedExamGroups,
        people: {
          staffAttendance,
          staffLeaves,
          uncoveredPeriods,
          substituteCandidates,
          payslips,
        },
      },
    };
  }

  // Office/Owner records fee payment
  if (method === 'POST' && pathname === '/staff/fees/pay') {
    if (actor.activeRole !== 'office' && actor.activeRole !== 'owner') {
      throw new AccessDeniedError();
    }
    const body = FeePaymentBody.parse(await readBody());
    const item = mod.feeLedger.find((f) => f.id === body.feeLedgerItemId);
    if (!item) {
      return { handled: true, status: 404, payload: { error: 'Fee ledger item not found' } };
    }
    assertCanAccessSectionOrBranch(
      ds,
      actor,
      { organisationId: item.organisationId, branchId: item.branchId },
      date,
    );
    const res = recordFeePayment(mod, {
      feeLedgerItemId: body.feeLedgerItemId,
      amount: body.amount,
      mode: body.mode,
      reference: body.reference,
      recordedByPersonId: actor.personId,
      now,
    });
    await store.updateModules(res.modules);
    return { handled: true, status: 200, payload: { receipt: res.receipt } };
  }

  // Office/Owner records expense
  if (method === 'POST' && pathname === '/staff/expenses') {
    if (
      actor.activeRole !== 'office' &&
      actor.activeRole !== 'principal' &&
      actor.activeRole !== 'owner'
    ) {
      throw new AccessDeniedError();
    }
    const body = ExpenseBody.parse(await readBody());
    assertBranchInActorScope(ds, actor, body.branchId);
    const res = addExpenseEntry(mod, {
      organisationId: actor.organisationId,
      branchId: body.branchId,
      category: body.category,
      payee: body.payee,
      amount: body.amount,
      date,
      recordedByPersonId: actor.personId,
    });
    await store.updateModules(res.modules);
    return { handled: true, status: 200, payload: { expense: res.expense } };
  }

  // Office/Principal/Owner publishes announcement or event
  if (method === 'POST' && pathname === '/staff/announcements') {
    if (
      actor.activeRole !== 'office' &&
      actor.activeRole !== 'principal' &&
      actor.activeRole !== 'owner'
    ) {
      throw new AccessDeniedError();
    }
    const body = AnnouncementBody.parse(await readBody());
    if (body.branchId) {
      assertBranchInActorScope(ds, actor, body.branchId);
    }
    const res = createAnnouncement(mod, {
      organisationId: actor.organisationId,
      branchId: body.branchId ?? actor.activeBranchId,
      kind: body.kind,
      title: body.title,
      body: body.body,
      eventDate: body.eventDate,
      authorPersonId: actor.personId,
      now,
    });
    await store.updateModules(res.modules);
    return { handled: true, status: 200, payload: { announcement: res.announcement } };
  }

  // Principal/Owner approves & publishes submitted exam marks (blocked if any student is missing)
  if (method === 'POST' && pathname === '/staff/exams/publish') {
    if (actor.activeRole !== 'principal' && actor.activeRole !== 'owner') {
      throw new AccessDeniedError('Only the Principal or Owner can publish report cards.');
    }
    const body = PublishMarksBody.parse(await readBody());
    assertCanViewSection(ds, actor, body.sectionId, date);
    const enrolledStudents = getActiveEnrolledStudentsForSection(
      store,
      body.sectionId,
      date,
      actor.organisationId,
    );
    const res = publishExamMarksForSection(mod, {
      sectionId: body.sectionId,
      examName: body.examName,
      subject: body.subject,
      enrolledStudents,
      now,
    });
    await store.updateModules(res.modules);
    return { handled: true, status: 200, payload: { publishedCount: res.publishedCount } };
  }

  // Review student leave
  const stLeaveMatch = /^\/staff\/student-leaves\/([^/]+)$/.exec(pathname);
  if (method === 'POST' && stLeaveMatch) {
    if (
      actor.activeRole !== 'office' &&
      actor.activeRole !== 'principal' &&
      actor.activeRole !== 'owner'
    ) {
      throw new AccessDeniedError();
    }
    const requestId = decodeURIComponent(stLeaveMatch[1]!);
    const leaveReq = mod.studentLeaves.find((l) => l.id === requestId);
    if (!leaveReq) {
      return { handled: true, status: 404, payload: { error: 'Student leave request not found' } };
    }
    assertCanAccessSectionOrBranch(
      ds,
      actor,
      {
        organisationId: leaveReq.organisationId,
        branchId: leaveReq.branchId,
        sectionId: leaveReq.sectionId,
      },
      date,
    );
    const body = ReviewLeaveBody.parse(await readBody());
    const nextMod = reviewStudentLeave(mod, {
      requestId,
      approve: body.approve,
      reviewerPersonId: actor.personId,
    });
    await store.updateModules(nextMod);
    return { handled: true, status: 200, payload: { ok: true } };
  }

  // Principal/Owner approves/declines staff leave
  const staffLeaveMatch = /^\/staff\/leaves\/([^/]+)$/.exec(pathname);
  if (method === 'POST' && staffLeaveMatch) {
    if (actor.activeRole !== 'principal' && actor.activeRole !== 'owner') {
      throw new AccessDeniedError();
    }
    const leaveId = decodeURIComponent(staffLeaveMatch[1]!);
    const leave = mod.staffLeaves.find((l) => l.id === leaveId);
    if (!leave) {
      return { handled: true, status: 404, payload: { error: 'Staff leave request not found' } };
    }
    assertCanAccessSectionOrBranch(
      ds,
      actor,
      { organisationId: leave.organisationId, branchId: leave.branchId },
      date,
    );
    const body = ReviewLeaveBody.parse(await readBody());
    const res = reviewStaffLeaveRequest(mod, {
      leaveId,
      approve: body.approve,
      reviewerPersonId: actor.personId,
    });
    await store.updateModules(res.modules);
    return { handled: true, status: 200, payload: { leave: res.leave } };
  }

  // Principal/Owner assigns substitute teacher
  if (method === 'POST' && pathname === '/staff/substitutes') {
    if (actor.activeRole !== 'principal' && actor.activeRole !== 'owner') {
      throw new AccessDeniedError();
    }
    const body = AssignSubstituteBody.parse(await readBody());
    const period = mod.timetable.find((p) => p.id === body.periodId);
    if (!period) {
      return { handled: true, status: 404, payload: { error: 'Timetable period not found' } };
    }
    assertCanAccessSectionOrBranch(
      ds,
      actor,
      {
        organisationId: period.organisationId,
        branchId: period.branchId,
        sectionId: period.sectionId,
      },
      date,
    );
    const isValidSubInOrg =
      (actor.organisationId === LAKEVIEW_IDS.org &&
        body.substitutePersonId === EXTRA_STAFF_IDS.personNaveen) ||
      ds.people.some(
        (p) => p.id === body.substitutePersonId && p.organisationId === actor.organisationId,
      );
    if (!isValidSubInOrg) {
      throw new AccessDeniedError('Substitute teacher belongs to a different school organisation.');
    }
    const res = assignSubstituteToPeriod(mod, body);
    await store.updateModules(res.modules);
    return { handled: true, status: 200, payload: { period: res.period } };
  }

  // Owner/Principal releases or settles payslip
  const payslipMatch = /^\/staff\/payslips\/([^/]+)$/.exec(pathname);
  if (method === 'POST' && payslipMatch) {
    if (actor.activeRole !== 'principal' && actor.activeRole !== 'owner') {
      throw new AccessDeniedError();
    }
    const payslipId = decodeURIComponent(payslipMatch[1]!);
    const slip = mod.payslips.find((p) => p.id === payslipId);
    if (!slip) {
      return { handled: true, status: 404, payload: { error: 'Payslip not found' } };
    }
    assertCanAccessSectionOrBranch(
      ds,
      actor,
      { organisationId: slip.organisationId, branchId: slip.branchId },
      date,
    );
    const body = PayslipActionBody.parse(await readBody());
    const res = updatePayslipStatus(mod, {
      payslipId,
      action: body.action,
      paymentReference: body.paymentReference,
      now,
    });
    await store.updateModules(res.modules);
    return { handled: true, status: 200, payload: { payslip: res.payslip } };
  }

  return { handled: false };
}
