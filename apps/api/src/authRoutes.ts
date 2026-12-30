import crypto from 'node:crypto';
import {
  AccessDeniedError,
  ActorContext,
  LAKEVIEW_IDS,
  WorkspaceContextSchema,
  createDefaultPayrollClose,
  createDefaultSchoolSettings,
  createDefaultWhatsAppWallet,
} from '@schoolchapter/domain';
import { z } from 'zod';
import {
  DEV_FAKE_OTP_CODE,
  OTP_TTL_MINUTES,
  buildSessionProfile,
  clearFailedAttempts,
  hashPassword,
  isAccountLocked,
  issueSession,
  normalizeMobile,
  recordFailedAttempt,
  sha256Hex,
  verifyPassword,
} from './auth';
import type { ModuleRouteResult } from './moduleRoutes';
import {
  assertBranchInActorScope,
  assertStudentInActorOrgAndBranch,
  getDefaultBranchIdForOrg,
} from './routePermissions';
import type { JsonFileStore } from './store';

const StudentLoginBody = z.object({
  schoolCode: z.string().trim().min(2),
  admissionId: z.string().trim().min(1),
  password: z.string().min(4),
  deviceId: z.string().trim().min(2).default('mobile-device'),
});

const ParentRequestOtpBody = z.object({
  mobileNumber: z.string().trim().min(8),
});

const ParentVerifyOtpBody = z.object({
  mobileNumber: z.string().trim().min(8),
  otp: z.string().trim().min(4),
  acceptConsent: z.boolean().default(false),
  deviceId: z.string().trim().min(2).default('mobile-device'),
});

const StaffLoginBody = z.object({
  mobileNumber: z.string().trim().min(8),
  password: z.string().min(4),
  deviceId: z.string().trim().min(2).default('mobile-device'),
});

const StaffVerifyDeviceOtpBody = z.object({
  mobileNumber: z.string().trim().min(8),
  otp: z.string().trim().min(4),
  deviceId: z.string().trim().min(2).default('mobile-device'),
});

const StaffAcceptInviteBody = z.object({
  inviteCode: z.string().trim().min(4),
  mobileNumber: z.string().trim().min(8),
  password: z.string().min(8),
  deviceId: z.string().trim().min(2).default('mobile-device'),
});

const DevLoginBody = z.object({
  personId: z.string().min(1),
  context: WorkspaceContextSchema,
  deviceId: z.string().trim().min(2).default('dev-device'),
});

const ChangePasswordBody = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8),
});

const StaffInviteCreateBody = z.object({
  fullName: z.string().trim().min(2),
  mobileNumber: z.string().trim().min(8),
  role: z.enum(['teacher', 'office', 'principal', 'owner', 'support']),
  branchId: z.string().min(1).optional(),
});

const DeletionRequestBody = z.object({
  reason: z.string().trim().min(3).max(500),
});

const PushTokenBody = z.object({
  token: z.string().trim().min(6),
  platform: z.enum(['android', 'ios', 'web']).default('android'),
});

const RegisterSchoolBody = z.object({
  schoolName: z.string().trim().min(2),
  schoolCode: z.string().trim().min(2).max(20).optional(),
  branchName: z.string().trim().min(2),
  city: z.string().trim().min(2),
  state: z.string().trim().default('Telangana'),
  ownerName: z.string().trim().min(2),
  mobileNumber: z.string().trim().min(8),
  password: z.string().min(8),
  deviceId: z.string().trim().min(2).default('owner-device'),
});

const SwitchContextBody = z.object({
  targetContext: WorkspaceContextSchema,
  deviceId: z.string().trim().min(2).default('mobile-device'),
});

