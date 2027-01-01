import { type Locator, type Page, expect, test } from '@playwright/test';

const card = (page: Page, title: string) =>
  page.locator('.c-card').filter({ has: page.locator('.c-card-title', { hasText: title }) }).first();

const algorithmTrigger = (scope: Locator) =>
  scope.getByText('Encryption algorithm:', { exact: true }).locator('..').locator('.c-select-input');
const encodingTrigger = (scope: Locator) =>
  scope.getByText('Key encoding', { exact: true }).locator('..').locator('.c-select-input');

const algorithms = [
  'TripleDES',
  'Rabbit',
  'RC4',
  'AES-GCM',
  'AES-SIV',
  'AES-CTR',
  'AES-CFB',
  'AES-CBC',
  'AES-ECB',
  'AES-KW',
  'AES-KWP',
  'Salsa-XSalsa20poly1305',
  'Chacha-Chacha20poly1305',
  'Chacha-XChacha20poly1305',
  'Salsa-Salsa20',
  'Salsa-XSalsa20',
  'Chacha-Chacha20',
  'Chacha-XChacha20',
  'Chacha-Chacha8',
  'Chacha-Chacha12',
];

const message = '0123456789abcdef';
const textKey = 'my secret key 16my secret key 16';
const hexKey = '000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f';

async function chooseOption(page: Page, trigger: Locator, option: string) {
  await trigger.click();
  const entry = page.locator('.c-select-dropdown-option:visible').getByText(option, { exact: true });
  await expect(entry).toHaveCount(1);
  await entry.click();
  await expect(trigger).toContainText(option);
  await expect(page.locator('.c-select-dropdown-option:visible')).toHaveCount(0);
}

async function prepareRoundTrip(page: Page, encoding: 'Plain Text' | 'Hexadecimal Text', key: string) {
  const encrypt = card(page, 'Encrypt');
  const decrypt = card(page, 'Decrypt');
  await encrypt.getByLabel('Your text:', { exact: true }).fill(message);
  await encrypt.getByLabel('Your secret key:', { exact: true }).fill(key);
  await decrypt.getByLabel('Your secret key:', { exact: true }).fill(key);
  await chooseOption(page, encodingTrigger(encrypt), encoding);
  await chooseOption(page, encodingTrigger(decrypt), encoding);
  return { encrypt, decrypt };
}

async function expectRoundTrip(
  page: Page,
  encrypt: Locator,
  decrypt: Locator,
  algorithm: string,
) {
  await chooseOption(page, algorithmTrigger(encrypt), algorithm);
  await chooseOption(page, algorithmTrigger(decrypt), algorithm);

  const encryptedOutput = encrypt.getByLabel('Your text encrypted:', { exact: true });
  await expect(encrypt.locator('.c-alert')).toHaveCount(0);
  await expect(encryptedOutput).not.toHaveValue('');
  const ciphertext = await encryptedOutput.inputValue();
  expect(ciphertext).not.toBe(message);

  await decrypt.getByLabel('Your encrypted text:', { exact: true }).fill(ciphertext);
  await expect(decrypt.locator('.c-alert')).toHaveCount(0);
  await expect(decrypt.getByLabel('Your decrypted text:', { exact: true })).toHaveValue(message);
}

