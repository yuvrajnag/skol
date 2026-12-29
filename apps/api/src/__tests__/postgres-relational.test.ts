import { execSync } from 'node:child_process';
import fs from 'node:fs';
import { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { PrismaClient } from '@prisma/client';
import { LAKEVIEW_IDS } from '@schoolchapter/domain';
import EmbeddedPostgres from 'embedded-postgres';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaPostgresAdapter } from '../prismaStore';
import { createApiServer } from '../server';
import { JsonFileStore } from '../store';

const PG_PORT = 55433;
const PG_USER = 'schoolchapter_test';
const PG_PASS = 'schoolchapter_test_pw';
const PG_DB = 'schoolchapter_rel_test';
const DATABASE_URL = `postgresql://${PG_USER}:${PG_PASS}@127.0.0.1:${PG_PORT}/${PG_DB}?schema=public`;

let pg: EmbeddedPostgres | null = null;
let dataDir = '';
let prisma: PrismaClient | null = null;

beforeAll(async () => {
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sc-pg-test-'));
  pg = new EmbeddedPostgres({
    databaseDir: path.join(dataDir, 'pgdata'),
    user: PG_USER,
    password: PG_PASS,
    port: PG_PORT,
    persistent: false,
    initdbFlags: ['-E', 'UTF8', '--locale=C'],
  });
  await pg.initialise();
  await pg.start();
  await pg.createDatabase(PG_DB);

  execSync('npx prisma db push --force-reset --accept-data-loss --skip-generate', {
    cwd: path.resolve(__dirname, '../..'),
    env: { ...process.env, DATABASE_URL },
    stdio: 'pipe',
  });

  prisma = new PrismaClient({ datasources: { db: { url: DATABASE_URL } } });
}, 90_000);

afterAll(async () => {
  if (prisma) await prisma.$disconnect();
  if (pg) await pg.stop();
  if (dataDir) {
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
}, 60_000);

describe('Task 3 TDD: Real relational PostgreSQL tables (no JSON snapshot), transactions & awaited writes', () => {
  it('stores data in real relational Prisma tables (zero SchoolStateSnapshot table), survives restart, and returns 500 on write failure', async () => {
    expect(prisma).not.toBeNull();

    // 1. Verify SchoolStateSnapshot single-JSON-blob table does NOT exist in PostgreSQL!
    const tables = await prisma!.$queryRaw<Array<{ table_name: string }>>`
      SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'
    `;
    const tableNames = tables.map((t) => t.table_name);
    expect(tableNames).not.toContain('SchoolStateSnapshot');
    expect(tableNames).toContain('Organisation');
    expect(tableNames).toContain('Student');
    expect(tableNames).toContain('Register');
    expect(tableNames).toContain('RegisterEntry');
    expect(tableNames).toContain('AuthSession');
    expect(tableNames).toContain('UploadedFile');

    // 2. Start API server backed by real PostgreSQL relational adapter
    const adapter = new PrismaPostgresAdapter(DATABASE_URL);
    const store = new JsonFileStore(null, adapter, { allowDev: true });
    await store.hydrateFromPostgres();

    const { server, stopTimer } = createApiServer({
      store,
      now: () => '2027-07-12T04:00:00.000Z',
      enableNoticeTimer: false,
      allowDev: true,
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    const addr = server.address() as AddressInfo;
    const baseUrl = `http://127.0.0.1:${addr.port}`;

    try {
      // Login as Office (creates real AuthSession row in Postgres)
      const loginRes = await fetch(`${baseUrl}/auth/dev-login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          personId: LAKEVIEW_IDS.personRDas,
          context: 'staff',
          deviceId: 'pg-test-device',
        }),
      });
      expect(loginRes.status).toBe(200);
      const { token } = (await loginRes.json()) as { token: string };
      const headers = {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      };

      // Create a new student over HTTP (awaited transactional write to Postgres!)
      const addRes = await fetch(`${baseUrl}/setup/students`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          admissionId: 'PG001',
          fullName: 'Postgres Verified Student',
          sectionId: LAKEVIEW_IDS.secMadhapur7A,
          rollNumber: '44',
        }),
      });
      expect(addRes.status).toBe(200);

      // Upload a file over HTTP (awaited write to UploadedFile table!)
      const upRes = await fetch(`${baseUrl}/extended/files/upload`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          sectionId: LAKEVIEW_IDS.secMadhapur7A,
          subject: 'Science',
          chapterTitle: 'Water',
          title: 'PG Water Note',
          summary: 'Stored in real Postgres',
          kind: 'note',
          fileName: 'water.txt',
          mimeType: 'text/plain',
          contentBase64: Buffer.from('Real Postgres File Content', 'utf8').toString('base64'),
        }),
      });
      expect(upRes.status).toBe(200);

      // 3. Query REAL PostgreSQL tables directly with PrismaClient!
      const pgStudent = await prisma!.student.findFirst({
        where: { admissionId: 'PG001' },
      });
      expect(pgStudent?.fullName).toBe('Postgres Verified Student');

      const pgSessions = await prisma!.authSession.findMany({
        where: { personId: LAKEVIEW_IDS.personRDas },
      });
      expect(pgSessions.length).toBeGreaterThanOrEqual(1);

      const pgFile = await prisma!.uploadedFile.findFirst({
        where: { fileName: 'water.txt' },
      });
      expect(pgFile).not.toBeNull();

      // 4. Restart a brand-new Store & Adapter -> hydrateFromPostgres() restores the new student & file!
      const adapter2 = new PrismaPostgresAdapter(DATABASE_URL);
      const store2 = new JsonFileStore(null, adapter2, { allowDev: true });
      await store2.hydrateFromPostgres();
      expect(
        store2.getDataset().students.some((s) => s.admissionId === 'PG001'),
      ).toBe(true);
      expect(store2.getUploadedFiles().some((f) => f.fileName === 'water.txt')).toBe(true);
      await adapter2.disconnect();

      // 5. FAILED WRITE TEST: when the DB write fails, HTTP MUST return 500 AND NOT mutate in-memory state!
      const failingAdapter = {
        loadAll: async () => null,
        saveAll: async () => {
          throw new Error('Simulated PostgreSQL write failure');
        },
        disconnect: async () => undefined,
      } as unknown as PrismaPostgresAdapter;

      const failingStore = new JsonFileStore(null, failingAdapter, { allowDev: true });
      const { server: failServer, stopTimer: stopFail } = createApiServer({
        store: failingStore,
        now: () => '2027-07-12T04:00:00.000Z',
        enableNoticeTimer: false,
        allowDev: true,
      });
      await new Promise<void>((resolve) => failServer.listen(0, '127.0.0.1', () => resolve()));
      const failPort = (failServer.address() as AddressInfo).port;
      try {
        // Attempting dev-login writes an AuthSession -> adapter throws -> HTTP MUST return 500!
        const failRes = await fetch(`http://127.0.0.1:${failPort}/auth/dev-login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            personId: LAKEVIEW_IDS.personRDas,
            context: 'staff',
            deviceId: 'fail-device',
          }),
        });
        expect(failRes.status).toBe(500);
        // In-memory state must NOT have accepted the unpersisted session!
        expect(failingStore.getAuth().sessions.length).toBe(0);
      } finally {
        stopFail();
        await new Promise<void>((resolve) => failServer.close(() => resolve()));
      }
    } finally {
      stopTimer();
      await new Promise<void>((resolve) => server.close(() => resolve()));
      await adapter.disconnect();
    }
  }, 90_000);
});
