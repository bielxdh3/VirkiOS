import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const appRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outputDirectory = path.join(appRoot, 'artifacts', 'subapp-chrome');
const baseUrl = (process.env.SUBAPP_SCREENSHOT_BASE_URL || 'http://127.0.0.1:8473').replace(/\/$/, '');
const tools = [
  { name: 'pdf-multi-tool', path: '/pdf/pdf-multi-tool', title: 'Organizador de PDF', pageTitle: 'Organizador de PDF - Virki OS' },
  { name: 'pdf-merge', path: '/pdf/merge-pdf', title: 'Juntar PDF', expectedPath: '/pdf-concat' },
  { name: 'whisper', path: '/whisper/', title: 'Transcrição de áudio' },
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
      if (tool.name === 'whisper') {
        assert.equal(await page.evaluate(() => document.characterSet), 'UTF-8', 'Whisper should be served as UTF-8 in Chromium');
      }

      if (tool.expectedPath) {
        assert.equal(new URL(page.url()).pathname, tool.expectedPath, `${tool.path} should redirect to the native tool`);
        const backButton = page.locator('[data-test="back"]');
        await backButton.waitFor({ state: 'visible', timeout: 60_000 });
        assert.match(await backButton.innerText(), /Voltar/i, `${tool.name} should show the Virki back action`);
        await page.getByRole('heading', { name: tool.title, exact: true }).waitFor({ state: 'visible', timeout: 60_000 });
        assert.equal(await page.locator('#vk-subapp-header').count(), 0, `${tool.name} should render native Virki chrome`);
        assert.equal(
          await page.locator('a[href^="https://www.bentopdf.com"]').count(),
          0,
          `${tool.name} should not show BentoPDF site navigation`,
        );
      } else {
        const header = page.locator('#vk-subapp-header');
        await header.waitFor({ state: 'visible', timeout: 60_000 });
        if (tool.title) {
          await page.waitForFunction(
            (expected) => document.getElementById('vk-subapp-current-tool')?.textContent?.trim() === expected,
            tool.title,
            { timeout: 60_000 },
          );
        }
        if (tool.pageTitle) {
          await page.waitForFunction((expected) => document.title === expected, tool.pageTitle, { timeout: 60_000 });
          assert.equal(await page.title(), tool.pageTitle, `${tool.name} document title should be localized`);
        }
        if (tool.name === 'whisper' && size.name === 'mobile-375x812') {
          const title = page.locator('#vk-subapp-current-tool');
          assert.equal(
            await title.evaluate((element) => element.scrollWidth <= element.clientWidth),
            true,
            'Whisper tool name should remain fully visible on mobile',
          );
        }
        if (tool.path === '/pdf/pdf-multi-tool') {
          assert.equal(await page.locator('#vk-subapp-footer').count(), 1, 'PDF Multi Tool should use the compact Virki footer');
          assert.equal(await page.locator('footer nav').count(), 0, 'PDF Multi Tool should not show upstream footer navigation');
        }
        const headerText = (await header.innerText()).replace(/\s+/g, ' ');
        assert.match(headerText, /Voltar/i, `${tool.name} should show the Virki back link`);
        assert.doesNotMatch(headerText, /BentoPDF|Home|About|Contact|Products|Docs|Blog/i, `${tool.name} header should have no upstream chrome`);
        if (tool.title) assert.match(headerText, new RegExp(tool.title), `${tool.name} should show its Portuguese tool name`);
      }
      await page.evaluate(() => document.fonts.ready.then(() => true));
      await page.waitForTimeout(1_500);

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
