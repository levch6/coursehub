import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    root: './',
    include: ['src/**/*.spec.ts', 'scripts/**/*.spec.ts'],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      exclude: ['src/**/*.spec.ts'],
      reporter: ['text-summary', 'json-summary'],
      reportsDirectory: 'coverage/unit',
      // floors a point under the coverage of 2026-12-07: raise them as it grows, never lower them
      thresholds: { statements: 90, branches: 81, functions: 89, lines: 91 },
    },
  },
});
