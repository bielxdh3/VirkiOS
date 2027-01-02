import { Buffer } from 'node:buffer';
import { createHash, generateKeyPairSync } from 'node:crypto';
import { deflateRawSync } from 'node:zlib';
import forge from 'node-forge';
import samlDefault from '@boxyhq/saml20';
import { type Page, expect, test } from '@playwright/test';

const saml = (samlDefault as unknown as { default?: typeof samlDefault }).default ?? samlDefault;

const { md, pki } = forge;

interface Fixture {
  certPem: string;
  validXml: string;
  expiredXml: string;
  thumbprint: string;
  notBefore: string;
  notOnOrAfter: string;
  assertionId: string;
  expiredNotBefore: string;
  expiredNotOnOrAfter: string;
  expiredAssertionId: string;
}

let fixture: Fixture;

function xmlAttribute(xml: string, name: string) {
  const match = xml.match(new RegExp(`\\b${name}="([^"]+)"`));
  if (!match) {
    throw new Error(`Missing ${name} in fixture`);
  }
  return match[1];
}

function assertionId(xml: string) {
  const match = xml.match(/<(?:[\w-]+:)?Assertion\b[^>]*\bID="([^"]+)"/);
  if (!match) {
    throw new Error('Missing Assertion ID in fixture');
  }
  return match[1];
}

test.beforeAll(async () => {
  const { privateKey, publicKey } = generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs1', format: 'pem' },
  });
  const forgePrivate = pki.privateKeyFromPem(privateKey);
  const forgePublic = pki.publicKeyFromPem(publicKey);
  const cert = pki.createCertificate();
  cert.publicKey = forgePublic;
  cert.serialNumber = '01';
  cert.validity.notBefore = new Date(Date.now() - 86_400_000);
  cert.validity.notAfter = new Date(Date.now() + 86_400_000);
  cert.setSubject([{ name: 'commonName', value: 'idp.example.test' }]);
  cert.setIssuer([{ name: 'commonName', value: 'idp.example.test' }]);
  cert.sign(forgePrivate, md.sha256.create());
  const certPem = pki.certificateToPem(cert);
  const certBody = certPem.replace(/-----BEGIN CERTIFICATE-----|-----END CERTIFICATE-----|\s+/g, '');
  const thumbprint = createHash('sha1').update(Buffer.from(certBody, 'base64')).digest('hex');

  const claims = {
    email: 'ada@example.test',
    raw: {
      email: 'ada@example.test',
      displayName: 'Ada Lovelace',
      role: 'Admin',
    },
  };
  const options = {
    audience: 'https://sp.example.test/acs',
    issuer: 'https://idp.example.test',
    acsUrl: 'https://sp.example.test/acs',
    claims,
    requestId: '_req123',
    privateKey,
    publicKey: certPem,
  };
  const validXml = await saml.createSAMLResponse({ ...options, ttlInMinutes: 10 });
  const expiredXml = await saml.createSAMLResponse({ ...options, ttlInMinutes: -100 });

  fixture = {
    certPem,
    validXml,
    expiredXml,
    thumbprint,
    notBefore: xmlAttribute(validXml, 'NotBefore'),
    notOnOrAfter: xmlAttribute(validXml, 'NotOnOrAfter'),
    assertionId: assertionId(validXml),
    expiredNotBefore: xmlAttribute(expiredXml, 'NotBefore'),
    expiredNotOnOrAfter: xmlAttribute(expiredXml, 'NotOnOrAfter'),
    expiredAssertionId: assertionId(expiredXml),
  };
});

