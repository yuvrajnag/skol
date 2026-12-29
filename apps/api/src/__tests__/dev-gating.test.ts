import { AddressInfo } from 'node:net';
import { LAKEVIEW_IDS, createLakeviewSeedData } from '@schoolchapter/domain';
import { afterEach, describe, expect, it } from 'vitest';
import { createInitialAuthState } from '../auth';
import { createApiServer } from '../server';
import { JsonFileStore } from '../store';

const closers: Array<() => Promise<void>> = [];

afterEach(async () => {
  while (closers.length > 0) {
    const fn = closers.pop()!;
    await fn();
  }
});

async function startServer(opts: {
  allowDev?: boolean;
  devAccessSecret?: string;
  getClientIp?: () => string;
}) {
  const store = new JsonFileStore(null, null, { allowDev: opts.allowDev ?? false });
  const { server, stopTimer } = createApiServer({
    store,
    now: () => '2027-07-12T04:00:00.000Z',
    enableNoticeTimer: false,
    allowDev: opts.allowDev,
    devAccessSecret: opts.devAccessSecret,
    getClientIp: opts.getClientIp,
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address() as AddressInfo;
  closers.push(
    () =>
      new Promise((resolve) => {
        stopTimer();
        server.close(() => resolve());
      }),
  );
  return `http://127.0.0.1:${addr.port}`;
}

describe('Task 1 TDD: Strict dev gating (ALLOW_DEV=true, localhost or secret, no seeded default passwords outside dev)', () => {
  it('disables /auth/dev-login, /dev/*, /demo/people, fixed OTP 123456, and default passwords when ALLOW_DEV is not true', async () => {
    const ds = createLakeviewSeedData();
    const prodAuth = createInitialAuthState(ds, { allowDev: false });
    // NEVER seed default passwords outside dev!
    expect(prodAuth.credentials.filter((c) => Boolean(c.passwordHash))).toEqual([]);

    const baseUrl = await startServer({ allowDev: false });

    const devLogin = await fetch(`${baseUrl}/auth/dev-login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ personId: LAKEVIEW_IDS.personAnita, context: 'staff' }),
    });
    expect(devLogin.status).toBe(403);

    const devReset = await fetch(`${baseUrl}/dev/reset`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    expect(devReset.status).toBe(403);

    const devDispatch = await fetch(`${baseUrl}/dev/dispatch-notices`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    expect(devDispatch.status).toBe(403);

    const devDate = await fetch(`${baseUrl}/dev/demo-date`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ demoDate: '2027-07-13' }),
    });
    expect(devDate.status).toBe(403);

    const demoPeople = await fetch(`${baseUrl}/demo/people?context=staff`);
    expect(demoPeople.status).toBe(403);

    // Default passwords must NOT sign in when allowDev=false!
    const staffDefaultLogin = await fetch(`${baseUrl}/auth/staff/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mobileNumber: '9876500101',
        password: 'Staff@2027',
        deviceId: 'dev-seeded-device',
      }),
    });
    expect(staffDefaultLogin.status).toBe(401);

    const studentDefaultLogin = await fetch(`${baseUrl}/auth/student/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        schoolCode: 'LAKEVIEW',
        admissionId: '00072',
        password: 'Jai@2027',
        deviceId: 'jai-phone',
      }),
    });
    expect(studentDefaultLogin.status).toBe(401);

    // Fixed OTP 123456 must NOT be returned or accepted when ALLOW_DEV is false!
    const otpReq = await fetch(`${baseUrl}/auth/parent/request-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mobileNumber: '9876500001' }),
    });
    expect(otpReq.status).toBe(200);
    const otpJson = (await otpReq.json()) as { devOtpCode?: string };
    expect(otpJson.devOtpCode).toBeUndefined();

    const fixedOtpTry = await fetch(`${baseUrl}/auth/parent/verify-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mobileNumber: '9876500001',
        otp: '123456',
        acceptConsent: true,
        deviceId: 'parent-phone',
      }),
    });
    expect(fixedOtpTry.status).toBe(401);
  });

  it('when ALLOW_DEV=true, blocks non-localhost requests unless matching x-dev-secret is provided', async () => {
    const baseUrl = await startServer({
      allowDev: true,
      devAccessSecret: 'phone-lan-secret-99',
      getClientIp: () => '192.168.1.42',
    });

    // Non-localhost WITHOUT secret -> blocked (403)
    const blockedReset = await fetch(`${baseUrl}/dev/reset`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    expect(blockedReset.status).toBe(403);

    const blockedDevLogin = await fetch(`${baseUrl}/auth/dev-login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ personId: LAKEVIEW_IDS.personAnita, context: 'staff' }),
    });
    expect(blockedDevLogin.status).toBe(403);

    // Non-localhost WITHOUT secret -> OTP must NOT expose devOtpCode
    const noSecretOtp = await fetch(`${baseUrl}/auth/parent/request-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mobileNumber: '9876500001' }),
    });
    expect(((await noSecretOtp.json()) as { devOtpCode?: string }).devOtpCode).toBeUndefined();

    // Non-localhost WITH matching x-dev-secret -> allowed for LAN phone testing!
    const allowedDevLogin = await fetch(`${baseUrl}/auth/dev-login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-dev-secret': 'phone-lan-secret-99',
      },
      body: JSON.stringify({ personId: LAKEVIEW_IDS.personAnita, context: 'staff' }),
    });
    expect(allowedDevLogin.status).toBe(200);

    const allowedOtp = await fetch(`${baseUrl}/auth/parent/request-otp`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-dev-secret': 'phone-lan-secret-99',
      },
      body: JSON.stringify({ mobileNumber: '9876500001' }),
    });
    expect(((await allowedOtp.json()) as { devOtpCode?: string }).devOtpCode).toBe('123456');
  });
});