export async function handlePublicAuthRoute(args: {
  method: string;
  pathname: string;
  store: JsonFileStore;
  now: string;
  readBody: () => Promise<unknown>;
  devAuth: { allowed: boolean; code?: 'DEV_MODE_DISABLED' | 'DEV_ACCESS_FORBIDDEN' };
  allowPublicSchoolSignup?: boolean;
}): Promise<ModuleRouteResult> {
  const { method, pathname, store, now, readBody, devAuth, allowPublicSchoolSignup = false } = args;
  const ds = store.getDataset();
  const auth = store.getAuth();

  // 1. Student Login: schoolCode + admissionId + password (NEVER roll number!)
  // Enforces DPDP parental consent gate BEFORE an under-18 student can sign in.
  if (method === 'POST' && pathname === '/auth/student/login') {
    const body = StudentLoginBody.parse(await readBody());
    if (body.schoolCode.toUpperCase() !== auth.schoolCode.toUpperCase()) {
      return {
        handled: true,
        status: 401,
        payload: { error: 'School code not recognized.', code: 'INVALID_SCHOOL_CODE' },
      };
    }

    const student = ds.students.find(
      (s) => s.active && s.admissionId === body.admissionId.trim() && s.personId,
    );
    if (!student || !student.personId) {
      return {
        handled: true,
        status: 401,
        payload: { error: 'Invalid admission number or password.', code: 'INVALID_CREDENTIALS' },
      };
    }

    // DPDP under-18 parental consent gate!
    const hasConsent = auth.parentalConsents.some((c) => c.studentId === student.id);
    if (!hasConsent) {
      return {
        handled: true,
        status: 403,
        payload: {
          error:
            'A parent or guardian must sign in and give parental consent before an under-18 student can sign in.',
          code: 'PARENTAL_CONSENT_REQUIRED',
        },
      };
    }

    const credIdx = auth.credentials.findIndex((c) => c.personId === student.personId);
    const cred = credIdx >= 0 ? auth.credentials[credIdx] : undefined;
    if (!cred) {
      return {
        handled: true,
        status: 401,
        payload: { error: 'Invalid admission number or password.', code: 'INVALID_CREDENTIALS' },
      };
    }

    if (isAccountLocked(cred, now)) {
      return {
        handled: true,
        status: 423,
        payload: {
          error: 'Account temporarily locked after too many wrong tries. Try again in 15 minutes.',
          code: 'ACCOUNT_LOCKED',
          lockedUntil: cred.lockedUntil,
        },
      };
    }

    if (!verifyPassword(body.password, cred.passwordHash)) {
      const nextCreds = [...auth.credentials];
      nextCreds[credIdx] = recordFailedAttempt(cred, now);
      await store.updateAuth({ ...auth, credentials: nextCreds });
      return {
        handled: true,
        status: 401,
        payload: { error: 'Invalid admission number or password.', code: 'INVALID_CREDENTIALS' },
      };
    }

    const nextCreds = [...auth.credentials];
    nextCreds[credIdx] = clearFailedAttempts(cred);
    const issued = issueSession({
      auth: { ...auth, credentials: nextCreds },
      organisationId: student.organisationId,
      personId: student.personId,
      role: 'student',
      context: 'family',
      deviceId: body.deviceId,
      nowIso: now,
    });
    await store.updateAuth(issued.auth);
    const profile = buildSessionProfile(ds, issued.auth, issued.session);
    return {
      handled: true,
      status: 200,
      payload: {
        token: issued.token,
        mustChangePassword: profile.mustChangePassword,
        session: profile,
      },
    };
  }

  // 2a. Parent OTP Request: mobile number must match a verified school guardian record!
  if (method === 'POST' && pathname === '/auth/parent/request-otp') {
    const body = ParentRequestOtpBody.parse(await readBody());
    const mobile = normalizeMobile(body.mobileNumber);
    const cred = auth.credentials.find((c) => c.mobileNumber === mobile);
    if (!cred) {
      return {
        handled: true,
        status: 404,
        payload: {
          error: 'This mobile number is not registered with the school.',
          code: 'MOBILE_NOT_FOUND',
        },
      };
    }
    const guardianGrant = ds.roleGrants.find(
      (g) => g.personId === cred.personId && g.role === 'guardian' && g.active,
    );
    if (!guardianGrant) {
      return {
        handled: true,
        status: 403,
        payload: {
          error: 'This number is not linked to an active parent record.',
          code: 'NOT_A_GUARDIAN',
        },
      };
    }

    const code = devAuth.allowed ? DEV_FAKE_OTP_CODE : String(crypto.randomInt(100000, 999999));
    const expiresAt = new Date(Date.parse(now) + OTP_TTL_MINUTES * 60_000).toISOString();
    const challenge = {
      id: `otp_${crypto.randomBytes(6).toString('hex')}`,
      mobileNumber: mobile,
      purpose: 'parent_login' as const,
      codeHash: sha256Hex(code),
      personId: cred.personId,
      attempts: 0,
      expiresAt,
    };
    await store.updateAuth({
      ...auth,
      otpChallenges: [challenge, ...auth.otpChallenges.slice(0, 50)],
    });

    const requiresConsent = !cred.consentAcceptedAt;
    return {
      handled: true,
      status: 200,
      payload: {
        ok: true,
        requiresConsent,
        ...(devAuth.allowed ? { devOtpCode: code } : {}),
      },
    };
  }

  // 2b. Parent OTP Verify + First-Sign-In Consent Recording (also unlocks linked under-18 students!)
  if (method === 'POST' && pathname === '/auth/parent/verify-otp') {
    const body = ParentVerifyOtpBody.parse(await readBody());
    const mobile = normalizeMobile(body.mobileNumber);
    const credIdx = auth.credentials.findIndex((c) => c.mobileNumber === mobile);
    const cred = credIdx >= 0 ? auth.credentials[credIdx] : undefined;
    if (!cred) {
      return {
        handled: true,
        status: 401,
        payload: { error: 'Invalid mobile number or code.', code: 'INVALID_OTP' },
      };
    }
    if (isAccountLocked(cred, now)) {
      return {
        handled: true,
        status: 423,
        payload: {
          error: 'Account temporarily locked after too many wrong tries.',
          code: 'ACCOUNT_LOCKED',
        },
      };
    }

    const chIdx = auth.otpChallenges.findIndex(
      (c) =>
        c.mobileNumber === mobile &&
        c.purpose === 'parent_login' &&
        !c.consumedAt &&
        Date.parse(c.expiresAt) > Date.parse(now),
    );
    const challenge = chIdx >= 0 ? auth.otpChallenges[chIdx] : undefined;
    if (!challenge || challenge.codeHash !== sha256Hex(body.otp.trim())) {
      const nextCreds = [...auth.credentials];
      nextCreds[credIdx] = recordFailedAttempt(cred, now);
      await store.updateAuth({ ...auth, credentials: nextCreds });
      return {
        handled: true,
        status: 401,
        payload: { error: 'Invalid or expired one-time code.', code: 'INVALID_OTP' },
      };
    }

    if (!cred.consentAcceptedAt && !body.acceptConsent) {
      return {
        handled: true,
        status: 400,
        payload: {
          error: 'Please accept parental consent to finish your first sign-in.',
          code: 'CONSENT_REQUIRED',
        },
      };
    }

    const nextChallenges = [...auth.otpChallenges];
    nextChallenges[chIdx] = { ...challenge, consumedAt: now };

    const nextCreds = [...auth.credentials];
    nextCreds[credIdx] = {
      ...clearFailedAttempts(cred),
      consentAcceptedAt: cred.consentAcceptedAt ?? now,
    };

    const guardianGrant = ds.roleGrants.find(
      (g) => g.personId === cred.personId && g.role === 'guardian' && g.active,
    );
    if (!guardianGrant) {
      return {
        handled: true,
        status: 403,
        payload: {
          error: 'This number is not linked to an active parent record.',
          code: 'NOT_A_GUARDIAN',
        },
      };
    }

    // Record parental consent for every active child linked to this guardian in their organisation!
    const linkedStudentIds = ds.guardianLinks
      .filter(
        (l) =>
          l.organisationId === guardianGrant.organisationId &&
          l.guardianPersonId === cred.personId &&
          l.active,
      )
      .map((l) => l.studentId);
    const nextConsents = [...auth.parentalConsents];
    for (const sid of linkedStudentIds) {
      if (!nextConsents.some((c) => c.studentId === sid)) {
        nextConsents.push({
          studentId: sid,
          guardianPersonId: cred.personId,
          grantedAt: now,
          policyVersion: '1.0',
        });
      }
    }

    const issued = issueSession({
      auth: {
        ...auth,
        credentials: nextCreds,
        otpChallenges: nextChallenges,
        parentalConsents: nextConsents,
      },
      organisationId: guardianGrant.organisationId,
      personId: cred.personId,
      role: 'guardian',
      context: 'family',
      deviceId: body.deviceId,
      nowIso: now,
    });
    await store.updateAuth(issued.auth);
    const profile = buildSessionProfile(ds, issued.auth, issued.session);
    return {
      handled: true,
      status: 200,
      payload: {
        token: issued.token,
        session: profile,
        consentRecorded: true,
      },
    };
  }

  // 3a. Staff Login: mobile + password + OTP on new device
  if (method === 'POST' && pathname === '/auth/staff/login') {
    const body = StaffLoginBody.parse(await readBody());
    const mobile = normalizeMobile(body.mobileNumber);
    const credIdx = auth.credentials.findIndex((c) => c.mobileNumber === mobile);
    const cred = credIdx >= 0 ? auth.credentials[credIdx] : undefined;
    if (!cred) {
      return {
        handled: true,
        status: 401,
        payload: { error: 'Invalid mobile number or password.', code: 'INVALID_CREDENTIALS' },
      };
    }

    const staffGrant = ds.roleGrants.find(
      (g) => g.personId === cred.personId && g.context === 'staff' && g.active,
    );
    if (!staffGrant) {
      return {
        handled: true,
        status: 403,
        payload: { error: 'No active staff role found for this account.', code: 'NOT_STAFF' },
      };
    }

    if (isAccountLocked(cred, now)) {
      return {
        handled: true,
        status: 423,
        payload: {
          error: 'Account temporarily locked after too many wrong tries. Try again in 15 minutes.',
          code: 'ACCOUNT_LOCKED',
          lockedUntil: cred.lockedUntil,
        },
      };
    }

    if (!verifyPassword(body.password, cred.passwordHash)) {
      const nextCreds = [...auth.credentials];
      nextCreds[credIdx] = recordFailedAttempt(cred, now);
      await store.updateAuth({ ...auth, credentials: nextCreds });
      return {
        handled: true,
        status: 401,
        payload: { error: 'Invalid mobile number or password.', code: 'INVALID_CREDENTIALS' },
      };
    }

    const nextCreds = [...auth.credentials];
    nextCreds[credIdx] = clearFailedAttempts(cred);

    // Require OTP on an untrusted / new device
    if (!cred.trustedDeviceIds.includes(body.deviceId)) {
      const code = devAuth.allowed ? DEV_FAKE_OTP_CODE : String(crypto.randomInt(100000, 999999));
      const expiresAt = new Date(Date.parse(now) + OTP_TTL_MINUTES * 60_000).toISOString();
      const challenge = {
        id: `otp_${crypto.randomBytes(6).toString('hex')}`,
        mobileNumber: mobile,
        purpose: 'staff_device' as const,
        codeHash: sha256Hex(code),
        personId: cred.personId,
        deviceId: body.deviceId,
        attempts: 0,
        expiresAt,
      };
      await store.updateAuth({
        ...auth,
        credentials: nextCreds,
        otpChallenges: [challenge, ...auth.otpChallenges.slice(0, 50)],
      });
      return {
        handled: true,
        status: 200,
        payload: {
          requiresDeviceOtp: true,
          ...(devAuth.allowed ? { devOtpCode: code } : {}),
        },
      };
    }

    const issued = issueSession({
      auth: { ...auth, credentials: nextCreds },
      organisationId: staffGrant.organisationId,
      personId: cred.personId,
      role: staffGrant.role,
      context: 'staff',
      branchId: staffGrant.branchId,
      deviceId: body.deviceId,
      nowIso: now,
    });
    await store.updateAuth(issued.auth);
    const profile = buildSessionProfile(ds, issued.auth, issued.session);
    return {
      handled: true,
      status: 200,
      payload: {
        requiresDeviceOtp: false,
        token: issued.token,
        mustChangePassword: profile.mustChangePassword,
        session: profile,
      },
    };
  }

  // 3b. Staff Verify New-Device OTP
  if (method === 'POST' && pathname === '/auth/staff/verify-device-otp') {
    const body = StaffVerifyDeviceOtpBody.parse(await readBody());
    const mobile = normalizeMobile(body.mobileNumber);
    const credIdx = auth.credentials.findIndex((c) => c.mobileNumber === mobile);
    const cred = credIdx >= 0 ? auth.credentials[credIdx] : undefined;
    if (!cred) {
      return {
        handled: true,
        status: 401,
        payload: { error: 'Invalid code.', code: 'INVALID_OTP' },
      };
    }

    const chIdx = auth.otpChallenges.findIndex(
      (c) =>
        c.mobileNumber === mobile &&
        c.purpose === 'staff_device' &&
        !c.consumedAt &&
        Date.parse(c.expiresAt) > Date.parse(now),
    );
    const challenge = chIdx >= 0 ? auth.otpChallenges[chIdx] : undefined;
    if (!challenge || challenge.codeHash !== sha256Hex(body.otp.trim())) {
      return {
        handled: true,
        status: 401,
        payload: { error: 'Invalid or expired one-time code.', code: 'INVALID_OTP' },
      };
    }

    const staffGrant = ds.roleGrants.find(
      (g) => g.personId === cred.personId && g.context === 'staff' && g.active,
    );
    if (!staffGrant) throw new AccessDeniedError();

    const nextChallenges = [...auth.otpChallenges];
    nextChallenges[chIdx] = { ...challenge, consumedAt: now };

    const nextCreds = [...auth.credentials];
    nextCreds[credIdx] = {
      ...cred,
      trustedDeviceIds: Array.from(new Set([...cred.trustedDeviceIds, body.deviceId])),
    };

    const issued = issueSession({
      auth: { ...auth, credentials: nextCreds, otpChallenges: nextChallenges },
      organisationId: staffGrant.organisationId,
      personId: cred.personId,
      role: staffGrant.role,
      context: 'staff',
      branchId: staffGrant.branchId,
      deviceId: body.deviceId,
      nowIso: now,
    });
    await store.updateAuth(issued.auth);
    const profile = buildSessionProfile(ds, issued.auth, issued.session);
    return {
      handled: true,
      status: 200,
      payload: {
        token: issued.token,
        mustChangePassword: profile.mustChangePassword,
        session: profile,
      },
    };
  }

  // 3c. Staff Accept Office Invitation -> sets password & signs in
  if (method === 'POST' && pathname === '/auth/staff/accept-invite') {
    const body = StaffAcceptInviteBody.parse(await readBody());
    const mobile = normalizeMobile(body.mobileNumber);
    const invIdx = auth.staffInvitations.findIndex(
      (i) =>
        i.inviteCode.toUpperCase() === body.inviteCode.trim().toUpperCase() &&
        i.mobileNumber === mobile &&
        !i.acceptedAt,
    );
    if (invIdx < 0) {
      return {
        handled: true,
        status: 400,
        payload: { error: 'Invitation code or mobile number is not valid.', code: 'INVALID_INVITE' },
      };
    }
    const inv = auth.staffInvitations[invIdx]!;
    const personId = `person_staff_${crypto.randomBytes(4).toString('hex')}`;
    const nextDataset = {
      ...ds,
      people: [
        ...ds.people,
        {
          id: personId,
          organisationId: inv.organisationId,
          fullName: inv.fullName,
          preferredLanguage: 'en' as const,
          active: true,
        },
      ],
      roleGrants: [
        ...ds.roleGrants,
        {
          id: `rg_${personId}`,
          organisationId: inv.organisationId,
          personId,
          role: inv.role,
          branchId: inv.branchId,
          context: 'staff' as const,
          active: true,
          grantedAt: now,
        },
      ],
    };
    await store.updateDataset(nextDataset);

    const nextInvites = [...auth.staffInvitations];
    nextInvites[invIdx] = { ...inv, acceptedAt: now };

    const nextCreds = [
      ...auth.credentials,
      {
        personId,
        mobileNumber: mobile,
        passwordHash: hashPassword(body.password),
        mustChangePassword: false,
        failedAttempts: 0,
        trustedDeviceIds: [body.deviceId],
      },
    ];

    const issued = issueSession({
      auth: { ...auth, credentials: nextCreds, staffInvitations: nextInvites },
      organisationId: inv.organisationId,
      personId,
      role: inv.role,
      context: 'staff',
      branchId: inv.branchId,
      deviceId: body.deviceId,
      nowIso: now,
    });
    await store.updateAuth(issued.auth);
    const profile = buildSessionProfile(nextDataset, issued.auth, issued.session);
    return {
      handled: true,
      status: 200,
      payload: {
        token: issued.token,
        session: profile,
      },
    };
  }

  // 4. Development-only quick login (OFF unless ALLOW_DEV=true AND localhost or matching x-dev-secret!)
  if (method === 'POST' && pathname === '/auth/dev-login') {
    if (!devAuth.allowed) {
      return {
        handled: true,
        status: 403,
        payload: {
          error:
            devAuth.code === 'DEV_MODE_DISABLED'
              ? 'Dev login is disabled. Set ALLOW_DEV=true for local development.'
              : 'Dev login only accepts requests from localhost or with a valid x-dev-secret header.',
          code: devAuth.code ?? 'DEV_MODE_DISABLED',
        },
      };
    }
    const body = DevLoginBody.parse(await readBody());
    const grant = ds.roleGrants.find(
      (g) => g.personId === body.personId && g.context === body.context && g.active,
    );
    if (!grant) {
      return {
        handled: true,
        status: 404,
        payload: { error: 'Demo persona not found' },
      };
    }
    const issued = issueSession({
      auth,
      organisationId: grant.organisationId,
      personId: grant.personId,
      role: grant.role,
      context: grant.context,
      branchId: grant.branchId,
      deviceId: body.deviceId,
      nowIso: now,
    });
    await store.updateAuth(issued.auth);
    const profile = buildSessionProfile(ds, issued.auth, issued.session);
    return {
      handled: true,
      status: 200,
      payload: {
        token: issued.token,
        session: profile,
      },
    };
  }

  // 5. Self-Service "Register a School" Wizard (BRIEF.md §2 & §3)
  // Disabled by default behind ALLOW_PUBLIC_SCHOOL_SIGNUP=true until multi-tenant isolation & identity tests pass.
  if (method === 'POST' && pathname === '/auth/register-school') {
    if (!allowPublicSchoolSignup) {
      return {
        handled: true,
        status: 403,
        payload: {
          error:
            'Public school signup is currently disabled. Set ALLOW_PUBLIC_SCHOOL_SIGNUP=true to enable it.',
          code: 'PUBLIC_SIGNUP_DISABLED',
        },
      };
    }
    const body = RegisterSchoolBody.parse(await readBody());
    const mobile = normalizeMobile(body.mobileNumber);
    const derivedCode =
      (body.schoolName.replace(/[^A-Za-z0-9]/g, '').slice(0, 6).toUpperCase() || 'SCHOOL') +
      crypto.randomInt(10, 99);
    const code = (body.schoolCode?.trim() || derivedCode).toUpperCase();
    if (
      code === auth.schoolCode.toUpperCase() ||
      ds.organisations.some((o) => o.name.toLowerCase() === body.schoolName.toLowerCase())
    ) {
      return {
        handled: true,
        status: 409,
        payload: { error: 'A school with this name or school code is already registered.' },
      };
    }

    const orgId = `org_${crypto.randomBytes(4).toString('hex')}`;
    const branchId = `branch_${crypto.randomBytes(4).toString('hex')}`;
    const ayId = `ay_${crypto.randomBytes(4).toString('hex')}`;
    const gradeId = `grade_${crypto.randomBytes(4).toString('hex')}`;
    const secId = `sec_${crypto.randomBytes(4).toString('hex')}`;
    const ownerPersonId = `person_own_${crypto.randomBytes(4).toString('hex')}`;
    const branchCode = body.branchName.replace(/[^A-Za-z0-9]/g, '').slice(0, 4).toUpperCase() || 'MAIN';

    const nextDataset = {
      ...ds,
      organisations: [
        ...ds.organisations,
        {
          id: orgId,
          name: body.schoolName,
          displayName: body.schoolName,
          defaultLanguage: 'en' as const,
          timezone: 'Asia/Kolkata' as const,
          currency: 'INR' as const,
          createdAt: now,
        },
      ],
      branches: [
        ...ds.branches,
        {
          id: branchId,
          organisationId: orgId,
          name: body.branchName,
          code: branchCode,
          city: body.city,
          state: body.state,
          active: true,
        },
      ],
      academicYears: [
        ...ds.academicYears,
        {
          id: ayId,
          organisationId: orgId,
          branchId,
          label: '2027-28',
          startDate: '2027-06-01' as const,
          endDate: '2028-04-15' as const,
          isCurrent: true,
        },
      ],
      grades: [
        ...ds.grades,
        {
          id: gradeId,
          organisationId: orgId,
          branchId,
          name: 'Grade 1',
          code: '1',
          sortOrder: 1,
        },
      ],
      sections: [
        ...ds.sections,
        {
          id: secId,
          organisationId: orgId,
          branchId,
          academicYearId: ayId,
          gradeId,
          name: '1A',
          sectionLabel: 'A',
        },
      ],
      people: [
        ...ds.people,
        {
          id: ownerPersonId,
          organisationId: orgId,
          fullName: body.ownerName,
          preferredLanguage: 'en' as const,
          active: true,
        },
      ],
      roleGrants: [
        ...ds.roleGrants,
        {
          id: `rg_${ownerPersonId}`,
          organisationId: orgId,
          personId: ownerPersonId,
          role: 'owner' as const,
          context: 'staff' as const,
          active: true,
          grantedAt: now,
        },
      ],
    };

    const nextCreds = [
      ...auth.credentials,
      {
        personId: ownerPersonId,
        mobileNumber: mobile,
        passwordHash: hashPassword(body.password),
        mustChangePassword: false,
        failedAttempts: 0,
        trustedDeviceIds: [body.deviceId],
      },
    ];

    const ext = store.getExtended();
    const orgSettings = createDefaultSchoolSettings({
      organisationName: body.schoolName,
      schoolCode: code,
      academicYearLabel: '2027-28',
    });
    const orgPayrollClose = createDefaultPayrollClose(ownerPersonId, now);
    const orgWhatsappWallet = createDefaultWhatsAppWallet();
    const nextExtended = {
      ...ext,
      settingsByOrg: {
        ...(ext.settingsByOrg ?? { [LAKEVIEW_IDS.org]: ext.settings }),
        [orgId]: orgSettings,
      },
      payrollCloseByOrg: {
        ...(ext.payrollCloseByOrg ?? { [LAKEVIEW_IDS.org]: ext.payrollClose }),
        [orgId]: orgPayrollClose,
      },
      whatsappWalletByOrg: {
        ...(ext.whatsappWalletByOrg ?? { [LAKEVIEW_IDS.org]: ext.whatsappWallet }),
        [orgId]: orgWhatsappWallet,
      },
    };

    const issued = issueSession({
      auth: { ...auth, credentials: nextCreds },
      organisationId: orgId,
      personId: ownerPersonId,
      role: 'owner',
      context: 'staff',
      deviceId: body.deviceId,
      nowIso: now,
    });

    await store.commitPatch({
      dataset: nextDataset,
      auth: issued.auth,
      extended: nextExtended,
    });
    const profile = buildSessionProfile(nextDataset, issued.auth, issued.session);
    return {
      handled: true,
      status: 200,
      payload: {
        organisationId: orgId,
        branchId,
        schoolCode: code,
        token: issued.token,
        session: profile,
      },
    };
  }

  return { handled: false };
}

