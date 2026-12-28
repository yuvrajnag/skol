import { ExtendedModulesData } from '../fixtures/extendedModulesSeed';
import { SchoolDataset } from '../fixtures/lakeview';
import {
  CalendarEvent,
  CalendarEventSchema,
  HomeworkSubmissionRecord,
  HomeworkSubmissionRecordSchema,
  IsoTimestamp,
  PayrollCloseState,
  SchoolDate,
  SchoolSettings,
  StudentImportPreviewRow,
  StudentImportPreviewRowSchema,
  StudentRemark,
  StudentRemarkSchema,
  StudyResource,
  StudyResourceSchema,
  SyllabusChapter,
  WhatsAppDeliveryLogSchema,
} from '../types/index';

/**
 * Strips leading spreadsheet formula characters (=, +, -, @) to block CSV formula/macro injection.
 */
function sanitizeImportedCell(raw: string): string {
  const trimmed = raw.trim();
  if (/^[=+\-@]/.test(trimmed)) {
    return trimmed.replace(/^[=+\-@]+/, '').trim();
  }
  return trimmed;
}

/**
 * Previews pasted CSV rows into New / Changed / Unchanged / Needs review / Rejected
 * while preserving leading zeros on Admission IDs (e.g. "00071") and checking repeat uploads.
 */
export function previewStudentCsvImport(
  dataset: SchoolDataset,
  csvText: string,
): {
  rows: StudentImportPreviewRow[];
  counts: Record<StudentImportPreviewRow['status'], number>;
} {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const existingByAdm = new Map(dataset.students.map((s) => [s.admissionId, s]));
  const seenInBatch = new Set<string>();
  const rows: StudentImportPreviewRow[] = [];

  lines.forEach((line, idx) => {
    // Skip header row if first cell looks like "Admission ID"
    if (idx === 0 && /admission/i.test(line)) return;

    const cols = line.split(',').map(sanitizeImportedCell);
    const admissionId = cols[0] ?? '';
    const fullName = cols[1] ?? '';
    const grade = cols[2] ?? '';
    const section = cols[3] ?? '';
    const rollNumber = cols[4] ?? '';
    const guardianName = cols[5] ?? '';
    const language = cols[6] ?? 'English';

    let status: StudentImportPreviewRow['status'] = 'new';
    let issue: string | undefined;

    if (!admissionId || !fullName || !grade || !section) {
      status = 'rejected';
      issue = 'Missing required field (Admission ID, Name, Grade, or Section).';
    } else if (seenInBatch.has(admissionId)) {
      status = 'rejected';
      issue = `Duplicate Admission ID ${admissionId} inside this upload.`;
    } else {
      seenInBatch.add(admissionId);
      const existing = existingByAdm.get(admissionId);
      if (existing) {
        if (existing.fullName.toLowerCase() === fullName.toLowerCase()) {
          status = 'unchanged';
        } else {
          status = 'changed';
          issue = `Name differs from current record (${existing.fullName}).`;
        }
      } else if (!guardianName) {
        status = 'needs_review';
        issue = 'Missing guardian name — creates office follow-up.';
      }
    }

    rows.push(
      StudentImportPreviewRowSchema.parse({
        rowNumber: idx + 1,
        admissionId,
        fullName,
        grade,
        section,
        rollNumber: rollNumber || '—',
        guardianName,
        language,
        status,
        issue,
      }),
    );
  });

  const counts = {
    new: rows.filter((r) => r.status === 'new').length,
    changed: rows.filter((r) => r.status === 'changed').length,
    unchanged: rows.filter((r) => r.status === 'unchanged').length,
    needs_review: rows.filter((r) => r.status === 'needs_review').length,
    rejected: rows.filter((r) => r.status === 'rejected').length,
  };

  return { rows, counts };
}

/** Updates a syllabus chapter status or exam portion inclusion (explicit teacher toggle). */
export function updateSyllabusChapter(
  ext: ExtendedModulesData,
  input: {
    chapterId: string;
    status?: SyllabusChapter['status'];
    includedInNextExam?: boolean;
    now: IsoTimestamp;
  },
): ExtendedModulesData {
  return {
    ...ext,
    syllabusChapters: ext.syllabusChapters.map((c) =>
      c.id === input.chapterId
        ? {
            ...c,
            status: input.status ?? c.status,
            includedInNextExam:
              input.includedInNextExam !== undefined
                ? input.includedInNextExam
                : c.includedInNextExam,
            updatedAt: input.now,
          }
        : c,
    ),
  };
}

