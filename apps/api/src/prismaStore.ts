import { PrismaClient } from '@prisma/client';
import type { PersistedApiState } from './store';

const SNAPSHOT_KEY = 'schoolchapter_primary';

/**
 * PostgreSQL persistence adapter backed by Prisma (`SchoolStateSnapshot` + relational tables).
 * Used automatically whenever `DATABASE_URL` is configured in production or Docker dev.
 */
export class PrismaPostgresAdapter {
  private readonly prisma: PrismaClient;

  constructor(databaseUrl?: string) {
    this.prisma = new PrismaClient(
      databaseUrl ? { datasources: { db: { url: databaseUrl } } } : undefined,
    );
  }

  async loadSnapshot(): Promise<PersistedApiState | null> {
    const row = await this.prisma.schoolStateSnapshot.findUnique({
      where: { key: SNAPSHOT_KEY },
    });
    if (!row) return null;
    return row.payload as unknown as PersistedApiState;
  }

  async saveSnapshot(state: PersistedApiState): Promise<void> {
    await this.prisma.schoolStateSnapshot.upsert({
      where: { key: SNAPSHOT_KEY },
      update: { payload: state as unknown as object },
      create: { key: SNAPSHOT_KEY, payload: state as unknown as object },
    });
  }

  async disconnect(): Promise<void> {
    await this.prisma.$disconnect();
  }
}
