import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { parse } from 'yaml';

const en = parse(readFileSync('locales/en.yml', 'utf8'));
const tool = en.tools['benchmark-builder'].texts;

test('benchmark-builder: ranks measured suites and copies the exact Markdown and bullet outputs', async ({ page }) => {
  await page.goto('/benchmark-builder');
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);

  const suiteNames = page.getByRole('textbox', { name: tool['label-suite-name'], exact: true });
  const samples = page.locator('.n-input-number input');
  await expect(suiteNames).toHaveCount(2);
  await expect(samples).toHaveCount(4);
  await suiteNames.nth(0).fill('Fast suite');
  await page.getByRole('textbox', { name: tool['label-unit'], exact: true }).fill('ms');
  await page.getByRole('button', { name: tool['tag-add-a-measure'], exact: true }).first().click();
  await expect(samples).toHaveCount(5);
  await samples.nth(2).fill('20');

  await expect(page.locator('body')).toContainText('10ms');
  await expect(page.locator('body')).toContainText('11.667ms (+1.667ms ; x1.167)');
  await expect(page.locator('body')).toContainText('38.889ms');

  await page.getByRole('button', { name: tool['tag-copy-as-markdown-table'], exact: true }).click();
  await expect
    .poll(() => page.evaluate(() => navigator.clipboard.readText()))
    .toContain('| 1 | Suite 2 | 10ms |');

  await page.getByRole('button', { name: tool['tag-copy-as-bullet-list'], exact: true }).click();
  await expect
    .poll(() => page.evaluate(() => navigator.clipboard.readText()))
    .toContain('    - Mean: 11.667ms (+1.667ms ; x1.167)');

  await page.getByRole('button', { name: tool['tag-add-suite'], exact: true }).first().click();
  await expect(suiteNames).toHaveCount(3);
  await page.getByRole('button', { name: tool['tag-delete-suite'], exact: true }).nth(2).click();
  await expect(suiteNames).toHaveCount(2);

  await page.getByRole('button', { name: tool['tag-reset-suites'], exact: true }).click();
  await expect(suiteNames.nth(0)).toHaveValue('Suite 1');
  await expect(suiteNames.nth(1)).toHaveValue('Suite 2');
  await expect(samples).toHaveCount(0);
});
