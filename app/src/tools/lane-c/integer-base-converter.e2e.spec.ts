import { readFileSync } from 'node:fs';
import { type Locator, type Page, expect, test } from '@playwright/test';
import { parse } from 'yaml';

const tool = parse(readFileSync('locales/en.yml', 'utf8')).tools['integer-base-converter'];
const texts = tool.texts;
const bitFields = tool['bit-fields'];

const field = (page: Page, label: string) => page.getByRole('textbox', { name: label, exact: true });
const numericControl = (page: Page, label: string) =>
  page.locator('.n-form-item').filter({ hasText: label }).locator('.n-input-number input').first();
const customOutput = (page: Page) => page.locator('.n-input-group input[readonly]');

async function setNumber(control: Locator, value: string) {
  await control.fill(value);
  await control.press('Enter');
}

async function expectOutputs(
  page: Page,
  expected: { binary: string; octal: string; decimal: string; hexadecimal: string; base64: string; custom: string },
) {
  await expect(field(page, texts['label-binary-2'])).toHaveValue(expected.binary);
  await expect(field(page, texts['label-octal-8'])).toHaveValue(expected.octal);
  await expect(field(page, texts['label-decimal-10'])).toHaveValue(expected.decimal);
  await expect(field(page, texts['label-hexadecimal-16'])).toHaveValue(expected.hexadecimal);
  await expect(field(page, texts['label-base64-64'])).toHaveValue(expected.base64);
  await expect(customOutput(page)).toHaveValue(expected.custom);
}

test('integer-base-converter: checks every output base, prefixes, large integers, and invalid digits', async ({ page }) => {
  await page.goto('/base-converter');

  const input = field(page, texts['label-input-number']);
  const inputBase = () => numericControl(page, texts['label-input-base']);
  const outputBase = page.locator('.n-input-group input:not([readonly])');

  await input.fill('255');
  await expectOutputs(page, {
    binary: '11111111',
    octal: '377',
    decimal: '255',
    hexadecimal: 'ff',
    base64: '3/',
    custom: '63',
  });

  await setNumber(inputBase(), '16');
  await input.fill('FF');
  await expectOutputs(page, {
    binary: '11111111',
    octal: '377',
    decimal: '255',
    hexadecimal: 'ff',
    base64: '3/',
    custom: '63',
  });

  await setNumber(outputBase, '3');
  await expect(customOutput(page)).toHaveValue('100110');

  for (const prefixed of ['0xFF', '0XFF', '&HFFUL', '0b11111111', '&B11111111', '0o377', '&O377']) {
    await input.fill(prefixed);
    await expect(page.locator('.n-form-item').filter({ hasText: texts['label-input-base'] })).toHaveCount(0);
    await expect(field(page, texts['label-decimal-10'])).toHaveValue('255');
    await expect(field(page, texts['label-hexadecimal-16'])).toHaveValue('ff');
  }

  await input.fill('255');
  await setNumber(inputBase(), '64');
  await input.fill('zz');
  await expectOutputs(page, {
    binary: '100011100011',
    octal: '4343',
    decimal: '2275',
    hexadecimal: '8e3',
    base64: 'zz',
    custom: '10010021',
  });

  await setNumber(inputBase(), '10');
  await input.fill('42540766411283223938465490632011909384');
  await expect(field(page, texts['label-decimal-10'])).toHaveValue('42540766411283223938465490632011909384');
  await expect(field(page, texts['label-hexadecimal-16'])).toHaveValue('20010db8000085a300000000ac1f8908');

  await input.fill('102');
  await setNumber(inputBase(), '2');
  await expect(page.getByText('Invalid digit "2" for base 2.', { exact: true })).toBeVisible();
  await expectOutputs(page, { binary: '', octal: '', decimal: '', hexadecimal: '', base64: '', custom: '' });
});

