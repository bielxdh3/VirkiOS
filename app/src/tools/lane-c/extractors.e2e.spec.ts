import { readFileSync } from 'node:fs';
import { type Page, expect, test } from '@playwright/test';
import { parse } from 'yaml';

const en = parse(readFileSync('locales/en.yml', 'utf8'));
const texts = (tool: string) => en.tools[tool].texts;
const values = (page: Page) => page.locator('input, textarea').evaluateAll(inputs => inputs.map(input => (input as HTMLInputElement).value));

async function choose(page: Page, nth: number, option: string) {
  await page.locator('.c-select-input').nth(nth).click();
  await page.locator('.c-select-dropdown-option:visible').getByText(option, { exact: true }).click();
}

test('hmac-generator: every function, output and key encoding, rejecting a key that is not hexadecimal', async ({ page }) => {
  const tool = texts('hmac-generator');
  await page.goto('/hmac-generator');
  await page.getByPlaceholder(tool['placeholder-plain-text-to-compute-the-hash']).fill('The quick brown fox');
  const secret = page.getByPlaceholder(tool['placeholder-enter-the-secret-key']);
  const output = page.getByPlaceholder(tool['placeholder-the-result-of-the-hmac']);
  await secret.fill('secret-key');
  for (const [algorithm, digest] of [
    ['MD5', 'fd9d5bf7eba2cee3bf0eefb3d35427a2'],
    ['RIPEMD160', '991ff9d8ec73656a80b39bd84311ce5c63c27f75'],
    ['SHA1', 'a1227cb668d79ba40f687f384e525074b477397c'],
    ['SHA3', '6bce2a56a578b542ab0e2858b44b25f158155c4ecb7b380a902c6792d74bff54f360193977e02e0b53b810085ddb68716a0540b9e1fff24cd8019213fda08e1d'],
    ['SHA224', '3a3b5ff96301a710558afcb3a54368dbf3c11cb441428f805880a337'],
    ['SHA384', '52d4b58187ef42c054ecd867b4fbea503901ab4554d67cc89fac6e8d59dbd8b0f636b40a3a02fec8c2f316bf30c34030'],
    ['SHA512', '8de43db68a03ce898fb535d3a8d199281e96368ec8ab755b49c12b1b718cf4228e9ab00b45de3b9175efa39759ff640d2b31490fb803ee5b924b1eca679b7a97'],
    ['SHA256', 'fb8626bea6af7aca505231f3fa99c27995e34bf32128625aac73ac2a67d8b409'],
  ]) {
    await choose(page, 1, algorithm);
    await expect(output).toHaveValue(digest);
  }
  for (const [label, expected] of [
    ['label-base64-base-64', '+4YmvqavespQUjHz+pnCeZXjS/MhKGJarHOsKmfYtAk='],
    ['label-base64-url-base-64-with-url-safe-chars', '-4YmvqavespQUjHz-pnCeZXjS_MhKGJarHOsKmfYtAk'],
    ['label-binary-base-2', '1111101110000110001001101011111010100110101011110111101011001010010100000101001000110001111100111111101010011001110000100111100110010101111000110100101111110011001000010010100001100010010110101010110001110011101011000010101001100111110110001011010000001001'],
    ['label-hexadecimal-base-16', 'fb8626bea6af7aca505231f3fa99c27995e34bf32128625aac73ac2a67d8b409'],
  ]) {
    await choose(page, 2, tool[label]);
    await expect(output).toHaveValue(expected);
  }
  // RFC 4231, test case 1.
  await choose(page, 0, tool['label-hexadecimal-text']);
  await secret.fill('0b'.repeat(20));
  await page.getByPlaceholder(tool['placeholder-plain-text-to-compute-the-hash']).fill('Hi There');
  await expect(output).toHaveValue('b0344c61d8db38535ca8afceaf0bf12b881dc200c9833da726e9376c2e32cff7');
  for (const wrong of ['secret-key', 'abc']) {
    await secret.fill(wrong);
    await expect(page.getByText('The secret key must be hexadecimal.', { exact: true })).toBeVisible();
    await expect(output).toHaveValue('');
  }
});

test('snowflake-id-extractor: reads the parts of an ID and rejects other text', async ({ page }) => {
  const tool = texts('snowflake-id-extractor');
  await page.goto('/snowflake-id-extractor');
  await page.getByPlaceholder(tool['placeholder-put-epoch-timestamp-here-optional-eg-1420070400000']).fill('1420070400000');
  await expect.poll(() => values(page)).toEqual(expect.arrayContaining(['1721380268646', '65', '54']));
  await page.getByPlaceholder(tool['placeholder-put-snowflake-id-here-eg-1263785187301658678']).fill('12ab');
  await expect(page.getByText('The Snowflake ID and the epoch must be whole numbers.', { exact: true })).toBeVisible();
  await expect(page.getByPlaceholder(tool['placeholder-machine-id-will-be-here'])).toHaveValue('');
});

test('hdd-calculator: converts between claimed and binary sizes', async ({ page }) => {
  await page.goto('/hdd-calculator');
  const cells = page.locator('.hdd-calculator input');
  await expect.poll(() => values(page)).toEqual(expect.arrayContaining([
    '1000000000', '976562500', '1000000', '953674.31641', '1000', '931.32257', '1', '0.90949', '0.001', '0.00089',
  ]));
  // The third row is GB and GiB.
  await cells.nth(4).fill('2000');
  await expect(cells.nth(6)).toHaveValue('2');
  await expect(cells.nth(7)).toHaveValue('1.81899');
});

test('ipv6-ula-generator: derives the prefix from the time and the MAC address', async ({ page }) => {
  await page.clock.setFixedTime(1700000000000);
  await page.goto('/ipv6-ula-generator');
  await expect.poll(() => values(page)).toEqual(expect.arrayContaining([
    'fdb7:29eb:4229::/48', 'fdb7:29eb:4229:0::/64', 'fdb7:29eb:4229:ffff::/64',
  ]));
});

test('pin-code-generator: draws the asked codes and draws again', async ({ page }) => {
  const tool = texts('pin-code-generator');
  await page.goto('/pin-code-generator?count=3&length=8&repeat=false');
  const output = page.getByPlaceholder(tool['placeholder-pin-codes']);
  await expect.poll(async () => (await output.inputValue()).split('\n').map(pin => [pin.length, new Set(pin).size])).toEqual([[8, 8], [8, 8], [8, 8]]);
  const first = await output.inputValue();
  await page.getByRole('button', { name: tool['tag-refresh'], exact: true }).click();
  await expect(output).not.toHaveValue(first);
});
