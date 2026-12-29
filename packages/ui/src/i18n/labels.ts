import type { TranslationDictionary } from './en';

type LabelsDict = {
  readonly common: { readonly english: string; readonly telugu: string };
  readonly status: {
    readonly present: string;
    readonly late: string;
    readonly absent: string;
    readonly approved_leave: string;
    readonly unmarked: string;
  };
  readonly labels: Record<keyof TranslationDictionary['labels'], string>;
};

export function formatFollowUpStatusLabel(status: string, t: LabelsDict): string {
  switch (status) {
    case 'awaiting_response':
      return t.labels.followUpAwaiting;
    case 'acknowledged':
      return t.labels.followUpAcknowledged;
    case 'callback_requested':
      return t.labels.followUpCallback;
    case 'error_reported':
      return t.labels.followUpError;
    case 'assigned':
      return t.labels.followUpAssigned;
    case 'closed':
      return t.labels.followUpClosed;
    default:
      return t.labels.followUpAwaiting;
  }
}

export function formatNoticeTypeLabel(type: string, t: LabelsDict): string {
  return type === 'absence_correction' ? t.labels.noticeCorrection : t.labels.noticeAbsence;
}

export function formatDeliveryStatusLabel(status: string, t: LabelsDict): string {
  switch (status) {
    case 'queued':
      return t.labels.deliveryQueued;
    case 'sent':
      return t.labels.deliverySent;
    case 'delivered':
    case 'simulated_delivered':
      return t.labels.deliveryDelivered;
    case 'cancelled':
      return t.labels.deliveryCancelled;
    case 'suppressed_opted_out':
      return t.labels.deliverySuppressedOptOut;
    case 'suppressed_quiet_hours':
      return t.labels.deliverySuppressedQuiet;
    case 'suppressed_cap':
      return t.labels.deliverySuppressedCap;
    default:
      return t.labels.deliverySent;
  }
}

export function formatLeaveStatusLabel(status: string, t: LabelsDict): string {
  switch (status) {
    case 'approved':
      return t.labels.leaveApproved;
    case 'declined':
      return t.labels.leaveDeclined;
    default:
      return t.labels.leavePending;
  }
}

export function formatLeaveTypeLabel(type: string, t: LabelsDict): string {
  switch (type) {
    case 'paid':
      return t.labels.leaveTypePaid;
    case 'unpaid':
      return t.labels.leaveTypeUnpaid;
    default:
      return t.labels.leaveTypeCasual;
  }
}

export function formatMarkStatusLabel(status: string, t: LabelsDict): string {
  switch (status) {
    case 'published':
      return t.labels.markPublished;
    case 'submitted':
      return t.labels.markSubmitted;
    default:
      return t.labels.markDraft;
  }
}

export function formatMarkOutcomeLabel(outcome: string, t: LabelsDict): string {
  switch (outcome) {
    case 'scored':
      return t.labels.outcomeScored;
    case 'absent':
      return t.labels.outcomeAbsent;
    case 'exempt':
      return t.labels.outcomeExempt;
    default:
      return t.labels.outcomeMissing;
  }
}

export function formatCalendarCategoryLabel(category: string, t: LabelsDict): string {
  switch (category) {
    case 'holiday':
      return t.labels.calHoliday;
    case 'exam':
      return t.labels.calExam;
    case 'working_saturday':
      return t.labels.calWorkingSaturday;
    case 'assembly':
      return t.labels.calAssembly;
    default:
      return t.labels.calEvent;
  }
}

export function formatSyllabusStatusLabel(status: string, t: LabelsDict): string {
  switch (status) {
    case 'in_progress':
      return t.labels.sylInProgress;
    case 'covered':
      return t.labels.sylCovered;
    case 'needs_revision':
      return t.labels.sylNeedsRevision;
    default:
      return t.labels.sylPlanned;
  }
}

export function formatRemarkCategoryLabel(category: string, t: LabelsDict): string {
  switch (category) {
    case 'achievement':
      return t.labels.remarkAchievement;
    case 'improvement':
      return t.labels.remarkImprovement;
    case 'concern':
      return t.labels.remarkConcern;
    default:
      return t.labels.remarkAppreciation;
  }
}

export function formatRemarkVisibilityLabel(visibility: string, t: LabelsDict): string {
  switch (visibility) {
    case 'staff_only':
      return t.labels.visStaffOnly;
    case 'guardian_only':
      return t.labels.visGuardianOnly;
    default:
      return t.labels.visStudentVisible;
  }
}

export function formatImportRowStatusLabel(status: string, t: LabelsDict): string {
  switch (status) {
    case 'new':
      return t.labels.importNew;
    case 'changed':
      return t.labels.importChanged;
    case 'unchanged':
      return t.labels.importUnchanged;
    case 'needs_review':
      return t.labels.importNeedsReview;
    default:
      return t.labels.importRejected;
  }
}

export function formatPayrollStageLabel(stage: string, t: LabelsDict): string {
  switch (stage) {
    case 'attendance_review':
      return t.labels.payrollAttendanceReview;
    case 'inputs_closed':
      return t.labels.payrollInputsClosed;
    case 'prepared':
      return t.labels.payrollPrepared;
    case 'validated':
      return t.labels.payrollValidated;
    case 'approved':
      return t.labels.payrollApproved;
    case 'released':
      return t.labels.payrollReleased;
    case 'settled':
      return t.labels.payrollSettled;
    default:
      return t.labels.payrollPrepared;
  }
}

export function formatPayslipApprovalLabel(status: string, t: LabelsDict): string {
  switch (status) {
    case 'released':
      return t.labels.payslipReleased;
    case 'reviewed':
      return t.labels.payslipReviewed;
    default:
      return t.labels.payslipDraft;
  }
}

export function formatPaymentModeLabel(mode: string, t: LabelsDict): string {
  switch (mode) {
    case 'upi':
      return t.labels.modeUpi;
    case 'cash':
      return t.labels.modeCash;
    default:
      return t.labels.modeBank;
  }
}

export function formatWhatsAppTemplateLabel(templateType: string, t: LabelsDict): string {
  switch (templateType) {
    case 'absence_alert':
      return t.labels.waAbsenceAlert;
    case 'announcement':
      return t.labels.waAnnouncement;
    default:
      return t.labels.waFeeReminder;
  }
}

export function formatAttendanceStatusLabel(status: string, t: LabelsDict): string {
  switch (status) {
    case 'present':
      return t.status.present;
    case 'late':
      return t.status.late;
    case 'absent':
      return t.status.absent;
    case 'approved_leave':
      return t.status.approved_leave;
    default:
      return t.status.unmarked;
  }
}

export function formatLanguageName(lang: string, t: LabelsDict): string {
  return lang === 'te' ? t.common.telugu : t.common.english;
}
