import crypto from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import {
  ActorContext,
  LAKEVIEW_IDS,
  LanguageCode,
  Role,
  SchoolDataset,
  WorkspaceContext,
} from '@schoolchapter/domain';

export const DEV_FAKE_OTP_CODE = '123456';
export const MAX_FAILED_LOGIN_ATTEMPTS = 5;
export const LOCKOUT_MINUTES = 15;
export const SESSION_TTL_HOURS = 24 * 14; // 14 days
export const OTP_TTL_MINUTES = 10;

export interface AccountCredentialRecord {
  personId: string;
  mobileNumber?: string;
  passwordHash?: string;
  mustChangePassword: boolean;
  failedAttempts: number;
  lockedUntil?: string;
  consentAcceptedAt?: string;
  trustedDeviceIds: string[];
}

export interface AuthSessionRecord {
  id: string;
  organisationId: string;
  personId: string;
  role: Role;
  context: WorkspaceContext;
  branchId?: string;
  deviceId: string;
  tokenHash: string;
  createdAt: string;
  expiresAt: string;
  revokedAt?: string;
}

export interface OtpChallengeRecord {
  id: string;
  mobileNumber: string;
  purpose: 'parent_login' | 'staff_device';
  codeHash: string;
  personId?: string;
  deviceId?: string;
  attempts: number;
  expiresAt: string;
  consumedAt?: string;
}

export interface StaffInvitationRecord {
  id: string;
  organisationId: string;
  branchId?: string;
  fullName: string;
  mobileNumber: string;
  role: 'teacher' | 'office' | 'principal' | 'owner' | 'support';
  inviteCode: string;
  invitedByPersonId: string;
  createdAt: string;
  acceptedAt?: string;
}

export interface ParentalConsentRecord {
  studentId: string;
  guardianPersonId: string;
  grantedAt: string;
  policyVersion: string;
}

export interface AuthStoreState {
  schoolCode: string;
  credentials: AccountCredentialRecord[];
  sessions: AuthSessionRecord[];
  otpChallenges: OtpChallengeRecord[];
  staffInvitations: StaffInvitationRecord[];
  parentalConsents: ParentalConsentRecord[];
}

export interface SessionProfile {
  personId: string;
  fullName: string;
  preferredLanguage: LanguageCode;
  role: Role;
  context: WorkspaceContext;
  branchId?: string;
  subtitle: string;
  mustChangePassword: boolean;
}

const REJECTED_HEADER_NAMES = [
  'x-actor-person-id',
  'x-actor-role',
  'x-actor-context',
  'x-actor-branch-id',
  'x-org-id',
] as const;

export function hasRejectedActorHeaders(req: IncomingMessage): boolean {
  return REJECTED_HEADER_NAMES.some((name) => req.headers[name] !== undefined);
}

export function extractBearerToken(req: IncomingMessage): string | null {
  const raw = req.headers.authorization;
  if (typeof raw !== 'string') return null;
  const match = /^Bearer\s+(.+)$/i.exec(raw.trim());
  return match?.[1]?.trim() || null;
}

export function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

