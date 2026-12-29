import { IsoTimestamp, LanguageCode, SchoolDate } from '../types/index';

/** Formats numbers using Indian digit grouping (e.g. 10008000 -> "1,00,08,000"). */
export function formatIndianNumber(value: number): string {
  return new Intl.NumberFormat('en-IN').format(value);
}

/** Formats amounts in Indian Rupees (e.g. 1500 -> "₹1,500"). */
export function formatINR(amount: number, decimals = 0): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(amount);
}

/**
 * Formats an attendance percentage.
 * Returns an em-dash ("—") when denominator is zero (never "0%").
 */
export function formatAttendanceRate(ratePercent: number | null): string {
  if (ratePercent === null) {
    return '—';
  }
  const rounded = Number(ratePercent.toFixed(2));
  return `${rounded}%`;
}

const EN_WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
const EN_MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
] as const;

// REVIEW(te): Native Telugu speaker should verify weekday/month short labels.
const TE_WEEKDAYS = ['ఆది', 'సోమ', 'మంగళ', 'బుధ', 'గురు', 'శుక్ర', 'శని'] as const;
const TE_MONTHS = [
  'జన', 'ఫిబ్ర', 'మార్చి', 'ఏప్రి', 'మే', 'జూన్',
  'జూలై', 'ఆగ', 'సెప్టెం', 'అక్టో', 'నవం', 'డిసెం',
] as const;

/**
 * Formats a YYYY-MM-DD local school date deterministically without shifting across host time zones.
 */
export function formatSchoolDate(date: SchoolDate, language: LanguageCode = 'en'): string {
  const parts = date.split('-').map(Number);
  const year = parts[0] ?? 2027;
  const monthIndex = (parts[1] ?? 1) - 1;
  const day = parts[2] ?? 1;
  // Use UTC noon to compute weekday deterministically for the calendar date.
  const utcDate = new Date(Date.UTC(year, monthIndex, day, 12, 0, 0));
  const weekday = utcDate.getUTCDay();

  if (language === 'te') {
    const wd = TE_WEEKDAYS[weekday] ?? '';
    const mo = TE_MONTHS[monthIndex] ?? '';
    return `${wd}, ${day} ${mo} ${year}`;
  }
  const wd = EN_WEEKDAYS[weekday] ?? '';
  const mo = EN_MONTHS[monthIndex] ?? '';
  return `${wd}, ${day} ${mo} ${year}`;
}

/**
 * Formats a YYYY-MM-DD local school date concisely as "15 Jul" (EN) or "15 జూలై" (TE).
 */
export function formatShortSchoolDate(date: SchoolDate, language: LanguageCode = 'en'): string {
  const parts = date.split('-').map(Number);
  const monthIndex = (parts[1] ?? 1) - 1;
  const day = parts[2] ?? 1;
  if (language === 'te') {
    const mo = TE_MONTHS[monthIndex] ?? '';
    return `${day} ${mo}`;
  }
  const mo = EN_MONTHS[monthIndex] ?? '';
  return `${day} ${mo}`;
}

/**
 * Formats an ISO UTC timestamp as 24-hour IST ("HH:mm", Asia/Kolkata, UTC+5:30).
 */
export function formatIstTime(iso: IsoTimestamp): string {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return '09:00';
  const istMs = ms + (5 * 60 + 30) * 60_000;
  const d = new Date(istMs);
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const mm = String(d.getUTCMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

/**
 * Shifts a YYYY-MM-DD school date by a signed number of days deterministically.
 */
export function addDaysToSchoolDate(date: SchoolDate, days: number): SchoolDate {
  const [y, m, d] = date.split('-').map(Number);
  const utc = new Date(Date.UTC(y ?? 2027, (m ?? 1) - 1, (d ?? 1) + days, 12, 0, 0));
  const yy = utc.getUTCFullYear();
  const mm = String(utc.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(utc.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

/** Adds minutes to an ISO timestamp and returns an ISO UTC timestamp. */
export function addMinutes(iso: IsoTimestamp, minutes: number): IsoTimestamp {
  const ms = Date.parse(iso);
  return new Date(ms + minutes * 60_000).toISOString();
}
