import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const appRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outputDirectory = path.join(appRoot, 'artifacts', 'subapp-chrome');
const baseUrl = (process.env.SUBAPP_SCREENSHOT_BASE_URL || 'http://127.0.0.1:8473').replace(/\/$/, '');
const tools = [
  { name: 'pdf-multi-tool', path: '/pdf/pdf-multi-tool' },
  { name: 'cyberchef', path: '/cyberchef/' },
  { name: 'omnitools-image-editor', path: '/omni/image-generic/editor' },
];
const viewports = [
  { name: 'desktop-1280x800', viewport: { width: 1280, height: 800 } },
  { name: 'mobile-375x812', viewport: { width: 375, height: 812 } },
];

await mkdir(outputDirectory, { recursive: true });
const browser = await chromium.launch({ headless: true });

try {
  for (const tool of tools) {
    for (const size of viewports) {
      const context = await browser.newContext({ viewport: size.viewport, deviceScaleFactor: 1, locale: 'pt-BR' });
      await context.addInitScript(() => {
        try {
          window.localStorage.setItem('locale', 'pt');
        } catch {
          // The page uses its browser language if storage is unavailable.
        }
      });
      const page = await context.newPage();
      const response = await page.goto(`${baseUrl}${tool.path}`, {
        waitUntil: 'domcontentloaded',
        timeout: tool.name === 'cyberchef' ? 120_000 : 60_000,
      });
      assert.equal(response?.status(), 200, `${tool.path} should return HTTP 200`);

      const header = page.locator('#vk-subapp-header');
      await header.waitFor({ state: 'visible', timeout: 60_000 });
      await page.evaluate(() => document.fonts.ready.then(() => true));
      await page.waitForTimeout(1_500);

      const headerText = (await header.innerText()).replace(/\s+/g, ' ');
      assert.match(headerText, /Voltar/i, `${tool.name} should show the Virki back link`);
      assert.doesNotMatch(headerText, /BentoPDF|Home|About|Contact|Products|Docs|Blog/i, `${tool.name} header should have no upstream chrome`);

      const screenshotPath = path.join(outputDirectory, `${tool.name}-${size.name}.png`);
      await page.screenshot({ path: screenshotPath, animations: 'disabled' });
      console.log(`Captured ${screenshotPath}`);
      await context.close();
    }
  }
}
finally {
  await browser.close();
}
