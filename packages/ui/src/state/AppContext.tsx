import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  ActorContext,
  AttendanceStatus,
  DEFAULT_DEMO_DATE,
  LAKEVIEW_IDS,
  SchoolDate,
} from '@schoolchapter/domain';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { DemoPersona, SchoolChapterApiClient } from '../api/client';
import { useI18n } from '../i18n';

const SERVER_URL_STORAGE_KEY = 'schoolchapter:server_url';
const DRAFT_PREFIX = 'schoolchapter:draft:';
const PENDING_SUBMIT_PREFIX = 'schoolchapter:pending_submit:';

export interface PendingRegisterSubmission {
  sectionId: string;
  date: SchoolDate;
  statusesByStudentId: Record<string, AttendanceStatus>;
  idempotencyKey: string;
  savedAt: string;
}

export async function saveLocalDraft(
  sectionId: string,
  date: SchoolDate,
  statuses: Record<string, AttendanceStatus>,
): Promise<void> {
  await AsyncStorage.setItem(`${DRAFT_PREFIX}${sectionId}:${date}`, JSON.stringify(statuses));
}

export async function loadLocalDraft(
  sectionId: string,
  date: SchoolDate,
): Promise<Record<string, AttendanceStatus> | null> {
  const raw = await AsyncStorage.getItem(`${DRAFT_PREFIX}${sectionId}:${date}`);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as Record<string, AttendanceStatus>;
  } catch {
    return null;
  }
}

export async function clearLocalDraft(sectionId: string, date: SchoolDate): Promise<void> {
  await AsyncStorage.removeItem(`${DRAFT_PREFIX}${sectionId}:${date}`);
}

export async function savePendingSubmission(sub: PendingRegisterSubmission): Promise<void> {
  await AsyncStorage.setItem(
    `${PENDING_SUBMIT_PREFIX}${sub.sectionId}:${sub.date}`,
    JSON.stringify(sub),
  );
}

export async function loadPendingSubmission(
  sectionId: string,
  date: SchoolDate,
): Promise<PendingRegisterSubmission | null> {
  const raw = await AsyncStorage.getItem(`${PENDING_SUBMIT_PREFIX}${sectionId}:${date}`);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as PendingRegisterSubmission;
  } catch {
    return null;
  }
}

export async function clearPendingSubmission(sectionId: string, date: SchoolDate): Promise<void> {
  await AsyncStorage.removeItem(`${PENDING_SUBMIT_PREFIX}${sectionId}:${date}`);
}

interface AppContextValue {
  api: SchoolChapterApiClient;
  session: DemoPersona | null;
  actor: ActorContext | null;
  demoDate: SchoolDate;
  includeFortyStudents: boolean;
  serverUrl: string;
  simulatedOffline: boolean;
  refreshVersion: number;
  signIn: (persona: DemoPersona) => void;
  signOut: () => void;
  triggerRefresh: () => void;
  setServerUrl: (url: string) => Promise<void>;
  setSimulatedOffline: (offline: boolean) => void;
  syncServerHealth: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({
  children,
  apiClient,
}: {
  children: React.ReactNode;
  apiClient?: SchoolChapterApiClient;
}) {
  const { setLanguage } = useI18n();
  const apiRef = useRef<SchoolChapterApiClient>(apiClient ?? new SchoolChapterApiClient());
  const api = apiRef.current;

  const [session, setSession] = useState<DemoPersona | null>(null);
  const [demoDate, setDemoDate] = useState<SchoolDate>(DEFAULT_DEMO_DATE);
  const [includeFortyStudents, setIncludeFortyStudents] = useState(false);
  const [serverUrl, setServerUrlState] = useState<string>(api.getBaseUrl());
  const [simulatedOffline, setSimulatedOfflineState] = useState(false);
  const [refreshVersion, setRefreshVersion] = useState(0);

  const syncServerHealth = useCallback(async () => {
    try {
      const health = await api.getHealth();
      setDemoDate(health.demoDate);
      setIncludeFortyStudents(health.includeFortyStudentSection);
    } catch {
      // Keep current demoDate when offline/unreachable.
    }
  }, [api]);

  useEffect(() => {
    void (async () => {
      const savedUrl = await AsyncStorage.getItem(SERVER_URL_STORAGE_KEY).catch(() => null);
      if (savedUrl) {
        api.setBaseUrl(savedUrl);
        setServerUrlState(savedUrl);
      }
      await syncServerHealth();
    })();
  }, [api, syncServerHealth]);

  const signIn = useCallback(
    (persona: DemoPersona) => {
      setSession(persona);
      setLanguage(persona.preferredLanguage);
      setRefreshVersion((v) => v + 1);
    },
    [setLanguage],
  );

  // Signing out clears private in-memory session state without deleting saved demo records.
  const signOut = useCallback(() => {
    setSession(null);
    setRefreshVersion((v) => v + 1);
  }, []);

  const triggerRefresh = useCallback(() => {
    setRefreshVersion((v) => v + 1);
    void syncServerHealth();
  }, [syncServerHealth]);

  const setServerUrl = useCallback(
    async (url: string) => {
      const cleaned = url.trim().replace(/\/+$/, '');
      api.setBaseUrl(cleaned);
      setServerUrlState(cleaned);
      await AsyncStorage.setItem(SERVER_URL_STORAGE_KEY, cleaned).catch(() => undefined);
      setRefreshVersion((v) => v + 1);
      await syncServerHealth();
    },
    [api, syncServerHealth],
  );

  const setSimulatedOffline = useCallback(
    (offline: boolean) => {
      api.setSimulateOffline(offline);
      setSimulatedOfflineState(offline);
      setRefreshVersion((v) => v + 1);
    },
    [api],
  );

  const actor = useMemo<ActorContext | null>(() => {
    if (!session) return null;
    return {
      organisationId: LAKEVIEW_IDS.org,
      personId: session.personId,
      activeContext: session.context,
      activeRole: session.role,
      activeBranchId: session.branchId,
    };
  }, [session]);

  const value = useMemo<AppContextValue>(
    () => ({
      api,
      session,
      actor,
      demoDate,
      includeFortyStudents,
      serverUrl,
      simulatedOffline,
      refreshVersion,
      signIn,
      signOut,
      triggerRefresh,
      setServerUrl,
      setSimulatedOffline,
      syncServerHealth,
    }),
    [
      api,
      session,
      actor,
      demoDate,
      includeFortyStudents,
      serverUrl,
      simulatedOffline,
      refreshVersion,
      signIn,
      signOut,
      triggerRefresh,
      setServerUrl,
      setSimulatedOffline,
      syncServerHealth,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useApp must be used inside AppProvider');
  }
  return ctx;
}

/**
 * Refreshes data on mount, when refreshVersion changes, and on a gentle polling interval
 * so SchoolChapter and SchoolChapter Staff stay live over Wi-Fi.
 */
export function useAutoRefresh(loader: () => Promise<void>, enabled = true, intervalMs = 5000) {
  const { refreshVersion } = useApp();
  const loaderRef = useRef(loader);
  loaderRef.current = loader;

  useEffect(() => {
    if (!enabled) return;
    void loaderRef.current();
  }, [enabled, refreshVersion]);

  useEffect(() => {
    if (!enabled || intervalMs <= 0) return;
    const id = setInterval(() => {
      void loaderRef.current();
    }, intervalMs);
    return () => clearInterval(id);
  }, [enabled, intervalMs]);
}
