import forge from 'node-forge';
import { type Page, expect, test } from '@playwright/test';

const { asn1, md, pki } = forge;

async function inspectCertificate(page: Page, passphrase?: string) {
  const outputs = page.getByTestId('area-content');
  const [certificatePem, fingerprint, publicKeyPem, privateKeyPem] = await Promise.all(
    [0, 1, 2, 3].map(async (index) => (await outputs.nth(index).textContent()) ?? ''),
  );
  try {
    const certificate = pki.certificateFromPem(certificatePem);
    const publicKey = pki.publicKeyFromPem(publicKeyPem);
    const privateKey = passphrase
      ? pki.decryptRsaPrivateKey(privateKeyPem, passphrase)
      : pki.privateKeyFromPem(privateKeyPem);
    if (!privateKey || !publicKey) {
      return null;
    }
    const certPublicKey = certificate.publicKey as ReturnType<typeof pki.publicKeyFromPem>;
    const signatureValid = certificate.verify(certificate);
    const computedFingerprint =
      md.sha1
        .create()
        .update(asn1.toDer(pki.certificateToAsn1(certificate)).getBytes())
        .digest()
        .toHex()
        .match(/.{2}/g)
        ?.join(':') ?? '';
    const sanExtension = certificate.getExtension('subjectAltName') as
      | { altNames?: Array<{ type: number; value?: string; ip?: unknown }> }
      | undefined;
    const subjectAlternativeNames =
      sanExtension?.altNames?.map(({ type, value, ip }) => {
        if (type === 7) {
          let address = '';
          if (typeof ip === 'string') {
            address =
              ip.includes('.') || ip.includes(':') ? ip : Array.from(ip, (octet) => octet.charCodeAt(0)).join('.');
          } else if (Array.isArray(ip) || ArrayBuffer.isView(ip)) {
            address = Array.from(ip as ArrayLike<number>).join('.');
          }
          return { type, value: address };
        }
        return { type, value };
      }) ?? [];
    return {
      selfSigned: certificate.isIssuer(certificate),
      signatureValid,
      subject: certificate.subject.attributes.map(({ name, value }: { name: string; value: string }) => ({ name, value })),
      issuer: certificate.issuer.attributes.map(({ name, value }: { name: string; value: string }) => ({ name, value })),
      validityDays: Math.round(
        (certificate.validity.notAfter.getTime() - certificate.validity.notBefore.getTime()) / 86_400_000,
      ),
      publicBits: publicKey.n.bitLength(),
      privateBits: privateKey.n.bitLength(),
      keyPairMatches:
        publicKey.n.compareTo(privateKey.n) === 0 &&
        publicKey.e.compareTo(privateKey.e) === 0 &&
        certPublicKey.n.compareTo(publicKey.n) === 0,
      fingerprintMatches: fingerprint === computedFingerprint,
      subjectAlternativeNames,
    };
  } catch {
    return null;
  }
}

test.describe('Tool - X509 certificate generator', () => {
  const outputs = (page: Page) => page.getByTestId('area-content');

  test('generates a self-signed certificate with every subject, SAN, RSA and duration field', async ({ page }) => {
    await page.goto('/x509-certificate-generator');
    await expect(outputs(page)).toHaveCount(4);

    await page.getByRole('textbox', { name: 'Common Name/Domain Name:', exact: true }).fill('ci.example.test');
    await page.getByRole('textbox', { name: 'Organization Name:', exact: true }).fill('Virki QA');
    await page.getByRole('textbox', { name: 'Organizational Unit:', exact: true }).fill('Platform');
    await page.getByRole('textbox', { name: 'State:', exact: true }).fill('California');
    await page.getByRole('textbox', { name: 'City:', exact: true }).fill('San Francisco');
    await page.getByRole('textbox', { name: 'Country:', exact: true }).fill('US');
    await page.getByRole('textbox', { name: 'Contact Email:', exact: true }).fill('admin@example.test');
    await page.getByRole('textbox', { name: 'Subject Alternative Names:', exact: true }).fill(
      'api.example.test\n127.0.0.1\nops@example.test\nhttps://example.test',
    );
    const duration = page.getByRole('spinbutton', { name: 'Duration (days):', exact: true });
    await duration.fill('45');
    await duration.press('Enter');
    const bits = page.getByRole('spinbutton', { name: 'RSA Bits:', exact: true });
    await bits.fill('512');
    await bits.press('Enter');
    await expect(bits).toHaveAttribute('aria-valuenow', '512');

    await page.getByRole('button', { name: 'Refresh Certificate', exact: true }).click();
    const expectedSubject = [
      { name: 'commonName', value: 'ci.example.test' },
      { name: 'countryName', value: 'US' },
      { name: 'stateOrProvinceName', value: 'California' },
      { name: 'localityName', value: 'San Francisco' },
      { name: 'organizationName', value: 'Virki QA' },
      { name: 'organizationalUnitName', value: 'Platform' },
      { name: 'emailAddress', value: 'admin@example.test' },
    ];
    await expect.poll(() => inspectCertificate(page), { timeout: 15_000 }).toEqual({
      selfSigned: true,
      signatureValid: true,
      subject: expectedSubject,
      issuer: expectedSubject,
      validityDays: 45,
      publicBits: 512,
      privateBits: 512,
      keyPairMatches: true,
      fingerprintMatches: true,
      subjectAlternativeNames: [
        { type: 2, value: 'api.example.test' },
        { type: 7, value: '127.0.0.1' },
        { type: 1, value: 'ops@example.test' },
        { type: 6, value: 'https://example.test' },
      ],
    });

    const firstFingerprint = await outputs(page).nth(1).textContent();
    await page.getByRole('button', { name: 'Refresh Certificate', exact: true }).click();
    await expect.poll(async () => (await outputs(page).nth(1).textContent()) !== firstFingerprint).toBe(true);
  });

  test('protects the private key with the passphrase and rejects a wrong one', async ({ page }) => {
    await page.goto('/x509-certificate-generator');
    await expect(outputs(page)).toHaveCount(4);

    const bits = page.getByRole('spinbutton', { name: 'RSA Bits:', exact: true });
    await bits.fill('512');
    await bits.press('Enter');
    const passphrase = 'lane-d fixture passphrase';
    await page.getByLabel('Private Key passphrase:', { exact: true }).fill(passphrase);
    await page.getByRole('button', { name: 'Refresh Certificate', exact: true }).click();

    await expect
      .poll(async () => (await outputs(page).nth(3).textContent()) ?? '', { timeout: 15_000 })
      .toContain('ENCRYPTED PRIVATE KEY');
    const privateKeyPem = (await outputs(page).nth(3).textContent()) ?? '';
    await expect.poll(() => inspectCertificate(page, passphrase), { timeout: 15_000 }).not.toBeNull();
    let wrongRejected = false;
    try {
      wrongRejected = !pki.decryptRsaPrivateKey(privateKeyPem, `${passphrase}-wrong`);
    } catch {
      wrongRejected = true;
    }
    expect(wrongRejected).toBe(true);
  });

  test('rejects an empty common name and hides the certificate', async ({ page }) => {
    await page.goto('/x509-certificate-generator');
    await expect(outputs(page)).toHaveCount(4);
    await page.getByRole('textbox', { name: 'Common Name/Domain Name:', exact: true }).fill('');

    await expect(page.getByText('Common Name/Domain Name must not be empty', { exact: true })).toBeVisible();
    await expect(outputs(page)).toHaveCount(0);
  });
});