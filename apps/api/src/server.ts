import { buildApp } from './app';
import { loadConfig } from './config';
import { connectDatabase } from './db/client';

const config = loadConfig();
const database = await connectDatabase(config.databaseUrl, { poolMax: config.dbPoolMax });
if (config.autoMigrate) await database.migrate();

const app = await buildApp({ config, database });
if (config.isProd && database.driver === 'pglite') {
  app.log.warn(
    'Embedded PGlite is for development only. Set DATABASE_URL to a PostgreSQL server in production.',
  );
}

const shutdown = async (signal: string) => {
  app.log.info({ signal }, 'shutting down');
  await app.close();
  await database.close();
  process.exit(0);
};
process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));

await app.listen({ host: config.host, port: config.port });
