import forge from 'node-forge';
import { expect, test, type Page } from '@playwright/test';

const { pki } = forge;

async function inspectOutput(page: Page, passphrase?: string) {
  const outputs = page.getByTestId('area-content');
  const [csrPem, publicKeyPem, privateKeyPem] = await Promise.all(
    [0, 1, 2].map(async (index) => (await outputs.nth(index).textContent()) ?? ''),
  );
  try {
    const csr = pki.certificationRequestFromPem(csrPem);
    const publicKey = pki.publicKeyFromPem(publicKeyPem);
    const privateKey = passphrase
      ? pki.decryptRsaPrivateKey(privateKeyPem, passphrase)
      : pki.privateKeyFromPem(privateKeyPem);
    if (!privateKey) {
      return null;
    }
    const extensionRequest = csr.attributes.find((attribute) => attribute.name === 'extensionRequest') as
      | { extensions?: Array<{ name: string; altNames?: Array<{ type: number; value?: string; ip?: string }> }> }
      | undefined;
    const subjectAlternativeNames = extensionRequest?.extensions?.find((extension) => extension.name === 'subjectAltName')
      ?.altNames?.map(({ type, value, ip }) => ({ type, value, ip })) ?? [];
    return {
      signatureValid: csr.verify(),
      commonName: csr.subject.getField('CN')?.value,
      organization: csr.subject.getField('O')?.value,
      subjectAlternativeNames,
      publicBits: publicKey.n.bitLength(),
      privateBits: privateKey.n.bitLength(),
      keyPairMatches: publicKey.n.compareTo(privateKey.n) === 0 && publicKey.e.compareTo(privateKey.e) === 0,
      encryptedPrivateKey: privateKeyPem.includes('Proc-Type: 4,ENCRYPTED'),
    };
  }
  catch {
    return null;
  }
}

test('csr-generator: issued PEM blocks parse to the exact subject and matching RSA key pair', async ({ page }) => {
  await page.goto('/csr-generator');
  const outputs = page.getByTestId('area-content');
  await expect(outputs).toHaveCount(3);

  const bits = page.locator('.tool-content .n-input-number input');
  await bits.fill('512');
  await bits.press('Enter');
  const commonName = page.getByRole('textbox', { name: 'Common Name/Domain Name:', exact: true });
  await commonName.fill('ci.example.test');
  await page.getByRole('textbox', { name: 'Organization Name:', exact: true }).fill('Virki QA');
  await page.getByRole('textbox', { name: 'Subject Alternative Names:', exact: true }).fill(
    'api.example.test\n127.0.0.1\nops@example.test\nhttps://example.test',
  );

  await page.getByRole('button', { name: 'Refresh CSR', exact: true }).click();
  await expect.poll(() => inspectOutput(page)).toEqual({
    signatureValid: true,
    commonName: 'ci.example.test',
    organization: 'Virki QA',
    subjectAlternativeNames: [
      { type: 2, value: 'api.example.test', ip: undefined },
      { type: 7, value: undefined, ip: '127.0.0.1' },
      { type: 1, value: 'ops@example.test', ip: undefined },
      { type: 6, value: 'https://example.test', ip: undefined },
    ],
    publicBits: 512,
    privateBits: 512,
    keyPairMatches: true,
    encryptedPrivateKey: false,
  });

  const passphrase = 'lane-c fixture passphrase';
  await page.getByLabel('Private Key passphrase:', { exact: true }).fill(passphrase);
  await page.getByRole('button', { name: 'Refresh CSR', exact: true }).click();
  await expect.poll(() => inspectOutput(page, passphrase)).toEqual({
    signatureValid: true,
    commonName: 'ci.example.test',
    organization: 'Virki QA',
    subjectAlternativeNames: [
      { type: 2, value: 'api.example.test', ip: undefined },
      { type: 7, value: undefined, ip: '127.0.0.1' },
      { type: 1, value: 'ops@example.test', ip: undefined },
      { type: 6, value: 'https://example.test', ip: undefined },
    ],
    publicBits: 512,
    privateBits: 512,
    keyPairMatches: true,
    encryptedPrivateKey: true,
  });

  await commonName.fill('');
  await expect(page.getByText('Common Name/Domain Name must not be empty', { exact: true })).toBeVisible();
  await expect(outputs).toHaveCount(0);
});
