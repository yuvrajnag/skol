import { describe, expect, it, jest } from '@jest/globals';
import { LAKEVIEW_IDS } from '@schoolchapter/domain';
import {
  ApiRequestError,
  AppProvider,
  I18nProvider,
  SchoolChapterApiClient,
  useApp,
} from '@schoolchapter/ui';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import React, { useEffect } from 'react';
import TeacherRegisterScreen from '../src/app/teacher/register/[sectionId]/index';

const mockPush = jest.fn();
const mockBack = jest.fn();
let mockSectionParam: string = LAKEVIEW_IDS.secMadhapur7A;

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, back: mockBack, replace: mockPush }),
  useLocalSearchParams: () => ({ sectionId: mockSectionParam }),
}));

jest.mock('@expo/vector-icons', () => ({
  Ionicons: () => null,
}));

function AutoSignInAnita({ children }: { children: React.ReactNode }) {
  const { signIn } = useApp();
  useEffect(() => {
    signIn({
      personId: LAKEVIEW_IDS.personAnita,
      fullName: 'Anita',
      preferredLanguage: 'en',
      role: 'teacher',
      context: 'staff',
      branchId: LAKEVIEW_IDS.branchMadhapur,
      subtitle: 'Madhapur · Class 7A',
    });
  }, [signIn]);
  return <>{children}</>;
}

describe('SchoolChapter Staff Teacher register flow', () => {
  it('marks everyone present, marks Diya absent via bottom sheet, and proceeds to Check', async () => {
    mockPush.mockClear();
    mockSectionParam = LAKEVIEW_IDS.secMadhapur7A;

    const fakeApi = new SchoolChapterApiClient('http://localhost:4000');
    jest.spyOn(fakeApi, 'getHealth').mockResolvedValue({
      ok: true,
      demoDate: '2027-07-12',
      includeFortyStudentSection: false,
      noticeWindowMinutes: 5,
    });
    jest.spyOn(fakeApi, 'getTeacherRegister').mockResolvedValue({
      section: {
        id: LAKEVIEW_IDS.secMadhapur7A,
        organisationId: LAKEVIEW_IDS.org,
        branchId: LAKEVIEW_IDS.branchMadhapur,
        academicYearId: LAKEVIEW_IDS.ayMadhapur,
        gradeId: LAKEVIEW_IDS.gradeMadhapur7,
        name: '7A',
        sectionLabel: 'A',
      },
      branchName: 'Madhapur',
      gradeName: 'Class 7',
      isSingleBranch: false,
      date: '2027-07-12',
      roster: [
        {
          student: {
            id: 'student_aarav',
            organisationId: LAKEVIEW_IDS.org,
            admissionId: '00070',
            fullName: 'Aarav Reddy',
            active: true,
          },
          rollNumber: '01',
          status: 'unmarked',
        },
        {
          student: {
            id: LAKEVIEW_IDS.studentDiya,
            organisationId: LAKEVIEW_IDS.org,
            admissionId: '00071',
            fullName: 'Diya Rao',
            active: true,
          },
          rollNumber: '02',
          status: 'unmarked',
        },
      ],
      revisions: [],
      queuedNoticesCount: 0,
    });

    await render(
      <I18nProvider>
        <AppProvider apiClient={fakeApi}>
          <AutoSignInAnita>
            <TeacherRegisterScreen />
          </AutoSignInAnita>
        </AppProvider>
      </I18nProvider>,
    );

    await waitFor(() => expect(screen.getByText('Diya')).toBeTruthy());
    expect(screen.getByText('DR')).toBeTruthy();

    await fireEvent.press(screen.getByText('Everyone is here'));
    expect(screen.getAllByText('Present')).toHaveLength(2);
    expect(screen.getByText('2/2 marked')).toBeTruthy();

    await fireEvent.press(screen.getByText('Diya'));
    await waitFor(() => expect(screen.getByText('Absent')).toBeTruthy());
    await fireEvent.press(screen.getByText('Absent'));

    expect(screen.getByText('Absent')).toBeTruthy();
    expect(screen.getByText('1 absent')).toBeTruthy();

    await fireEvent.press(screen.getByText('Check and send'));
    expect(mockPush).toHaveBeenCalledWith(`/teacher/register/${LAKEVIEW_IDS.secMadhapur7A}/check`);
  });

  it('shows Access Denied when a teacher opens another section directly', async () => {
    mockSectionParam = LAKEVIEW_IDS.secKondapur7A;
    const fakeApi = new SchoolChapterApiClient('http://localhost:4000');
    jest.spyOn(fakeApi, 'getHealth').mockResolvedValue({
      ok: true,
      demoDate: '2027-07-12',
      includeFortyStudentSection: false,
      noticeWindowMinutes: 5,
    });
    jest.spyOn(fakeApi, 'getTeacherRegister').mockRejectedValue(
      new ApiRequestError({
        status: 403,
        code: 'ACCESS_DENIED',
        message: 'Forbidden',
        isNetworkError: false,
      }),
    );

    await render(
      <I18nProvider>
        <AppProvider apiClient={fakeApi}>
          <AutoSignInAnita>
            <TeacherRegisterScreen />
          </AutoSignInAnita>
        </AppProvider>
      </I18nProvider>,
    );

    await waitFor(() => expect(screen.getByText('You cannot open this')).toBeTruthy());
  });
});
