import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  DEFAULT_DEMO_DATE,
  ExtendedModulesData,
  SchoolDataset,
  SchoolDate,
  SchoolModulesData,
  createExtendedModulesSeed,
  createFortyStudentTestSection,
  createLakeviewModulesSeed,
  createLakeviewSeedData,
  dispatchDueNotices,
} from '@schoolchapter/domain';
import { AuthStoreState, createInitialAuthState } from './auth';
import type { PrismaPostgresAdapter } from './prismaStore';

export interface UploadedFileRecord {
  id: string;
  organisationId: string;
  branchId?: string;
  sectionId?: string;
  kind: 'note' | 'pdf' | 'photo';
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  contentBase64: string;
  uploadedByPersonId: string;
  createdAt: string;
}

export interface DeletionRequestRecord {
  id: string;
  organisationId: string;
  personId: string;
  reason: string;
  status: 'requested' | 'completed';
  requestedAt: string;
}

export interface PushTokenRecord {
  personId: string;
  token: string;
  platform: 'android' | 'ios' | 'web';
  updatedAt: string;
}

export interface PersistedApiState {
  demoDate: SchoolDate;
  includeFortyStudentSection: boolean;
  dataset: SchoolDataset;
  modules: SchoolModulesData;
  extended: ExtendedModulesData;
  auth: AuthStoreState;
  uploadedFiles: UploadedFileRecord[];
  deletionRequests: DeletionRequestRecord[];
  pushTokens: PushTokenRecord[];
}

export class JsonFileStore {
  private state: PersistedApiState;
  private readonly filePath: string | null;
  private pgAdapter: PrismaPostgresAdapter | null = null;
  private readonly allowDev: boolean;

  constructor(
    filePath: string | null,
    pgAdapter?: PrismaPostgresAdapter | null,
    options?: { allowDev?: boolean },
  ) {
    this.filePath = filePath;
    this.pgAdapter = pgAdapter ?? null;
    this.allowDev = options?.allowDev ?? process.env.ALLOW_DEV === 'true';
    this.state = this.loadOrSeed();
  }

  /** Hydrates from PostgreSQL when PrismaPostgresAdapter is attached. */
  async hydrateFromPostgres(): Promise<void> {
    if (!this.pgAdapter) return;
    const snap = await this.pgAdapter.loadSnapshot();
    if (snap && snap.dataset && snap.modules && snap.extended && snap.auth) {
      this.state = snap;
    } else {
      await this.pgAdapter.saveSnapshot(this.state);
    }
  }

  private createFreshState(
    demoDate: SchoolDate,
    includeFortyStudentSection: boolean,
  ): PersistedApiState {
    const dataset = includeFortyStudentSection
      ? createFortyStudentTestSection(demoDate)
      : createLakeviewSeedData(demoDate);
    return {
      demoDate,
      includeFortyStudentSection,
      dataset,
      modules: createLakeviewModulesSeed(demoDate),
      extended: createExtendedModulesSeed(demoDate),
      auth: createInitialAuthState(dataset, { allowDev: this.allowDev }),
      uploadedFiles: [],
      deletionRequests: [],
      pushTokens: [],
    };
  }

  private loadOrSeed(): PersistedApiState {
    if (this.filePath && fs.existsSync(this.filePath)) {
      try {
        const raw = fs.readFileSync(this.filePath, 'utf8');
        const parsed = JSON.parse(raw) as Partial<PersistedApiState>;
        if (parsed && parsed.dataset && parsed.demoDate && parsed.modules && parsed.extended) {
          if (!parsed.modules.examSheets) {
            parsed.modules.examSheets = createLakeviewModulesSeed(parsed.demoDate).examSheets;
          }
          if (!parsed.auth) {
            parsed.auth = createInitialAuthState(parsed.dataset, { allowDev: this.allowDev });
          }
          if (!parsed.uploadedFiles) parsed.uploadedFiles = [];
          if (!parsed.deletionRequests) parsed.deletionRequests = [];
          if (!parsed.pushTokens) parsed.pushTokens = [];
          return parsed as PersistedApiState;
        }
      } catch {
        // Re-seed if local dev store schema evolved.
      }
    }
    const fresh = this.createFreshState(DEFAULT_DEMO_DATE, false);
    this.persist(fresh);
    return fresh;
  }

