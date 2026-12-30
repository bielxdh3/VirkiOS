import { readFileSync } from 'node:fs';
import { type Page, expect, test } from '@playwright/test';
import { parse } from 'yaml';

const en = parse(readFileSync('locales/en.yml', 'utf8'));
const tool = en.tools['color-contrast-checker'].texts;

async function setColor(page: Page, index: number, color: string) {
  await page.locator('.tool-content .n-color-picker').nth(index).click();
  const input = page.locator('.n-color-picker-panel:visible input').last();
  await expect(input).toBeVisible();
  await input.fill(color);
  await input.press('Enter');
  await page.keyboard.press('Escape');
}

test('color-contrast-checker: shows exact WCAG and APCA results for text on a background', async ({ page }) => {
  await page.goto('/color-contrast-checker');
  await setColor(page, 0, '#0f0f0f');
  await setColor(page, 1, '#ffffff');

  await expect(
    page.getByRole('textbox', { name: tool['label-wcag-constrast'], exact: true }),
  ).toHaveValue('19.168645448127652');
  await expect(page.getByText('19.17 - Super', { exact: true })).toBeVisible();
  await expect(page.getByText('Pass', { exact: true })).toHaveCount(4);
  await expect(
    page.getByRole('textbox', { name: tool['label-apca-constrast'], exact: true }),
  ).toHaveValue('105.5');
});
