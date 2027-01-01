import { readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { parse } from 'yaml';

const en = parse(readFileSync('locales/en.yml', 'utf8'));
const tool = en.tools['cli-banner-generator'].texts;

test(
  'cli-banner-generator: wraps the text into a 20-column banner and copies and downloads it exactly',
  async ({ page }) => {
    await page.goto('/cli-banner-generator');
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);

    await page.getByRole('textbox', { name: tool['label-border-char'], exact: true }).fill('*');
    const width = page.locator('.n-input-number input');
    await expect(width).toHaveCount(1);
    await width.fill('20');
    await width.press('Enter');
    await page
      .getByRole('textbox', { name: tool['label-banner-text'], exact: true })
      .fill('TOOL OUTPUT RENDERED EXACTLY');

    const expected = [
      '*'.repeat(20),
      `* ${' '.repeat(2)}TOOL OUTPUT${' '.repeat(3)} *`,
      '* RENDERED EXACTLY *',
      '*'.repeat(20),
    ].join('\n');
    const output = page.getByTestId('area-content');
    await expect.poll(() => output.textContent()).toBe(expected);

    const copyButton = page.getByRole('button', { name: en.textareaCopyable.copy, exact: true });
    await expect(copyButton).toHaveCount(1);
    await copyButton.click();
    await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(expected);

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: en.textareaCopyable.download, exact: true }).click(),
    ]);
    expect(download.suggestedFilename()).toBe('banner.txt');
    expect(await readFile(await download.path(), 'utf8')).toBe(expected);
  },
);

test('cli-banner-generator: respects the 200-column maximum width', async ({ page }) => {
  await page.goto('/cli-banner-generator');
  const width = page.locator('.n-input-number input');
  await width.fill('200');
  await width.press('Enter');
  await page.getByRole('textbox', { name: tool['label-banner-text'], exact: true }).fill('OK');

  const output = page.getByTestId('area-content');
  await expect.poll(() => output.textContent()).toBe(
    `${'#'.repeat(200)}\n# ${' '.repeat(97)}OK${' '.repeat(97)} #\n${'#'.repeat(200)}`,
  );
});