export function addStudyResource(
  ext: ExtendedModulesData,
  input: Omit<StudyResource, 'id' | 'uploadedAt'> & { now: IsoTimestamp },
): { ext: ExtendedModulesData; resource: StudyResource } {
  const { now, ...rest } = input;
  const resource = StudyResourceSchema.parse({
    ...rest,
    id: `res_${ext.studyResources.length + 1}`,
    uploadedAt: now,
  });
  return {
    ext: { ...ext, studyResources: [resource, ...ext.studyResources] },
    resource,
  };
}

/** Records a student digital homework submission or teacher feedback/verification. */
export function upsertHomeworkSubmission(
  ext: ExtendedModulesData,
  input: Omit<HomeworkSubmissionRecord, 'id' | 'submittedAt'> & { now: IsoTimestamp },
): { ext: ExtendedModulesData; record: HomeworkSubmissionRecord } {
  const { now, ...rest } = input;
  const idx = ext.homeworkSubmissions.findIndex(
    (s) => s.lessonPostId === rest.lessonPostId && s.studentId === rest.studentId,
  );
  const record = HomeworkSubmissionRecordSchema.parse({
    ...rest,
    id: idx >= 0 ? ext.homeworkSubmissions[idx]!.id : `hwsub_${ext.homeworkSubmissions.length + 1}`,
    submittedAt: now,
  });
  const next = [...ext.homeworkSubmissions];
  if (idx >= 0) next[idx] = record;
  else next.unshift(record);
  return { ext: { ...ext, homeworkSubmissions: next }, record };
}

/** Adds a scoped teacher remark (staff_only, guardian_only, or student_visible). */
export function addStudentRemark(
  ext: ExtendedModulesData,
  input: Omit<StudentRemark, 'id' | 'createdAt'> & { now: IsoTimestamp },
): { ext: ExtendedModulesData; remark: StudentRemark } {
  const { now, ...rest } = input;
  const remark = StudentRemarkSchema.parse({
    ...rest,
    id: `rem_${ext.studentRemarks.length + 1}`,
    createdAt: now,
  });
  return {
    ext: { ...ext, studentRemarks: [remark, ...ext.studentRemarks] },
    remark,
  };
}

/** Records separate Acknowledge / RSVP / Consent actions on a calendar event (BRIEF.md §9). */
export function respondToCalendarEvent(
  ext: ExtendedModulesData,
  input: {
    eventId: string;
    personId: string;
    action: 'acknowledge' | 'rsvp' | 'consent';
  },
): ExtendedModulesData {
  return {
    ...ext,
    calendarEvents: ext.calendarEvents.map((ev) => {
      if (ev.id !== input.eventId) return ev;
      const toggle = (list: string[]) =>
        list.includes(input.personId)
          ? list.filter((id) => id !== input.personId)
          : [...list, input.personId];
      if (input.action === 'acknowledge') {
        return { ...ev, acknowledgedBy: toggle(ev.acknowledgedBy) };
      }
      if (input.action === 'rsvp') {
        return { ...ev, rsvpBy: toggle(ev.rsvpBy) };
      }
      return { ...ev, consentedBy: toggle(ev.consentedBy) };
    }),
  };
}

export function addCalendarEvent(
  ext: ExtendedModulesData,
  input: Omit<CalendarEvent, 'id' | 'acknowledgedBy' | 'rsvpBy' | 'consentedBy'>,
): ExtendedModulesData {
  const event = CalendarEventSchema.parse({
    ...input,
    id: `cal_${ext.calendarEvents.length + 1}`,
    acknowledgedBy: [],
    rsvpBy: [],
    consentedBy: [],
  });
  return {
    ...ext,
    calendarEvents: [...ext.calendarEvents, event].sort((a, b) => a.date.localeCompare(b.date)),
  };
}

export function requestPhotoRemoval(
  ext: ExtendedModulesData,
  input: { albumId: string; personId: string },
): ExtendedModulesData {
  return {
    ...ext,
    photoAlbums: ext.photoAlbums.map((alb) =>
      alb.id === input.albumId && !alb.removalRequestedBy.includes(input.personId)
        ? { ...alb, removalRequestedBy: [...alb.removalRequestedBy, input.personId] }
        : alb,
    ),
  };
}

/**
 * Advances the monthly payroll close while enforcing BRIEF.md §11:
 * The payroll preparer CANNOT approve the same run when requireSeparatePayrollApprover is true.
 */
