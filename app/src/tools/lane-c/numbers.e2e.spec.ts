import { readFileSync } from 'node:fs';
import { type Page, expect, test } from '@playwright/test';
import { parse } from 'yaml';

const en = parse(readFileSync('locales/en.yml', 'utf8'));
const texts = (tool: string) => en.tools[tool].texts;

async function choose(page: Page, nth: number, option: string) {
  await page.locator('.c-select-input').nth(nth).click();
  await page.locator('.c-select-dropdown-option:visible').getByText(option, { exact: true }).click();
}

test('floating-point-number-converter: both directions, both widths, and refuses text that is not a number', async ({ page }) => {
  const tool = texts('floating-point-number-converter');
  const field = (key: string) => page.getByPlaceholder(tool[key], { exact: true });
  await page.goto('/floating-point-converter');
  const decimal = field('placeholder-put-your-decimal-number-here-ex-42-42');
  await expect(field('placeholder-binary-number')).toHaveValue('01000010001010011010111000010100');
  await expect(field('placeholder-hexadecimal-representation')).toHaveValue(/^4229ae14$/i);
  await expect(field('placeholder-actually-stored-value')).toHaveValue('42.4199981689453125');
  await expect(field('placeholder-error-due-to-conversion')).toHaveValue('0.00000183105468920530256582424045');

  await choose(page, 0, tool['label-64-bit-double-precision']);
  await expect(field('placeholder-binary-number')).toHaveValue('0100000001000101001101011100001010001111010111000010100011110110');
  await expect(field('placeholder-hexadecimal-representation')).toHaveValue(/^404535c28f5c28f6$/i);
  await expect(field('placeholder-error-due-to-conversion')).toHaveValue('0.0');

  await decimal.fill('-inf');
  await expect(field('placeholder-actually-stored-value')).toHaveValue('-Infinity');
  await decimal.fill('+inf');
  await expect(field('placeholder-actually-stored-value')).toHaveValue('Infinity');

  for (const bad of ['abc', '12abc', '1,5', '0x10']) {
    await decimal.fill(bad);
    await expect(page.getByText('Enter a number, inf, -inf or nan')).toBeVisible();
    await expect(field('placeholder-binary-number')).toHaveValue('');
    await expect(field('placeholder-hexadecimal-representation')).toHaveValue('');
    await expect(field('placeholder-error-due-to-conversion')).toHaveValue('');
  }

  await decimal.fill('1.6e1');
  await expect(field('placeholder-actually-stored-value')).toHaveValue('16.0');
  await decimal.fill('nan');
  await expect(field('placeholder-actually-stored-value')).toHaveValue('NaN');

  const binary = field('placeholder-put-your-binary-number-here-ex-01000010001010011010111000010100');
  await binary.fill('00111111110000000000000000000000');
  await expect(field('placeholder-decimal-number')).toHaveValue('1.5');
  await binary.fill('0101');
  await expect(page.getByText('Invalid length. Supply a binary string with length 32 or 64.')).toBeVisible();
  await expect(field('placeholder-decimal-number')).toHaveValue('');
  await binary.fill('12');
  await expect(page.getByText('Not a binary number.')).toBeVisible();
});

test('raid-calculator: capacity, tolerance and efficiency of every level', async ({ page }) => {
  const tool = texts('raid-calculator');
  await page.goto('/raid-calculator');
  const disks = page.locator('.n-input-number input').first();
  const row = (label: string) => page.locator('tr', { hasText: label }).locator('td').nth(1);
  const set = async (input: typeof disks, value: string) => {
    await input.fill(value);
    await input.press('Enter');
  };
  const level = async (label: string, capacity: string, fault: string, efficiency: string) => {
    await choose(page, 1, tool[label]);
    await expect(row('Capacity')).toHaveText(capacity);
    await expect(row('Fault Tolerance')).toHaveText(fault);
    await expect(row('Space Efficiency')).toHaveText(efficiency);
  };

  await set(disks, '6');
  await level('label-raid-1-mirror', '100 GB', '5 drive failures', '16.7%');
  await level('label-raid-0-stripe', '600 GB', 'None', '100.0%');
  await level('label-raid-5-parity', '500 GB', '1 drive failure', '83.3%');
  await level('label-raid-6-double-parity', '400 GB', '2 drive failures', '66.7%');
  await level('label-raid-7-triple-parity', '300 GB', '3 drive failures', '50.0%');
  await level('label-raid-10-mirror-stripe', '300 GB', '1 drive failure per mirrored set', '50.0%');
  await level('label-raid-50-parity-stripe', '400 GB', '1 drive failure per RAID 5 set', '66.7%');
  await choose(page, 1, tool['label-raid-60-double-parity-stripe']);
  await expect(page.getByText('RAID 60 requires at least 8 disks')).toBeVisible();
  await set(disks, '10');
  await set(page.locator('.n-input-number input').nth(2), '5');
  await level('label-raid-60-double-parity-stripe', '600 GB', '2 drive failures per RAID 6 set', '60.0%');
  await level('label-raid-70-triple-parity-stripe', '400 GB', '3 drive failures per RAID 7 set', '40.0%');
  await choose(page, 0, tool['label-tb']);
  await expect(row('Capacity')).toHaveText('400 TB');

  // Mirrors and stripes need two disks, and the message has to say so.
  await choose(page, 1, tool['label-raid-0-stripe']);
  await disks.fill('');
  await disks.press('Enter');
  await expect(page.getByText('RAID 0 requires at least 2 disks')).toBeVisible();
  await choose(page, 1, tool['label-raid-1-mirror']);
  await expect(page.getByText('RAID 1 requires at least 2 disks')).toBeVisible();
});
