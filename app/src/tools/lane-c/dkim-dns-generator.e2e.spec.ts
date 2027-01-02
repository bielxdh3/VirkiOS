import forge from 'node-forge';
import { expect, test, type Page } from '@playwright/test';

const { pki } = forge;

async function inspectOutput(page: Page, expectedBits: number, passphrase?: string) {
  const outputs = page.getByTestId('area-content');
  const [record, publicKeyPem, privateKeyPem] = await Promise.all(
    [0, 1, 2].map(async (index) => ((await outputs.nth(index).textContent()) ?? '').trim()),
  );
  try {
    const publicKey = pki.publicKeyFromPem(publicKeyPem);
    const privateKey = passphrase
      ? pki.decryptRsaPrivateKey(privateKeyPem, passphrase)
      : pki.privateKeyFromPem(privateKeyPem);
    if (!privateKey) {
      return null;
    }
    let wrongPassphraseRejected = false;
    if (passphrase) {
      try {
        wrongPassphraseRejected = !pki.decryptRsaPrivateKey(privateKeyPem, `${passphrase}-wrong`);
      } catch {
        wrongPassphraseRejected = true;
      }
    }
    const encodedPublicKey = publicKeyPem.replace(/-----(BEGIN|END) PUBLIC KEY-----|\s/g, '');
    return {
      recordMatches:
        record === `s1._domainkey.example.test IN TXT "v=DKIM1; k=rsa; p=${encodedPublicKey}"`,
      publicBits: publicKey.n.bitLength(),
      privateBits: privateKey.n.bitLength(),
      keyPairMatches: publicKey.n.compareTo(privateKey.n) === 0 && publicKey.e.compareTo(privateKey.e) === 0,
      encryptedPrivateKey: wrongPassphraseRejected,
    };
  } catch {
    return null;
  }
}

test('dkim-dns-generator: every RSA size and passphrase produce matching exact TXT and PEM output', async ({ page }) => {
  await page.goto('/dkim-dns-generator');
  await page.getByPlaceholder('Enter domain (e.g., example.com)', { exact: true }).fill('example.test');
  await page.getByPlaceholder('Enter selector (e.g., default)', { exact: true }).fill('s1');

  const outputs = page.getByTestId('area-content');
  await expect(outputs).toHaveCount(3);
  const keySize = page.locator('.tool-content .n-select').first();
  const selectSize = async (label: string) => {
    await keySize.click();
    await page.locator('.n-base-select-option:visible').getByText(label, { exact: true }).click();
    await page.getByRole('button', { name: 'Refresh Certificate', exact: true }).click();
  };
  const expectKey = async (bits: number, passphrase?: string) =>
    expect.poll(() => inspectOutput(page, bits, passphrase)).toEqual({
      recordMatches: true,
      publicBits: bits,
      privateBits: bits,
      keyPairMatches: true,
      encryptedPrivateKey: Boolean(passphrase),
    });

  await expectKey(2048);
  await selectSize('1024-bit (Less secure, but faster)');
  await expectKey(1024);
  await selectSize('4096-bit (Stronger security, but slower)');
  await expectKey(4096);

  const passphrase = 'lane-c DKIM fixture passphrase';
  await page.getByPlaceholder('Passphrase', { exact: true }).fill(passphrase);
  await page.getByRole('button', { name: 'Refresh Certificate', exact: true }).click();
  await expectKey(4096, passphrase);
});
