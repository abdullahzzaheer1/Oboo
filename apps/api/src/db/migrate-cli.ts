/** `npm run db:migrate` - apply pending migrations (run as a release step in production). */
import { loadConfig } from '../config';
import { connectDatabase, migrationsFolder } from './client';

const config = loadConfig();
const database = await connectDatabase(config.databaseUrl);
console.log(`Applying migrations from ${migrationsFolder} (${database.driver})`);
await database.migrate();
await database.close();
console.log('Migrations applied.');
