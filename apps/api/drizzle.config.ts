import { defineConfig } from 'drizzle-kit';

// `npm run db:generate` diffs src/db/schema against previous migrations and writes a new SQL file.
// Hand-written SQL (RLS policies, triggers) lives in "custom" migrations: drizzle-kit generate --custom --name=<name>
export default defineConfig({
  dialect: 'postgresql',
  schema: './src/db/schema/index.ts',
  out: './src/db/migrations',
  strict: true,
  verbose: true,
});
