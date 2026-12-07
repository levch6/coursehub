import { defineConfig } from 'vitest/config';

/** Integration tests against a real PostgreSQL (database coursehub_test). */
export default defineConfig({
  test: {
    globals: true,
    root: './',
    include: ['src/**/*.int-spec.ts'],
    // the test files share one database
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 60_000,
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      exclude: [
        'src/**/*.spec.ts',
        'src/**/*.int-spec.ts',
        'src/test/**',
        'src/database/migrations/**',
      ],
      reporter: ['text-summary', 'json-summary'],
      reportsDirectory: 'coverage/integration',
      // floors a point under the coverage of 2026-12-07: raise them as it grows, never lower them
      thresholds: { statements: 75, branches: 64, functions: 68, lines: 76 },
    },
  },
});
