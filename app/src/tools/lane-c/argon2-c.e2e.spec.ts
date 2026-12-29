import { readFileSync } from 'node:fs';
import { type Page, expect, test } from '@playwright/test';
import { parse } from 'yaml';

const en = parse(readFileSync('locales/en.yml', 'utf8'));
const texts = en.tools['argon2-hash'].texts;
const saltHex = '6162636465666768';

const vectors = [
  {
    label: texts['label-argon2d'],
    hex: '77ab7ab1e8b3a4c3610327502709b131',
    encoded: '$argon2d$v=19$m=16,t=2,p=1$YWJjZGVmZ2g$d6t6seizpMNhAydQJwmxMQ',
  },
  {
    label: texts['label-argon2i'],
    hex: '2852426eb498671a10f2a91185baec84',
    encoded: '$argon2i$v=19$m=16,t=2,p=1$YWJjZGVmZ2g$KFJCbrSYZxoQ8qkRhbrshA',
  },
  {
    label: texts['label-argon2id'],
    hex: 'f94aa50873d67fdd589d6774b87c0634',
    encoded: '$argon2id$v=19$m=16,t=2,p=1$YWJjZGVmZ2g$+UqlCHPWf91YnWd0uHwGNA',
  },
] as const;

async function selectOption(page: Page, index: number, label: string) {
  const select = page.locator('.tool-content .n-select').nth(index);
  await select.click();
  await page.locator('.n-base-select-option:visible').getByText(label, { exact: true }).click();
  await expect(select).toContainText(label);
}

async function setNumber(page: Page, label: string, value: string) {
  const input = page.locator('.n-form-item').filter({ hasText: label }).locator('.n-input-number input');
  await input.fill(value);
  await input.press('Enter');
  await expect(input).toHaveValue(value);
}

async function expectOutput(page: Page, expected: string) {
  const output = page.getByTestId('area-content').last();
  await expect(output).toBeVisible();
  await expect.poll(async () => (await output.innerText()).replace(/\r/g, '').trim()).toBe(expected);
}

function binaryText(hex: string) {
  return (hex.match(/.{2}/g) ?? []).map((byte) => Number.parseInt(byte, 16)).join(',');
}

test('argon2-hash: all algorithms and output formats match deterministic vectors', async ({ page }) => {
  await page.goto('/argon2-hash');
  await page.getByPlaceholder(texts['placeholder-enter-password'], { exact: true }).fill('a');
  await page.getByPlaceholder(texts['placeholder-optional-hex-salt'], { exact: true }).fill(saltHex);
  await setNumber(page, texts['label-iterations'], '2');
  await setNumber(page, texts['label-memory-kib'], '16');
  await setNumber(page, texts['label-parallelism'], '1');
  await setNumber(page, texts['label-hash-length'], '16');

  const outputTypes = [
    { label: texts['label-hex'], format: 'hex' },
    { label: texts['label-encoded'], format: 'encoded' },
    { label: texts['label-binary'], format: 'binary' },
  ] as const;
  const generate = page.getByRole('button', { name: texts['tag-generate'], exact: true });

  for (const vector of vectors) {
    await selectOption(page, 0, vector.label);
    for (const outputType of outputTypes) {
      await selectOption(page, 1, outputType.label);
      await generate.click();
      const expected =
        outputType.format === 'hex'
          ? vector.hex
          : outputType.format === 'encoded'
            ? vector.encoded
            : binaryText(vector.hex);
      await expectOutput(page, expected);
    }
  }
});

test('argon2-hash: rejects a salt that is not hexadecimal', async ({ page }) => {
  await page.goto('/argon2-hash');
  await page.getByPlaceholder(texts['placeholder-enter-password'], { exact: true }).fill('a');
  await page.getByPlaceholder(texts['placeholder-optional-hex-salt'], { exact: true }).fill('zzzzzzzzzzzzzzzz');
  await page.getByRole('button', { name: texts['tag-generate'], exact: true }).click();
  await expect(page.locator('.c-alert')).toContainText('Salt must be a valid hexadecimal string.');
});

test('argon2-hash: clears the previous hash when invalid salt shows an error', async ({ page }) => {
  await page.goto('/argon2-hash');
  await page.getByPlaceholder(texts['placeholder-enter-password'], { exact: true }).fill('a');
  await page.getByPlaceholder(texts['placeholder-optional-hex-salt'], { exact: true }).fill(saltHex);
  await setNumber(page, texts['label-iterations'], '2');
  await setNumber(page, texts['label-memory-kib'], '16');
  await setNumber(page, texts['label-parallelism'], '1');
  await setNumber(page, texts['label-hash-length'], '16');

  const generate = page.getByRole('button', { name: texts['tag-generate'], exact: true });
  await generate.click();
  await expectOutput(page, vectors[2].encoded);

  await page.getByPlaceholder(texts['placeholder-optional-hex-salt'], { exact: true }).fill('zzzzzzzzzzzzzzzz');
  await generate.click();
  await expect(page.locator('.c-alert')).toContainText('Salt must be a valid hexadecimal string.');
  await expect(page.getByTestId('area-content')).toHaveCount(0);
});
