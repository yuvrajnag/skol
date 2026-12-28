import fs from 'node:fs';
import path from 'node:path';
import {
  DEFAULT_DEMO_DATE,
  SchoolDataset,
  SchoolDate,
  createFortyStudentTestSection,
  createLakeviewSeedData,
  dispatchDueNotices,
} from '@schoolchapter/domain';

export interface PersistedApiState {
  demoDate: SchoolDate;
  includeFortyStudentSection: boolean;
  dataset: SchoolDataset;
}

export class JsonFileStore {
  private state: PersistedApiState;
  private readonly filePath: string | null;

  constructor(filePath: string | null) {
    this.filePath = filePath;
    this.state = this.loadOrSeed();
  }

  private loadOrSeed(): PersistedApiState {
    if (this.filePath && fs.existsSync(this.filePath)) {
      try {
        const raw = fs.readFileSync(this.filePath, 'utf8');
        const parsed = JSON.parse(raw) as PersistedApiState;
        if (parsed && parsed.dataset && parsed.demoDate) {
          return parsed;
        }
      } catch {
        // Fall through to clean fictional seed if local dev JSON is corrupt.
      }
    }
    const fresh: PersistedApiState = {
      demoDate: DEFAULT_DEMO_DATE,
      includeFortyStudentSection: false,
      dataset: createLakeviewSeedData(DEFAULT_DEMO_DATE),
    };
    this.persist(fresh);
    return fresh;
  }

  private persist(next: PersistedApiState): void {
    this.state = next;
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

  getDemoDate(): SchoolDate {
    return this.state.demoDate;
  }

  updateDataset(dataset: SchoolDataset): void {
    this.persist({
      ...this.state,
      dataset,
    });
  }

  setDemoDate(demoDate: SchoolDate): PersistedApiState {
    const dataset = this.state.includeFortyStudentSection
      ? createFortyStudentTestSection(demoDate)
      : createLakeviewSeedData(demoDate);
    this.persist({
      demoDate,
      includeFortyStudentSection: this.state.includeFortyStudentSection,
      dataset,
    });
    return this.state;
  }

  reset(options?: {
    demoDate?: SchoolDate;
    includeFortyStudentSection?: boolean;
  }): PersistedApiState {
    const demoDate = options?.demoDate ?? this.state.demoDate ?? DEFAULT_DEMO_DATE;
    const includeForty =
      options?.includeFortyStudentSection ?? this.state.includeFortyStudentSection;
    const dataset = includeForty
      ? createFortyStudentTestSection(demoDate)
      : createLakeviewSeedData(demoDate);
    this.persist({
      demoDate,
      includeFortyStudentSection: includeForty,
      dataset,
    });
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