test.describe('Tool - SAML parser', () => {
  const assertionInput = (page: Page) =>
    page.getByPlaceholder('Paste SAML assertion (Base64, DEFLATE, or XML)', { exact: true });
  const publicKeyInput = (page: Page) => page.getByPlaceholder('Public key (optional)', { exact: true });
  const thumbprintInput = (page: Page) => page.getByPlaceholder('Thumbprint (optional)', { exact: true });
  const audienceInput = (page: Page) => page.getByPlaceholder('Audience (optional)', { exact: true });
  const detectButton = (page: Page) =>
    page.getByRole('button', { name: 'Detect, Parse and Validate', exact: true });
  const card = (page: Page, title: string) =>
    page.locator('.c-card-title').filter({ hasText: title }).locator('..');
  const parsedCard = (page: Page) => card(page, 'Parsed SAML Assertion');
  const field = (page: Page, label: string) =>
    parsedCard(page).getByRole('textbox', { name: label, exact: true });

  async function detect(page: Page, input: string) {
    await assertionInput(page).fill(input);
    await detectButton(page).click();
  }

  async function expectParsed(page: Page, notBefore: string, notOnOrAfter: string, expectedAssertionId: string) {
    await expect(parsedCard(page)).toBeVisible();
    await expect(field(page, 'Issuer:')).toHaveValue('https://idp.example.test');
    await expect(field(page, 'Assertion Id:')).toHaveValue(expectedAssertionId);
    await expect(field(page, 'Session Index:')).toHaveValue('_req123');
    await expect(field(page, 'NotBefore:')).toHaveValue(notBefore);
    await expect(field(page, 'NotOnOrAfter:')).toHaveValue(notOnOrAfter);
    await expect(field(page, 'Audience:')).toHaveValue('https://sp.example.test/acs');
  }

  async function expectValid(page: Page, notBefore: string, notOnOrAfter: string, expectedAssertionId: string, rawXml: string) {
    await expectParsed(page, notBefore, notOnOrAfter, expectedAssertionId);
    await expect(field(page, 'Signature Validation Status:')).toHaveValue('Signature & assertion valid');
    await expect(parsedCard(page).locator('.c-alert')).toHaveCount(0);
    const claims = card(page, 'Claims');
    await expect(claims.locator('.n-data-table-tbody tr')).toHaveCount(5);
    await expect(claims).toContainText('ada@example.test');
    await expect(claims).toContainText('Ada Lovelace');
    await expect(claims).toContainText('Admin');
    const rawCard = card(page, 'Raw Assertion');
    const editors = rawCard.locator('.cm-content');
    await expect(editors).toHaveCount(2);
    await expect(editors.nth(0)).toContainText('"issuer": "https://idp.example.test"');
    await expect(editors.nth(0)).toContainText('"audience": "https://sp.example.test/acs"');
    const copyButtons = rawCard.getByRole('button', { name: 'Copy to clipboard', exact: true });
    await expect(copyButtons).toHaveCount(2);
    await copyButtons.nth(1).click();
    await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(rawXml);
  }

  test.beforeEach(async ({ page }) => {
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  });

  test('parses and validates raw XML, Base64 and DEFLATE assertions with a public key or thumbprint', async ({ page }) => {
    await page.goto('/saml-parser');
    await detect(page, fixture.validXml);
    await expectParsed(page, fixture.notBefore, fixture.notOnOrAfter, fixture.assertionId);
    await expect(field(page, 'Signature Validation Status:')).toHaveValue(/publicKey or thumbprint/);
    await expect(parsedCard(page).locator('.c-alert')).toContainText('publicKey or thumbprint are options required');

    const base64 = Buffer.from(fixture.validXml).toString('base64');
    const deflated = deflateRawSync(Buffer.from(fixture.validXml)).toString('base64');

    await publicKeyInput(page).fill(fixture.certPem);
    await detect(page, base64);
    await expectValid(page, fixture.notBefore, fixture.notOnOrAfter, fixture.assertionId, fixture.validXml);

    await publicKeyInput(page).fill('');
    await thumbprintInput(page).fill(fixture.thumbprint);
    await detect(page, deflated);
    await expectValid(page, fixture.notBefore, fixture.notOnOrAfter, fixture.assertionId, fixture.validXml);

    await thumbprintInput(page).fill('0000000000000000000000000000000000000000');
    await detect(page, fixture.validXml);
    await expect(field(page, 'Signature Validation Status:')).toHaveValue(/Validation failed/);
    await expect(parsedCard(page).locator('.c-alert')).toBeVisible();
    await expect(parsedCard(page).locator('.c-alert')).not.toContainText('Signature & assertion valid');
  });

  test('checks audience, rejects supplying both keys, and bypasses expiration for expired assertions', async ({ page }) => {
    await page.goto('/saml-parser');
    await publicKeyInput(page).fill(fixture.certPem);
    await audienceInput(page).fill('https://other.example.test/');
    await detect(page, fixture.validXml);
    await expectParsed(page, fixture.notBefore, fixture.notOnOrAfter, fixture.assertionId);
    await expect(parsedCard(page).locator('.c-alert')).toContainText('Invalid audience');
    await expect(field(page, 'Signature Validation Status:')).toHaveValue(/Invalid audience/);

    await audienceInput(page).fill('https://sp.example.test/acs');
    await detect(page, fixture.validXml);
    await expectValid(page, fixture.notBefore, fixture.notOnOrAfter, fixture.assertionId, fixture.validXml);

    await thumbprintInput(page).fill(fixture.thumbprint);
    await detect(page, fixture.validXml);
    await expect(parsedCard(page).locator('.c-alert')).toContainText('You should provide either cert or certThumbprint, not both');
    await thumbprintInput(page).fill('');
    await detect(page, fixture.validXml);
    await expectValid(page, fixture.notBefore, fixture.notOnOrAfter, fixture.assertionId, fixture.validXml);

    await detect(page, fixture.expiredXml);
    await expectParsed(page, fixture.expiredNotBefore, fixture.expiredNotOnOrAfter, fixture.expiredAssertionId);
    await expect(parsedCard(page).locator('.c-alert')).toContainText('Assertion is expired');
    await expect(field(page, 'Signature Validation Status:')).toHaveValue(/Assertion is expired/);

    const bypassExpiration = page.locator('.n-switch');
    await bypassExpiration.click();
    await expect(bypassExpiration).toHaveClass(/n-switch--active/);
    await detect(page, fixture.expiredXml);
    await expectValid(page, fixture.expiredNotBefore, fixture.expiredNotOnOrAfter, fixture.expiredAssertionId, fixture.expiredXml);
  });

  test('shows clear errors for empty, malformed and non-XML input and recovers on valid XML', async ({ page }) => {
    await page.goto('/saml-parser');

    await detect(page, '');
    await expect(page.locator('.n-alert')).toContainText('Input is empty.');
    await expect(parsedCard(page)).toHaveCount(0);

    await detect(page, 'this is not saml');
    await expect(page.locator('.n-alert')).toContainText('Input is not valid Base64 or DEFLATE or XML.');
    await expect(parsedCard(page)).toHaveCount(0);

    await detect(page, Buffer.from('<root><notAssertion /></root>').toString('base64'));
    await expect(page.locator('.n-alert')).toContainText('Failed to parse SAML assertion.');
    await expect(parsedCard(page)).toHaveCount(0);

    await publicKeyInput(page).fill(fixture.certPem);
    await detect(page, fixture.validXml);
    await expect(page.locator('.n-alert')).toHaveCount(0);
    await expectValid(page, fixture.notBefore, fixture.notOnOrAfter, fixture.assertionId, fixture.validXml);
  });
});