import { defineConfig, devices } from '@playwright/test';

const clientPort = Number(process.env.E2E_CLIENT_PORT ?? 8091);
const adminPort = Number(process.env.E2E_ADMIN_PORT ?? 8092);
const clientUrl = `http://127.0.0.1:${clientPort}`;
const adminUrl = `http://127.0.0.1:${adminPort}`;

export default defineConfig({
  expect: {
    timeout: 12_000,
  },
  fullyParallel: false,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }]] : 'list',
  retries: process.env.CI ? 1 : 0,
  testDir: './e2e',
  timeout: 90_000,
  use: {
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
    video: 'retain-on-failure',
  },
  webServer: [
    {
      command: `node scripts/serve-static.js .e2e-dist/client ${clientPort}`,
      reuseExistingServer: !process.env.CI,
      timeout: 30_000,
      url: clientUrl,
    },
    {
      command: `node scripts/serve-static.js apps/admin-app/dist ${adminPort}`,
      reuseExistingServer: !process.env.CI,
      timeout: 30_000,
      url: adminUrl,
    },
  ],
  workers: 1,
  projects: [
    {
      name: 'client',
      testMatch: /client\.spec\.ts/,
      use: {
        ...devices['Desktop Chrome'],
        baseURL: clientUrl,
      },
    },
    {
      name: 'admin',
      testMatch: /admin\.spec\.ts/,
      use: {
        ...devices['Desktop Chrome'],
        baseURL: adminUrl,
      },
    },
    {
      name: 'visual-smoke',
      testMatch: /visual-smoke\.spec\.ts/,
      use: {
        ...devices['Desktop Chrome'],
        baseURL: clientUrl,
      },
    },
  ],
});
