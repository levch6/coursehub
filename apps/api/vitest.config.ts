import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    root: './',
    include: ['src/**/*.spec.ts'],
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
      reportsDirectory: 'coverage/unit',
      // floors a point under the coverage of 2026-12-07: raise them as it grows, never lower them
      thresholds: { statements: 25, branches: 30, functions: 16, lines: 25 },
    },
  },
});
