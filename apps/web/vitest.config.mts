import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  test: {
    include: ['src/**/*.spec.ts'],
    environment: 'node',
    coverage: {
      provider: 'v8',
      // the logic unit tests are for; components are checked in a browser instead, and the
      // dictionaries and legal texts are data (their tests compare the two languages)
      include: ['src/lib/**/*.ts', 'src/i18n/**/*.ts', 'src/proxy.ts'],
      exclude: ['src/**/*.spec.ts', 'src/i18n/messages/**'],
      reporter: ['text-summary', 'json-summary'],
      reportsDirectory: 'coverage/unit',
      // floors a point under the coverage of 2026-12-07: raise them as it grows, never lower them
      thresholds: { statements: 55, branches: 56, functions: 44, lines: 55 },
    },
  },
});