export function hashPassword(plain: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(plain, salt, 64, { N: 16384, r: 8, p: 1 }).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(plain: string, stored?: string): boolean {
  if (!stored) return false;
  const parts = stored.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(plain, salt, 64, { N: 16384, r: 8, p: 1 });
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export function normalizeMobile(input: string): string {
  const digits = input.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
  return digits;
}

export function isLocalhostIp(ip?: string | null): boolean {
  if (!ip) return false;
  const cleaned = ip.trim().toLowerCase();
  return (
    cleaned === '127.0.0.1' ||
    cleaned === '::1' ||
    cleaned === '::ffff:127.0.0.1' ||
    cleaned === 'localhost'
  );
}

export function isDevRequestAuthorized(args: {
  allowDev: boolean;
  devAccessSecret?: string;
  clientIp?: string | null;
  providedSecret?: string | null;
}): { allowed: boolean; code?: 'DEV_MODE_DISABLED' | 'DEV_ACCESS_FORBIDDEN' } {
  if (!args.allowDev) {
    return { allowed: false, code: 'DEV_MODE_DISABLED' };
  }
  if (isLocalhostIp(args.clientIp)) {
    return { allowed: true };
  }
  const expected = args.devAccessSecret?.trim();
  const provided = args.providedSecret?.trim();
  if (expected && provided) {
    const a = Buffer.from(expected, 'utf8');
    const b = Buffer.from(provided, 'utf8');
    if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
      return { allowed: true };
    }
  }
  return { allowed: false, code: 'DEV_ACCESS_FORBIDDEN' };
}

export function createInitialAuthState(
  ds: SchoolDataset,
  options?: { allowDev?: boolean },
): AuthStoreState {
  const allowDev = options?.allowDev ?? process.env.ALLOW_DEV === 'true';
  const staffDefaultHash = allowDev ? hashPassword('Staff@2027') : undefined;
  const jaiHash = allowDev ? hashPassword('Jai@2027') : undefined;
  const diyaTempHash = allowDev ? hashPassword('Diya@2027') : undefined;
  const seededTrusted = allowDev ? ['dev-seeded-device'] : [];

  const credentials: AccountCredentialRecord[] = [
    // Staff accounts (NEVER seed default passwords outside explicit ALLOW_DEV=true!)
    {
      personId: LAKEVIEW_IDS.personAnita,
      mobileNumber: '9876500101',
      ...(staffDefaultHash ? { passwordHash: staffDefaultHash } : {}),
      mustChangePassword: false,
      failedAttempts: 0,
      trustedDeviceIds: [...seededTrusted],
    },
    {
      personId: LAKEVIEW_IDS.personRDas,
      mobileNumber: '9876500102',
      ...(staffDefaultHash ? { passwordHash: staffDefaultHash } : {}),
      mustChangePassword: false,
      failedAttempts: 0,
      consentAcceptedAt: '2027-06-01T04:00:00.000Z',
      trustedDeviceIds: [...seededTrusted],
    },
    {
      personId: LAKEVIEW_IDS.personPrincipalMadhapur,
      mobileNumber: '9876500103',
      ...(staffDefaultHash ? { passwordHash: staffDefaultHash } : {}),
      mustChangePassword: false,
      failedAttempts: 0,
      trustedDeviceIds: [...seededTrusted],
    },
    {
      personId: LAKEVIEW_IDS.personOwner,
      mobileNumber: '9876500104',
      ...(staffDefaultHash ? { passwordHash: staffDefaultHash } : {}),
      mustChangePassword: false,
      failedAttempts: 0,
      trustedDeviceIds: [...seededTrusted],
    },
    // Parent accounts (mobile + OTP; S. Rao starts without consent so first sign-in records it!)
    {
      personId: LAKEVIEW_IDS.personSRao,
      mobileNumber: '9876500001',
      mustChangePassword: false,
      failedAttempts: 0,
      trustedDeviceIds: [],
    },
    // Student accounts (schoolCode + admissionId + password; no default passwords outside dev)
    {
      personId: LAKEVIEW_IDS.personStudentJai,
      ...(jaiHash ? { passwordHash: jaiHash } : {}),
      mustChangePassword: false,
      failedAttempts: 0,
      trustedDeviceIds: [],
    },
    {
      personId: LAKEVIEW_IDS.personStudentDiya,
      ...(diyaTempHash ? { passwordHash: diyaTempHash } : {}),
      mustChangePassword: true,
      failedAttempts: 0,
      trustedDeviceIds: [],
    },
  ];

  // Ensure every other person in the dataset has a minimal credential slot
  for (const p of ds.people) {
    if (!credentials.some((c) => c.personId === p.id)) {
      credentials.push({
        personId: p.id,
        mustChangePassword: false,
        failedAttempts: 0,
        trustedDeviceIds: [],
      });
    }
  }

  return {
    schoolCode: 'LAKEVIEW',
    credentials,
    sessions: [],
    otpChallenges: [],
    staffInvitations: [],
    // Jai's guardian (R. Das) already recorded consent; Diya's guardian (S. Rao) records consent on first sign-in!
    parentalConsents: [
      {
        studentId: LAKEVIEW_IDS.studentJai,
        guardianPersonId: LAKEVIEW_IDS.personRDas,
        grantedAt: '2027-06-01T04:00:00.000Z',
        policyVersion: '1.0',
      },
    ],
  };
}

export function isAccountLocked(cred: AccountCredentialRecord, nowIso: string): boolean {
  if (!cred.lockedUntil) return false;
  return Date.parse(cred.lockedUntil) > Date.parse(nowIso);
}

export function recordFailedAttempt(cred: AccountCredentialRecord, nowIso: string): AccountCredentialRecord {
  const nextAttempts = cred.failedAttempts + 1;
  const lockedUntil =
    nextAttempts >= MAX_FAILED_LOGIN_ATTEMPTS
      ? new Date(Date.parse(nowIso) + LOCKOUT_MINUTES * 60_000).toISOString()
      : cred.lockedUntil;
  return {
    ...cred,
    failedAttempts: nextAttempts,
    lockedUntil,
  };
}

export function clearFailedAttempts(cred: AccountCredentialRecord): AccountCredentialRecord {
  return {
    ...cred,
    failedAttempts: 0,
    lockedUntil: undefined,
  };
}

export function issueSession(args: {
  auth: AuthStoreState;
  organisationId: string;
  personId: string;
  role: Role;
  context: WorkspaceContext;
  branchId?: string;
  deviceId: string;
  nowIso: string;
}): { auth: AuthStoreState; token: string; session: AuthSessionRecord } {
  const token = `sc_sess_${crypto.randomBytes(32).toString('hex')}`;
  const tokenHash = sha256Hex(token);
  const expiresAt = new Date(Date.parse(args.nowIso) + SESSION_TTL_HOURS * 3600_000).toISOString();
  const session: AuthSessionRecord = {
    id: `sess_${crypto.randomBytes(8).toString('hex')}`,
    organisationId: args.organisationId,
    personId: args.personId,
    role: args.role,
    context: args.context,
    branchId: args.branchId,
    deviceId: args.deviceId,
    tokenHash,
    createdAt: args.nowIso,
    expiresAt,
  };
  return {
    auth: {
      ...args.auth,
      sessions: [session, ...args.auth.sessions],
    },
    token,
    session,
  };
}

export function resolveSessionActor(
  auth: AuthStoreState,
  token: string,
  nowIso: string,
): { actor: ActorContext; session: AuthSessionRecord } | null {
  const tokenHash = sha256Hex(token);
  const sess = auth.sessions.find((s) => s.tokenHash === tokenHash);
  if (!sess) return null;
  if (sess.revokedAt) return null;
  if (Date.parse(sess.expiresAt) <= Date.parse(nowIso)) return null;
  return {
    session: sess,
    actor: {
      organisationId: sess.organisationId,
      personId: sess.personId,
      activeRole: sess.role,
      activeContext: sess.context,
      activeBranchId: sess.branchId,
    },
  };
}

export function buildSessionProfile(
  ds: SchoolDataset,
  auth: AuthStoreState,
  sess: AuthSessionRecord,
): SessionProfile {
  const orgId = sess.organisationId;
  const person = ds.people.find((p) => p.id === sess.personId && p.organisationId === orgId);
  const cred = auth.credentials.find((c) => c.personId === sess.personId);
  let subtitle = '';
  if (sess.role === 'teacher') {
    const assigned = ds.teachingAssignments.find(
      (ta) => ta.organisationId === orgId && ta.personId === sess.personId && ta.active,
    );
    const sec = ds.sections.find(
      (s) => s.organisationId === orgId && s.id === assigned?.sectionId,
    );
    const branch = ds.branches.find((b) => b.organisationId === orgId && b.id === sess.branchId);
    subtitle = `${branch?.name ?? ''} · Class ${sec?.name ?? ''}`.trim();
  } else if (sess.role === 'office') {
    const branch = ds.branches.find((b) => b.organisationId === orgId && b.id === sess.branchId);
    subtitle = `Office · ${branch?.name ?? ''}`.trim();
  } else if (sess.role === 'principal') {
    const branch = ds.branches.find((b) => b.organisationId === orgId && b.id === sess.branchId);
    subtitle = `Principal · ${branch?.name ?? ''}`.trim();
  } else if (sess.role === 'owner') {
    subtitle = 'Owner · All branches';
  } else if (sess.role === 'support') {
    const branch = ds.branches.find((b) => b.organisationId === orgId && b.id === sess.branchId);
    subtitle = `Staff · ${branch?.name ?? ''}`.trim();
  } else if (sess.role === 'guardian') {
    const link = ds.guardianLinks.find(
      (l) => l.organisationId === orgId && l.guardianPersonId === sess.personId && l.active,
    );
    const student = ds.students.find((s) => s.organisationId === orgId && s.id === link?.studentId);
    const enr = ds.enrolments.find(
      (e) => e.organisationId === orgId && e.studentId === student?.id && e.status === 'active',
    );
    const sec = ds.sections.find((s) => s.organisationId === orgId && s.id === enr?.sectionId);
    const branch = ds.branches.find((b) => b.organisationId === orgId && b.id === enr?.branchId);
    subtitle = `${student?.fullName ?? ''} · ${branch?.name ?? ''} ${sec?.name ?? ''}`.trim();
  } else if (sess.role === 'student') {
    const student = ds.students.find((s) => s.organisationId === orgId && s.personId === sess.personId);
    const enr = ds.enrolments.find(
      (e) => e.organisationId === orgId && e.studentId === student?.id && e.status === 'active',
    );
    const sec = ds.sections.find((s) => s.organisationId === orgId && s.id === enr?.sectionId);
    const branch = ds.branches.find((b) => b.organisationId === orgId && b.id === enr?.branchId);
    subtitle = `Class ${sec?.name ?? ''} · ${branch?.name ?? ''}`.trim();
  }

  return {
    personId: sess.personId,
    fullName: person?.fullName ?? 'User',
    preferredLanguage: person?.preferredLanguage ?? 'en',
    role: sess.role,
    context: sess.context,
    branchId: sess.branchId,
    subtitle,
    mustChangePassword: Boolean(cred?.mustChangePassword),
  };
}
