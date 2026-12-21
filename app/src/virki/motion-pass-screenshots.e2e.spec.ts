import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { expect, test } from '@playwright/test';

const beforeUrl = process.env.MOTION_BEFORE_URL?.replace(/\/$/, '');
const afterUrl = process.env.MOTION_AFTER_URL?.replace(/\/$/, '');
const outputDirectory = path.resolve(process.env.MOTION_EVIDENCE_DIR ?? 'output/playwright/motion-pass');

const tools = [
  { name: 'ansi-tester', path: '/ansi-escape-tester', title: 'Testador de fuga ANSI' },
  { name: 'converter', path: '/base64-string-converter', title: 'Codificador/decodificador de string Base64' },
  { name: 'generator', path: '/uuid-generator', title: 'Gerador de UUIDs' },
  { name: 'calculator', path: '/percentage-calculator', title: 'Calculadora de porcentagem' },
  { name: 'text-tool', path: '/case-converter', title: 'Conversor de caixa' },
  { name: 'crypto-tool', path: '/jwt-parser', title: 'Analisador JWT' },
];

const viewports = [
  { name: 'desktop-1280', width: 1280, height: 800 },
  { name: 'mobile-375', width: 375, height: 812 },
];

for (const tool of tools) {
  for (const viewport of viewports) {
    test(`captures ${tool.name} before and after at ${viewport.width}px`, async ({ browser }) => {
      test.skip(process.env.MOTION_EVIDENCE_CAPTURE !== 'true', 'Only runs in the dedicated CI evidence step.');
      test.setTimeout(120_000);

      if (!beforeUrl || !afterUrl) {
        throw new Error('CI must provide both MOTION_BEFORE_URL and MOTION_AFTER_URL.');
      }
      await mkdir(outputDirectory, { recursive: true });

      const context = await browser.newContext({
        viewport: { width: viewport.width, height: viewport.height },
        deviceScaleFactor: 1,
        locale: 'pt-BR',
        colorScheme: 'dark',
      });
      try {
        await context.addInitScript(() => localStorage.setItem('locale', 'pt'));
        const page = await context.newPage();
        for (const [version, baseUrl] of [['before', beforeUrl], ['after', afterUrl]] as const) {
          const response = await page.goto(`${baseUrl}${tool.path}`, { waitUntil: 'domcontentloaded', timeout: 60_000 });
          expect(response?.status(), `${version} ${tool.path} should return HTTP 200`).toBe(200);
          await expect(page.locator('.tool-header h1')).toHaveText(tool.title, { timeout: 60_000 });
          await page.waitForFunction(() => (document.querySelector('.tool-content')?.childElementCount ?? 0) > 0);
          await page.evaluate(() => document.fonts.ready.then(() => true));
          await page.screenshot({
            path: path.join(outputDirectory, `${version}-${tool.name}-${viewport.name}.png`),
            fullPage: true,
            animations: 'disabled',
          });
        }
      }
      finally {
        await context.close();
      }
    });
  }
}
