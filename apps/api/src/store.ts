import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  DEFAULT_DEMO_DATE,
  ExtendedModulesData,
  LAKEVIEW_IDS,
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
import { PersistenceError, type PrismaPostgresAdapter } from './prismaStore';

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

  /** Hydrates from real relational PostgreSQL tables when PrismaPostgresAdapter is attached. */
  async hydrateFromPostgres(): Promise<void> {
    if (!this.pgAdapter) return;
    const loaded = await this.pgAdapter.loadAll();
    if (loaded && loaded.dataset && loaded.modules && loaded.extended && loaded.auth) {
      this.state = loaded;
    } else {
      await this.pgAdapter.saveAll(this.state);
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
          const primaryOrgId =
            parsed.dataset.organisations.find((o) => o.id === LAKEVIEW_IDS.org)?.id ??
            parsed.dataset.organisations[0]?.id ??
            LAKEVIEW_IDS.org;
          if (!parsed.extended.settingsByOrg) {
            parsed.extended.settingsByOrg = { [primaryOrgId]: parsed.extended.settings };
          }
          if (!parsed.extended.payrollCloseByOrg) {
            parsed.extended.payrollCloseByOrg = { [primaryOrgId]: parsed.extended.payrollClose };
          }
          if (!parsed.extended.whatsappWalletByOrg) {
            parsed.extended.whatsappWalletByOrg = {
              [primaryOrgId]: parsed.extended.whatsappWallet,
            };
          }
          return parsed as PersistedApiState;
        }
      } catch {
        // Re-seed if local dev store schema evolved.
      }
    }
    const fresh = this.createFreshState(DEFAULT_DEMO_DATE, false);
    if (this.filePath) {
      const dir = path.dirname(this.filePath);
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(this.filePath, JSON.stringify(fresh, null, 2), 'utf8');
    }
    return fresh;
  }

  /**
   * Awaited transactional persistence: writes to PostgreSQL (or local file) FIRST,
   * and ONLY updates in-memory state after the durable write succeeds!
   * Any write failure throws `PersistenceError` so the API returns HTTP 500.
   */
  private async persist(next: PersistedApiState): Promise<void> {
    if (this.pgAdapter) {
      try {
        await this.pgAdapter.saveAll(next);
      } catch (err) {
        if (err instanceof PersistenceError) throw err;
        throw new PersistenceError(
          err instanceof Error ? err.message : 'Database persistence failed',
          err,
        );
      }
    }
    if (this.filePath) {
      try {
        const dir = path.dirname(this.filePath);
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(this.filePath, JSON.stringify(next, null, 2), 'utf8');
      } catch (err) {
        throw new PersistenceError(
          err instanceof Error ? err.message : 'Local file write failed',
          err,
        );
      }
    }
    this.state = next;
  }

  /** Atomic multi-section state update inside a single transaction. */
  async commitPatch(patch: Partial<PersistedApiState>): Promise<PersistedApiState> {
    const next: PersistedApiState = { ...this.state, ...patch };
    await this.persist(next);
    return this.state;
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

  async addUploadedFile(file: Omit<UploadedFileRecord, 'id'>): Promise<UploadedFileRecord> {
    const rec: UploadedFileRecord = {
      ...file,
      id: `file_${crypto.randomBytes(6).toString('hex')}`,
    };
    await this.persist({ ...this.state, uploadedFiles: [rec, ...this.state.uploadedFiles] });
    return rec;
  }

  async addDeletionRequest(input: {
    organisationId: string;
    personId: string;
    reason: string;
    requestedAt: string;
  }): Promise<DeletionRequestRecord> {
    const rec: DeletionRequestRecord = {
      id: `del_${crypto.randomBytes(5).toString('hex')}`,
      organisationId: input.organisationId,
      personId: input.personId,
      reason: input.reason,
      status: 'requested',
      requestedAt: input.requestedAt,
    };
    await this.persist({
      ...this.state,
      deletionRequests: [rec, ...this.state.deletionRequests],
    });
    return rec;
  }

  async savePushToken(record: PushTokenRecord): Promise<void> {
    const filtered = this.state.pushTokens.filter((t) => t.token !== record.token);
    await this.persist({ ...this.state, pushTokens: [record, ...filtered] });
  }

  async updateDataset(dataset: SchoolDataset): Promise<void> {
    await this.persist({ ...this.state, dataset });
  }

  async updateModules(modules: SchoolModulesData): Promise<void> {
    await this.persist({ ...this.state, modules });
  }

  async updateExtended(extended: ExtendedModulesData): Promise<void> {
    await this.persist({ ...this.state, extended });
  }

  async updateAuth(auth: AuthStoreState): Promise<void> {
    await this.persist({ ...this.state, auth });
  }

  async setDemoDate(demoDate: SchoolDate): Promise<PersistedApiState> {
    const fresh = this.createFreshState(demoDate, this.state.includeFortyStudentSection);
    fresh.auth.sessions = this.state.auth.sessions;
    await this.persist(fresh);
    return this.state;
  }

  async reset(options?: {
    demoDate?: SchoolDate;
    includeFortyStudentSection?: boolean;
  }): Promise<PersistedApiState> {
    const demoDate = options?.demoDate ?? this.state.demoDate ?? DEFAULT_DEMO_DATE;
    const includeForty = options?.includeFortyStudentSection === true;
    const fresh = this.createFreshState(demoDate, includeForty);
    fresh.auth.sessions = this.state.auth.sessions;
    await this.persist(fresh);
    return this.state;
  }

  async dispatchNotices(
    nowIso: string,
    forceImmediate = false,
  ): Promise<{
    sentCount: number;
    suppressedCount: number;
  }> {
    const result = dispatchDueNotices(this.state.dataset, nowIso, { forceImmediate });
    if (result.sentNotices.length > 0 || result.suppressedNotices.length > 0) {
      await this.updateDataset(result.dataset);
    }
    return {
      sentCount: result.sentNotices.length,
      suppressedCount: result.suppressedNotices.length,
    };
  }
}
