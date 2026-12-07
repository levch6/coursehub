import { defineConfig, devices } from '@playwright/test';

/**
 * Browser tests of the built site: `next start` in front of the built API, as in
 * production (a streamed page's 404 status only holds in a production build).
 * Locally they reuse whatever already listens on the ports (`pnpm dev` works too,
 * minus the statuses); CI starts both on a freshly seeded database.
 */
const CI = Boolean(process.env.CI);

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: CI,
  retries: CI ? 1 : 0,
  reporter: CI ? [['github'], ['list']] : 'list',
  // the first render of a page right after a build can take a few seconds
  expect: { timeout: 10_000 },
  use: {
    baseURL: 'http://localhost:3000',
    locale: 'en-US',
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      command: 'node dist/main.js',
      cwd: '../api',
      url: 'http://localhost:4000/health',
      reuseExistingServer: !CI,
      stdout: 'ignore',
    },
    {
      command: 'node_modules/.bin/next start --port 3000',
      url: 'http://localhost:3000/icon.svg',
      reuseExistingServer: !CI,
      stdout: 'ignore',
    },
  ],
});
