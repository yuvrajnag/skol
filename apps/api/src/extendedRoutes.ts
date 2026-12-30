import {
  AccessDeniedError,
  ActorContext,
  SchoolDate,
  addCalendarEvent,
  addStudentRemark,
  addStudyResource,
  advancePayrollCloseForOrg,
  assertCanViewStudent,
  computeFeeBalance,
  computeStudentDayAttendance,
  getNextWorkingSchoolDate,
  getPayrollCloseForOrg,
  getSchoolSettingsForOrg,
  getWhatsAppWalletForOrg,
  previewStudentCsvImport,
  requestPhotoRemoval,
  respondToCalendarEvent,
  simulateWhatsAppFeeRemindersForOrg,
  updateSchoolSettingsForOrg,
  updateSyllabusChapter,
  upsertHomeworkSubmission,
} from '@schoolchapter/domain';
import { z } from 'zod';
import { ModuleRouteResult } from './moduleRoutes';
import {
  assertCanAccessSectionOrBranch,
  assertCanAccessStudentLesson,
  getOrgBranchIds,
  isInActorOrgAndBranch,
} from './routePermissions';
import { JsonFileStore } from './store';

const CalendarRespondBody = z.object({
  action: z.enum(['acknowledge', 'rsvp', 'consent']),
});

const CalendarAddBody = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  title: z.string().trim().min(2),
  category: z.enum(['holiday', 'exam', 'event', 'working_saturday', 'assembly']),
  location: z.string().trim().optional(),
  requiresConsent: z.boolean().default(false),
  requiresRsvp: z.boolean().default(false),
});

const SyllabusPatchBody = z.object({
  status: z.enum(['planned', 'in_progress', 'covered', 'needs_revision']).optional(),
  includedInNextExam: z.boolean().optional(),
});

const ResourceAddBody = z.object({
  sectionId: z.string().min(1),
  subject: z.string().trim().min(1),
  chapterTitle: z.string().trim().min(1),
  title: z.string().trim().min(2),
  fileType: z.enum(['pdf', 'note', 'worksheet', 'image', 'audio', 'link']),
  fileSizeLabel: z.string().trim().min(1),
  summary: z.string().trim().min(2),
});

const HomeworkSubmitBody = z.object({
  lessonPostId: z.string().min(1),
  studentId: z.string().min(1),
  submissionText: z.string().trim().min(2),
  attachmentLabel: z.string().trim().optional(),
  status: z.enum(['submitted', 'returned', 'verified', 'excused']).default('submitted'),
  teacherFeedback: z.string().trim().optional(),
});

const RemarkAddBody = z.object({
  studentId: z.string().min(1),
  category: z.enum(['appreciation', 'achievement', 'improvement', 'concern']),
  visibility: z.enum(['staff_only', 'guardian_only', 'student_visible']),
  text: z.string().trim().min(3),
});

const ImportPreviewBody = z.object({
  csvText: z.string().min(1),
});

const PayrollAdvanceBody = z.object({
  nextStage: z.enum([
    'attendance_review',
    'inputs_closed',
    'prepared',
    'validated',
    'approved',
    'released',
    'settled',
  ]),
});

const SettingsPatchBody = z.object({
  absenceWindowMinutes: z.number().int().min(0).max(30).optional(),
  lateCountsAsAttending: z.boolean().optional(),
  allowStudentFeeSummary: z.boolean().optional(),
  requireSeparatePayrollApprover: z.boolean().optional(),
  onboardingStepCompleted: z.number().int().min(1).max(10).optional(),
});

