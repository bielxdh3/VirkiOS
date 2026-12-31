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
    let wrongPassphraseRejected = false;
    if (passphrase) {
      try {
        wrongPassphraseRejected = !pki.decryptRsaPrivateKey(privateKeyPem, `${passphrase}-wrong`);
      } catch {
        wrongPassphraseRejected = true;
      }
    }
    const extensionRequest = csr.attributes.find((attribute) => attribute.name === 'extensionRequest') as
      | { extensions?: Array<{ name: string; altNames?: Array<{ type: number; value?: string; ip?: string }> }> }
      | undefined;
    const subjectAlternativeNames = extensionRequest?.extensions?.find((extension) => extension.name === 'subjectAltName')
      ?.altNames?.map(({ type, value, ip }) => {
        if (type === 7 && value) {
          return { type, value: undefined, ip: Array.from(value, (octet) => octet.charCodeAt(0)).join('.') };
        }
        return { type, value, ip };
      }) ?? [];
    return {
      signatureValid: csr.verify(),
      subject: csr.subject.attributes.map(({ name, value }) => ({ name, value })),
      subjectAlternativeNames,
      publicBits: publicKey.n.bitLength(),
      privateBits: privateKey.n.bitLength(),
      keyPairMatches: publicKey.n.compareTo(privateKey.n) === 0 && publicKey.e.compareTo(privateKey.e) === 0,
      encryptedPrivateKey: wrongPassphraseRejected,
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

  const bits = page.getByRole('spinbutton', { name: 'RSA Bits:', exact: true });
  await expect(bits).toHaveAttribute('aria-valuemin', '256');
  await expect(bits).toHaveAttribute('aria-valuemax', '16384');
  await bits.fill('512');
  await bits.press('Enter');
  await expect(bits).toHaveAttribute('aria-valuenow', '512');
  const commonName = page.getByRole('textbox', { name: 'Common Name/Domain Name:', exact: true });
  await commonName.fill('ci.example.test');
  await page.getByRole('textbox', { name: 'Country:', exact: true }).fill('US');
  await page.getByRole('textbox', { name: 'State:', exact: true }).fill('California');
  await page.getByRole('textbox', { name: 'City:', exact: true }).fill('San Francisco');
  await page.getByRole('textbox', { name: 'Organization Name:', exact: true }).fill('Virki QA');
  await page.getByRole('textbox', { name: 'Organization Unit:', exact: true }).fill('Platform');
  await page.getByRole('textbox', { name: 'Contact Email:', exact: true }).fill('admin@example.test');
  await page.getByRole('textbox', { name: 'Subject Alternative Names:', exact: true }).fill(
    'api.example.test\n127.0.0.1\nops@example.test\nhttps://example.test',
  );

  await page.getByRole('button', { name: 'Refresh CSR', exact: true }).click();
  await expect.poll(() => inspectOutput(page)).toEqual({
    signatureValid: true,
    subject: [
      { name: 'commonName', value: 'ci.example.test' },
      { name: 'countryName', value: 'US' },
      { name: 'stateOrProvinceName', value: 'California' },
      { name: 'localityName', value: 'San Francisco' },
      { name: 'organizationName', value: 'Virki QA' },
      { name: 'organizationalUnitName', value: 'Platform' },
      { name: 'emailAddress', value: 'admin@example.test' },
    ],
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
    subject: [
      { name: 'commonName', value: 'ci.example.test' },
      { name: 'countryName', value: 'US' },
      { name: 'stateOrProvinceName', value: 'California' },
      { name: 'localityName', value: 'San Francisco' },
      { name: 'organizationName', value: 'Virki QA' },
      { name: 'organizationalUnitName', value: 'Platform' },
      { name: 'emailAddress', value: 'admin@example.test' },
    ],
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
