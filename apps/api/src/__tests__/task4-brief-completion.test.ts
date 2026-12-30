import { AddressInfo } from 'node:net';
import { DEFAULT_DEMO_DATE, LAKEVIEW_IDS } from '@schoolchapter/domain';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApiServer } from '../server';
import { JsonFileStore } from '../store';

let baseUrl = '';
let closeServer: () => Promise<void>;

async function devLogin(personId: string, context: 'staff' | 'family'): Promise<string> {
  const res = await fetch(`${baseUrl}/auth/dev-login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ personId, context, deviceId: 't4-test-device' }),
  });
  expect(res.status).toBe(200);
  return ((await res.json()) as { token: string }).token;
}

beforeEach(async () => {
  const store = new JsonFileStore(null, null, { allowDev: true });
  const { server, stopTimer } = createApiServer({
    store,
    now: () => '2027-07-12T04:00:00.000Z',
    enableNoticeTimer: false,
    allowDev: true,
    allowPublicSchoolSignup: true,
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

describe('Task 4 TDD: Completing Missing & Partly Built BRIEF items', () => {
  it('1. Registers a brand-new isolated school via POST /auth/register-school and signs in its Owner', async () => {
    const regRes = await fetch(`${baseUrl}/auth/register-school`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        schoolName: 'Sunrise Public School',
        schoolCode: 'SUNRISE',
        branchName: 'Jubilee Hills',
        city: 'Hyderabad',
        ownerName: 'Srinivas Rao',
        mobileNumber: '9876511122',
        password: 'SunriseOwner@2027',
        deviceId: 'owner-laptop',
      }),
    });
    expect(regRes.status).toBe(200);
    const regJson = (await regRes.json()) as {
      token: string;
      organisationId: string;
      schoolCode: string;
      session: { role: string };
    };
    expect(regJson.schoolCode).toBe('SUNRISE');
    expect(regJson.session.role).toBe('owner');
    expect(regJson.organisationId).not.toBe(LAKEVIEW_IDS.org);

    // New school owner can view their own setup overview and MUST NOT see Lakeview students!
    const ovRes = await fetch(`${baseUrl}/setup/overview`, {
      headers: { Authorization: `Bearer ${regJson.token}` },
    });
    expect(ovRes.status).toBe(200);
    const ov = (await ovRes.json()) as { students: Array<{ admissionId: string }> };
    expect(ov.students.some((s) => s.admissionId === '00071')).toBe(false);
  });

  it('2. Allows dual-context users (R. Das: Office + Parent) to switch workspace via POST /auth/switch-context while blocking single-context users', async () => {
    const rDasStaffToken = await devLogin(LAKEVIEW_IDS.personRDas, 'staff');

    const meRes = await fetch(`${baseUrl}/auth/me`, {
      headers: { Authorization: `Bearer ${rDasStaffToken}` },
    });
    const meJson = (await meRes.json()) as { availableContexts: string[] };
    expect(meJson.availableContexts).toContain('staff');
    expect(meJson.availableContexts).toContain('family');

    // Switch R. Das from staff -> family
    const swRes = await fetch(`${baseUrl}/auth/switch-context`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${rDasStaffToken}`,
      },
      body: JSON.stringify({ targetContext: 'family', deviceId: 't4-test-device' }),
    });
    expect(swRes.status).toBe(200);
    const swJson = (await swRes.json()) as { token: string; session: { role: string; context: string } };
    expect(swJson.session.context).toBe('family');
    expect(swJson.session.role).toBe('guardian');

    // Family token MUST be denied staff endpoints!
    const deniedStaff = await fetch(`${baseUrl}/office/follow-ups?date=${DEFAULT_DEMO_DATE}`, {
      headers: { Authorization: `Bearer ${swJson.token}` },
    });
    expect(deniedStaff.status).toBe(403);

    // Single-context user (S. Rao: parent only) MUST get 403 trying to switch to staff!
    const sRaoToken = await devLogin(LAKEVIEW_IDS.personSRao, 'family');
    const badSwitch = await fetch(`${baseUrl}/auth/switch-context`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${sRaoToken}`,
      },
      body: JSON.stringify({ targetContext: 'staff', deviceId: 't4-test-device' }),
    });
    expect(badSwitch.status).toBe(403);
  });

  it('3. Serves Parallel Employee 360° drill-down (branch-scoped) AND Non-Teaching Staff My Day workspace (zero student access)', async () => {
    const ownerToken = await devLogin(LAKEVIEW_IDS.personOwner, 'staff');
    const principalToken = await devLogin(LAKEVIEW_IDS.personPrincipalMadhapur, 'staff');

    // Parallel Employee 360° for Anita (Madhapur)
    const empRes = await fetch(
      `${baseUrl}/leadership/employees/${LAKEVIEW_IDS.personAnita}?date=${DEFAULT_DEMO_DATE}`,
      { headers: { Authorization: `Bearer ${principalToken}` } },
    );
    expect(empRes.status).toBe(200);
    const emp = (await empRes.json()) as {
      employee: { fullName: string };
      timetable: unknown[];
      attendance: unknown[];
      leaves: unknown[];
    };
    expect(emp.employee.fullName).toBe('Anita');
    expect(Array.isArray(emp.timetable)).toBe(true);

    // Create a Non-Teaching (support) employee and sign them in
    const addSupportRes = await fetch(`${baseUrl}/setup/staff`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ownerToken}` },
      body: JSON.stringify({
        fullName: 'Ravi Kumar',
        mobileNumber: '9876544332',
        role: 'support',
        branchId: LAKEVIEW_IDS.branchMadhapur,
        designation: 'Transport Coordinator',
        department: 'support',
      }),
    });
    expect(addSupportRes.status).toBe(200);
    const { personId: supportPersonId } = (await addSupportRes.json()) as { personId: string };

    const supportToken = await devLogin(supportPersonId, 'staff');
    const myDayRes = await fetch(`${baseUrl}/employee/my-day?date=${DEFAULT_DEMO_DATE}`, {
      headers: { Authorization: `Bearer ${supportToken}` },
    });
    expect(myDayRes.status).toBe(200);
    const myDay = (await myDayRes.json()) as {
      employee: { fullName: string; shiftLabel: string };
      attendance: unknown;
    };
    expect(myDay.employee.fullName).toBe('Ravi Kumar');

    // Non-teaching staff MUST NOT access student files or teacher/office endpoints!
    const deniedStudent = await fetch(
      `${baseUrl}/leadership/students/${LAKEVIEW_IDS.studentDiya}?date=${DEFAULT_DEMO_DATE}`,
      { headers: { Authorization: `Bearer ${supportToken}` } },
    );
    expect(deniedStudent.status).toBe(403);
  });

  it('4. Reverses a fee receipt with reason (reopening balance & preserving original receipt) AND executes Academic-Year Rollover', async () => {
    const officeToken = await devLogin(LAKEVIEW_IDS.personRDas, 'staff');
    const ownerToken = await devLogin(LAKEVIEW_IDS.personOwner, 'staff');
    const parentToken = await devLogin(LAKEVIEW_IDS.personSRao, 'family');

    // Get Diya's fee receipts
    const hubBefore = (await (
      await fetch(
        `${baseUrl}/family/students/${LAKEVIEW_IDS.studentDiya}/hub?date=${DEFAULT_DEMO_DATE}`,
        { headers: { Authorization: `Bearer ${parentToken}` } },
      )
    ).json()) as {
      feeItems: Array<{ id: string; balance: number }>;
      feeReceipts: Array<{ id: string; amount: number }>;
    };
    const receipt = hubBefore.feeReceipts[0]!;
    const balanceBefore = hubBefore.feeItems.reduce((sum, f) => sum + f.balance, 0);

    // Reverse receipt with reason
    const revRes = await fetch(`${baseUrl}/staff/fees/receipts/${receipt.id}/reverse`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${officeToken}` },
      body: JSON.stringify({ reason: 'Cheque bounced by bank' }),
    });
    expect(revRes.status).toBe(200);

    const hubAfter = (await (
      await fetch(
        `${baseUrl}/family/students/${LAKEVIEW_IDS.studentDiya}/hub?date=${DEFAULT_DEMO_DATE}`,
        { headers: { Authorization: `Bearer ${parentToken}` } },
      )
    ).json()) as {
      feeItems: Array<{ id: string; balance: number }>;
      feeReceipts: Array<{ id: string; reversedAt?: string }>;
    };
    const balanceAfter = hubAfter.feeItems.reduce((sum, f) => sum + f.balance, 0);
    expect(balanceAfter).toBe(balanceBefore + receipt.amount);
    // Original receipt preserved with reversedAt marker!
    expect(hubAfter.feeReceipts.find((r) => r.id === receipt.id)?.reversedAt).toBeTruthy();

    // Academic-Year Rollover execution (Owner only!)
    const rollRes = await fetch(`${baseUrl}/extended/rollover/execute`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ownerToken}` },
      body: JSON.stringify({ nextAcademicYearLabel: '2028-29' }),
    });
    expect(rollRes.status).toBe(200);
    const rollJson = (await rollRes.json()) as {
      newAcademicYearLabel: string;
      promotedCount: number;
    };
    expect(rollJson.newAcademicYearLabel).toBe('2028-29');
    expect(rollJson.promotedCount).toBeGreaterThan(0);

    // Verify historical attendance still preserved & settings updated!
    const extStaff = (await (
      await fetch(`${baseUrl}/extended/staff?date=${DEFAULT_DEMO_DATE}`, {
        headers: { Authorization: `Bearer ${ownerToken}` },
      })
    ).json()) as { settings: { academicYearLabel: string } };
    expect(extStaff.settings.academicYearLabel).toBe('2028-29');
  });
});
