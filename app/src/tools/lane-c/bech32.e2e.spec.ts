import { readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { parse } from 'yaml';

const en = parse(readFileSync('locales/en.yml', 'utf8'));
const tool = en.tools.bech32.texts;

const vectors = [
  {
    variant: 'bech32',
    value: 'abcdef1qpzry9x8gf2tvdw0s3jn54khce6mua7lmqqqxw',
  },
  {
    variant: 'bech32m',
    value: 'abcdef1l7aum6echk45nj3s0wdvt2fg8x9yrzpqzd3ryx',
  },
] as const;

test('bech32: auto-detects and round-trips the official Bech32 and Bech32m vectors', async ({ page }) => {
  const editableInput = (label: string) =>
    page.getByRole('textbox', { name: label, exact: true }).and(page.locator('input:not([readonly])'));

  for (const vector of vectors) {
    await page.goto('/bech32');
    await page.getByRole('textbox', { name: tool['label-bech32-m-string'], exact: true }).fill(vector.value);
    await page.getByRole('button', { name: 'Decode', exact: true }).click();

    const outputs = page.locator('input[readonly]:visible');
    await expect(outputs).toHaveCount(3);
    await expect(outputs.nth(0)).toHaveValue('abcdef');
    await expect(outputs.nth(2)).toHaveValue(vector.variant);
    const hex = await outputs.nth(1).inputValue();
    expect(hex).toMatch(/^(?:[0-9a-f]{2})+$/);

    await page.locator('.n-tabs-tab').getByText(tool['tab-encode'], { exact: true }).click();
    await editableInput(tool['label-hrp']).fill('abcdef');
    await editableInput(tool['label-payload']).fill(hex);

    if (vector.variant === 'bech32m') {
      await page.locator('.c-select-input:visible').last().click();
      await page.locator('.c-select-dropdown-option:visible').getByText(tool['label-bech32m'], { exact: true }).click();
    }

    await page.getByRole('button', { name: tool['tag-encode'], exact: true }).click();
    await expect(page.getByRole('textbox', { name: tool['label-encoded-bech32-string'], exact: true })).toHaveValue(
      vector.value,
    );
  }
});

test('bech32: checksum validation reports corruption and batch export includes valid and invalid rows', async ({ page }) => {
  const invalid = `${vectors[0].value.slice(0, -1)}${vectors[0].value.endsWith('q') ? 'p' : 'q'}`;
  await page.goto('/bech32');
  await page.getByRole('textbox', { name: tool['label-bech32-m-string'], exact: true }).fill(invalid);
  await page.getByRole('switch').nth(1).click();
  await page.getByRole('button', { name: 'Validate', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText(tool['tag-checksum-invalid']);

  await page.locator('.n-tabs-tab').getByText(tool['tab-batch'], { exact: true }).click();
  await page.getByRole('textbox', { name: tool['label-bech32-strings-one-per-line'], exact: true }).fill(
    `${vectors[0].value}\n${vectors[1].value}\n${invalid}`,
  );
  await page.getByRole('button', { name: tool['tag-convert'], exact: true }).click();
  await expect(page.getByText(vectors[0].value, { exact: true })).toBeVisible();
  await expect(page.getByText(vectors[1].value, { exact: true })).toBeVisible();
  await expect(page.getByText(/ERROR:/)).toBeVisible();

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: tool['tag-export-csv'], exact: true }).click(),
  ]);
  expect(download.suggestedFilename()).toBe('bech32_batch.csv');
  const csv = await readFile(await download.path(), 'utf8');
  expect(csv).toContain(`"${vectors[0].value}"`);
  expect(csv).toContain(`"${vectors[1].value}"`);
  expect(csv).toContain('"abcdef","bech32","');
  expect(csv).toContain('"abcdef","bech32m","');
  expect(csv).toContain(`"${invalid}"`);
  expect(csv).toContain('ERROR:');
});
