import { defineConfig, devices } from '@playwright/test';

const previewUrl = 'http://localhost:5050';

export default defineConfig({
  testDir: './src',
  testMatch: '**/virki/download/singlefile-offline.e2e.spec.ts',
  timeout: 5 * 60 * 1000,
  expect: { timeout: 30_000 },
  forbidOnly: true,
  fullyParallel: false,
  // Chrome and Edge each build several 100 MB standalone files here.
  // Serializing the projects keeps the page renderer responsive under that load.
  workers: 1,
  retries: 0,
  reporter: 'list',
  outputDir: 'test-results/singlefile-offline',
  use: {
    baseURL: previewUrl,
    trace: 'retain-on-failure',
    locale: 'en-GB',
    timezoneId: 'UTC',
  },
  projects: [
    { name: 'chrome', use: { ...devices['Desktop Chrome'], channel: 'chrome' } },
    { name: 'edge', use: { ...devices['Desktop Chrome'], channel: 'msedge' } },
  ],
  webServer: {
    command: 'pnpm preview',
    url: previewUrl,
    reuseExistingServer: !process.env.CI,
    gracefulShutdown: { signal: 'SIGTERM', timeout: 5_000 },
  },
});
