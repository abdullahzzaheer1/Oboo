// Copies SQL migrations next to the bundled server so `node dist/server.js` can migrate.
import { cpSync } from 'node:fs';

cpSync(new URL('../src/db/migrations', import.meta.url), new URL('../dist/migrations', import.meta.url), {
  recursive: true,
});
console.log('copied migrations to dist/migrations');