export function advancePayrollClose(
  ext: ExtendedModulesData,
  input: {
    nextStage: PayrollCloseState['stage'];
    actorPersonId: string;
    now: IsoTimestamp;
  },
): ExtendedModulesData {
  if (
    input.nextStage === 'approved' &&
    ext.settings.requireSeparatePayrollApprover &&
    ext.payrollClose.preparedByPersonId === input.actorPersonId
  ) {
    throw new Error(
      'The person who prepared this payroll run cannot approve it. Ask an independent reviewer (Principal/Owner) to approve.',
    );
  }
  return {
    ...ext,
    payrollClose: {
      ...ext.payrollClose,
      stage: input.nextStage,
      approvedByPersonId:
        input.nextStage === 'approved'
          ? input.actorPersonId
          : ext.payrollClose.approvedByPersonId,
      updatedAt: input.now,
    },
  };
}

/** Simulates a prepaid WhatsApp fee reminder batch respecting wallet balance & opt-outs (never sends externally). */
export function simulateWhatsAppFeeReminders(
  ext: ExtendedModulesData,
  input: {
    organisationId: string;
    recipients: Array<{ studentName: string; guardianName: string; optedIn: boolean }>;
    now: IsoTimestamp;
  },
): { ext: ExtendedModulesData; delivered: number; suppressed: number; totalCostInr: number } {
  let balance = ext.whatsappWallet.creditBalanceInr;
  let spent = ext.whatsappWallet.spentThisMonthInr;
  const rate = ext.whatsappWallet.ratePerMessageInr;
  let delivered = 0;
  let suppressed = 0;
  let totalCostInr = 0;
  const newLogs = [...ext.whatsappLogs];

  for (const r of input.recipients) {
    if (!r.optedIn) {
      suppressed += 1;
      newLogs.unshift(
        WhatsAppDeliveryLogSchema.parse({
          id: `wa_log_${newLogs.length + 1}`,
          organisationId: input.organisationId,
          studentName: r.studentName,
          guardianName: r.guardianName,
          templateType: 'fee_reminder',
          deliveryStatus: 'suppressed_opted_out',
          acknowledged: false,
          costInr: 0,
          occurredAt: input.now,
        }),
      );
      continue;
    }
    if (balance < rate) {
      suppressed += 1;
      newLogs.unshift(
        WhatsAppDeliveryLogSchema.parse({
          id: `wa_log_${newLogs.length + 1}`,
          organisationId: input.organisationId,
          studentName: r.studentName,
          guardianName: r.guardianName,
          templateType: 'fee_reminder',
          deliveryStatus: 'suppressed_no_credit',
          acknowledged: false,
          costInr: 0,
          occurredAt: input.now,
        }),
      );
      continue;
    }
    balance = Number((balance - rate).toFixed(3));
    spent = Number((spent + rate).toFixed(3));
    totalCostInr = Number((totalCostInr + rate).toFixed(3));
    delivered += 1;
    newLogs.unshift(
      WhatsAppDeliveryLogSchema.parse({
        id: `wa_log_${newLogs.length + 1}`,
        organisationId: input.organisationId,
        studentName: r.studentName,
        guardianName: r.guardianName,
        templateType: 'fee_reminder',
        deliveryStatus: 'delivered',
        acknowledged: false,
        costInr: rate,
        occurredAt: input.now,
      }),
    );
  }

  return {
    ext: {
      ...ext,
      whatsappWallet: {
        ...ext.whatsappWallet,
        creditBalanceInr: balance,
        spentThisMonthInr: spent,
      },
      whatsappLogs: newLogs,
    },
    delivered,
    suppressed,
    totalCostInr,
  };
}

export function updateSchoolSettings(
  ext: ExtendedModulesData,
  patch: Partial<SchoolSettings>,
): ExtendedModulesData {
  return {
    ...ext,
    settings: {
      ...ext.settings,
      ...patch,
    },
  };
}

/** Computes the next working school date, skipping Sundays and calendar holidays (BRIEF.md §6). */
export function getNextWorkingSchoolDate(
  currentDate: SchoolDate,
  calendarEvents: readonly CalendarEvent[],
): SchoolDate {
  const holidaySet = new Set(
    calendarEvents.filter((e) => e.category === 'holiday').map((e) => e.date),
  );
  const workingSatSet = new Set(
    calendarEvents.filter((e) => e.category === 'working_saturday').map((e) => e.date),
  );

  const [y, m, d] = currentDate.split('-').map(Number);
  const cursor = new Date(Date.UTC(y ?? 2027, (m ?? 1) - 1, d ?? 1, 12, 0, 0));

  for (let i = 0; i < 14; i += 1) {
    cursor.setUTCDate(cursor.getUTCDate() + 1);
    const iso = cursor.toISOString().slice(0, 10) as SchoolDate;
    const day = cursor.getUTCDay();
    if (holidaySet.has(iso)) continue;
    if (day === 0) continue; // Sunday
    if (day === 6 && !workingSatSet.has(iso)) continue; // Non-working Saturday
    return iso;
  }
  return currentDate;
}
