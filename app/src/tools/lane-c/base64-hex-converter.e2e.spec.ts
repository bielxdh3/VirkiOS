import { readFileSync } from 'node:fs';
import { type Page, expect, test } from '@playwright/test';
import { parse } from 'yaml';

const tool = parse(readFileSync('locales/en.yml', 'utf8')).tools['base64-hex-converter'].texts;

const field = (page: Page, key: string) => page.getByRole('textbox', { name: tool[key], exact: true });

async function setNumericOption(page: Page, index: number, value: string) {
  const input = page.locator('.tool-content .n-input-number input').nth(index);
  await input.fill(value);
  await input.press('Enter');
}

test('base64-hex-converter: encodes whitespace-separated hex bytes to exact Base64', async ({ page }) => {
  await page.goto('/base64-hex-converter');

  await field(page, 'label-hex-array-to-encode').fill('48 65 6c 6c 6f');
  await expect(field(page, 'label-base64-of-hex-array')).toHaveValue('SGVsbG8=');
});

test('base64-hex-converter: applies uppercase, grouping, and exact row breaks', async ({ page }) => {
  await page.goto('/base64-hex-converter');

  const input = field(page, 'label-base64-hex-array-to-decode');
  const output = field(page, 'label-decoded-hex-array');
  await input.fill('SGVsbG8=');
  await expect(output).toHaveValue('48656c6c6f');

  const uppercase = page.locator('.tool-content .n-form-item').filter({ hasText: tool['label-uppercase'] }).locator('.n-switch');
  await expect(uppercase).toHaveCount(1);
  await uppercase.click();
  await expect(output).toHaveValue('48656C6C6F');

  await setNumericOption(page, 0, '2');
  await expect(output).toHaveValue('4865 6C6C 6F');
  await setNumericOption(page, 1, '2');
  await expect(output).toHaveValue('4865 6C6C\n6F');
});

test('base64-hex-converter: reports invalid Base64 and replaces the previous decoded output', async ({ page }) => {
  await page.goto('/base64-hex-converter');

  const input = field(page, 'label-base64-hex-array-to-decode');
  const output = field(page, 'label-decoded-hex-array');
  await input.fill('SGVsbG8=');
  await expect(output).toHaveValue('48656c6c6f');

  await input.fill('not base64!');
  await input.blur();
  await expect(page.getByText(tool['message-invalid-base64-string'], { exact: true })).toBeVisible();
  await expect.poll(() => output.inputValue()).not.toBe('48656c6c6f');
});
