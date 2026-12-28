import { describe, expect, it, jest } from '@jest/globals';
import {
  DEFAULT_DEMO_DATE,
  LAKEVIEW_IDS,
  computeOrganisationAttendanceSummary,
  createLakeviewSeedData,
} from '@schoolchapter/domain';
import {
  ApiRequestError,
  AppProvider,
  DemoPersona,
  I18nProvider,
  SchoolChapterApiClient,
  useApp,
} from '@schoolchapter/ui';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import React, { useEffect } from 'react';
import LeadershipBranchScreen from '../src/app/leadership/branch/[branchId]';
import LeadershipHomeScreen from '../src/app/leadership/index';
import OfficeHomeScreen from '../src/app/office/index';

const mockPush = jest.fn();
let mockBranchParam: string = LAKEVIEW_IDS.branchKondapur;

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, replace: mockPush, back: jest.fn() }),
  useLocalSearchParams: () => ({ branchId: mockBranchParam }),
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

describe('Office and Leadership screens', () => {
  it('shows Acknowledged items in Office To call list until Office closes them, with no Call button', async () => {
    const fakeApi = new SchoolChapterApiClient('http://localhost:4000');
    jest.spyOn(fakeApi, 'getHealth').mockResolvedValue({
      ok: true,
      demoDate: DEFAULT_DEMO_DATE,
      includeFortyStudentSection: false,
      noticeWindowMinutes: 5,
    });
    jest.spyOn(fakeApi, 'getOfficeFollowUps').mockResolvedValue({
      date: DEFAULT_DEMO_DATE,
      branchName: 'Madhapur',
      followUps: [
        {
          id: 'fu_diya',
          branchId: LAKEVIEW_IDS.branchMadhapur,
          sectionId: LAKEVIEW_IDS.secMadhapur7A,
          sectionName: '7A',
          studentId: LAKEVIEW_IDS.studentDiya,
          studentName: 'Diya Rao',
          guardianName: 'S. Rao',
          registerId: 'reg_1',
          date: DEFAULT_DEMO_DATE,
          reason: 'absence_unanswered',
          status: 'acknowledged',
          updatedAt: '2027-07-12T03:55:00.000Z',
        },
      ],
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
            <OfficeHomeScreen />
          </SignInAs>
        </AppProvider>
      </I18nProvider>,
    );

    await waitFor(() => expect(screen.getByText('Diya Rao')).toBeTruthy());
    expect(screen.getByText('Parent tapped "OK, I know"')).toBeTruthy();
    // No dead call button until calling works
    expect(screen.queryByText('Call')).toBeNull();
  });

  it('shows Lakeview baseline numbers on Owner home and drills into Madhapur', async () => {
    mockPush.mockClear();
    const seed = createLakeviewSeedData(DEFAULT_DEMO_DATE);
    const summary = computeOrganisationAttendanceSummary(seed, LAKEVIEW_IDS.org, DEFAULT_DEMO_DATE);

    const fakeApi = new SchoolChapterApiClient('http://localhost:4000');
    jest.spyOn(fakeApi, 'getHealth').mockResolvedValue({
      ok: true,
      demoDate: DEFAULT_DEMO_DATE,
      includeFortyStudentSection: false,
      noticeWindowMinutes: 5,
    });
    jest.spyOn(fakeApi, 'getLeadershipOverview').mockResolvedValue({
      summary,
      isSingleBranch: false,
    });

    await render(
      <I18nProvider>
        <AppProvider apiClient={fakeApi}>
          <SignInAs
            persona={{
              personId: LAKEVIEW_IDS.personOwner,
              fullName: 'K. Lakshmi',
              preferredLanguage: 'en',
              role: 'owner',
              context: 'staff',
              subtitle: 'Owner · All branches',
            }}
          >
            <LeadershipHomeScreen />
          </SignInAs>
        </AppProvider>
      </I18nProvider>,
    );

    await waitFor(() => expect(screen.getByText('15 of 22 here')).toBeTruthy());
    expect(screen.getByText('93.75% of 16 marked')).toBeTruthy();

    await fireEvent.press(screen.getByText('Madhapur'));
    expect(mockPush).toHaveBeenCalledWith(`/leadership/branch/${LAKEVIEW_IDS.branchMadhapur}`);
  });

  it('blocks a Madhapur Principal from opening Kondapur branch', async () => {
    mockBranchParam = LAKEVIEW_IDS.branchKondapur;
    const fakeApi = new SchoolChapterApiClient('http://localhost:4000');
    jest.spyOn(fakeApi, 'getHealth').mockResolvedValue({
      ok: true,
      demoDate: DEFAULT_DEMO_DATE,
      includeFortyStudentSection: false,
      noticeWindowMinutes: 5,
    });
    jest.spyOn(fakeApi, 'getLeadershipBranch').mockRejectedValue(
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
          <SignInAs
            persona={{
              personId: LAKEVIEW_IDS.personPrincipalMadhapur,
              fullName: 'M. Venkat',
              preferredLanguage: 'en',
              role: 'principal',
              context: 'staff',
              branchId: LAKEVIEW_IDS.branchMadhapur,
              subtitle: 'Principal · Madhapur',
            }}
          >
            <LeadershipBranchScreen />
          </SignInAs>
        </AppProvider>
      </I18nProvider>,
    );

    await waitFor(() => expect(screen.getByText('You cannot open this')).toBeTruthy());
  });
});
