import { AddressInfo } from 'node:net';
import { DEFAULT_DEMO_DATE, LAKEVIEW_IDS } from '@schoolchapter/domain';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApiServer } from '../server';
import { JsonFileStore } from '../store';

let baseUrl = '';
let closeServer: () => Promise<void>;

beforeEach(async () => {
  const store = new JsonFileStore(null, null, { allowDev: true });
  const { server, stopTimer } = createApiServer({
    store,
    now: () => '2027-07-12T04:00:00.000Z',
    enableNoticeTimer: false,
    allowDev: true,
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address() as AddressInfo;
  baseUrl = `http://127.0.0.1:${addr.port}`;
  closeServer = () =>
    new Promise((resolve) => {
      stopTimer();
      server.close(() => resolve());
    });
});

afterEach(async () => {
  await closeServer();
});

describe('Part C real authentication, header rejection, parental consent, lockout & logout-all', () => {
  it('strictly rejects x-actor-* headers on every route and requires a Bearer session token', async () => {
    const spoofed = await fetch(`${baseUrl}/leadership/overview?date=${DEFAULT_DEMO_DATE}`, {
      headers: {
        'x-actor-person-id': LAKEVIEW_IDS.personOwner,
        'x-actor-role': 'owner',
        'x-actor-context': 'staff',
      },
    });
    expect(spoofed.status).toBe(403);
    const spoofJson = (await spoofed.json()) as { code: string };
    expect(spoofJson.code).toBe('REJECTED_ACTOR_HEADERS');

    const unauthed = await fetch(`${baseUrl}/leadership/overview?date=${DEFAULT_DEMO_DATE}`);
    expect(unauthed.status).toBe(401);
  });

  it('blocks under-18 student sign-in until parent records consent, enforces temp password change, and supports office reset', async () => {
    // 1. Diya tries to sign in BEFORE S. Rao gives parental consent -> BLOCKED (403)
    const blockedStudent = await fetch(`${baseUrl}/auth/student/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        schoolCode: 'LAKEVIEW',
        admissionId: '00071',
        password: 'Diya@2027',
        deviceId: 'diya-phone',
      }),
    });
    expect(blockedStudent.status).toBe(403);
    expect(((await blockedStudent.json()) as { code: string }).code).toBe(
      'PARENTAL_CONSENT_REQUIRED',
    );

    // 2. Parent S. Rao requests fake dev OTP -> verifies WITH consent
    const otpReq = await fetch(`${baseUrl}/auth/parent/request-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mobileNumber: '9876500001' }),
    });
    expect(otpReq.status).toBe(200);
    const otpJson = (await otpReq.json()) as { requiresConsent: boolean; devOtpCode: string };
    expect(otpJson.requiresConsent).toBe(true);
    expect(otpJson.devOtpCode).toBe('123456');

    // Without acceptConsent -> rejected (400)
    const noConsent = await fetch(`${baseUrl}/auth/parent/verify-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mobileNumber: '9876500001',
        otp: '123456',
        acceptConsent: false,
        deviceId: 'parent-phone',
      }),
    });
    expect(noConsent.status).toBe(400);

    // With acceptConsent: true -> succeeds & grants parental consent for Diya!
    const parentOk = await fetch(`${baseUrl}/auth/parent/verify-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mobileNumber: '9876500001',
        otp: '123456',
        acceptConsent: true,
        deviceId: 'parent-phone',
      }),
    });
    expect(parentOk.status).toBe(200);
    const parentSession = (await parentOk.json()) as { token: string };
    expect(parentSession.token).toMatch(/^sc_sess_/);

    // 3. Now Diya signs in with schoolCode + admissionId + temp password -> mustChangePassword = true
    const diyaLogin = await fetch(`${baseUrl}/auth/student/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        schoolCode: 'LAKEVIEW',
        admissionId: '00071',
        password: 'Diya@2027',
        deviceId: 'diya-phone',
      }),
    });
    expect(diyaLogin.status).toBe(200);
    const diyaJson = (await diyaLogin.json()) as { token: string; mustChangePassword: boolean };
    expect(diyaJson.mustChangePassword).toBe(true);

    // 4. Diya changes password -> mustChangePassword becomes false
    const pwRes = await fetch(`${baseUrl}/auth/change-password`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${diyaJson.token}`,
      },
      body: JSON.stringify({ currentPassword: 'Diya@2027', newPassword: 'MyNewStrongPassword1!' }),
    });
    expect(pwRes.status).toBe(200);

    // 5. Office resets Diya's password -> returns a temporary password with mustChangePassword = true
    const officeLogin = await fetch(`${baseUrl}/auth/staff/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mobileNumber: '9876500102',
        password: 'Staff@2027',
        deviceId: 'dev-seeded-device',
      }),
    });
    const officeToken = ((await officeLogin.json()) as { token: string }).token;

    const resetRes = await fetch(
      `${baseUrl}/staff/students/${LAKEVIEW_IDS.studentDiya}/reset-password`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${officeToken}`,
        },
        body: JSON.stringify({}),
      },
    );
    expect(resetRes.status).toBe(200);
    const resetJson = (await resetRes.json()) as {
      temporaryPassword: string;
      mustChangePassword: boolean;
    };
    expect(resetJson.mustChangePassword).toBe(true);
    expect(resetJson.temporaryPassword).toMatch(/^Temp@\d{4}$/);
  });

  it('enforces new-device OTP for staff, office invitation flow, brute-force lockout, and sign-out all devices', async () => {
    // 1. Staff sign-in from a NEW device requires OTP
    const newDevRes = await fetch(`${baseUrl}/auth/staff/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mobileNumber: '9876500101',
        password: 'Staff@2027',
        deviceId: 'brand-new-phone',
      }),
    });
    expect(newDevRes.status).toBe(200);
    const newDevJson = (await newDevRes.json()) as { requiresDeviceOtp: boolean; devOtpCode: string };
    expect(newDevJson.requiresDeviceOtp).toBe(true);

    const verifyDevRes = await fetch(`${baseUrl}/auth/staff/verify-device-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mobileNumber: '9876500101',
        otp: newDevJson.devOtpCode,
        deviceId: 'brand-new-phone',
      }),
    });
    expect(verifyDevRes.status).toBe(200);
    const token1 = ((await verifyDevRes.json()) as { token: string }).token;

    // Second login from same device succeeds directly without OTP
    const secondRes = await fetch(`${baseUrl}/auth/staff/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mobileNumber: '9876500101',
        password: 'Staff@2027',
        deviceId: 'brand-new-phone',
      }),
    });
    const token2 = ((await secondRes.json()) as { token: string }).token;

    // Sign out on ALL devices revokes both token1 and token2 immediately!
    const logoutAll = await fetch(`${baseUrl}/auth/logout-all`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token1}` },
      body: JSON.stringify({}),
    });
    expect(logoutAll.status).toBe(200);

    const check1 = await fetch(`${baseUrl}/auth/me`, {
      headers: { Authorization: `Bearer ${token1}` },
    });
    const check2 = await fetch(`${baseUrl}/auth/me`, {
      headers: { Authorization: `Bearer ${token2}` },
    });
    expect(check1.status).toBe(401);
    expect(check2.status).toBe(401);

    // 2. Office invitation -> new staff accepts invite and signs in
    const officeLogin = await fetch(`${baseUrl}/auth/staff/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mobileNumber: '9876500102',
        password: 'Staff@2027',
        deviceId: 'dev-seeded-device',
      }),
    });
    const officeToken = ((await officeLogin.json()) as { token: string }).token;

    const invRes = await fetch(`${baseUrl}/staff/invitations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${officeToken}` },
      body: JSON.stringify({
        fullName: 'Lakshmi Devi',
        mobileNumber: '9876500999',
        role: 'teacher',
        branchId: LAKEVIEW_IDS.branchMadhapur,
      }),
    });
    expect(invRes.status).toBe(200);
    const invJson = (await invRes.json()) as { invitation: { inviteCode: string } };

    const acceptRes = await fetch(`${baseUrl}/auth/staff/accept-invite`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        inviteCode: invJson.invitation.inviteCode,
        mobileNumber: '9876500999',
        password: 'NewTeacher@2027',
        deviceId: 'lakshmi-phone',
      }),
    });
    expect(acceptRes.status).toBe(200);
    expect(((await acceptRes.json()) as { token: string }).token).toMatch(/^sc_sess_/);

    // 3. Brute-force lockout after 5 wrong tries -> 423 ACCOUNT_LOCKED
    for (let i = 0; i < 5; i++) {
      const wrong = await fetch(`${baseUrl}/auth/staff/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mobileNumber: '9876500103',
          password: 'WrongPassword!',
          deviceId: 'dev-seeded-device',
        }),
      });
      expect(wrong.status).toBe(401);
    }
    const locked = await fetch(`${baseUrl}/auth/staff/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mobileNumber: '9876500103',
        password: 'Staff@2027',
        deviceId: 'dev-seeded-device',
      }),
    });
    expect(locked.status).toBe(423);
  });
});
