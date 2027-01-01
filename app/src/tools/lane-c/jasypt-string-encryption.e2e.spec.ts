import { type Page, expect, test } from '@playwright/test';

const formItem = (page: Page, label: string) =>
  page
    .locator('.n-form-item')
    .filter({ has: page.locator('.n-form-item-label').getByText(label, { exact: true }) });

const labeledInput = (page: Page, label: string) =>
  page
    .locator('.c-input-text')
    .filter({ has: page.locator('.label').getByText(label, { exact: true }) })
    .locator('input');

const modeButton = (page: Page, label: string) =>
  page.locator('.n-radio-button').getByText(label, { exact: true });

async function setMode(page: Page, label: 'Encrypt' | 'Decrypt') {
  await modeButton(page, label).click();
  const inputLabel = label === 'Encrypt' ? 'Plain Text:' : 'Jasypt Encrypted String:';
  await expect(formItem(page, inputLabel).locator('textarea')).toBeVisible();
}

async function encrypt(page: Page, password: string, plainText: string) {
  await setMode(page, 'Encrypt');
  await formItem(page, 'Password (Secret Key):').locator('input').fill(password);
  await formItem(page, 'Plain Text:').locator('textarea').fill(plainText);

  const rawInput = labeledInput(page, 'Raw:');
  const previous = (await rawInput.count()) > 0 ? await rawInput.inputValue() : '';
  await page.getByRole('button', { name: 'Encrypt', exact: true }).click();
  if (previous) {
    await expect(rawInput).not.toHaveValue(previous);
  } else {
    await expect(rawInput).toHaveValue(/^[A-Za-z0-9+/]+={0,2}$/);
  }

  const raw = await labeledInput(page, 'Raw:').inputValue();
  expect(raw).toMatch(/^[A-Za-z0-9+/]+={0,2}$/);
  return {
    raw,
    decoded: await labeledInput(page, 'Decoded:').inputValue(),
    enc: await labeledInput(page, 'ENC Form:').inputValue(),
  };
}

async function decrypt(page: Page, password: string, encrypted: string, expected: string) {
  await setMode(page, 'Decrypt');
  await formItem(page, 'Password (Secret Key):').locator('input').fill(password);
  await formItem(page, 'Jasypt Encrypted String:').locator('textarea').fill(encrypted);
  await page.getByRole('button', { name: 'Decrypt', exact: true }).click();
  await expect(labeledInput(page, 'Decoded:')).toHaveValue(expected);
  await expect(page.locator('.c-alert')).toHaveCount(0);
}

test.describe('Tool - Jasypt string encryption', () => {
  test('encrypts and decrypts both raw and ENC wrapped values with different passwords and unicode', async ({ page }) => {
    await page.goto('/jasypt-string-encryption');

    const encryptButton = page.getByRole('button', { name: 'Encrypt', exact: true });
    const decryptButton = page.getByRole('button', { name: 'Decrypt', exact: true });
    await expect(encryptButton).toBeDisabled();
    await formItem(page, 'Password (Secret Key):').locator('input').fill('secret-one');
    await expect(encryptButton).toBeDisabled();
    await formItem(page, 'Plain Text:').locator('textarea').fill('hello');
    await expect(encryptButton).toBeEnabled();
    await formItem(page, 'Password (Secret Key):').locator('input').fill('');
    await expect(encryptButton).toBeDisabled();

    const first = await encrypt(page, 'secret-one', 'hello');
    expect(first.decoded).toBe(first.raw);
    expect(first.enc).toBe(`ENC(${first.raw})`);
    expect(first.raw).not.toBe('hello');

    const second = await encrypt(page, 'secret-one', 'hello');
    expect(second.raw).not.toBe(first.raw);
    expect(second.enc).toBe(`ENC(${second.raw})`);

    await decrypt(page, 'secret-one', first.enc, 'hello');
    await decrypt(page, 'secret-one', `  ${first.raw}  `, 'hello');

    const unicode = await encrypt(page, 'a-different-password', 'p@ssw0rd-秘密-✓');
    expect(unicode.enc).toBe(`ENC(${unicode.raw})`);
    await decrypt(page, 'a-different-password', unicode.raw, 'p@ssw0rd-秘密-✓');

    await setMode(page, 'Decrypt');
    await formItem(page, 'Jasypt Encrypted String:').locator('textarea').fill('');
    await expect(decryptButton).toBeDisabled();
  });

  test('shows a clear error for malformed ciphertext and recovers with a valid value', async ({ page }) => {
    await page.goto('/jasypt-string-encryption');
    const encrypted = await encrypt(page, 'secret-one', 'recovery');

    await setMode(page, 'Decrypt');
    await formItem(page, 'Password (Secret Key):').locator('input').fill('secret-one');
    const input = formItem(page, 'Jasypt Encrypted String:').locator('textarea');
    await input.fill('AAAAAAAAAAAA');
    await page.getByRole('button', { name: 'Decrypt', exact: true }).click();

    const alert = page.locator('.c-alert');
    await expect(alert).toBeVisible();
    await expect(alert).toContainText('Error');
    await expect(page.locator('.n-card').filter({ hasText: 'Results' })).toHaveCount(0);

    await input.fill(encrypted.raw);
    await page.getByRole('button', { name: 'Decrypt', exact: true }).click();
    await expect(alert).toHaveCount(0);
    await expect(labeledInput(page, 'Decoded:')).toHaveValue('recovery');
    await expect(labeledInput(page, 'Raw:')).toHaveCount(0);
    await expect(labeledInput(page, 'ENC Form:')).toHaveCount(0);
  });
});