  private persist(next: PersistedApiState): void {
    this.state = next;
    if (this.pgAdapter) {
      void this.pgAdapter.saveSnapshot(next).catch((err) => {
        console.error('[SchoolChapter API] PostgreSQL snapshot write failed:', err);
      });
    }
    if (!this.filePath) return;
    const dir = path.dirname(this.filePath);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(this.filePath, JSON.stringify(next, null, 2), 'utf8');
  }

  getState(): PersistedApiState {
    return this.state;
  }

  getDataset(): SchoolDataset {
    return this.state.dataset;
  }

  getModules(): SchoolModulesData {
    return this.state.modules;
  }

  getExtended(): ExtendedModulesData {
    return this.state.extended;
  }

  getAuth(): AuthStoreState {
    return this.state.auth;
  }

  getDemoDate(): SchoolDate {
    return this.state.demoDate;
  }

  getUploadedFiles(): UploadedFileRecord[] {
    return this.state.uploadedFiles;
  }

  addUploadedFile(file: Omit<UploadedFileRecord, 'id'>): UploadedFileRecord {
    const rec: UploadedFileRecord = {
      ...file,
      id: `file_${crypto.randomBytes(6).toString('hex')}`,
    };
    this.persist({ ...this.state, uploadedFiles: [rec, ...this.state.uploadedFiles] });
    return rec;
  }

  addDeletionRequest(input: {
    organisationId: string;
    personId: string;
    reason: string;
    requestedAt: string;
  }): DeletionRequestRecord {
    const rec: DeletionRequestRecord = {
      id: `del_${crypto.randomBytes(5).toString('hex')}`,
      organisationId: input.organisationId,
      personId: input.personId,
      reason: input.reason,
      status: 'requested',
      requestedAt: input.requestedAt,
    };
    this.persist({
      ...this.state,
      deletionRequests: [rec, ...this.state.deletionRequests],
    });
    return rec;
  }

  savePushToken(record: PushTokenRecord): void {
    const filtered = this.state.pushTokens.filter((t) => t.token !== record.token);
    this.persist({ ...this.state, pushTokens: [record, ...filtered] });
  }

  updateDataset(dataset: SchoolDataset): void {
    this.persist({ ...this.state, dataset });
  }

  updateModules(modules: SchoolModulesData): void {
    this.persist({ ...this.state, modules });
  }

  updateExtended(extended: ExtendedModulesData): void {
    this.persist({ ...this.state, extended });
  }

  updateAuth(auth: AuthStoreState): void {
    this.persist({ ...this.state, auth });
  }

  setDemoDate(demoDate: SchoolDate): PersistedApiState {
    const fresh = this.createFreshState(demoDate, this.state.includeFortyStudentSection);
    // Preserve active sessions across demo date switches in dev
    fresh.auth.sessions = this.state.auth.sessions;
    this.persist(fresh);
    return this.state;
  }

  reset(options?: {
    demoDate?: SchoolDate;
    includeFortyStudentSection?: boolean;
  }): PersistedApiState {
    const demoDate = options?.demoDate ?? this.state.demoDate ?? DEFAULT_DEMO_DATE;
    // Keep the 40-student test class strictly opt-in; normal demo resets return to 22 students.
    const includeForty = options?.includeFortyStudentSection === true;
    const fresh = this.createFreshState(demoDate, includeForty);
    // Preserve active sessions across dev resets so signed-in dev browsers don't unexpectedly drop
    fresh.auth.sessions = this.state.auth.sessions;
    this.persist(fresh);
    return this.state;
  }

  dispatchNotices(nowIso: string, forceImmediate = false): {
    sentCount: number;
    suppressedCount: number;
  } {
    const result = dispatchDueNotices(this.state.dataset, nowIso, { forceImmediate });
    if (result.sentNotices.length > 0 || result.suppressedNotices.length > 0) {
      this.updateDataset(result.dataset);
    }
    return {
      sentCount: result.sentNotices.length,
      suppressedCount: result.suppressedNotices.length,
    };
  }
}
