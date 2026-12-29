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
import { deleteSecureItem, getSecureItem, setSecureItem } from '../utils/secureStorage';

const SERVER_URL_STORAGE_KEY = 'schoolchapter:server_url';
const SECURE_TOKEN_KEY = 'schoolchapter_auth_token';
const DEVICE_ID_KEY = 'schoolchapter_device_id';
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
  availableContexts: ('staff' | 'family')[];
  actor: ActorContext | null;
  deviceId: string;
  demoDate: SchoolDate;
  includeFortyStudents: boolean;
  serverUrl: string;
  simulatedOffline: boolean;
  refreshVersion: number;
  signIn: (persona: DemoPersona, token?: string) => void;
  signInWithToken: (token: string, session: DemoPersona) => Promise<void>;
  switchWorkspace: (targetContext: 'staff' | 'family') => Promise<DemoPersona>;
  signOut: () => void;
  signOutAllDevices: () => Promise<void>;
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
  const [availableContexts, setAvailableContexts] = useState<('staff' | 'family')[]>([]);
  const [deviceId, setDeviceId] = useState<string>('mobile-device-1');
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

      let storedDevice = await AsyncStorage.getItem(DEVICE_ID_KEY).catch(() => null);
      if (!storedDevice) {
        storedDevice = `dev_${Math.random().toString(36).slice(2, 10)}`;
        await AsyncStorage.setItem(DEVICE_ID_KEY, storedDevice).catch(() => undefined);
      }
      setDeviceId(storedDevice);

      const savedToken = await getSecureItem(SECURE_TOKEN_KEY).catch(() => null);
      if (savedToken) {
        api.setAuthToken(savedToken);
        try {
          const me = await api.getMe();
          setSession(me.session);
          setAvailableContexts(me.availableContexts ?? [me.session.context]);
          setLanguage(me.session.preferredLanguage);
        } catch {
          // Expired or revoked session: clear stored token cleanly.
          api.setAuthToken(null);
          await deleteSecureItem(SECURE_TOKEN_KEY).catch(() => undefined);
        }
      }

      await syncServerHealth();
    })();
  }, [api, setLanguage, syncServerHealth]);

  const signInWithToken = useCallback(
    async (token: string, nextSession: DemoPersona) => {
      api.setAuthToken(token);
      await setSecureItem(SECURE_TOKEN_KEY, token).catch(() => undefined);
      setSession(nextSession);
      setLanguage(nextSession.preferredLanguage);
      try {
        const me = await api.getMe();
        setAvailableContexts(me.availableContexts ?? [nextSession.context]);
      } catch {
        setAvailableContexts([nextSession.context]);
      }
      setRefreshVersion((v) => v + 1);
    },
    [api, setLanguage],
  );

  const switchWorkspace = useCallback(
    async (targetContext: 'staff' | 'family'): Promise<DemoPersona> => {
      const res = await api.switchContext({ targetContext, deviceId });
      await signInWithToken(res.token, res.session);
      return res.session;
    },
    [api, deviceId, signInWithToken],
  );

  const signIn = useCallback(
    (persona: DemoPersona, token?: string) => {
      if (token) {
        api.setAuthToken(token);
        void setSecureItem(SECURE_TOKEN_KEY, token).catch(() => undefined);
      }
      setSession(persona);
      setAvailableContexts([persona.context]);
      setLanguage(persona.preferredLanguage);
      setRefreshVersion((v) => v + 1);
    },
    [api, setLanguage],
  );

  const signOut = useCallback(() => {
    if (api.getAuthToken()) {
      void api.logout().catch(() => undefined);
    }
    api.setAuthToken(null);
    void deleteSecureItem(SECURE_TOKEN_KEY).catch(() => undefined);
    setSession(null);
    setAvailableContexts([]);
    setRefreshVersion((v) => v + 1);
  }, [api]);

  const signOutAllDevices = useCallback(async () => {
    if (api.getAuthToken()) {
      await api.logoutAllDevices();
    }
    api.setAuthToken(null);
    await deleteSecureItem(SECURE_TOKEN_KEY).catch(() => undefined);
    setSession(null);
    setAvailableContexts([]);
    setRefreshVersion((v) => v + 1);
  }, [api]);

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
      availableContexts,
      actor,
      deviceId,
      demoDate,
      includeFortyStudents,
      serverUrl,
      simulatedOffline,
      refreshVersion,
      signIn,
      signInWithToken,
      switchWorkspace,
      signOut,
      signOutAllDevices,
      triggerRefresh,
      setServerUrl,
      setSimulatedOffline,
      syncServerHealth,
    }),
    [
      api,
      session,
      availableContexts,
      actor,
      deviceId,
      demoDate,
      includeFortyStudents,
      serverUrl,
      simulatedOffline,
      refreshVersion,
      signIn,
      signInWithToken,
      switchWorkspace,
      signOut,
      signOutAllDevices,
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
