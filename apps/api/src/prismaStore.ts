import { PrismaClient } from '@prisma/client';
import {
  LAKEVIEW_IDS,
  type AttendanceStatus,
  type ExtendedModulesData,
  type PayrollCloseState,
  type Role,
  type SchoolDataset,
  type SchoolDate,
  type SchoolModulesData,
  type SchoolSettings,
  type WhatsAppWallet,
  type WorkspaceContext,
} from '@schoolchapter/domain';
import type { AuthStoreState } from './auth';
import type {
  DeletionRequestRecord,
  PersistedApiState,
  PushTokenRecord,
  UploadedFileRecord,
} from './store';

const SINGLETON_ID = 'primary';

export class PersistenceError extends Error {
  constructor(message: string, public override readonly cause?: unknown) {
    super(message);
    this.name = 'PersistenceError';
  }
}

/**
 * Real relational PostgreSQL persistence adapter backed by Prisma.
 * Every domain entity is stored in its own normalized SQL table (NO JSON snapshot table).
 * Every write runs inside an awaited atomic `prisma.$transaction(...)`; failures propagate cleanly.
 */
export class PrismaPostgresAdapter {
  private readonly prisma: PrismaClient;
  private writeChain: Promise<void> = Promise.resolve();

  constructor(databaseUrl?: string) {
    this.prisma = new PrismaClient(
      databaseUrl ? { datasources: { db: { url: databaseUrl } } } : undefined,
    );
  }

  getClient(): PrismaClient {
    return this.prisma;
  }

