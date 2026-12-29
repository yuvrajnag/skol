import { describe, expect, it, jest } from '@jest/globals';
import { LAKEVIEW_IDS } from '@schoolchapter/domain';
import {
  AppProvider,
  DemoPersona,
  I18nProvider,
  SchoolChapterApiClient,
  useApp,
} from '@schoolchapter/ui';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import React, { useEffect } from 'react';
import ParentHomeScreen from '../src/app/parent/index';
import StudentHomeScreen from '../src/app/student/index';

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };

jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => ({}),
}));

jest.mock('@expo/vector-icons', () => ({
  Ionicons: () => null,
}));

function SignInWrapper({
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

const sRaoPersona: DemoPersona = {
  personId: LAKEVIEW_IDS.personSRao,
  fullName: 'S. Rao',
  preferredLanguage: 'en',
  role: 'guardian',
  context: 'family',
  subtitle: 'Diya Rao · Madhapur 7A',
};

const jaiStudentPersona: DemoPersona = {
  personId: LAKEVIEW_IDS.personStudentJai,
  fullName: 'Jai Das',
  preferredLanguage: 'en',
  role: 'student',
  context: 'family',
  subtitle: 'Class 7B · Madhapur',
};

describe('SchoolChapter Parent and Student screens', () => {
  it('shows absence status + actions on Parent home and acknowledges without changing status', async () => {
    const fakeApi = new SchoolChapterApiClient('http://localhost:4000');
    jest.spyOn(fakeApi, 'getHealth').mockResolvedValue({
      ok: true,
      demoDate: '2027-07-12',
      includeFortyStudentSection: false,
      noticeWindowMinutes: 5,
    });
    jest.spyOn(fakeApi, 'getGuardianDay').mockResolvedValue({
      date: '2027-07-12',
      children: [
        {
          student: {
            id: LAKEVIEW_IDS.studentDiya,
            organisationId: LAKEVIEW_IDS.org,
            admissionId: '00071',
            fullName: 'Diya Rao',
            active: true,
          },
          branchName: 'Madhapur',
          sectionName: '7A',
          gradeName: 'Class 7',
          rollNumber: '02',
          isSingleBranch: false,
          attendance: {
            studentId: LAKEVIEW_IDS.studentDiya,
            sectionId: LAKEVIEW_IDS.secMadhapur7A,
            branchId: LAKEVIEW_IDS.branchMadhapur,
            date: '2027-07-12',
            status: 'absent',
            registerStatus: 'submitted',
            isRegisterSynced: true,
          },
          notices: [
            {
              id: 'notice_diya_1',
              type: 'absence',
              deliveryStatus: 'sent',
              schoolName: 'Lakeview School',
              studentDisplayName: 'Diya Rao',
              date: '2027-07-12',
              sentAt: '2027-07-12T03:50:00.000Z',
            },
          ],
          acknowledgements: [],
        },
      ],
    });
    const respondSpy = jest.spyOn(fakeApi, 'respondToNotice').mockResolvedValue({
      acknowledgement: { id: 'ack_1', action: 'acknowledged' },
    });

    await render(
      <I18nProvider>
        <AppProvider apiClient={fakeApi}>
          <SignInWrapper persona={sRaoPersona}>
            <ParentHomeScreen />
          </SignInWrapper>
        </AppProvider>
      </I18nProvider>,
    );

    await waitFor(() => expect(screen.getByText('Diya is absent today')).toBeTruthy());
    expect(screen.getByText('OK, I know')).toBeTruthy();
    expect(screen.getByText('Call me')).toBeTruthy();
    expect(screen.getByText('This is wrong')).toBeTruthy();

    await fireEvent.press(screen.getByText('OK, I know'));
    await waitFor(() => expect(respondSpy).toHaveBeenCalled());
    // Diya stays absent even after acknowledgement.
    expect(screen.getByText('Diya is absent today')).toBeTruthy();
  });

  it('shows read-only Student home ("Hi Jai") with zero guardian notices or acknowledge buttons', async () => {
    const fakeApi = new SchoolChapterApiClient('http://localhost:4000');
    jest.spyOn(fakeApi, 'getHealth').mockResolvedValue({
      ok: true,
      demoDate: '2027-07-12',
      includeFortyStudentSection: false,
      noticeWindowMinutes: 5,
    });
    jest.spyOn(fakeApi, 'getStudentDay').mockResolvedValue({
      date: '2027-07-12',
      student: {
        id: LAKEVIEW_IDS.studentJai,
        fullName: 'Jai Das',
        admissionId: '00072',
      },
      branchName: 'Madhapur',
      sectionName: '7B',
      gradeName: 'Class 7',
      rollNumber: '09',
      isSingleBranch: false,
      attendance: {
        studentId: LAKEVIEW_IDS.studentJai,
        sectionId: LAKEVIEW_IDS.secMadhapur7B,
        branchId: LAKEVIEW_IDS.branchMadhapur,
        date: '2027-07-12',
        status: 'present',
        registerStatus: 'submitted',
        isRegisterSynced: true,
      },
    });

    await render(
      <I18nProvider>
        <AppProvider apiClient={fakeApi}>
          <SignInWrapper persona={jaiStudentPersona}>
            <StudentHomeScreen />
          </SignInWrapper>
        </AppProvider>
      </I18nProvider>,
    );

    await waitFor(() => expect(screen.getByText('Hi Jai')).toBeTruthy());
    expect(screen.getByText('Present')).toBeTruthy();
    expect(screen.queryByText('OK, I know')).toBeNull();
    expect(screen.queryByText('School messages')).toBeNull();
  });

  it('shows a clear save-error banner with Try again when acknowledging an absence notice fails', async () => {
    const fakeApi = new SchoolChapterApiClient('http://localhost:4000');
    jest.spyOn(fakeApi, 'getHealth').mockResolvedValue({
      ok: true,
      demoDate: '2027-07-12',
      includeFortyStudentSection: false,
      noticeWindowMinutes: 5,
    });
    jest.spyOn(fakeApi, 'getGuardianDay').mockResolvedValue({
      date: '2027-07-12',
      children: [
        {
          student: {
            id: LAKEVIEW_IDS.studentDiya,
            organisationId: LAKEVIEW_IDS.org,
            admissionId: '00071',
            fullName: 'Diya Rao',
            active: true,
          },
          branchName: 'Madhapur',
          sectionName: '7A',
          gradeName: 'Class 7',
          rollNumber: '02',
          isSingleBranch: false,
          attendance: {
            studentId: LAKEVIEW_IDS.studentDiya,
            sectionId: LAKEVIEW_IDS.secMadhapur7A,
            branchId: LAKEVIEW_IDS.branchMadhapur,
            date: '2027-07-12',
            status: 'absent',
            registerStatus: 'submitted',
            isRegisterSynced: true,
          },
          notices: [
            {
              id: 'notice_diya_fail',
              type: 'absence',
              deliveryStatus: 'sent',
              schoolName: 'Lakeview School',
              studentDisplayName: 'Diya Rao',
              date: '2027-07-12',
              sentAt: '2027-07-12T03:50:00.000Z',
            },
          ],
          acknowledgements: [],
        },
      ],
    });
    const respondSpy = jest
      .spyOn(fakeApi, 'respondToNotice')
      .mockRejectedValueOnce(new Error('Network timeout'))
      .mockResolvedValueOnce({
        acknowledgement: { id: 'ack_retry', action: 'acknowledged' },
      });

    await render(
      <I18nProvider>
        <AppProvider apiClient={fakeApi}>
          <SignInWrapper persona={sRaoPersona}>
            <ParentHomeScreen />
          </SignInWrapper>
        </AppProvider>
      </I18nProvider>,
    );

    await waitFor(() => expect(screen.getByText('OK, I know')).toBeTruthy());
    await fireEvent.press(screen.getByText('OK, I know'));
    await waitFor(() => expect(screen.getByText('Could not save')).toBeTruthy());
    expect(screen.getByText('Network timeout')).toBeTruthy();

    await fireEvent.press(screen.getByText('Try again'));
    await waitFor(() => expect(respondSpy).toHaveBeenCalledTimes(2));
  });
});
