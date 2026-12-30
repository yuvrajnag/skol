import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PrismaPostgresAdapter } from './prismaStore';
import { createApiServer } from './server';
import { JsonFileStore } from './store';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const port = Number(process.env.PORT ?? 4000);
const host = process.env.HOST ?? '0.0.0.0';
const dataFile = path.resolve(__dirname, '../.data/store.json');
const databaseUrl = process.env.DATABASE_URL?.trim();

async function main() {
  const pgAdapter = databaseUrl ? new PrismaPostgresAdapter(databaseUrl) : null;
  const store = new JsonFileStore(databaseUrl ? null : dataFile, pgAdapter);
  if (pgAdapter) {
    await store.hydrateFromPostgres();
  }

  const allowPublicSchoolSignup = process.env.ALLOW_PUBLIC_SCHOOL_SIGNUP === 'true';
  const { server, stopTimer } = createApiServer({ store, allowPublicSchoolSignup });

  function getLocalLanAddresses(): string[] {
    const interfaces = os.networkInterfaces();
    const addresses: string[] = [];
    for (const entries of Object.values(interfaces)) {
      for (const entry of entries ?? []) {
        if (entry.family === 'IPv4' && !entry.internal) {
          addresses.push(entry.address);
        }
      }
    }
    return addresses;
  }

  server.listen(port, host, () => {
    const lan = getLocalLanAddresses();
    console.log('SchoolChapter API running (Bearer session auth; x-actor-* headers rejected)');
    console.log(`  Local:   http://localhost:${port}`);
    for (const ip of lan) {
      console.log(`  Wi-Fi:   http://${ip}:${port}`);
    }
    console.log(
      `  Storage: ${databaseUrl ? 'PostgreSQL (Prisma)' : `${dataFile} (local dev fallback)`}`,
    );
  });

  process.on('SIGINT', () => {
    stopTimer();
    void pgAdapter?.disconnect();
    server.close(() => process.exit(0));
  });
}

void main();
