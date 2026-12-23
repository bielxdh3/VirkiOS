import { defineConfig } from '@playwright/test';
import { resolve } from 'node:path';
import { smokeBrowserLaunchArgs } from './smoke/tools-smoke-scheduling';

const baseURL = process.env.BASE_URL || 'http://127.0.0.1:8473/';
const smokeTarget = process.env.SMOKE_TARGET ?? 'compose';

export default defineConfig({
  testDir: './smoke',
  testMatch: '**/*.pw.ts',
  timeout: process.env.SMOKE_TARGET === 'production' ? 90 * 60 * 1000 : 15 * 60 * 1000,
  expect: { timeout: 10_000 },
  forbidOnly: true,
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: 'list',
  outputDir: resolve(process.env.TOOL_SMOKE_OUTPUT_DIR || 'test-results/tools-smoke', 'playwright'),
  projects: [{ name: 'chromium', use: { browserName: 'chromium' } }],
  use: {
    // The default headless shell ignores --unsafely-treat-insecure-origin-as-secure; full Chromium honors it.
    channel: 'chromium',
    baseURL,
    locale: 'en-US',
    serviceWorkers: 'block',
    launchOptions: { args: smokeBrowserLaunchArgs(baseURL, smokeTarget) },
  },
});