test.describe('Tool - Encryption', () => {
  test('pins deterministic AES-ECB output, lists every algorithm and reports invalid keys and ciphertext', async ({
    page,
  }) => {
    await page.goto('/encryption');
    const encrypt = card(page, 'Encrypt');
    const decrypt = card(page, 'Decrypt');
    await expect(encrypt.locator('.c-card-title')).toHaveText('Encrypt');
    await expect(decrypt.locator('.c-card-title')).toHaveText('Decrypt');

    await algorithmTrigger(encrypt).click();
    const options = await page.locator('.c-select-dropdown-option:visible').allInnerTexts();
    expect(options.map((option) => option.trim())).toEqual(algorithms);
    await page.locator('.c-select-dropdown-option:visible').getByText('AES-ECB', { exact: true }).click();

    await encrypt.getByLabel('Your text:', { exact: true }).fill('Lorem ipsum dolor sit amet');
    await chooseOption(page, encodingTrigger(encrypt), 'Hexadecimal Text');
    await encrypt.getByLabel('Your secret key:', { exact: true }).fill(hexKey);
    const encryptedOutput = encrypt.getByLabel('Your text encrypted:', { exact: true });
    await expect(encryptedOutput).toHaveValue('HT97lv4ramN0LrSKNLdEZXsMl3FnpUBzbnmb13zQ22M=');
    await expect(encrypt.locator('.c-alert')).toHaveCount(0);

    await chooseOption(page, algorithmTrigger(decrypt), 'AES-ECB');
    await chooseOption(page, encodingTrigger(decrypt), 'Hexadecimal Text');
    await decrypt.getByLabel('Your secret key:', { exact: true }).fill(hexKey);
    const encryptedInput = decrypt.getByLabel('Your encrypted text:', { exact: true });
    await encryptedInput.fill('HT97lv4ramN0LrSKNLdEZXsMl3FnpUBzbnmb13zQ22M=');
    await expect(decrypt.getByLabel('Your decrypted text:', { exact: true })).toHaveValue('Lorem ipsum dolor sit amet');
    await expect(decrypt.locator('.c-alert')).toHaveCount(0);

    await encrypt.getByLabel('Your secret key:', { exact: true }).fill('not-hex');
    await expect(encrypt.locator('.c-alert')).toBeVisible();
    await expect(encrypt.locator('.c-alert')).toContainText('Error while cyphering');
    await expect(encryptedOutput).toHaveValue('');
    await encrypt.getByLabel('Your secret key:', { exact: true }).fill(hexKey);
    await expect(encrypt.locator('.c-alert')).toHaveCount(0);
    await expect(encryptedOutput).toHaveValue('HT97lv4ramN0LrSKNLdEZXsMl3FnpUBzbnmb13zQ22M=');

    await encryptedInput.fill('not-valid-base64!');
    await expect(decrypt.locator('.c-alert')).toBeVisible();
    await expect(decrypt.locator('.c-alert')).toContainText('Error while decrypting');
    await expect(decrypt.getByLabel('Your decrypted text:', { exact: true })).toHaveCount(0);
    await encryptedInput.fill('HT97lv4ramN0LrSKNLdEZXsMl3FnpUBzbnmb13zQ22M=');
    await expect(decrypt.locator('.c-alert')).toHaveCount(0);
    await expect(decrypt.getByLabel('Your decrypted text:', { exact: true })).toHaveValue('Lorem ipsum dolor sit amet');

    await decrypt.getByLabel('Your secret key:', { exact: true }).fill('zz');
    await expect(decrypt.locator('.c-alert')).toBeVisible();
    await expect(decrypt.locator('.c-alert')).toContainText('Error while decrypting');
    await expect(decrypt.getByLabel('Your decrypted text:', { exact: true })).toHaveCount(0);
    await decrypt.getByLabel('Your secret key:', { exact: true }).fill(hexKey);
    await expect(decrypt.locator('.c-alert')).toHaveCount(0);
    await expect(decrypt.getByLabel('Your decrypted text:', { exact: true })).toHaveValue('Lorem ipsum dolor sit amet');
  });

  test('round trips every algorithm with a plain text key', async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto('/encryption');
    const { encrypt, decrypt } = await prepareRoundTrip(page, 'Plain Text', textKey);

    for (const algorithm of algorithms) {
      await expectRoundTrip(page, encrypt, decrypt, algorithm);
    }
  });

  test('round trips every algorithm with a hexadecimal key', async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto('/encryption');
    const { encrypt, decrypt } = await prepareRoundTrip(page, 'Hexadecimal Text', hexKey);

    for (const algorithm of algorithms) {
      await expectRoundTrip(page, encrypt, decrypt, algorithm);
    }
  });

  test('handles unicode, authenticated wrong keys and AES-KW input constraints with clear errors', async ({ page }) => {
    await page.goto('/encryption');
    const encrypt = card(page, 'Encrypt');
    const decrypt = card(page, 'Decrypt');
    const unicode = 'héllo € 日本 🔐';

    await chooseOption(page, algorithmTrigger(encrypt), 'AES-GCM');
    await chooseOption(page, encodingTrigger(encrypt), 'Hexadecimal Text');
    await encrypt.getByLabel('Your text:', { exact: true }).fill(unicode);
    await encrypt.getByLabel('Your secret key:', { exact: true }).fill(hexKey);
    const ciphertext = await encrypt.getByLabel('Your text encrypted:', { exact: true }).inputValue();
    expect(ciphertext).not.toBe('');

    await chooseOption(page, algorithmTrigger(decrypt), 'AES-GCM');
    await chooseOption(page, encodingTrigger(decrypt), 'Hexadecimal Text');
    await decrypt.getByLabel('Your secret key:', { exact: true }).fill(hexKey);
    await decrypt.getByLabel('Your encrypted text:', { exact: true }).fill(ciphertext);
    await expect(decrypt.getByLabel('Your decrypted text:', { exact: true })).toHaveValue(unicode);

    await decrypt.getByLabel('Your secret key:', { exact: true }).fill('f'.repeat(64));
    await expect(decrypt.locator('.c-alert')).toBeVisible();
    await expect(decrypt.locator('.c-alert')).toContainText('Error while decrypting');
    await expect(decrypt.getByLabel('Your decrypted text:', { exact: true })).toHaveCount(0);
    await decrypt.getByLabel('Your secret key:', { exact: true }).fill(hexKey);
    await expect(decrypt.locator('.c-alert')).toHaveCount(0);
    await expect(decrypt.getByLabel('Your decrypted text:', { exact: true })).toHaveValue(unicode);

    await chooseOption(page, algorithmTrigger(encrypt), 'AES-KW');
    await encrypt.getByLabel('Your text:', { exact: true }).fill('too short');
    await expect(encrypt.locator('.c-alert')).toBeVisible();
    await expect(encrypt.locator('.c-alert')).toContainText('Error while cyphering');
    await expect(encrypt.getByLabel('Your text encrypted:', { exact: true })).toHaveValue('');
    await encrypt.getByLabel('Your text:', { exact: true }).fill('0123456789abcdef');
    await expect(encrypt.locator('.c-alert')).toHaveCount(0);
    const wrapped = await encrypt.getByLabel('Your text encrypted:', { exact: true }).inputValue();
    expect(wrapped).not.toBe('');

    await chooseOption(page, algorithmTrigger(decrypt), 'AES-KW');
    await decrypt.getByLabel('Your encrypted text:', { exact: true }).fill(wrapped);
    await expect(decrypt.locator('.c-alert')).toHaveCount(0);
    await expect(decrypt.getByLabel('Your decrypted text:', { exact: true })).toHaveValue('0123456789abcdef');
  });
});