import * as openpgp from 'openpgp';
import { type Locator, type Page, expect, test } from '@playwright/test';

const alicePassphrase = 'alice-passphrase';
const senderPassphrase = 'sender-passphrase';

interface TestKeyPair {
  privateKey: string;
  publicKey: string;
}

let alice: TestKeyPair;
let bob: TestKeyPair;
let sender: TestKeyPair;

async function generateKeyPair(name: string, email: string, passphrase: string): Promise<TestKeyPair> {
  const { privateKey, publicKey } = await openpgp.generateKey({
    type: 'ecc',
    curve: 'curve25519Legacy',
    userIDs: [{ name, email }],
    passphrase,
    format: 'armored',
  });
  return { privateKey, publicKey };
}

test.beforeAll(async () => {
  [alice, bob, sender] = await Promise.all([
    generateKeyPair('Alice Example', 'alice@example.com', alicePassphrase),
    generateKeyPair('Bob Example', 'bob@example.com', ''),
    generateKeyPair('Sender Example', 'sender@example.com', senderPassphrase),
  ]);
});

const card = (page: Page, title: string) =>
  page.locator('.c-card').filter({ has: page.locator('.c-card-title', { hasText: title }) }).first();
const alertWithTitle = (scope: Locator, title: string) =>
  scope.locator('.c-alert').filter({ hasText: title });

async function areaText(area: Locator) {
  if ((await area.count()) === 0) {
    return '';
  }
  return (await area.first().innerText()).trim();
}

async function decryptInNode(
  armoredMessage: string,
  privateKeyArmored: string,
  passphrase: string,
  verificationKeyArmored?: string,
) {
  const privateKey = passphrase
    ? await openpgp.decryptKey({
        privateKey: await openpgp.readPrivateKey({ armoredKey: privateKeyArmored }),
        passphrase,
      })
    : await openpgp.readPrivateKey({ armoredKey: privateKeyArmored });
  const verificationKeys = verificationKeyArmored
    ? await openpgp.readKey({ armoredKey: verificationKeyArmored })
    : undefined;
  const result = await openpgp.decrypt({
    message: await openpgp.readMessage({ armoredMessage }),
    decryptionKeys: privateKey,
    verificationKeys,
  });
  let verified = false;
  if (result.signatures.length > 0) {
    try {
      await result.signatures[0].verified;
      verified = true;
    } catch {
      verified = false;
    }
  }
  return {
    data: result.data as string,
    signed: result.signatures.length > 0,
    verified,
  };
}