  async loadAll(): Promise<PersistedApiState | null> {
    const settingRows = await this.prisma.schoolSettingRecord.findMany();
    if (settingRows.length === 0) return null;

    const [
      organisations,
      branches,
      academicYears,
      grades,
      sections,
      people,
      roleGrants,
      teachingAssignments,
      students,
      enrolments,
      guardianLinks,
      registers,
      registerEntries,
      registerRevisions,
      notices,
      acknowledgements,
      followUps,
      auditEvents,
      timetable,
      lessons,
      homeworkCompletions,
      homeworkSubmissions,
      examSheets,
      examMarks,
      feeLedger,
      feeReceipts,
      expenses,
      staffAttendance,
      staffLeaves,
      staffLeaveBalances,
      payslips,
      announcements,
      studentLeaves,
      calendarEvents,
      syllabusChapters,
      studyResources,
      studentRemarks,
      photoAlbums,
      importBatches,
      staffDirectory,
      payrollCloseRows,
      waWalletRows,
      whatsappLogs,
      credentials,
      trustedDevices,
      sessions,
      otpChallenges,
      staffInvitations,
      parentalConsents,
      uploadedFiles,
      deletionRequests,
      pushTokens,
    ] = await Promise.all([
      this.prisma.organisation.findMany(),
      this.prisma.branch.findMany(),
      this.prisma.academicYear.findMany(),
      this.prisma.grade.findMany(),
      this.prisma.section.findMany(),
      this.prisma.person.findMany(),
      this.prisma.roleGrant.findMany(),
      this.prisma.teachingAssignment.findMany(),
      this.prisma.student.findMany(),
      this.prisma.enrolment.findMany(),
      this.prisma.guardianLink.findMany(),
      this.prisma.register.findMany(),
      this.prisma.registerEntry.findMany(),
      this.prisma.registerRevision.findMany(),
      this.prisma.notice.findMany(),
      this.prisma.acknowledgementRecord.findMany(),
      this.prisma.followUp.findMany(),
      this.prisma.auditEvent.findMany(),
      this.prisma.timetableSlot.findMany(),
      this.prisma.lessonRecord.findMany(),
      this.prisma.homeworkCompletionRecord.findMany(),
      this.prisma.homeworkSubmissionRecord.findMany(),
      this.prisma.examSheetRecord.findMany(),
      this.prisma.examMarkRecord.findMany(),
      this.prisma.feeAccountRecord.findMany(),
      this.prisma.feeReceiptRecord.findMany(),
      this.prisma.expenseRecord.findMany(),
      this.prisma.staffAttendanceRecord.findMany(),
      this.prisma.staffLeaveRecord.findMany(),
      this.prisma.staffLeaveBalanceRecord.findMany(),
      this.prisma.payslipRecord.findMany(),
      this.prisma.announcementRecord.findMany(),
      this.prisma.studentLeaveRecord.findMany(),
      this.prisma.calendarEventRecord.findMany(),
      this.prisma.syllabusChapterRecord.findMany(),
      this.prisma.studyResourceRecord.findMany(),
      this.prisma.studentRemarkRecord.findMany(),
      this.prisma.photoAlbumRecord.findMany(),
      this.prisma.importBatchRecord.findMany(),
      this.prisma.staffDirectoryRecord.findMany(),
      this.prisma.payrollCloseRecord.findMany(),
      this.prisma.whatsAppWalletRecord.findMany(),
      this.prisma.whatsAppLogRecord.findMany(),
      this.prisma.accountCredential.findMany(),
      this.prisma.deviceTrust.findMany(),
      this.prisma.authSession.findMany(),
      this.prisma.otpChallenge.findMany(),
      this.prisma.staffInvitation.findMany(),
      this.prisma.parentalConsent.findMany(),
      this.prisma.uploadedFile.findMany(),
      this.prisma.accountDeletionRequest.findMany(),
      this.prisma.pushDeviceToken.findMany(),
    ]);

    const primaryOrgId =
      organisations.find((o) => o.id === LAKEVIEW_IDS.org)?.id ??
      organisations[0]?.id ??
      settingRows[0]!.id;
    const setting =
      settingRows.find((r) => r.id === primaryOrgId) ??
      settingRows.find((r) => r.id === SINGLETON_ID) ??
      settingRows[0]!;
    const primaryOrg = organisations.find((o) => o.id === primaryOrgId);

    const settingsByOrg: Record<string, SchoolSettings> = {};
    for (const row of settingRows) {
      const key = row.id === SINGLETON_ID ? primaryOrgId : row.id;
      settingsByOrg[key] = {
        organisationName: row.organisationName,
        schoolCode: row.schoolCode,
        board: row.board,
        medium: row.medium,
        academicYearLabel: row.academicYearLabel,
        absenceWindowMinutes: row.absenceWindowMinutes,
        lateCountsAsAttending: row.lateCountsAsAttending,
        allowStudentFeeSummary: row.allowStudentFeeSummary,
        requireSeparatePayrollApprover: row.requireSeparatePayrollApprover,
        storageUsedMb: row.storageUsedMb,
        storageQuotaMb: row.storageQuotaMb,
        onboardingStepCompleted: row.onboardingStepCompleted,
        activeStudentSnapshotCount: row.activeStudentSnapshotCount,
        monthlyPlanInr: row.monthlyPlanInr,
        planTierLabel: row.planTierLabel,
        renewalDate: row.renewalDate as SchoolDate,
      };
    }

    const payrollCloseByOrg: Record<string, PayrollCloseState> = {};
    for (const row of payrollCloseRows) {
      const key = row.id === SINGLETON_ID ? primaryOrgId : row.id;
      payrollCloseByOrg[key] = {
        periodLabel: row.periodLabel,
        stage: row.stage as ExtendedModulesData['payrollClose']['stage'],
        preparedByPersonId: row.preparedByPersonId,
        approvedByPersonId: row.approvedByPersonId ?? undefined,
        updatedAt: row.updatedAt,
      };
    }
    const payrollClose = payrollCloseByOrg[primaryOrgId];

    const whatsappWalletByOrg: Record<string, WhatsAppWallet> = {};
    for (const row of waWalletRows) {
      const key = row.id === SINGLETON_ID ? primaryOrgId : row.id;
      whatsappWalletByOrg[key] = {
        creditBalanceInr: row.creditBalanceInr,
        ratePerMessageInr: row.ratePerMessageInr,
        monthlyCapInr: row.monthlyCapInr,
        spentThisMonthInr: row.spentThisMonthInr,
        optedInGuardians: row.optedInGuardians,
        optedOutGuardians: row.optedOutGuardians,
      };
    }
    const waWallet = whatsappWalletByOrg[primaryOrgId];

    const devicesByPerson = new Map<string, string[]>();
    for (const dt of trustedDevices) {
      const list = devicesByPerson.get(dt.personId) ?? [];
      list.push(dt.deviceId);
      devicesByPerson.set(dt.personId, list);
    }

    const dataset: SchoolDataset = {
      organisations: organisations.map((o) => ({
        id: o.id,
        name: o.name,
        displayName: o.displayName,
        defaultLanguage: o.defaultLanguage as 'en' | 'te',
        timezone: 'Asia/Kolkata' as const,
        currency: 'INR' as const,
        createdAt: o.createdAt,
      })),
      branches: branches.map((b) => ({
        id: b.id,
        organisationId: b.organisationId,
        name: b.name,
        code: b.code,
        city: b.city,
        state: b.state,
        active: b.active,
      })),
      academicYears: academicYears.map((y) => ({
        id: y.id,
        organisationId: y.organisationId,
        branchId: y.branchId,
        label: y.label,
        startDate: y.startDate as SchoolDate,
        endDate: y.endDate as SchoolDate,
        isCurrent: y.isCurrent,
      })),
      grades: grades.map((g) => ({
        id: g.id,
        organisationId: g.organisationId,
        branchId: g.branchId,
        name: g.name,
        code: g.code,
        sortOrder: g.sortOrder,
      })),
      sections: sections.map((s) => ({
        id: s.id,
        organisationId: s.organisationId,
        branchId: s.branchId,
        academicYearId: s.academicYearId,
        gradeId: s.gradeId,
        name: s.name,
        sectionLabel: s.sectionLabel,
        classTeacherPersonId: s.classTeacherPersonId ?? undefined,
      })),
      people: people.map((p) => ({
        id: p.id,
        organisationId: p.organisationId,
        fullName: p.fullName,
        preferredLanguage: p.preferredLanguage as 'en' | 'te',
        contactLabel: p.contactLabel ?? undefined,
        active: p.active,
      })),
      roleGrants: roleGrants.map((rg) => ({
        id: rg.id,
        organisationId: rg.organisationId,
        personId: rg.personId,
        role: rg.role as Role,
        branchId: rg.branchId ?? undefined,
        context: rg.context as WorkspaceContext,
        active: rg.active,
        grantedAt: rg.grantedAt,
        revokedAt: rg.revokedAt ?? undefined,
      })),
      teachingAssignments: teachingAssignments.map((ta) => ({
        id: ta.id,
        organisationId: ta.organisationId,
        branchId: ta.branchId,
        academicYearId: ta.academicYearId,
        sectionId: ta.sectionId,
        personId: ta.personId,
        isClassTeacher: ta.isClassTeacher,
        startDate: ta.startDate as SchoolDate,
        endDate: (ta.endDate ?? undefined) as SchoolDate | undefined,
        active: ta.active,
      })),
      students: students.map((s) => ({
        id: s.id,
        organisationId: s.organisationId,
        admissionId: s.admissionId,
        fullName: s.fullName,
        preferredName: s.preferredName ?? undefined,
        personId: s.personId ?? undefined,
        active: s.active,
      })),
      enrolments: enrolments.map((e) => ({
        id: e.id,
        organisationId: e.organisationId,
        branchId: e.branchId,
        academicYearId: e.academicYearId,
        gradeId: e.gradeId,
        sectionId: e.sectionId,
        studentId: e.studentId,
        rollNumber: e.rollNumber,
        startDate: e.startDate as SchoolDate,
        endDate: (e.endDate ?? undefined) as SchoolDate | undefined,
        status: e.status as 'active' | 'transferred' | 'withdrawn',
      })),
      guardianLinks: guardianLinks.map((gl) => ({
        id: gl.id,
        organisationId: gl.organisationId,
        studentId: gl.studentId,
        guardianPersonId: gl.guardianPersonId,
        relationship: gl.relationship as 'parent' | 'guardian',
        verified: gl.verified,
        active: gl.active,
        canReceiveNotices: gl.canReceiveNotices,
        linkedAt: gl.linkedAt,
        revokedAt: gl.revokedAt ?? undefined,
      })),
      registers: registers.map((r) => ({
        id: r.id,
        organisationId: r.organisationId,
        branchId: r.branchId,
        academicYearId: r.academicYearId,
        sectionId: r.sectionId,
        date: r.date as SchoolDate,
        status: r.status as 'draft' | 'incomplete' | 'submitted',
        syncStatus: r.syncStatus as 'synced' | 'pending_sync' | 'failed',
        version: r.version,
        submittedByPersonId: r.submittedByPersonId ?? undefined,
        submittedAt: r.submittedAt ?? undefined,
        lastIdempotencyKey: r.lastIdempotencyKey ?? '',
        updatedAt: r.updatedAt,
      })),
      registerEntries: registerEntries.map((re) => ({
        id: re.id,
        organisationId: re.organisationId,
        branchId: re.branchId,
        sectionId: re.sectionId,
        registerId: re.registerId,
        studentId: re.studentId,
        date: re.date as SchoolDate,
        status: re.status as AttendanceStatus,
        markedByPersonId: re.markedByPersonId ?? undefined,
        markedAt: re.markedAt ?? undefined,
        updatedAt: re.updatedAt,
      })),
      registerRevisions: registerRevisions.map((rr) => ({
        id: rr.id,
        organisationId: rr.organisationId,
        branchId: rr.branchId,
        registerId: rr.registerId,
        registerEntryId: rr.registerEntryId,
        studentId: rr.studentId,
        date: rr.date as SchoolDate,
        previousStatus: rr.previousStatus as AttendanceStatus,
        newStatus: rr.newStatus as AttendanceStatus,
        actorPersonId: rr.actorPersonId,
        actorRole: rr.actorRole as Role,
        reason: rr.reason,
        occurredAt: rr.occurredAt,
        idempotencyKey: rr.idempotencyKey,
      })),
      notices: notices.map((n) => ({
        id: n.id,
        organisationId: n.organisationId,
        branchId: n.branchId,
        studentId: n.studentId,
        registerId: n.registerId,
        registerEntryId: n.registerEntryId,
        guardianPersonId: n.guardianPersonId,
        date: n.date as SchoolDate,
        type: n.type as 'absence' | 'absence_correction',
        deliveryStatus: n.deliveryStatus as
          | 'queued'
          | 'sent'
          | 'cancelled'
          | 'suppressed'
          | 'failed',
        schoolName: n.schoolName,
        studentDisplayName: n.studentDisplayName,
        correctedToStatus: (n.correctedToStatus ?? undefined) as AttendanceStatus | undefined,
        createdAt: n.createdAt,
        sendAfter: n.sendAfter,
        sentAt: n.sentAt ?? undefined,
        cancelledAt: n.cancelledAt ?? undefined,
        cancelReason: n.cancelReason ?? undefined,
        linkedNoticeId: n.linkedNoticeId ?? undefined,
        idempotencyKey: n.idempotencyKey,
      })),
      acknowledgements: acknowledgements.map((a) => ({
        id: a.id,
        organisationId: a.organisationId,
        branchId: a.branchId,
        noticeId: a.noticeId,
        studentId: a.studentId,
        guardianPersonId: a.guardianPersonId,
        action: a.action as 'acknowledged' | 'callback_requested' | 'error_reported',
        note: a.note ?? undefined,
        occurredAt: a.occurredAt,
        idempotencyKey: a.idempotencyKey,
      })),
      followUps: followUps.map((f) => ({
        id: f.id,
        organisationId: f.organisationId,
        branchId: f.branchId,
        sectionId: f.sectionId,
        studentId: f.studentId ?? undefined,
        registerId: f.registerId,
        noticeId: f.noticeId ?? undefined,
        date: f.date as SchoolDate,
        reason: f.reason as 'absence_unanswered' | 'callback_requested' | 'error_reported' | 'incomplete_register',
        status: f.status as
          | 'awaiting_response'
          | 'acknowledged'
          | 'callback_requested'
          | 'error_reported'
          | 'assigned'
          | 'closed',
        assignedToPersonId: f.assignedToPersonId ?? undefined,
        callOutcome: f.callOutcome ?? undefined,
        createdAt: f.createdAt,
        updatedAt: f.updatedAt,
        closedAt: f.closedAt ?? undefined,
      })),
      auditEvents: auditEvents.map((ae) => ({
        id: ae.id,
        organisationId: ae.organisationId,
        branchId: ae.branchId ?? undefined,
        actorPersonId: ae.actorPersonId,
        actorRole: ae.actorRole as Role,
        action: ae.action,
        entityType: ae.entityType,
        entityId: ae.entityId,
        summary: ae.summary,
        reason: ae.reason ?? undefined,
        occurredAt: ae.occurredAt,
        idempotencyKey: ae.idempotencyKey,
      })),
    };

    const modules: SchoolModulesData = {
      timetable: timetable.map((t) => ({
        id: t.id,
        organisationId: t.organisationId,
        branchId: t.branchId,
        sectionId: t.sectionId,
        date: t.date as SchoolDate,
        periodNumber: t.periodNumber,
        startTime: t.startTime,
        endTime: t.endTime,
        subject: t.subject,
        teacherPersonId: t.teacherPersonId,
        substitutePersonId: t.substitutePersonId ?? undefined,
        room: t.room ?? undefined,
        isBreak: t.isBreak,
        needsCover: t.needsCover,
      })),
      lessons: lessons.map((l) => ({
        id: l.id,
        organisationId: l.organisationId,
        branchId: l.branchId,
        sectionId: l.sectionId,
        date: l.date as SchoolDate,
        subject: l.subject,
        chapter: l.chapter,
        topic: l.topic,
        classwork: l.classwork,
        homeworkTitle: l.homeworkTitle ?? undefined,
        homeworkDueDate: (l.homeworkDueDate ?? undefined) as SchoolDate | undefined,
        materialsForTomorrow: l.materialsForTomorrow,
        authorPersonId: l.authorPersonId,
        publishedAt: l.publishedAt,
      })),
      homeworkCompletions: homeworkCompletions.map((hc) => ({
        id: hc.id,
        organisationId: hc.organisationId,
        lessonPostId: hc.lessonPostId,
        studentId: hc.studentId,
        status: hc.status as 'pending' | 'self_reported_done' | 'teacher_verified',
        updatedAt: hc.updatedAt,
      })),
      feeLedger: feeLedger.map((fl) => ({
        id: fl.id,
        organisationId: fl.organisationId,
        branchId: fl.branchId,
        studentId: fl.studentId,
        feeHead: fl.feeHead,
        termLabel: fl.termLabel,
        dueDate: fl.dueDate as SchoolDate,
        billedAmount: fl.billedAmount,
        concessionAmount: fl.concessionAmount,
        paidAmount: fl.paidAmount,
        disputedReference: fl.disputedReference ?? undefined,
        disputedAt: fl.disputedAt ?? undefined,
      })),
      feeReceipts: feeReceipts.map((fr) => ({
        id: fr.id,
        receiptNumber: fr.receiptNumber,
        organisationId: fr.organisationId,
        branchId: fr.branchId,
        studentId: fr.studentId,
        feeLedgerItemId: fr.feeLedgerItemId,
        amount: fr.amount,
        mode: fr.mode as 'cash' | 'upi' | 'bank',
        reference: fr.reference ?? undefined,
        recordedByPersonId: fr.recordedByPersonId,
        paidAt: fr.paidAt,
        reversedAt: fr.reversedAt ?? undefined,
        reversalReason: fr.reversalReason ?? undefined,
        reversedByPersonId: fr.reversedByPersonId ?? undefined,
      })),
      expenses: expenses.map((ex) => ({
        id: ex.id,
        organisationId: ex.organisationId,
        branchId: ex.branchId,
        date: ex.date as SchoolDate,
        category: ex.category,
        payee: ex.payee,
        amount: ex.amount,
        recordedByPersonId: ex.recordedByPersonId,
        status: ex.status as 'pending' | 'approved',
      })),
      examSheets: examSheets.map((es) => ({
        id: es.id,
        organisationId: es.organisationId,
        branchId: es.branchId,
        sectionId: es.sectionId,
        examName: es.examName,
        subject: es.subject,
        maxMarks: es.maxMarks,
        examDate: es.examDate as SchoolDate,
      })),
      examMarks: examMarks.map((em) => ({
        id: em.id,
        organisationId: em.organisationId,
        branchId: em.branchId,
        sectionId: em.sectionId,
        examName: em.examName,
        subject: em.subject,
        studentId: em.studentId,
        maxMarks: em.maxMarks,
        marksObtained: em.marksObtained ?? undefined,
        outcome: em.outcome as 'scored' | 'absent' | 'exempt' | 'missing',
        remark: em.remark ?? undefined,
        status: em.status as 'draft' | 'submitted' | 'published',
        updatedByPersonId: em.updatedByPersonId,
        updatedAt: em.updatedAt,
      })),
      staffAttendance: staffAttendance.map((sa) => ({
        id: sa.id,
        organisationId: sa.organisationId,
        branchId: sa.branchId,
        personId: sa.personId,
        date: sa.date as SchoolDate,
        shiftStart: sa.shiftStart,
        shiftEnd: sa.shiftEnd,
        checkInAt: sa.checkInAt ?? undefined,
        checkOutAt: sa.checkOutAt ?? undefined,
        status: sa.status as 'present' | 'late' | 'absent' | 'approved_leave' | 'pending',
      })),
      staffLeaves: staffLeaves.map((sl) => ({
        id: sl.id,
        organisationId: sl.organisationId,
        branchId: sl.branchId,
        personId: sl.personId,
        leaveType: sl.leaveType as 'paid' | 'unpaid' | 'casual',
        date: sl.date as SchoolDate,
        reason: sl.reason,
        status: sl.status as 'pending' | 'approved' | 'declined',
        reviewedByPersonId: sl.reviewedByPersonId ?? undefined,
        createdAt: sl.createdAt,
      })),
      staffLeaveBalances: staffLeaveBalances.map((b) => ({
        personId: b.personId,
        paidDaysRemaining: b.daysRemain,
      })),
      payslips: payslips.map((ps) => ({
        id: ps.id,
        organisationId: ps.organisationId,
        branchId: ps.branchId,
        personId: ps.personId,
        employeeName: ps.employeeName,
        designation: ps.designation,
        periodLabel: ps.periodLabel,
        basePay: ps.basePay,
        allowances: ps.allowances,
        extraDuty: ps.extraDuty,
        deductions: ps.deductions,
        netPay: ps.netPay,
        approvalStatus: ps.approvalStatus as 'draft' | 'reviewed' | 'released',
        paymentStatus: ps.paymentStatus as 'unpaid' | 'paid',
        paymentReference: ps.paymentReference ?? undefined,
        updatedAt: ps.updatedAt,
      })),
      announcements: announcements.map((a) => ({
        id: a.id,
        organisationId: a.organisationId,
        branchId: a.branchId ?? undefined,
        sectionId: a.sectionId ?? undefined,
        kind: a.kind as 'circular' | 'event',
        title: a.title,
        body: a.body,
        eventDate: (a.eventDate ?? undefined) as SchoolDate | undefined,
        authorPersonId: a.authorPersonId,
        publishedAt: a.publishedAt,
        rsvpPersonIds: a.rsvpPersonIds,
      })),
      studentLeaves: studentLeaves.map((sl) => ({
        id: sl.id,
        organisationId: sl.organisationId,
        branchId: sl.branchId,
        sectionId: sl.sectionId,
        studentId: sl.studentId,
        guardianPersonId: sl.guardianPersonId,
        fromDate: sl.fromDate as SchoolDate,
        toDate: sl.toDate as SchoolDate,
        reason: sl.reason,
        status: sl.status as 'pending' | 'approved' | 'declined',
        reviewedByPersonId: sl.reviewedByPersonId ?? undefined,
        createdAt: sl.createdAt,
      })),
    };

    const extended: ExtendedModulesData = {
      calendarEvents: calendarEvents.map((ce) => ({
        id: ce.id,
        organisationId: ce.organisationId,
        branchId: ce.branchId ?? undefined,
        date: ce.date as SchoolDate,
        title: ce.title,
        category: ce.category as 'holiday' | 'exam' | 'event' | 'working_saturday' | 'assembly',
        location: ce.location ?? undefined,
        requiredItems: ce.requiredItems,
        requiresConsent: ce.requiresConsent,
        requiresRsvp: ce.requiresRsvp,
        acknowledgedBy: ce.acknowledgedBy,
        rsvpBy: ce.rsvpBy,
        consentedBy: ce.consentedBy,
      })),
      syllabusChapters: syllabusChapters.map((sc) => ({
        id: sc.id,
        organisationId: sc.organisationId,
        branchId: sc.branchId,
        gradeCode: sc.gradeCode,
        subject: sc.subject,
        chapterNumber: sc.chapterNumber,
        title: sc.title,
        status: sc.status as 'planned' | 'in_progress' | 'covered' | 'needs_revision',
        includedInNextExam: sc.includedInNextExam,
        updatedAt: sc.updatedAt,
      })),
      studyResources: studyResources.map((sr) => ({
        id: sr.id,
        organisationId: sr.organisationId,
        branchId: sr.branchId,
        sectionId: sr.sectionId,
        subject: sr.subject,
        chapterTitle: sr.chapterTitle,
        title: sr.title,
        fileType: sr.fileType as 'pdf' | 'note' | 'worksheet' | 'image' | 'audio' | 'link',
        fileSizeLabel: sr.fileSizeLabel,
        summary: sr.summary,
        uploadedByPersonId: sr.uploadedByPersonId,
        uploadedAt: sr.uploadedAt,
      })),
      homeworkSubmissions: homeworkSubmissions.map((hs) => ({
        id: hs.id,
        organisationId: hs.organisationId,
        lessonPostId: hs.lessonPostId,
        studentId: hs.studentId,
        submissionText: hs.submissionText,
        attachmentLabel: hs.attachmentLabel ?? undefined,
        status: hs.status as 'submitted' | 'returned' | 'verified' | 'excused',
        teacherFeedback: hs.teacherFeedback ?? undefined,
        submittedAt: hs.submittedAt,
      })),
      studentRemarks: studentRemarks.map((sr) => ({
        id: sr.id,
        organisationId: sr.organisationId,
        branchId: sr.branchId,
        studentId: sr.studentId,
        category: sr.category as 'appreciation' | 'achievement' | 'improvement' | 'concern',
        visibility: sr.visibility as 'staff_only' | 'guardian_only' | 'student_visible',
        text: sr.text,
        authorPersonId: sr.authorPersonId,
        createdAt: sr.createdAt,
      })),
      photoAlbums: photoAlbums.map((pa) => ({
        id: pa.id,
        organisationId: pa.organisationId,
        branchId: pa.branchId,
        sectionId: pa.sectionId ?? undefined,
        title: pa.title,
        eventDate: pa.eventDate as SchoolDate,
        photoCount: pa.photoCount,
        storageMb: pa.storageMb,
        mediaConsentVerified: pa.mediaConsentVerified,
        removalRequestedBy: pa.removalRequestedBy,
      })),
      importBatches: importBatches.map((ib) => ({
        id: ib.id,
        createdAt: ib.createdAt,
        actorPersonId: ib.actorPersonId,
        totalRows: ib.totalRows,
        importedCount: ib.importedCount,
        undone: ib.undone,
      })),
      staffDirectory: staffDirectory.map((sd) => ({
        personId: sd.personId,
        staffCode: sd.staffCode,
        fullName: sd.fullName,
        branchId: sd.branchId,
        department: sd.department as 'teaching' | 'office' | 'leadership' | 'support',
        designation: sd.designation,
        employmentType: sd.employmentType as 'full_time' | 'part_time' | 'contract',
        joiningDate: sd.joiningDate as SchoolDate,
        shiftLabel: sd.shiftLabel,
        status: sd.status as 'active' | 'invited' | 'on_leave' | 'departed',
        assignedClasses: sd.assignedClasses,
        openIssuesCount: sd.openIssuesCount,
      })),
      payrollClose: payrollClose ?? {
        periodLabel: 'June 2027',
        stage: 'validated',
        preparedByPersonId: 'person_r_das',
        updatedAt: new Date().toISOString(),
      },
      payrollCloseByOrg,
      whatsappWallet: waWallet ?? {
        creditBalanceInr: 500,
        ratePerMessageInr: 0.115,
        monthlyCapInr: 1500,
        spentThisMonthInr: 0,
        optedInGuardians: 0,
        optedOutGuardians: 0,
      },
      whatsappWalletByOrg,
      whatsappLogs: whatsappLogs.map((wl) => ({
        id: wl.id,
        organisationId: wl.organisationId,
        studentName: wl.studentName,
        guardianName: wl.guardianName,
        templateType: wl.templateType as 'absence_alert' | 'absence_correction' | 'fee_reminder',
        deliveryStatus: wl.deliveryStatus as
          | 'queued'
          | 'delivered'
          | 'failed'
          | 'suppressed_opted_out'
          | 'suppressed_no_credit',
        acknowledged: wl.acknowledged,
        costInr: wl.costInr,
        occurredAt: wl.occurredAt,
      })),
      settings: settingsByOrg[primaryOrgId] ?? {
        organisationName: setting.organisationName,
        schoolCode: setting.schoolCode,
        board: setting.board,
        medium: setting.medium,
        academicYearLabel: setting.academicYearLabel,
        absenceWindowMinutes: setting.absenceWindowMinutes,
        lateCountsAsAttending: setting.lateCountsAsAttending,
        allowStudentFeeSummary: setting.allowStudentFeeSummary,
        requireSeparatePayrollApprover: setting.requireSeparatePayrollApprover,
        storageUsedMb: setting.storageUsedMb,
        storageQuotaMb: setting.storageQuotaMb,
        onboardingStepCompleted: setting.onboardingStepCompleted,
        activeStudentSnapshotCount: setting.activeStudentSnapshotCount,
        monthlyPlanInr: setting.monthlyPlanInr,
        planTierLabel: setting.planTierLabel,
        renewalDate: setting.renewalDate as SchoolDate,
      },
      settingsByOrg,
    };

    const auth: AuthStoreState = {
      schoolCode: primaryOrg?.schoolCode ?? setting.schoolCode,
      credentials: credentials.map((c) => ({
        personId: c.personId,
        mobileNumber: c.mobileNumber ?? undefined,
        passwordHash: c.passwordHash ?? undefined,
        mustChangePassword: c.mustChangePassword,
        failedAttempts: c.failedAttempts,
        lockedUntil: c.lockedUntil ?? undefined,
        consentAcceptedAt: c.consentAcceptedAt ?? undefined,
        trustedDeviceIds: devicesByPerson.get(c.personId) ?? [],
      })),
      sessions: sessions.map((s) => ({
        id: s.id,
        organisationId: s.organisationId,
        personId: s.personId,
        role: s.role as Role,
        context: s.context as WorkspaceContext,
        branchId: s.branchId ?? undefined,
        deviceId: s.deviceId,
        tokenHash: s.tokenHash,
        createdAt: s.createdAt,
        expiresAt: s.expiresAt,
        revokedAt: s.revokedAt ?? undefined,
      })),
      otpChallenges: otpChallenges.map((o) => ({
        id: o.id,
        mobileNumber: o.mobileNumber,
        purpose: o.purpose as 'parent_login' | 'staff_device',
        codeHash: o.codeHash,
        personId: o.personId ?? undefined,
        deviceId: o.deviceId ?? undefined,
        attempts: o.attempts,
        expiresAt: o.expiresAt,
        consumedAt: o.consumedAt ?? undefined,
      })),
      staffInvitations: staffInvitations.map((i) => ({
        id: i.id,
        organisationId: i.organisationId,
        branchId: i.branchId ?? undefined,
        fullName: i.fullName,
        mobileNumber: i.mobileNumber,
        role: i.role as 'teacher' | 'office' | 'principal' | 'owner',
        inviteCode: i.inviteCode,
        invitedByPersonId: i.invitedByPersonId,
        createdAt: i.createdAt,
        acceptedAt: i.acceptedAt ?? undefined,
      })),
      parentalConsents: parentalConsents.map((pc) => ({
        studentId: pc.studentId,
        guardianPersonId: pc.guardianPersonId,
        grantedAt: pc.grantedAt,
        policyVersion: pc.policyVersion,
      })),
    };

    const files: UploadedFileRecord[] = uploadedFiles.map((f) => ({
      id: f.id,
      organisationId: f.organisationId,
      branchId: f.branchId ?? undefined,
      sectionId: f.sectionId ?? undefined,
      kind: f.kind as 'note' | 'pdf' | 'photo',
      fileName: f.fileName,
      mimeType: f.mimeType,
      sizeBytes: f.sizeBytes,
      contentBase64: f.contentBase64,
      uploadedByPersonId: f.uploadedByPersonId,
      createdAt: f.createdAt,
    }));

    const deletions: DeletionRequestRecord[] = deletionRequests.map((d) => ({
      id: d.id,
      organisationId: d.organisationId,
      personId: d.personId,
      reason: d.reason,
      status: d.status as 'requested' | 'completed',
      requestedAt: d.requestedAt,
    }));

    const tokens: PushTokenRecord[] = pushTokens.map((pt) => ({
      personId: pt.personId,
      token: pt.token,
      platform: pt.platform as 'android' | 'ios' | 'web',
      updatedAt: pt.updatedAt,
    }));

    return {
      demoDate: setting.demoDate as SchoolDate,
      includeFortyStudentSection: setting.includeFortyStudentSection,
      dataset,
      modules,
      extended,
      auth,
      uploadedFiles: files,
      deletionRequests: deletions,
      pushTokens: tokens,
    };
  }

