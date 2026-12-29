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
import SchoolSetupScreen from '../src/app/setup/index';

const mockPush = jest.fn();

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, replace: mockPush, back: jest.fn() }),
  useLocalSearchParams: () => ({}),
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

describe('Part D School Setup & Timetable screen', () => {
  it('renders students, staff, classes, and timetable tabs for Office users', async () => {
    const fakeApi = new SchoolChapterApiClient('http://localhost:4000');
    jest.spyOn(fakeApi, 'getHealth').mockResolvedValue({
      ok: true,
      demoDate: DEFAULT_DEMO_DATE,
      includeFortyStudentSection: false,
      noticeWindowMinutes: 5,
    });

    const mockFetch = jest.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/setup/overview')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            schoolCode: 'LAKEVIEW',
            branches: [{ id: LAKEVIEW_IDS.branchMadhapur, name: 'Madhapur', code: 'MDP', city: 'Hyderabad' }],
            sections: [
              {
                id: LAKEVIEW_IDS.secMadhapur7A,
                branchId: LAKEVIEW_IDS.branchMadhapur,
                branchName: 'Madhapur',
                name: '7A',
                sectionLabel: 'A',
                teacherPersonId: LAKEVIEW_IDS.personAnita,
                teacherName: 'Anita Sharma',
              },
            ],
            students: [
              {
                id: LAKEVIEW_IDS.studentDiya,
                admissionId: '00071',
                fullName: 'Diya Rao',
                active: true,
                sectionId: LAKEVIEW_IDS.secMadhapur7A,
                sectionName: '7A',
                rollNumber: '02',
                guardians: [],
              },
            ],
            staff: [
              {
                personId: LAKEVIEW_IDS.personAnita,
                fullName: 'Anita Sharma',
                role: 'teacher',
                branchId: LAKEVIEW_IDS.branchMadhapur,
                branchName: 'Madhapur',
                mobileNumber: '9876500101',
                designation: 'Class Teacher',
                active: true,
              },
            ],
            subjects: ['Mathematics', 'Science'],
          }),
        } as unknown as Response;
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          week: [
            {
              day: 'Mon',
              dayIndex: 1,
              periods: [
                {
                  id: 'tt_1',
                  sectionId: LAKEVIEW_IDS.secMadhapur7A,
                  sectionName: '7A',
                  periodNumber: 1,
                  startTime: '08:30',
                  endTime: '09:15',
                  subject: 'Mathematics',
                  teacherName: 'Anita Sharma',
                  room: 'Room 201',
                  isBreak: false,
                  needsCover: false,
                },
              ],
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
              personId: LAKEVIEW_IDS.personRDas,
              fullName: 'R. Das',
              preferredLanguage: 'en',
              role: 'office',
              context: 'staff',
              branchId: LAKEVIEW_IDS.branchMadhapur,
              subtitle: 'Office · Madhapur',
            }}
          >
            <SchoolSetupScreen />
          </SignInAs>
        </AppProvider>
      </I18nProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText('Diya Rao')).toBeTruthy();
      expect(screen.getByText('Add student')).toBeTruthy();
    });

    fireEvent.press(screen.getByText('Classes'));
    await waitFor(() => {
      expect(screen.getByText('Mathematics')).toBeTruthy();
      expect(screen.getByText('Add class / section')).toBeTruthy();
    });

    fireEvent.press(screen.getByText('Timetable'));
    await waitFor(() => {
      expect(screen.getByText('Add period')).toBeTruthy();
    });

    mockFetch.mockRestore();
  });
});
