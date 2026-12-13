import type { ModuleKey } from '@oboo/shared';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app';
import { loadConfig } from '../src/config';
import { connectDatabase, type Database } from '../src/db/client';
import { InjectClient } from '../src/lib/inject-client';

export const PASSWORD = 'correct-horse-battery';

/** A fresh in-memory PostgreSQL with all migrations applied, and the app on top of it. */
export async function createTestApp(): Promise<{
  app: FastifyInstance;
  database: Database;
  close: () => Promise<void>;
}> {
  const config = loadConfig({
    NODE_ENV: 'test',
    DATABASE_URL: 'memory://',
    SCRYPT_COST: '1024', // fast hashing in tests only
    AUTH_RATE_LIMIT: '1000',
  });
  const database = await connectDatabase(config.databaseUrl);
  await database.migrate();
  const app = await buildApp({ config, database });
  return {
    app,
    database,
    close: async () => {
      await app.close();
      await database.close();
    },
  };
}

let counter = 0;

export async function signup(
  app: FastifyInstance,
  options: { company?: string; modules?: ModuleKey[] } = {},
) {
  const api = new InjectClient(app);
  counter += 1;
  const email = `owner${counter}@test.local`;
  let me = await api.post('/api/v1/auth/signup', {
    companyName: options.company ?? `Company ${counter}`,
    name: `Owner ${counter}`,
    email,
    password: PASSWORD,
  });
  if (options.modules) me = await api.post('/api/v1/setup', { industry: 'custom', modules: options.modules });
  return { api, me, email };
}

export async function login(app: FastifyInstance, email: string, password = PASSWORD) {
  const api = new InjectClient(app);
  await api.post('/api/v1/auth/login', { email, password });
  return api;
}