test.describe('Tool - PGP encryption', () => {
  test('encrypts and signs with passphrases, decrypts with optional sender key and reports errors', async ({ page }) => {
    await page.goto('/pgp-encryption');

    const encrypt = card(page, 'Encrypt');
    const decrypt = card(page, 'Decrypt');
    const textInput = encrypt.getByLabel('Your text:', { exact: true });
    const publicKeyInput = encrypt.getByLabel('Target public key:', { exact: true });
    const encryptOutput = encrypt.getByTestId('area-content');
    const decryptMessageInput = decrypt.getByLabel('Your PGP Message to decrypt:', { exact: true });
    const decryptPrivateKeyInput = decrypt.getByLabel('Your private key:', { exact: true });
    const decryptPassphraseInput = decrypt.getByLabel('Your private key password:', { exact: true });
    const decryptOutput = decrypt.getByTestId('area-content');
    const encryptedError = alertWithTitle(encrypt, 'Error while encrypting');
    const decryptError = alertWithTitle(decrypt, 'Error while decrypting');
    const signatureError = alertWithTitle(decrypt, 'Signature verification');

    const plaintext = 'VirkiOS PGP lane D\nknown plaintext: 42';
    await textInput.fill(plaintext);
    await publicKeyInput.fill(alice.publicKey);
    await expect.poll(() => areaText(encryptOutput)).toContain('-----BEGIN PGP MESSAGE-----');

    await encrypt.locator('summary', { hasText: 'Signing private key (optional)' }).click();
    const signingPrivateKeyInput = encrypt.getByLabel('Your private key:', { exact: true });
    const signingPassphraseInput = encrypt.getByLabel('Your private key password:', { exact: true });
    await signingPrivateKeyInput.fill(sender.privateKey);
    await signingPassphraseInput.fill(senderPassphrase);

    await expect.poll(async () => {
      const armored = await areaText(encryptOutput);
      if (!armored.startsWith('-----BEGIN PGP MESSAGE-----')) {
        return null;
      }
      try {
        const result = await decryptInNode(armored, alice.privateKey, alicePassphrase, sender.publicKey);
        return result.data === plaintext && result.signed && result.verified;
      } catch {
        return false;
      }
    }).toBe(true);
    await expect(encryptedError).toHaveCount(0);

    const encryptedSigned = await areaText(encryptOutput);

    await decryptMessageInput.fill('-----BEGIN PGP MESSAGE-----\ninvalid\n-----END PGP MESSAGE-----');
    await decryptPrivateKeyInput.fill(alice.privateKey);
    await decryptPassphraseInput.fill(alicePassphrase);
    await expect(decryptError).toBeVisible();
    await expect.poll(() => areaText(decryptOutput)).toBe('');

    await decryptMessageInput.fill(encryptedSigned);
    await expect.poll(() => areaText(decryptOutput)).toBe(plaintext);
    await expect(decryptError).toHaveCount(0);
    await expect(decrypt.locator('.c-alert')).toHaveCount(0);

    await decrypt.locator('summary', { hasText: 'Signing public key (optional)' }).click();
    const senderPublicKeyInput = decrypt.getByLabel('Sender public key:', { exact: true });
    await senderPublicKeyInput.fill(sender.publicKey);
    await expect.poll(() => areaText(decryptOutput)).toBe(plaintext);
    await expect(signatureError).toHaveCount(0);

    await senderPublicKeyInput.fill(bob.publicKey);
    await expect(signatureError).toBeVisible();
    await expect(signatureError).toContainText('Signature could not be verified');
    await expect.poll(() => areaText(decryptOutput)).toBe(plaintext);

    await senderPublicKeyInput.fill('');
    await expect(signatureError).toHaveCount(0);
    await expect(decrypt.locator('.c-alert')).toHaveCount(0);
    await expect.poll(() => areaText(decryptOutput)).toBe(plaintext);

    await decryptPassphraseInput.fill('wrong-passphrase');
    await expect(decryptError).toBeVisible();
    await expect.poll(() => areaText(decryptOutput)).toBe('');
    await decryptPassphraseInput.fill(alicePassphrase);
    await expect(decryptError).toHaveCount(0);
    await expect.poll(() => areaText(decryptOutput)).toBe(plaintext);

    await decryptPrivateKeyInput.fill('-----BEGIN PGP PRIVATE KEY BLOCK-----\ninvalid');
    await expect(decryptError).toBeVisible();
    await expect.poll(() => areaText(decryptOutput)).toBe('');
    await decryptPrivateKeyInput.fill(alice.privateKey);
    await expect(decryptError).toHaveCount(0);
    await expect.poll(() => areaText(decryptOutput)).toBe(plaintext);

    await publicKeyInput.fill('-----BEGIN PGP PUBLIC KEY BLOCK-----\ninvalid');
    await expect(encryptedError).toBeVisible();
    await expect.poll(() => areaText(encryptOutput)).toBe('');
    await publicKeyInput.fill(alice.publicKey);
    await expect(encryptedError).toHaveCount(0);
    await expect.poll(() => areaText(encryptOutput)).toContain('-----BEGIN PGP MESSAGE-----');

    await signingPassphraseInput.fill('wrong-passphrase');
    await expect(encryptedError).toBeVisible();
    await expect.poll(() => areaText(encryptOutput)).toBe('');
    await signingPassphraseInput.fill(senderPassphrase);
    await expect(encryptedError).toHaveCount(0);
    await expect.poll(async () => {
      const armored = await areaText(encryptOutput);
      if (!armored.startsWith('-----BEGIN PGP MESSAGE-----')) {
        return null;
      }
      try {
        const result = await decryptInNode(armored, alice.privateKey, alicePassphrase, sender.publicKey);
        return result.data === plaintext && result.signed && result.verified;
      } catch {
        return false;
      }
    }).toBe(true);
  });

  test('encrypts unsigned text and decrypts with an unencrypted key and optional verification key', async ({ page }) => {
    await page.goto('/pgp-encryption');

    const encrypt = card(page, 'Encrypt');
    const decrypt = card(page, 'Decrypt');
    const textInput = encrypt.getByLabel('Your text:', { exact: true });
    const publicKeyInput = encrypt.getByLabel('Target public key:', { exact: true });
    const encryptOutput = encrypt.getByTestId('area-content');
    const decryptMessageInput = decrypt.getByLabel('Your PGP Message to decrypt:', { exact: true });
    const decryptPrivateKeyInput = decrypt.getByLabel('Your private key:', { exact: true });
    const decryptOutput = decrypt.getByTestId('area-content');
    const encryptedError = alertWithTitle(encrypt, 'Error while encrypting');
    const decryptError = alertWithTitle(decrypt, 'Error while decrypting');

    const plaintext = 'Unsigned PGP payload';
    await textInput.fill(plaintext);
    await publicKeyInput.fill(bob.publicKey);
    await expect.poll(async () => {
      const armored = await areaText(encryptOutput);
      if (!armored.startsWith('-----BEGIN PGP MESSAGE-----')) {
        return null;
      }
      try {
        const result = await decryptInNode(armored, bob.privateKey, '');
        return result.data === plaintext && !result.signed;
      } catch {
        return false;
      }
    }).toBe(true);
    await expect(encryptedError).toHaveCount(0);

    const encryptedUnsigned = await areaText(encryptOutput);
    await decryptMessageInput.fill(encryptedUnsigned);
    await decryptPrivateKeyInput.fill(bob.privateKey);
    await expect.poll(() => areaText(decryptOutput)).toBe(plaintext);
    await expect(decrypt.locator('.c-alert')).toHaveCount(0);

    await decrypt.locator('summary', { hasText: 'Signing public key (optional)' }).click();
    await decrypt.getByLabel('Sender public key:', { exact: true }).fill(sender.publicKey);
    await expect.poll(() => areaText(decryptOutput)).toBe(plaintext);
    await expect(decrypt.locator('.c-alert')).toHaveCount(0);

    await decryptPrivateKeyInput.fill('-----BEGIN PGP PRIVATE KEY BLOCK-----\ninvalid');
    await expect(decryptError).toBeVisible();
    await expect.poll(() => areaText(decryptOutput)).toBe('');
    await decryptPrivateKeyInput.fill(bob.privateKey);
    await expect(decryptError).toHaveCount(0);
    await expect.poll(() => areaText(decryptOutput)).toBe(plaintext);

    await decryptMessageInput.fill(encryptedUnsigned.replace('PGP MESSAGE', 'PGP MESSAGE\ncorrupted'));
    await expect(decryptError).toBeVisible();
    await expect.poll(() => areaText(decryptOutput)).toBe('');
    await decryptMessageInput.fill(encryptedUnsigned);
    await expect(decryptError).toHaveCount(0);
    await expect.poll(() => areaText(decryptOutput)).toBe(plaintext);
  });
});