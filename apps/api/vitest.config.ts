import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['test/**/*.test.ts'],
    // Each test file boots its own in-memory PostgreSQL (PGlite) and runs all migrations.
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
});
