import { readFileSync } from 'node:fs';
import { type Page, expect, test } from '@playwright/test';
import { parse } from 'yaml';

const en = parse(readFileSync('locales/en.yml', 'utf8'));
const texts = (tool: string) => en.tools[tool].texts;

async function listed(page: Page) {
  const keys = await page.locator('.c-key-value-list__key').allInnerTexts();
  const shown = await page.locator('.c-key-value-list__value').allInnerTexts();
  return Object.fromEntries(keys.map((key, index) => [key.trim(), shown[index].trim()]));
}

test('vat-validator: names the country of a valid number and rejects a bad one', async ({ page }) => {
  const tool = texts('vat-validator');
  await page.goto('/vat-validator');
  const input = page.getByTestId('vat-input');
  await input.fill('BE0411905847');
  await expect.poll(() => listed(page)).toEqual({
    [tool['label-is-vat-number-valid']]: 'Yes',
    [tool['label-is-vat-number-valid-format']]: 'Yes',
    [tool['label-cleaned-vat-number']]: 'BE0411905847',
    [tool['label-country-name']]: 'Belgium',
    [tool['label-country-iso2']]: 'BE',
    [tool['label-country-iso3']]: 'BEL',
    [tool['label-country-iso-num']]: '056',
  });
  await input.fill('BE0411905848');
  await expect(page.getByText(tool['tag-invalid-vat-number'])).toBeVisible();
});

test('string-obfuscator: keeps the chosen ends and spaces', async ({ page }) => {
  const tool = texts('string-obfuscator');
  await page.goto('/string-obfuscator');
  await page.getByPlaceholder(tool['placeholder-enter-string-to-obfuscate']).fill('secret message');
  const counts = page.locator('.n-input-number input');
  for (const index of [0, 1]) {
    await counts.nth(index).fill('2');
    await counts.nth(index).press('Enter');
  }
  const result = page.locator('.c-card').filter({ hasText: '*' }).last();
  await expect(result).toHaveText('se**** *****ge');
  await page.getByRole('switch').last().click();
  await expect(result).toHaveText('se**********ge');
});
