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

async function chooseUnit(page: Page, nth: number, label: string) {
  const select = page.locator('.c-select').nth(nth);
  await select.locator('.c-select-input').click();
  await select.locator('.c-select-dropdown-option:visible').getByText(label, { exact: true }).click();
}

test('si-prefixes-converter: moves a value between prefixes in each format', async ({ page }) => {
  const output = () => page.locator('input[type="text"]').evaluateAll(inputs => inputs.map(input => (input as HTMLInputElement).value));
  await page.goto('/si-prefixes-converter?from=k&to=0&mode=fixed&dec=2&sep=true');
  await number(page, 0, '5');
  await expect.poll(output).toContain('5 000.00');
  await page.goto('/si-prefixes-converter?from=0&to=M&mode=auto&dec=4&sep=true');
  await number(page, 0, '2500000');
  await expect.poll(output).toContain('2.5000');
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
  await chooseUnit(page, 0, tool['label-bytes-b']);
  await chooseUnit(page, 1, tool['label-kilobytes-kb']);
  await input.fill('1500');
  const precision = page.getByPlaceholder(tool['placeholder-precision']);
  await precision.fill('2');
  await precision.press('Enter');
  await page.getByText(tool['tag-show-unit'], { exact: true }).click();
  await expect(output).toHaveValue('1.50KB');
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
  // 125 KB at 1 Mb/s is one second; alternate units produce the same result.
  await chooseUnit(page, 0, tool['label-kilobytes-kb']);
  await size.first().fill('125');
  await expect(time).toHaveValue('1 second');
  await chooseUnit(page, 1, tool['label-kilobits-kbit']);
  await rate.first().fill('1000');
  await expect(time).toHaveValue('1 second');
  // 1000 MB in 8 seconds is 1 Gb/s.
  await chooseUnit(page, 2, tool['label-megabytes-mb']);
  await size.nth(1).fill('1000');
  const seconds = page.getByPlaceholder(tool['placeholder-seconds']);
  await seconds.first().fill('8');
  await seconds.first().press('Enter');
  await chooseUnit(page, 3, tool['label-gigabits-gbit']);
  await expect(page.getByPlaceholder(tool['placeholder-bit-rate-will-be-here'])).toHaveValue('1.000Gb');
  // 8000 Kb/s during 10 seconds yields 10000 KB.
  await chooseUnit(page, 4, tool['label-kilobits-kbit']);
  await rate.nth(1).fill('8000');
  await seconds.nth(1).fill('10');
  await seconds.nth(1).press('Enter');
  await chooseUnit(page, 5, tool['label-kilobytes-kb']);
  await expect(page.getByPlaceholder(tool['placeholder-amount-transferable-will-be-here'])).toHaveValue('10000.000KB');
  await size.first().fill('lots');
  await expect(page.getByText('Invalid number', { exact: true })).toBeVisible();
  await expect(time).toHaveValue('');
});
