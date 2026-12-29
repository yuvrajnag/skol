import { describe, expect, it, jest } from '@jest/globals';
import { DEFAULT_DEMO_DATE, LAKEVIEW_IDS } from '@schoolchapter/domain';
import {
  AppProvider,
  DemoPersona,
  I18nProvider,
  SchoolChapterApiClient,
  useApp,
} from '@schoolchapter/ui';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import React, { useEffect } from 'react';
import EmployeeMyDayScreen from '../src/app/employee/index';
import StaffSignInScreen from '../src/app/index';
import Employee360Screen from '../src/app/leadership/employee/[personId]';

const mockPush = jest.fn();

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, replace: mockPush, back: jest.fn() }),
  useLocalSearchParams: () => ({ personId: 'person_anita' }),
}));

jest.mock('@expo/vector-icons', () => ({
  Ionicons: () => null,
}));

function SignInAs({
  persona,
  children,
}: {
  persona: DemoPersona;
  children: React.ReactNode;
}) {
  const { signIn } = useApp();
  useEffect(() => {
    signIn(persona);
  }, [persona, signIn]);
  return <>{children}</>;
}

describe('Task 4 UI screens (My Day, Employee 360, Self-Service Register School)', () => {
  it('renders Support Staff My Day screen with shift, punch buttons, payslips, and zero student links', async () => {
    const fakeApi = new SchoolChapterApiClient('http://localhost:4000');
    jest.spyOn(fakeApi, 'getHealth').mockResolvedValue({
      ok: true,
      demoDate: DEFAULT_DEMO_DATE,
      includeFortyStudentSection: false,
      noticeWindowMinutes: 5,
    });

    const mockFetch = jest.spyOn(globalThis, 'fetch').mockImplementation(async () => {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          date: DEFAULT_DEMO_DATE,
          employee: {
            personId: 'person_support_1',
            fullName: 'Ramesh Nair',
            branchName: 'Madhapur',
            designation: 'Transport Coordinator',
            department: 'support',
            shiftLabel: '07:30 – 16:00',
            paidDaysRemaining: 9,
          },
          attendance: null,
          leaves: [],
          payslips: [
            {
              id: 'ps_1',
              periodLabel: 'June 2027',
              netPay: 22000,
              approvalStatus: 'released',
              paymentStatus: 'paid',
            },
          ],
        }),
      } as unknown as Response;
    });

    await render(
      <I18nProvider>
        <AppProvider apiClient={fakeApi}>
          <SignInAs
            persona={{
              personId: 'person_support_1',
              fullName: 'Ramesh Nair',
              preferredLanguage: 'en',
              role: 'support',
              context: 'staff',
              branchId: LAKEVIEW_IDS.branchMadhapur,
              subtitle: 'Support · Madhapur',
            }}
          >
            <EmployeeMyDayScreen />
          </SignInAs>
        </AppProvider>
      </I18nProvider>,
    );

    await waitFor(() => {
      expect(screen.getAllByText('Ramesh Nair').length).toBeGreaterThan(0);
      expect(screen.getByText('Check in now')).toBeTruthy();
      expect(screen.getByText('June 2027')).toBeTruthy();
    });
    expect(screen.queryByText('Take attendance')).toBeNull();

    mockFetch.mockRestore();
  });

  it('renders Employee 360° profile with schedule, attendance, and payslips for leadership', async () => {
    const fakeApi = new SchoolChapterApiClient('http://localhost:4000');
    jest.spyOn(fakeApi, 'getHealth').mockResolvedValue({
      ok: true,
      demoDate: DEFAULT_DEMO_DATE,
      includeFortyStudentSection: false,
      noticeWindowMinutes: 5,
    });

    const mockFetch = jest.spyOn(globalThis, 'fetch').mockImplementation(async () => {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          employee: {
            personId: LAKEVIEW_IDS.personAnita,
            fullName: 'Anita Sharma',
            role: 'teacher',
            branchName: 'Madhapur',
            staffCode: 'LV-T01',
            department: 'teaching',
            designation: 'Class Teacher',
            shiftLabel: '08:00 – 15:30',
            joiningDate: '2024-06-01',
            status: 'active',
            assignedClasses: ['7A'],
            paidDaysRemaining: 11,
          },
          timetable: [
            {
              id: 'tt_1',
              sectionName: '7A',
              startTime: '08:30',
              endTime: '09:15',
              subject: 'Mathematics',
              room: 'Room 201',
            },
          ],
          attendance: [
            {
              id: 'sa_1',
              date: DEFAULT_DEMO_DATE,
              checkInAt: '08:05',
              status: 'present',
            },
          ],
          leaves: [],
          payslips: [
            {
              id: 'ps_anita',
              periodLabel: 'June 2027',
              netPay: 45000,
              approvalStatus: 'released',
              paymentStatus: 'paid',
            },
          ],
        }),
      } as unknown as Response;
    });

    await render(
      <I18nProvider>
        <AppProvider apiClient={fakeApi}>
          <SignInAs
            persona={{
              personId: LAKEVIEW_IDS.personPrincipalMadhapur,
              fullName: 'Dr. Meera Iyer',
              preferredLanguage: 'en',
              role: 'principal',
              context: 'staff',
              branchId: LAKEVIEW_IDS.branchMadhapur,
              subtitle: 'Principal · Madhapur',
            }}
          >
            <Employee360Screen />
          </SignInAs>
        </AppProvider>
      </I18nProvider>,
    );

    await waitFor(() => {
      expect(screen.getAllByText('Anita Sharma').length).toBeGreaterThan(0);
      expect(screen.getByText('08:30–09:15 · Mathematics (7A)')).toBeTruthy();
      expect(screen.getByText('June 2027')).toBeTruthy();
    });

    mockFetch.mockRestore();
  });

  it('shows the self-service Register school tab on Staff Sign-In', async () => {
    const fakeApi = new SchoolChapterApiClient('http://localhost:4000');
    jest.spyOn(fakeApi, 'getHealth').mockResolvedValue({
      ok: true,
      demoDate: DEFAULT_DEMO_DATE,
      includeFortyStudentSection: false,
      noticeWindowMinutes: 5,
    });
    jest.spyOn(fakeApi, 'getDemoPeople').mockResolvedValue({
      demoDate: DEFAULT_DEMO_DATE,
      people: [],
    });

    await render(
      <I18nProvider>
        <AppProvider apiClient={fakeApi}>
          <StaffSignInScreen />
        </AppProvider>
      </I18nProvider>,
    );

    fireEvent.press(screen.getByText('Register school'));
    await waitFor(() => {
      expect(screen.getByText('Create school & sign in')).toBeTruthy();
      expect(screen.getByText('School name')).toBeTruthy();
    });
  });
});