test('integer-base-converter: applies each spacing size to exact output text', async ({ page }) => {
  await page.goto('/base-converter');

  await field(page, texts['label-input-number']).fill('65535');
  const spacing = page.locator('.n-form-item').filter({ hasText: texts['label-space-separation'] }).getByRole('switch');
  await spacing.click();

  await expectOutputs(page, {
    binary: '11111111 11111111',
    octal: '177 777',
    decimal: '65 535',
    hexadecimal: 'ffff',
    base64: 'f//',
    custom: 'B6f',
  });

  const sizes = [
    ['label-binary-size', '2'],
    ['label-octal-size', '2'],
    ['label-decimal-size', '2'],
    ['label-hexadecimal-size', '2'],
    ['label-base64-size', '2'],
    ['label-custom-size', '2'],
  ] as const;
  for (const [key, size] of sizes) {
    await setNumber(numericControl(page, texts[key]), size);
  }

  await expectOutputs(page, {
    binary: '11 11 11 11 11 11 11 11',
    octal: '17 77 77',
    decimal: '6 55 35',
    hexadecimal: 'ff ff',
    base64: 'f //',
    custom: 'B 6f',
  });

  await spacing.click();
  await expectOutputs(page, {
    binary: '1111111111111111',
    octal: '177777',
    decimal: '65535',
    hexadecimal: 'ffff',
    base64: 'f//',
    custom: 'B6f',
  });
});

test('integer-base-converter: checks bit fields, every field base, removal, and clear', async ({ page }) => {
  await page.goto('/base-converter');
  await field(page, texts['label-input-number']).fill('255');

  const positions = field(page, bitFields['label-positions']);
  await positions.fill('0, 1-3, 2-4, 1-3, nope, -1, 4096');
  await expect(page.getByTestId('bit-positions-ignored')).toHaveText(
    'Ignored: "1-3" (duplicate), "nope" (not a position), "-1" (negative), "4096" (above 4095)',
  );

  const results = page.getByTestId('bit-fields-results');
  await expect(results.locator('tbody tr')).toHaveCount(3);

  for (const key of ['hex', 'oct', 'b64', 'custom', 'dec']) {
    const option = page.getByTestId(`bit-fields-base-${key}`);
    await option.click();
    await expect(option).toHaveAttribute('aria-pressed', 'true');
  }

  await setNumber(page.getByRole('spinbutton', { name: bitFields['custom-base'], exact: true }), '6');
  const range = results.locator('tbody tr').nth(1).locator('td');
  await expect(range.nth(1)).toHaveText('111');
  await expect(range.nth(2)).toHaveText('0x7');
  await expect(range.nth(3)).toHaveText('0o7');
  await expect(range.nth(4)).toHaveText('7');
  await expect(range.nth(5)).toHaveText('11');
  await expect(range.nth(6)).toHaveText('7');

  await page.getByRole('button', { name: bitFields['remove'].replace('{0}', 'bit 0'), exact: true }).click();
  await expect(results.locator('tbody tr')).toHaveCount(2);
  await page.getByRole('button', { name: bitFields['clear-all'], exact: true }).click();
  await expect(results.locator('tbody tr')).toHaveCount(0);
  await expect(positions).toHaveValue('');

  const bitFive = page.locator('.bit[data-bit="5"]');
  await bitFive.click();
  await expect(bitFive).toHaveAttribute('aria-pressed', 'true');
  await bitFive.click();
  await expect(bitFive).toHaveAttribute('aria-pressed', 'false');
  await expect(results.locator('tbody tr')).toHaveCount(0);

  const bitTwo = page.locator('.bit[data-bit="2"]');
  await bitTwo.focus();
  await bitTwo.press('Enter');
  await expect(bitTwo).toHaveAttribute('aria-pressed', 'true');
  await bitFive.focus();
  await bitFive.press('Shift+Enter');
  await expect(positions).toHaveValue('2-5');
  await expect(results.locator('tbody tr')).toHaveCount(1);
  await expect(results.locator('tbody tr').nth(0).locator('td').nth(1)).toHaveText('1111');
  await page.getByRole('button', { name: bitFields['clear-all'], exact: true }).click();
  await expect(results.locator('tbody tr')).toHaveCount(0);
});