export async function handleAuthenticatedAuthRoute(args: {
  method: string;
  pathname: string;
  actor: ActorContext;
  sessionId: string;
  store: JsonFileStore;
  now: string;
  readBody: () => Promise<unknown>;
}): Promise<ModuleRouteResult> {
  const { method, pathname, actor, sessionId, store, now, readBody } = args;
  const ds = store.getDataset();
  const auth = store.getAuth();

  if (method === 'GET' && pathname === '/auth/me') {
    const sess = auth.sessions.find((s) => s.id === sessionId);
    if (!sess) return { handled: true, status: 401, payload: { error: 'Session expired' } };
    const availableContexts = Array.from(
      new Set(
        ds.roleGrants
          .filter(
            (g) =>
              g.personId === actor.personId &&
              g.organisationId === actor.organisationId &&
              g.active,
          )
          .map((g) => g.context),
      ),
    );
    return {
      handled: true,
      status: 200,
      payload: {
        session: buildSessionProfile(ds, auth, sess),
        availableContexts,
      },
    };
  }

  // Multi-context workspace switch (e.g. teacher/office who is also a parent; BRIEF.md §2)
  if (method === 'POST' && pathname === '/auth/switch-context') {
    const body = SwitchContextBody.parse(await readBody());
    const targetGrant = ds.roleGrants.find(
      (g) =>
        g.personId === actor.personId &&
        g.organisationId === actor.organisationId &&
        g.context === body.targetContext &&
        g.active,
    );
    if (!targetGrant) {
      throw new AccessDeniedError('You do not have an active role in the requested workspace.');
    }
    const issued = issueSession({
      auth,
      organisationId: targetGrant.organisationId,
      personId: targetGrant.personId,
      role: targetGrant.role,
      context: targetGrant.context,
      branchId: targetGrant.branchId,
      deviceId: body.deviceId,
      nowIso: now,
    });
    await store.updateAuth(issued.auth);
    const profile = buildSessionProfile(ds, issued.auth, issued.session);
    return {
      handled: true,
      status: 200,
      payload: {
        token: issued.token,
        session: profile,
      },
    };
  }

  if (method === 'POST' && pathname === '/auth/change-password') {
    const body = ChangePasswordBody.parse(await readBody());
    const credIdx = auth.credentials.findIndex((c) => c.personId === actor.personId);
    const cred = credIdx >= 0 ? auth.credentials[credIdx] : undefined;
    if (!cred || !verifyPassword(body.currentPassword, cred.passwordHash)) {
      return {
        handled: true,
        status: 400,
        payload: { error: 'Current password is incorrect.', code: 'INVALID_CURRENT_PASSWORD' },
      };
    }
    const nextCreds = [...auth.credentials];
    nextCreds[credIdx] = {
      ...cred,
      passwordHash: hashPassword(body.newPassword),
      mustChangePassword: false,
      failedAttempts: 0,
      lockedUntil: undefined,
    };
    await store.updateAuth({ ...auth, credentials: nextCreds });
    return { handled: true, status: 200, payload: { ok: true, mustChangePassword: false } };
  }

  if (method === 'POST' && pathname === '/auth/logout') {
    const nextSessions = auth.sessions.map((s) =>
      s.id === sessionId ? { ...s, revokedAt: now } : s,
    );
    await store.updateAuth({ ...auth, sessions: nextSessions });
    return { handled: true, status: 200, payload: { ok: true } };
  }

  if (method === 'POST' && pathname === '/auth/logout-all') {
    let revokedCount = 0;
    const nextSessions = auth.sessions.map((s) => {
      if (
        s.personId === actor.personId &&
        s.organisationId === actor.organisationId &&
        !s.revokedAt
      ) {
        revokedCount += 1;
        return { ...s, revokedAt: now };
      }
      return s;
    });
    await store.updateAuth({ ...auth, sessions: nextSessions });
    return { handled: true, status: 200, payload: { ok: true, revokedCount } };
  }

  // Office/Principal/Owner invites a new staff member
  if (method === 'POST' && pathname === '/staff/invitations') {
    if (
      actor.activeRole !== 'office' &&
      actor.activeRole !== 'principal' &&
      actor.activeRole !== 'owner'
    ) {
      throw new AccessDeniedError();
    }
    const body = StaffInviteCreateBody.parse(await readBody());
    if (body.branchId) {
      assertBranchInActorScope(ds, actor, body.branchId);
    }
    const resolvedBranchId = body.branchId ?? getDefaultBranchIdForOrg(ds, actor);
    const inviteCode = `INV-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const invitation = {
      id: `inv_${crypto.randomBytes(5).toString('hex')}`,
      organisationId: actor.organisationId,
      branchId: resolvedBranchId,
      fullName: body.fullName,
      mobileNumber: normalizeMobile(body.mobileNumber),
      role: body.role,
      inviteCode,
      invitedByPersonId: actor.personId,
      createdAt: now,
    };
    await store.updateAuth({
      ...auth,
      staffInvitations: [invitation, ...auth.staffInvitations],
    });
    return { handled: true, status: 200, payload: { invitation } };
  }

  // Office/Principal/Owner resets a student's temporary password (forces change on next sign-in)
  const resetStudMatch = /^\/staff\/students\/([^/]+)\/reset-password$/.exec(pathname);
  if (method === 'POST' && resetStudMatch) {
    if (
      actor.activeRole !== 'office' &&
      actor.activeRole !== 'principal' &&
      actor.activeRole !== 'owner'
    ) {
      throw new AccessDeniedError();
    }
    const studentId = decodeURIComponent(resetStudMatch[1]!);
    const student = ds.students.find((s) => s.id === studentId);
    if (!student) {
      return { handled: true, status: 404, payload: { error: 'Student account not found' } };
    }
    assertStudentInActorOrgAndBranch(ds, actor, studentId);
    if (!student.personId) {
      return { handled: true, status: 404, payload: { error: 'Student account not found' } };
    }
    const tempPassword = `Temp@${crypto.randomInt(1000, 9999)}`;
    const credIdx = auth.credentials.findIndex((c) => c.personId === student.personId);
    const nextCreds = [...auth.credentials];
    if (credIdx >= 0) {
      nextCreds[credIdx] = {
        ...nextCreds[credIdx]!,
        passwordHash: hashPassword(tempPassword),
        mustChangePassword: true,
        failedAttempts: 0,
        lockedUntil: undefined,
      };
    } else {
      nextCreds.push({
        personId: student.personId,
        passwordHash: hashPassword(tempPassword),
        mustChangePassword: true,
        failedAttempts: 0,
        trustedDeviceIds: [],
      });
    }
    await store.updateAuth({ ...auth, credentials: nextCreds });
    return {
      handled: true,
      status: 200,
      payload: {
        studentId: student.id,
        admissionId: student.admissionId,
        temporaryPassword: tempPassword,
        mustChangePassword: true,
      },
    };
  }

  // Account deletion request (Play Store & DPDP requirement)
  if (method === 'POST' && pathname === '/auth/deletion-request') {
    const body = DeletionRequestBody.parse(await readBody());
    const reqRecord = await store.addDeletionRequest({
      personId: actor.personId,
      organisationId: actor.organisationId,
      reason: body.reason,
      requestedAt: now,
    });
    return { handled: true, status: 200, payload: { request: reqRecord } };
  }

  // Register Expo/FCM push token (development build ready)
  if (method === 'POST' && pathname === '/auth/push-token') {
    const body = PushTokenBody.parse(await readBody());
    await store.savePushToken({
      personId: actor.personId,
      token: body.token,
      platform: body.platform,
      updatedAt: now,
    });
    return { handled: true, status: 200, payload: { ok: true } };
  }

  return { handled: false };
}
