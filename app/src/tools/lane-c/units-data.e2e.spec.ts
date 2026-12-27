import { readFileSync } from 'node:fs';
import { type Page, expect, test } from '@playwright/test';
import { parse } from 'yaml';

const en = parse(readFileSync('locales/en.yml', 'utf8'));
const texts = (tool: string) => en.tools[tool].texts;

async function number(page: Page, nth: number, value: string) {
  const field = page.locator('.n-input-number input').nth(nth);
  await field.fill(value);
  await field.press('Enter');
}

test('si-prefixes-converter: moves a value between prefixes in each format', async ({ page }) => {
  const output = () => page.locator('input[type="text"]').evaluateAll(inputs => inputs.map(input => (input as HTMLInputElement).value));
  await page.goto('/si-prefixes-converter?from=k&to=0&mode=fixed&dec=2&sep=true');
  await number(page, 0, '5');
  await expect.poll(output).toContain('5 000.00');
  await page.goto('/si-prefixes-converter?from=0&to=M&mode=auto&dec=6&sep=true');
  await number(page, 0, '2500000');
  await expect.poll(output).toContain('2.500000');
  await page.goto('/si-prefixes-converter?from=M&to=m&mode=exp&dec=3&sep=true');
  await number(page, 0, '1.5');
  await expect.poll(output).toContain('1.500e+9');
});

test('data-storage-unit-converter: converts decimal units and rejects text', async ({ page }) => {
  const tool = texts('data-storage-unit-converter');
  await page.goto('/data-storage-unit-converter');
  const input = page.getByPlaceholder(tool['placeholder-put-your-number-here-ex-1024']);
  const output = page.getByPlaceholder(tool['placeholder-output-value-will-be-here']);
  await input.fill('1024');
  await expect(output).toHaveValue('1.024');
  await input.fill('lots');
  await expect(page.getByText('Invalid number', { exact: true })).toBeVisible();
  await expect(output).toHaveValue('');
});

test('data-transfer-rate-converter: times, rates and amounts, rejecting text', async ({ page }) => {
  const tool = texts('data-transfer-rate-converter');
  await page.goto('/data-transfer-rate-converter');
  const size = page.getByPlaceholder(tool['placeholder-data-size']);
  const rate = page.getByPlaceholder(tool['placeholder-bit-rate']);
  const time = page.getByPlaceholder(tool['placeholder-transfer-time-will-be-here']);
  // 1 MB at 1 Mb/s.
  await size.first().fill('1');
  await expect(time).toHaveValue('8 seconds');
  // 1 GB in 8 seconds, then 8 Mb/s during 10 seconds.
  await size.nth(1).fill('1');
  const seconds = page.getByPlaceholder(tool['placeholder-seconds']);
  await seconds.first().fill('8');
  await seconds.first().press('Enter');
  await expect(page.getByPlaceholder(tool['placeholder-bit-rate-will-be-here'])).toHaveValue('1000.000Mb');
  await rate.nth(1).fill('8');
  await seconds.nth(1).fill('10');
  await seconds.nth(1).press('Enter');
  await expect(page.getByPlaceholder(tool['placeholder-amount-transferable-will-be-here'])).toHaveValue('10.000MB');
  await size.first().fill('lots');
  await expect(page.getByText('Invalid number', { exact: true })).toBeVisible();
  await expect(time).toHaveValue('');
});
