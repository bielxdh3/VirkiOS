import * as openpgp from 'openpgp';
import { type Locator, type Page, expect, test } from '@playwright/test';

openpgp.config.rejectCurves = new Set();

const formItem = (page: Page, label: string) =>
  page.locator('.n-form-item').filter({ has: page.getByText(label, { exact: true }) });
const textInput = (page: Page, label: string) => formItem(page, label).locator('input');
const outputs = (page: Page) => page.getByTestId('area-content');
const formatTrigger = (page: Page) => page.locator('.c-select-input');

async function textAt(locator: Locator, index: number) {
  if ((await locator.count()) <= index) {
    return '';
  }
  return (await locator.nth(index).innerText()).trim();
}

async function decryptPrivateKey(armoredKey: string, passphrase: string) {
  const privateKey = await openpgp.readPrivateKey({ armoredKey });
  return passphrase ? openpgp.decryptKey({ privateKey, passphrase }) : privateKey;
}

async function expectGeneratedKey(
  page: Page,
  previousPublicKey: string,
  passphrase: string,
  userID = 'Alice Lane <alice@example.com>',
) {
  await expect.poll(async () => {
    const publicKey = await textAt(outputs(page), 0);
    const privateKey = await textAt(outputs(page), 1);
    const revocationCertificate = await textAt(outputs(page), 2);
    if (
      !publicKey.startsWith('-----BEGIN PGP PUBLIC KEY BLOCK-----')
      || publicKey === previousPublicKey
      || !privateKey.startsWith('-----BEGIN PGP PRIVATE KEY BLOCK-----')
      || !revocationCertificate.startsWith('-----BEGIN PGP PUBLIC KEY BLOCK-----')
    ) {
      return false;
    }
    try {
      const parsedPublicKey = await openpgp.readKey({ armoredKey: publicKey });
      const parsedPrivateKey = await decryptPrivateKey(privateKey, passphrase);
      return parsedPublicKey.getUserIDs().includes(userID) && parsedPrivateKey.getUserIDs().includes(userID);
    } catch {
      return false;
    }
  }, { timeout: 45_000 }).toBe(true);
}

async function chooseFormat(page: Page, format: string) {
  await formatTrigger(page).click();
  const option = page.locator('.c-select-dropdown-option:visible').getByText(format, { exact: true });
  await expect(option).toBeVisible();
  await option.click();
  await expect(formatTrigger(page)).toContainText(format);
}

async function setRsaBits(page: Page, bits: number) {
  const input = formItem(page, 'RSA Bits :').locator('.n-input-number input');
  await input.fill(String(bits));
  await input.press('Tab');
}

test.describe('Tool - PGP keygen', () => {
  test('generates every ECC format with user IDs, passphrases and refresh', async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto('/pgp-key-pair-generator');

    await textInput(page, 'User Name :').fill('Alice Lane');
    await textInput(page, 'User Email :').fill('alice@example.com');
    await expectGeneratedKey(page, '', '');

    const unencryptedPublicKey = await textAt(outputs(page), 0);
    await textInput(page, 'Passphrase :').fill('secret-passphrase');
    await expectGeneratedKey(page, unencryptedPublicKey, 'secret-passphrase');
    const encryptedPrivateKey = await textAt(outputs(page), 1);
    const encryptedPrivateKeyObject = await openpgp.readPrivateKey({ armoredKey: encryptedPrivateKey });
    await expect(
      openpgp.decryptKey({ privateKey: encryptedPrivateKeyObject, passphrase: 'wrong-passphrase' }),
    ).rejects.toThrow();
    const decryptedPrivateKey = await openpgp.decryptKey({
      privateKey: encryptedPrivateKeyObject,
      passphrase: 'secret-passphrase',
    });
    expect(decryptedPrivateKey.getUserIDs()).toContain('Alice Lane <alice@example.com>');

    const publicBeforeRefresh = await textAt(outputs(page), 0);
    await page.getByRole('button', { name: 'Refresh key-pair', exact: true }).click();
    await expectGeneratedKey(page, publicBeforeRefresh, 'secret-passphrase');

    const publicBeforeClearingPassphrase = await textAt(outputs(page), 0);
    await textInput(page, 'Passphrase :').fill('');
    await expectGeneratedKey(page, publicBeforeClearingPassphrase, '');

    let previousPublicKey = await textAt(outputs(page), 0);
    for (const format of [
      'curve448',
      'ed25519',
      'p256',
      'p384',
      'p521',
      'brainpoolP256r1',
      'brainpoolP384r1',
      'brainpoolP512r1',
      'secp256k1',
    ]) {
      await chooseFormat(page, format);
      await expectGeneratedKey(page, previousPublicKey, '');
      previousPublicKey = await textAt(outputs(page), 0);
    }

    await formatTrigger(page).click();
    for (const option of ['rsa', 'curve25519', 'curve448', 'ed25519', 'p256', 'secp256k1']) {
      await expect(page.locator('.c-select-dropdown-option:visible').getByText(option, { exact: true })).toBeVisible();
    }
    await page.keyboard.press('Escape');
  });

  test('shows generation errors and rejects RSA sizes OpenPGP cannot generate', async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto('/pgp-key-pair-generator');

    const nameInput = textInput(page, 'User Name :');
    const emailInput = textInput(page, 'User Email :');
    const errorAlert = page.locator('.c-alert').filter({ hasText: 'Error while generating key pair' });

    await nameInput.fill('Alice Lane');
    await emailInput.fill('not-an-email');
    await expect(errorAlert).toBeVisible();
    await expect(errorAlert).toContainText('Invalid user ID format');
    await expect(outputs(page)).toHaveCount(0);

    await emailInput.fill('alice@example.com');
    await expect(errorAlert).toHaveCount(0);
    await expect(outputs(page)).toHaveCount(3);
    await expectGeneratedKey(page, '', '');

    await chooseFormat(page, 'rsa');
    await expect(formItem(page, 'RSA Bits :')).toBeVisible();
    await setRsaBits(page, 2050);
    await expect(
      page.getByText('Bits should be 2048 <= bits <= 16384 and be a multiple of 8', { exact: true }),
    ).toBeVisible();
    await expect(outputs(page)).toHaveCount(0);

    await setRsaBits(page, 2048);
    await expect(
      page.getByText('Bits should be 2048 <= bits <= 16384 and be a multiple of 8', { exact: true }),
    ).toHaveCount(0);

    await expect.poll(async () => {
      const publicKey = await textAt(outputs(page), 0);
      const privateKey = await textAt(outputs(page), 1);
      if (
        !publicKey.startsWith('-----BEGIN PGP PUBLIC KEY BLOCK-----')
        || !privateKey.startsWith('-----BEGIN PGP PRIVATE KEY BLOCK-----')
      ) {
        return false;
      }
      try {
        const parsedPublicKey = await openpgp.readKey({ armoredKey: publicKey });
        const parsedPrivateKey = await openpgp.readPrivateKey({ armoredKey: privateKey });
        return parsedPublicKey.getUserIDs().includes('Alice Lane <alice@example.com>')
          && parsedPrivateKey.getUserIDs().includes('Alice Lane <alice@example.com>')
          && parsedPublicKey.getAlgorithmInfo().bits === 2048
          && parsedPrivateKey.getAlgorithmInfo().bits === 2048;
      } catch {
        return false;
      }
    }, { timeout: 60_000 }).toBe(true);
    expect(await textAt(outputs(page), 2)).toBe('');
  });
});