export async function handleExtendedModuleRoute(args: {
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
  const ext = store.getExtended();

  // --- FAMILY EXTENDED DATA (Calendar, Syllabus, Study Library, Submissions, Scoped Remarks, Albums) ---
  const famMatch = /^\/extended\/family\/([^/]+)$/.exec(pathname);
  if (method === 'GET' && famMatch) {
    const studentId = decodeURIComponent(famMatch[1]!);
    assertCanViewStudent(ds, actor, studentId, date);
    const enr = ds.enrolments.find(
      (e) =>
        e.studentId === studentId &&
        e.organisationId === actor.organisationId &&
        e.status === 'active',
    )!;
    const grade = ds.grades.find(
      (g) => g.id === enr.gradeId && g.organisationId === actor.organisationId,
    );

    const calendarEvents = ext.calendarEvents
      .filter(
        (e) =>
          e.organisationId === actor.organisationId &&
          (!e.branchId || e.branchId === enr.branchId),
      )
      .map((e) => ({
        ...e,
        acknowledged: e.acknowledgedBy.includes(actor.personId),
        rsvped: e.rsvpBy.includes(actor.personId),
        consented: e.consentedBy.includes(actor.personId),
      }));

    const nextWorkingDate = getNextWorkingSchoolDate(date, calendarEvents);
    const syllabusChapters = ext.syllabusChapters.filter(
      (c) =>
        c.organisationId === actor.organisationId &&
        c.branchId === enr.branchId &&
        c.gradeCode === (grade?.code ?? '7'),
    );
    const studyResources = ext.studyResources.filter(
      (r) => r.organisationId === actor.organisationId && r.sectionId === enr.sectionId,
    );
    const homeworkSubmissions = ext.homeworkSubmissions.filter(
      (s) => s.organisationId === actor.organisationId && s.studentId === studentId,
    );

    // Strictly enforce remark visibility:
    // - student sees ONLY student_visible
    // - guardian sees guardian_only + student_visible (NEVER staff_only!)
    const remarks = ext.studentRemarks.filter((r) => {
      if (r.organisationId !== actor.organisationId || r.studentId !== studentId) return false;
      if (actor.activeRole === 'student') return r.visibility === 'student_visible';
      if (actor.activeRole === 'guardian') return r.visibility !== 'staff_only';
      return true;
    });

    const photoAlbums = ext.photoAlbums
      .filter(
        (a) =>
          a.organisationId === actor.organisationId &&
          a.branchId === enr.branchId &&
          (!a.sectionId || a.sectionId === enr.sectionId),
      )
      .map((a) => ({
        ...a,
        removalRequested: a.removalRequestedBy.includes(actor.personId),
      }));

    return {
      handled: true,
      status: 200,
      payload: {
        date,
        nextWorkingDate,
        calendarEvents,
        syllabusChapters,
        studyResources,
        homeworkSubmissions,
        remarks,
        photoAlbums,
      },
    };
  }

  // Guardian/Student calendar event actions (Acknowledge / RSVP / Consent)
  const calRespMatch = /^\/extended\/calendar\/([^/]+)\/respond$/.exec(pathname);
  if (method === 'POST' && calRespMatch) {
    if (actor.activeRole !== 'guardian') {
      throw new AccessDeniedError('Only a parent or guardian can RSVP or give consent.');
    }
    const eventId = decodeURIComponent(calRespMatch[1]!);
    const ev = ext.calendarEvents.find((e) => e.id === eventId);
    if (!ev) return { handled: true, status: 404, payload: { error: 'Calendar event not found' } };
    assertCanAccessSectionOrBranch(
      ds,
      actor,
      { organisationId: ev.organisationId, branchId: ev.branchId },
      date,
    );
    const body = CalendarRespondBody.parse(await readBody());
    const nextExt = respondToCalendarEvent(ext, {
      eventId,
      personId: actor.personId,
      action: body.action,
    });
    await store.updateExtended(nextExt);
    return { handled: true, status: 200, payload: { ok: true } };
  }

  // Digital homework submission or teacher feedback
  if (method === 'POST' && pathname === '/extended/homework/submit') {
    const body = HomeworkSubmitBody.parse(await readBody());
    assertCanAccessStudentLesson(ds, mod, actor, body.studentId, body.lessonPostId, date);
    const res = upsertHomeworkSubmission(ext, {
      organisationId: actor.organisationId,
      lessonPostId: body.lessonPostId,
      studentId: body.studentId,
      submissionText: body.submissionText,
      attachmentLabel: body.attachmentLabel,
      status: actor.activeContext === 'staff' ? body.status : 'submitted',
      teacherFeedback: actor.activeContext === 'staff' ? body.teacherFeedback : undefined,
      now,
    });
    await store.updateExtended(res.ext);
    return { handled: true, status: 200, payload: { record: res.record } };
  }

  // Guardian photo removal request
  const albumRemMatch = /^\/extended\/albums\/([^/]+)\/request-removal$/.exec(pathname);
  if (method === 'POST' && albumRemMatch) {
    if (actor.activeRole !== 'guardian') throw new AccessDeniedError();
    const albumId = decodeURIComponent(albumRemMatch[1]!);
    const album = ext.photoAlbums.find((a) => a.id === albumId);
    if (!album) return { handled: true, status: 404, payload: { error: 'Photo album not found' } };
    assertCanAccessSectionOrBranch(
      ds,
      actor,
      {
        organisationId: album.organisationId,
        branchId: album.branchId,
        sectionId: album.sectionId,
      },
      date,
    );
    const nextExt = requestPhotoRemoval(ext, { albumId, personId: actor.personId });
    await store.updateExtended(nextExt);
    return { handled: true, status: 200, payload: { ok: true } };
  }

  // --- STAFF EXTENDED HUB (Calendar, Syllabus, Library, Remarks, Albums, Directory, Payroll Close, WhatsApp, Rollover, Settings, Reports) ---
  if (method === 'GET' && pathname === '/extended/staff') {
    if (actor.activeContext !== 'staff') throw new AccessDeniedError();
    const inScope = (orgId: string, branchId?: string) =>
      isInActorOrgAndBranch(actor, orgId, branchId);
    const orgBranchIds = getOrgBranchIds(ds, actor.organisationId);
    const org = ds.organisations.find((o) => o.id === actor.organisationId);
    const orgSettings = getSchoolSettingsForOrg(ext, actor.organisationId, {
      organisationName: org?.displayName ?? org?.name,
    });
    const orgPayrollClose = getPayrollCloseForOrg(ext, actor.organisationId, actor.personId, now);
    const orgWhatsappWallet = getWhatsAppWalletForOrg(ext, actor.organisationId);

    const scopedEnrolments = ds.enrolments.filter(
      (e) => e.status === 'active' && inScope(e.organisationId, e.branchId),
    );
    const scopedStudentIds = new Set(scopedEnrolments.map((e) => e.studentId));

    const csvReportPreview = [
      'Admission ID,Student,Branch,Class,Attendance,Fee Balance (INR)',
      ...scopedEnrolments.map((e) => {
        const st = ds.students.find(
          (s) => s.id === e.studentId && s.organisationId === actor.organisationId,
        )!;
        const br = ds.branches.find(
          (b) => b.id === e.branchId && b.organisationId === actor.organisationId,
        )?.name ?? '';
        const sec = ds.sections.find(
          (s) => s.id === e.sectionId && s.organisationId === actor.organisationId,
        )?.name ?? '';
        const att = computeStudentDayAttendance(ds, st.id, date)?.status ?? 'unmarked';
        const bal = mod.feeLedger
          .filter((f) => f.organisationId === actor.organisationId && f.studentId === st.id)
          .reduce((sum, f) => sum + computeFeeBalance(f), 0);
        return `${st.admissionId},${st.fullName},${br},${sec},${att},${bal}`;
      }),
    ].join('\n');

    const scopedCalendarEvents = ext.calendarEvents.filter((e) =>
      inScope(e.organisationId, e.branchId),
    );

    const rolloverPreview = {
      currentYear: orgSettings.academicYearLabel,
      nextYear: '2028-29',
      activeStudentsToPromote: ds.students.filter(
        (s) =>
          s.organisationId === actor.organisationId &&
          s.active &&
          (actor.activeRole === 'owner' || scopedStudentIds.has(s.id)),
      ).length,
      openUnpublishedMarks: mod.examMarks.filter(
        (m) => inScope(m.organisationId, m.branchId) && m.status !== 'published',
      ).length,
      outstandingFeeAccounts: mod.feeLedger.filter(
        (f) => inScope(f.organisationId, f.branchId) && computeFeeBalance(f) > 0,
      ).length,
    };

    const scopedHomeworkSubmissions = ext.homeworkSubmissions.filter(
      (hs) =>
        hs.organisationId === actor.organisationId &&
        (actor.activeRole === 'owner' || scopedStudentIds.has(hs.studentId)),
    );

    return {
      handled: true,
      status: 200,
      payload: {
        date,
        nextWorkingDate: getNextWorkingSchoolDate(date, scopedCalendarEvents),
        calendarEvents: scopedCalendarEvents,
        syllabusChapters: ext.syllabusChapters.filter((c) => inScope(c.organisationId, c.branchId)),
        studyResources: ext.studyResources.filter((r) => inScope(r.organisationId, r.branchId)),
        homeworkSubmissions: scopedHomeworkSubmissions,
        studentRemarks: ext.studentRemarks.filter((r) => inScope(r.organisationId, r.branchId)),
        photoAlbums: ext.photoAlbums.filter((a) => inScope(a.organisationId, a.branchId)),
        staffDirectory: ext.staffDirectory.filter(
          (s) => orgBranchIds.has(s.branchId) && inScope(actor.organisationId, s.branchId),
        ),
        payrollClose: orgPayrollClose,
        whatsappWallet: orgWhatsappWallet,
        whatsappLogs: ext.whatsappLogs.filter((l) => l.organisationId === actor.organisationId),
        settings: orgSettings,
        rolloverPreview,
        csvReportPreview,
      },
    };
  }

  // Full 8-tab Student 360° profile (BRIEF.md §5 Level 4)
  const s360Match = /^\/extended\/student-360\/([^/]+)$/.exec(pathname);
  if (method === 'GET' && s360Match) {
    const studentId = decodeURIComponent(s360Match[1]!);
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
    const grade = ds.grades.find(
      (g) => g.id === enr.gradeId && g.organisationId === actor.organisationId,
    );
    const guardians = ds.guardianLinks
      .filter(
        (l) => l.organisationId === actor.organisationId && l.studentId === studentId && l.active,
      )
      .map((l) => {
        const p = ds.people.find(
          (x) => x.id === l.guardianPersonId && x.organisationId === actor.organisationId,
        );
        return {
          name: p?.fullName ?? 'Guardian',
          relationship: l.relationship,
          verified: l.verified,
          language: p?.preferredLanguage ?? 'en',
        };
      });

    const canSeeFinance = actor.activeRole !== 'teacher';

    return {
      handled: true,
      status: 200,
      payload: {
        date,
        student,
        branchName: branch?.name ?? '',
        gradeName: grade?.name ?? '',
        sectionName: section?.name ?? '',
        rollNumber: enr.rollNumber,
        enrolmentStartDate: enr.startDate,
        guardians,
        attendance: computeStudentDayAttendance(ds, studentId, date),
        revisions: ds.registerRevisions.filter(
          (r) => r.organisationId === actor.organisationId && r.studentId === studentId,
        ),
        lessons: mod.lessons.filter(
          (l) => l.organisationId === actor.organisationId && l.sectionId === enr.sectionId,
        ),
        homeworkSubmissions: ext.homeworkSubmissions.filter(
          (s) => s.organisationId === actor.organisationId && s.studentId === studentId,
        ),
        results: mod.examMarks.filter(
          (m) => m.organisationId === actor.organisationId && m.studentId === studentId,
        ),
        finance: canSeeFinance
          ? {
              items: mod.feeLedger
                .filter(
                  (f) => f.organisationId === actor.organisationId && f.studentId === studentId,
                )
                .map((f) => ({ ...f, balance: computeFeeBalance(f) })),
              receipts: mod.feeReceipts.filter(
                (r) => r.organisationId === actor.organisationId && r.studentId === studentId,
              ),
            }
          : null,
        notices: ds.notices.filter(
          (n) => n.organisationId === actor.organisationId && n.studentId === studentId,
        ),
        followUps: ds.followUps.filter(
          (f) => f.organisationId === actor.organisationId && f.studentId === studentId,
        ),
        remarks: ext.studentRemarks.filter(
          (r) => r.organisationId === actor.organisationId && r.studentId === studentId,
        ),
      },
    };
  }

  // Update Syllabus chapter status or exam portion toggle
  const sylMatch = /^\/extended\/syllabus\/([^/]+)$/.exec(pathname);
  if (method === 'POST' && sylMatch) {
    if (actor.activeContext !== 'staff') throw new AccessDeniedError();
    const chapterId = decodeURIComponent(sylMatch[1]!);
    const chapter = ext.syllabusChapters.find((c) => c.id === chapterId);
    if (!chapter) {
      return { handled: true, status: 404, payload: { error: 'Syllabus chapter not found' } };
    }
    assertCanAccessSectionOrBranch(
      ds,
      actor,
      { organisationId: chapter.organisationId, branchId: chapter.branchId },
      date,
    );
    const body = SyllabusPatchBody.parse(await readBody());
    const nextExt = updateSyllabusChapter(ext, { chapterId, ...body, now });
    await store.updateExtended(nextExt);
    return { handled: true, status: 200, payload: { ok: true } };
  }

  // Add study library resource
  if (method === 'POST' && pathname === '/extended/resources') {
    if (actor.activeContext !== 'staff') throw new AccessDeniedError();
    const body = ResourceAddBody.parse(await readBody());
    const section = ds.sections.find((s) => s.id === body.sectionId);
    if (!section) return { handled: true, status: 404, payload: { error: 'Section not found' } };
    assertCanAccessSectionOrBranch(
      ds,
      actor,
      { organisationId: section.organisationId, branchId: section.branchId, sectionId: section.id },
      date,
    );
    const res = addStudyResource(ext, {
      organisationId: actor.organisationId,
      branchId: section.branchId,
      ...body,
      uploadedByPersonId: actor.personId,
      now,
    });
    await store.updateExtended(res.ext);
    return { handled: true, status: 200, payload: { resource: res.resource } };
  }

  // Add teacher remark
  if (method === 'POST' && pathname === '/extended/remarks') {
    if (actor.activeContext !== 'staff') throw new AccessDeniedError();
    const body = RemarkAddBody.parse(await readBody());
    assertCanViewStudent(ds, actor, body.studentId, date);
    const enr = ds.enrolments.find((e) => e.studentId === body.studentId && e.status === 'active')!;
    const res = addStudentRemark(ext, {
      organisationId: actor.organisationId,
      branchId: enr.branchId,
      ...body,
      authorPersonId: actor.personId,
      now,
    });
    await store.updateExtended(res.ext);
    return { handled: true, status: 200, payload: { remark: res.remark } };
  }

  // Add calendar event / holiday
  if (method === 'POST' && pathname === '/extended/calendar') {
    if (
      actor.activeRole !== 'office' &&
      actor.activeRole !== 'principal' &&
      actor.activeRole !== 'owner'
    ) {
      throw new AccessDeniedError();
    }
    const body = CalendarAddBody.parse(await readBody());
    const nextExt = addCalendarEvent(ext, {
      organisationId: actor.organisationId,
      branchId: actor.activeBranchId,
      ...body,
      requiredItems: [],
    });
    await store.updateExtended(nextExt);
    return { handled: true, status: 200, payload: { ok: true } };
  }

  // Preview CSV student import (New / Changed / Unchanged / Needs review / Rejected)
  // Strictly compares against ONLY the signed-in organisation's students!
  if (method === 'POST' && pathname === '/extended/import/preview') {
    if (
      actor.activeRole !== 'office' &&
      actor.activeRole !== 'principal' &&
      actor.activeRole !== 'owner'
    ) {
      throw new AccessDeniedError();
    }
    const body = ImportPreviewBody.parse(await readBody());
    const orgScopedDs = {
      ...ds,
      students: ds.students.filter((s) => s.organisationId === actor.organisationId),
    };
    const preview = previewStudentCsvImport(orgScopedDs, body.csvText);
    return { handled: true, status: 200, payload: preview };
  }

  // Advance 8-stage payroll close (scoped per organisation; enforces preparer != approver)
  if (method === 'POST' && pathname === '/extended/payroll/advance') {
    if (actor.activeRole !== 'principal' && actor.activeRole !== 'owner') {
      throw new AccessDeniedError();
    }
    const body = PayrollAdvanceBody.parse(await readBody());
    const nextExt = advancePayrollCloseForOrg(ext, actor.organisationId, {
      nextStage: body.nextStage,
      actorPersonId: actor.personId,
      now,
    });
    await store.updateExtended(nextExt);
    return {
      handled: true,
      status: 200,
      payload: {
        payrollClose: getPayrollCloseForOrg(nextExt, actor.organisationId, actor.personId, now),
      },
    };
  }

  // Simulate WhatsApp fee reminders (scoped per organisation & branch — sends nothing externally!)
  if (method === 'POST' && pathname === '/extended/whatsapp/simulate-reminders') {
    if (
      actor.activeRole !== 'office' &&
      actor.activeRole !== 'principal' &&
      actor.activeRole !== 'owner'
    ) {
      throw new AccessDeniedError();
    }
    const dueFees = mod.feeLedger.filter(
      (f) => isInActorOrgAndBranch(actor, f.organisationId, f.branchId) && computeFeeBalance(f) > 0,
    );
    const recipients = dueFees.map((f, idx) => {
      const st = ds.students.find(
        (s) => s.id === f.studentId && s.organisationId === actor.organisationId,
      );
      const link = ds.guardianLinks.find(
        (l) => l.organisationId === actor.organisationId && l.studentId === f.studentId && l.active,
      );
      const guardian = link
        ? ds.people.find(
            (p) => p.id === link.guardianPersonId && p.organisationId === actor.organisationId,
          )
        : undefined;
      return {
        studentName: st?.fullName ?? 'Student',
        guardianName: guardian?.fullName ?? 'Guardian',
        optedIn: idx !== 1, // Demonstrates opted-out suppression cleanly in demo!
      };
    });
    const res = simulateWhatsAppFeeRemindersForOrg(ext, actor.organisationId, {
      recipients,
      now,
    });
    await store.updateExtended(res.ext);
    return {
      handled: true,
      status: 200,
      payload: {
        delivered: res.delivered,
        suppressed: res.suppressed,
        totalCostInr: res.totalCostInr,
        wallet: getWhatsAppWalletForOrg(res.ext, actor.organisationId),
      },
    };
  }

  // Update school policies / settings (per organisation — never overwrites another school!)
  if (method === 'POST' && pathname === '/extended/settings') {
    if (actor.activeRole !== 'principal' && actor.activeRole !== 'owner') {
      throw new AccessDeniedError();
    }
    const body = SettingsPatchBody.parse(await readBody());
    const org = ds.organisations.find((o) => o.id === actor.organisationId);
    const nextExt = updateSchoolSettingsForOrg(ext, actor.organisationId, body, {
      organisationName: org?.displayName ?? org?.name,
    });
    await store.updateExtended(nextExt);
    return {
      handled: true,
      status: 200,
      payload: {
        settings: getSchoolSettingsForOrg(nextExt, actor.organisationId, {
          organisationName: org?.displayName ?? org?.name,
        }),
      },
    };
  }

  return { handled: false };
}