  /**
   * Atomically persists all normalized relational tables inside a single PostgreSQL transaction.
   * Serializes concurrent writes and throws `PersistenceError` on any DB failure.
   */
  async saveAll(state: PersistedApiState): Promise<void> {
    const run = async () => {
      try {
        await this.prisma.$transaction(
          async (tx) => {
            const ds = state.dataset;
            const mod = state.modules;
            const ext = state.extended;
            const auth = state.auth;
            const personIds = new Set(ds.people.map((p) => p.id));

            // 1. Delete children in reverse FK order
            await tx.pushDeviceToken.deleteMany();
            await tx.accountDeletionRequest.deleteMany();
            await tx.uploadedFile.deleteMany();
            await tx.deviceTrust.deleteMany();
            await tx.authSession.deleteMany();
            await tx.accountCredential.deleteMany();
            await tx.otpChallenge.deleteMany();
            await tx.staffInvitation.deleteMany();
            await tx.parentalConsent.deleteMany();
            await tx.auditEvent.deleteMany();
            await tx.acknowledgementRecord.deleteMany();
            await tx.followUp.deleteMany();
            await tx.notice.deleteMany();
            await tx.registerRevision.deleteMany();
            await tx.registerEntry.deleteMany();
            await tx.register.deleteMany();
            await tx.guardianLink.deleteMany();
            await tx.enrolment.deleteMany();
            await tx.student.deleteMany();
            await tx.teachingAssignment.deleteMany();
            await tx.roleGrant.deleteMany();
            await tx.person.deleteMany();
            await tx.section.deleteMany();
            await tx.grade.deleteMany();
            await tx.academicYear.deleteMany();
            await tx.branch.deleteMany();
            await tx.organisation.deleteMany();

            await tx.timetableSlot.deleteMany();
            await tx.lessonRecord.deleteMany();
            await tx.homeworkCompletionRecord.deleteMany();
            await tx.homeworkSubmissionRecord.deleteMany();
            await tx.examSheetRecord.deleteMany();
            await tx.examMarkRecord.deleteMany();
            await tx.feeAccountRecord.deleteMany();
            await tx.feeReceiptRecord.deleteMany();
            await tx.expenseRecord.deleteMany();
            await tx.staffAttendanceRecord.deleteMany();
            await tx.staffLeaveRecord.deleteMany();
            await tx.staffLeaveBalanceRecord.deleteMany();
            await tx.payslipRecord.deleteMany();
            await tx.announcementRecord.deleteMany();
            await tx.studentLeaveRecord.deleteMany();
            await tx.calendarEventRecord.deleteMany();
            await tx.syllabusChapterRecord.deleteMany();
            await tx.studyResourceRecord.deleteMany();
            await tx.studentRemarkRecord.deleteMany();
            await tx.photoAlbumRecord.deleteMany();
            await tx.importBatchRecord.deleteMany();
            await tx.staffDirectoryRecord.deleteMany();
            await tx.payrollCloseRecord.deleteMany();
            await tx.whatsAppWalletRecord.deleteMany();
            await tx.whatsAppLogRecord.deleteMany();
            await tx.schoolSettingRecord.deleteMany();

            // 2. Insert parents first, then children in FK order
            if (ds.organisations.length > 0) {
              await tx.organisation.createMany({
                data: ds.organisations.map((o, idx) => ({
                  id: o.id,
                  name: o.name,
                  displayName: o.displayName,
                  schoolCode: idx === 0 ? auth.schoolCode : `${auth.schoolCode}_${idx}`,
                  defaultLanguage: o.defaultLanguage,
                  timezone: o.timezone,
                  currency: o.currency,
                  createdAt: o.createdAt,
                })),
              });
            }
            if (ds.branches.length > 0) {
              await tx.branch.createMany({ data: ds.branches });
            }
            if (ds.academicYears.length > 0) {
              await tx.academicYear.createMany({ data: ds.academicYears });
            }
            if (ds.grades.length > 0) {
              await tx.grade.createMany({ data: ds.grades });
            }
            if (ds.sections.length > 0) {
              await tx.section.createMany({ data: ds.sections });
            }
            if (ds.people.length > 0) {
              await tx.person.createMany({
                data: ds.people.map((p) => ({
                  id: p.id,
                  organisationId: p.organisationId,
                  fullName: p.fullName,
                  preferredLanguage: p.preferredLanguage,
                  contactLabel: p.contactLabel,
                  active: p.active,
                })),
              });
            }
            if (ds.roleGrants.length > 0) {
              await tx.roleGrant.createMany({
                data: ds.roleGrants.filter((rg) => personIds.has(rg.personId)),
              });
            }
            if (ds.teachingAssignments.length > 0) {
              await tx.teachingAssignment.createMany({ data: ds.teachingAssignments });
            }
            if (ds.students.length > 0) {
              await tx.student.createMany({ data: ds.students });
            }
            if (ds.enrolments.length > 0) {
              await tx.enrolment.createMany({ data: ds.enrolments });
            }
            if (ds.guardianLinks.length > 0) {
              await tx.guardianLink.createMany({ data: ds.guardianLinks });
            }
            if (ds.registers.length > 0) {
              await tx.register.createMany({ data: ds.registers });
            }
            if (ds.registerEntries.length > 0) {
              await tx.registerEntry.createMany({ data: ds.registerEntries });
            }
            if (ds.registerRevisions.length > 0) {
              await tx.registerRevision.createMany({ data: ds.registerRevisions });
            }
            if (ds.notices.length > 0) {
              await tx.notice.createMany({ data: ds.notices });
            }
            if (ds.acknowledgements.length > 0) {
              await tx.acknowledgementRecord.createMany({ data: ds.acknowledgements });
            }
            if (ds.followUps.length > 0) {
              await tx.followUp.createMany({ data: ds.followUps });
            }
            if (ds.auditEvents.length > 0) {
              await tx.auditEvent.createMany({ data: ds.auditEvents });
            }

            // School modules
            if (mod.timetable.length > 0) {
              await tx.timetableSlot.createMany({ data: mod.timetable });
            }
            if (mod.lessons.length > 0) {
              await tx.lessonRecord.createMany({ data: mod.lessons });
            }
            if (mod.homeworkCompletions.length > 0) {
              await tx.homeworkCompletionRecord.createMany({ data: mod.homeworkCompletions });
            }
            if (ext.homeworkSubmissions.length > 0) {
              await tx.homeworkSubmissionRecord.createMany({ data: ext.homeworkSubmissions });
            }
            if (mod.examSheets.length > 0) {
              await tx.examSheetRecord.createMany({ data: mod.examSheets });
            }
            if (mod.examMarks.length > 0) {
              await tx.examMarkRecord.createMany({ data: mod.examMarks });
            }
            if (mod.feeLedger.length > 0) {
              await tx.feeAccountRecord.createMany({ data: mod.feeLedger });
            }
            if (mod.feeReceipts.length > 0) {
              await tx.feeReceiptRecord.createMany({ data: mod.feeReceipts });
            }
            if (mod.expenses.length > 0) {
              await tx.expenseRecord.createMany({ data: mod.expenses });
            }
            if (mod.staffAttendance.length > 0) {
              await tx.staffAttendanceRecord.createMany({ data: mod.staffAttendance });
            }
            if (mod.staffLeaves.length > 0) {
              await tx.staffLeaveRecord.createMany({ data: mod.staffLeaves });
            }
            if (mod.staffLeaveBalances.length > 0) {
              await tx.staffLeaveBalanceRecord.createMany({
                data: mod.staffLeaveBalances.map((b) => ({
                  personId: b.personId,
                  daysRemain: b.paidDaysRemaining,
                })),
              });
            }
            if (mod.payslips.length > 0) {
              await tx.payslipRecord.createMany({ data: mod.payslips });
            }
            if (mod.announcements.length > 0) {
              await tx.announcementRecord.createMany({ data: mod.announcements });
            }
            if (mod.studentLeaves.length > 0) {
              await tx.studentLeaveRecord.createMany({ data: mod.studentLeaves });
            }

            // Extended modules
            if (ext.calendarEvents.length > 0) {
              await tx.calendarEventRecord.createMany({ data: ext.calendarEvents });
            }
            if (ext.syllabusChapters.length > 0) {
              await tx.syllabusChapterRecord.createMany({ data: ext.syllabusChapters });
            }
            if (ext.studyResources.length > 0) {
              await tx.studyResourceRecord.createMany({ data: ext.studyResources });
            }
            if (ext.studentRemarks.length > 0) {
              await tx.studentRemarkRecord.createMany({ data: ext.studentRemarks });
            }
            if (ext.photoAlbums.length > 0) {
              await tx.photoAlbumRecord.createMany({ data: ext.photoAlbums });
            }
            if (ext.importBatches.length > 0) {
              await tx.importBatchRecord.createMany({ data: ext.importBatches });
            }
            if (ext.staffDirectory.length > 0) {
              await tx.staffDirectoryRecord.createMany({ data: ext.staffDirectory });
            }
            const primaryOrgId =
              ds.organisations.find((o) => o.id === LAKEVIEW_IDS.org)?.id ??
              ds.organisations[0]?.id ??
              SINGLETON_ID;
            const payrollMap = ext.payrollCloseByOrg ?? { [primaryOrgId]: ext.payrollClose };
            const payrollRows = Object.entries(payrollMap).map(([orgId, p]) => ({
              id: orgId,
              ...p,
            }));
            if (payrollRows.length > 0) {
              await tx.payrollCloseRecord.createMany({ data: payrollRows });
            }

            const walletMap = ext.whatsappWalletByOrg ?? { [primaryOrgId]: ext.whatsappWallet };
            const walletRows = Object.entries(walletMap).map(([orgId, w]) => ({
              id: orgId,
              ...w,
            }));
            if (walletRows.length > 0) {
              await tx.whatsAppWalletRecord.createMany({ data: walletRows });
            }

            if (ext.whatsappLogs.length > 0) {
              await tx.whatsAppLogRecord.createMany({ data: ext.whatsappLogs });
            }

            const settingsMap = ext.settingsByOrg ?? { [primaryOrgId]: ext.settings };
            const settingRows = Object.entries(settingsMap).map(([orgId, s]) => ({
              id: orgId,
              demoDate: state.demoDate,
              includeFortyStudentSection: state.includeFortyStudentSection,
              ...s,
            }));
            if (settingRows.length > 0) {
              await tx.schoolSettingRecord.createMany({ data: settingRows });
            }

            // Auth & security tables
            const validCreds = auth.credentials.filter((c) => personIds.has(c.personId));
            if (validCreds.length > 0) {
              await tx.accountCredential.createMany({
                data: validCreds.map((c) => ({
                  personId: c.personId,
                  mobileNumber: c.mobileNumber,
                  passwordHash: c.passwordHash,
                  mustChangePassword: c.mustChangePassword,
                  failedAttempts: c.failedAttempts,
                  lockedUntil: c.lockedUntil,
                  consentAcceptedAt: c.consentAcceptedAt,
                })),
              });
              const trustRows = validCreds.flatMap((c) =>
                c.trustedDeviceIds.map((deviceId) => ({ personId: c.personId, deviceId })),
              );
              if (trustRows.length > 0) {
                await tx.deviceTrust.createMany({ data: trustRows, skipDuplicates: true });
              }
            }
            const validSessions = auth.sessions.filter((s) => personIds.has(s.personId));
            if (validSessions.length > 0) {
              await tx.authSession.createMany({ data: validSessions });
            }
            if (auth.otpChallenges.length > 0) {
              await tx.otpChallenge.createMany({ data: auth.otpChallenges });
            }
            if (auth.staffInvitations.length > 0) {
              await tx.staffInvitation.createMany({ data: auth.staffInvitations });
            }
            if (auth.parentalConsents.length > 0) {
              await tx.parentalConsent.createMany({ data: auth.parentalConsents });
            }

            // Files, deletion requests, push tokens
            if (state.uploadedFiles.length > 0) {
              await tx.uploadedFile.createMany({ data: state.uploadedFiles });
            }
            if (state.deletionRequests.length > 0) {
              await tx.accountDeletionRequest.createMany({ data: state.deletionRequests });
            }
            const validTokens = state.pushTokens.filter((pt) => personIds.has(pt.personId));
            if (validTokens.length > 0) {
              await tx.pushDeviceToken.createMany({ data: validTokens });
            }
          },
          { timeout: 30_000 },
        );
      } catch (err) {
        throw new PersistenceError(
          err instanceof Error ? err.message : 'PostgreSQL transaction failed',
          err,
        );
      }
    };

    const next = this.writeChain.then(run, run);
    this.writeChain = next.catch(() => undefined);
    return next;
  }

  async disconnect(): Promise<void> {
    await this.prisma.$disconnect();
  }
}
