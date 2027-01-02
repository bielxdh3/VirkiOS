import { type Locator, expect, test } from '@playwright/test';

async function readVault(output: Locator, expectedHeader: string) {
  await expect
    .poll(async () => (await output.innerText()).trim().split(/\r?\n/, 1)[0])
    .toBe(expectedHeader);

  const vault = (await output.innerText()).trim();
  expect(vault.split(/\r?\n/).slice(1).join('')).toMatch(/^[a-f0-9]+$/);
  return vault;
}

test('ansible-vault-crypt-decrypt: encrypts with and without an ID and decrypts the exact secret', async ({ page }) => {
  await page.goto('/ansible-vault-crypt-decrypt');

  await page.getByRole('textbox', { name: 'Encryption Id', exact: true }).fill('lane-c');
  await page.getByRole('textbox', { name: 'Encryption password', exact: true }).fill('test-password');
  await page.getByRole('textbox', { name: 'String to encrypt', exact: true }).fill('token: open-sesame');

  const outputs = page.getByTestId('area-content');
  const encrypted = outputs.nth(0);
  const decrypted = outputs.nth(1);
  const vaultWithId = await readVault(encrypted, '$ANSIBLE_VAULT;1.2;AES256;lane-c');

  await page.getByRole('textbox', { name: 'String to decrypt', exact: true }).fill(vaultWithId);
  await page.getByRole('textbox', { name: 'Decryption password', exact: true }).fill('test-password');
  await expect.poll(async () => (await decrypted.innerText()).trim()).toBe('token: open-sesame');

  await page.getByRole('textbox', { name: 'Decryption password', exact: true }).fill('wrong-password');
  await expect.poll(async () => (await decrypted.innerText()).trim()).toBe('Error: Integrity check failed');

  await page.getByRole('textbox', { name: 'Decryption password', exact: true }).fill('test-password');
  await expect.poll(async () => (await decrypted.innerText()).trim()).toBe('token: open-sesame');

  await page.getByRole('textbox', { name: 'Encryption Id', exact: true }).fill('');
  const vaultWithoutId = await readVault(encrypted, '$ANSIBLE_VAULT;1.1;AES256');
  await page.getByRole('textbox', { name: 'String to decrypt', exact: true }).fill(vaultWithoutId);
  await expect.poll(async () => (await decrypted.innerText()).trim()).toBe('token: open-sesame');
});

test('bcrypt: hashes at default and minimum salt counts, reports the maximum-round timeout, and compares exact secrets', async ({ page }) => {
  await page.goto('/bcrypt');

  const source = page.getByPlaceholder('Your string to bcrypt...', { exact: true });
  const saltRounds = page.locator('.n-input-number input');
  const generatedHash = page.locator('.tool-content input[readonly]').first();
  const compareString = page.getByPlaceholder('Your string to compare...', { exact: true });
  const compareHash = page.getByPlaceholder('Your hash to compare...', { exact: true });
  const compareResult = page.locator('input#bcrypt-compare-result');

  await expect(saltRounds).toHaveValue('10');
  await source.fill('abc');
  await expect.poll(async () => generatedHash.inputValue()).toMatch(/^\$2[ab]\$10\$[./A-Za-z0-9]{53}$/);
  const hashAtDefaultRounds = await generatedHash.inputValue();

  await compareString.fill('abc');
  await compareHash.fill(hashAtDefaultRounds);
  await expect.poll(async () => compareResult.inputValue()).toBe('Matched');
  await compareString.fill('not abc');
  await expect.poll(async () => compareResult.inputValue()).toBe('No match');

  await saltRounds.fill('4');
  await expect.poll(async () => generatedHash.inputValue()).toMatch(/^\$2[ab]\$04\$[./A-Za-z0-9]{53}$/);
  await saltRounds.fill('20');
  await expect
    .poll(async () => generatedHash.getAttribute('placeholder'), { timeout: 15_000 })
    .toBe('Timed out after 10 seconds');
});
