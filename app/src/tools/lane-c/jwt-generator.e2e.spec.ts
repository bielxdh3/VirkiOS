import { type Locator, type Page, expect, test } from '@playwright/test';
import { decodeProtectedHeader, importJWK, jwtVerify } from 'jose';

const formItem = (page: Page, label: string) =>
  page
    .locator('.n-form-item')
    .filter({ has: page.locator('.n-form-item-label').getByText(label, { exact: true }) });

const card = (page: Page, title: string) =>
  page
    .locator('.c-card')
    .filter({ has: page.locator('.c-card-title', { hasText: title }) })
    .first();

const generatedCard = (page: Page) => card(page, 'Generated JWT Token');
const algorithmSelect = (page: Page) => page.locator('.c-select-input').first();
const encodingSelect = (page: Page) => card(page, 'Token Secret').locator('.c-select-input');
const secretInput = (page: Page) => card(page, 'Token Secret').locator('.c-input-text input');
const payloadInput = (page: Page) => page.getByLabel('Payload:', { exact: true });

const normalize = (text: string) => text.replace(/\u00a0/g, ' ').replace(/\r/g, '').trim();

async function chooseOption(page: Page, select: Locator, label: string) {
  await expect(page.locator('.c-select-dropdown-option:visible')).toHaveCount(0);
  await select.click();
  const option = page.locator('.c-select-dropdown-option:visible').getByText(label, { exact: true });
  await expect(option).toHaveCount(1);
  await option.click();
  await expect(page.locator('.c-select-dropdown-option:visible')).toHaveCount(0);
  await expect(select).toContainText(label);
}

async function outputText(page: Page) {
  const area = generatedCard(page).getByTestId('area-content');
  if ((await area.count()) === 0) {
    return '';
  }
  return normalize(await area.innerText());
}

async function headerOutput(page: Page) {
  const text = normalize(await card(page, 'Token Content').getByTestId('area-content').innerText());
  return JSON.parse(text);
}

const DEFAULT_PAYLOAD = { sub: '1234567890', name: 'John Doe', iat: 1516239022 };
const CUSTOM_PAYLOAD = { sub: 'user-1', roles: ['admin', 'ops'], active: true, attempts: 3 };

const TEXT_SECRET = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
const HEX_SECRET = '00112233445566778899aabbccddeeff'.repeat(4);
const BASE64_SECRET = 'AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8gISIjJCUmJygpKissLS4vMDEyMzQ1Njc4OTo7PD0+Pw==';

const tokens = {
  text: {
    HS256: 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyfQ.N0GjMgMF-V2xzUMYcEaQR0fm5ZZ5HS-juBrSvstnzmY',
    HS384: 'eyJhbGciOiJIUzM4NCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyfQ.B35QACESsbz2DnSBIzsyM3Wtfmjjt5Xz-dYDDulHWMkRE9MIUDKxVHudTkK-mLdk',
    HS512: 'eyJhbGciOiJIUzUxMiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyfQ.245N9MMBGB_O0uh61NwkEJZi7bmZOndKqjU000CuyM7PIXYG4Ua-f_0KuY-7ZTvKSLm9TLxNlvCSLtdRs2Tvfw',
  },
  hex: {
    HS256: 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyfQ.VbWRSzZboAYBGLsBAtw2dPWx-hCBUd_zl7j3eNUc5TA',
    HS384: 'eyJhbGciOiJIUzM4NCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyfQ.iAx-EZrr3rjsxz13C047C5fzMODmodFiRzMlZHKmXcgDwlg7VxJhoIQMY5pCWBuS',
    HS512: 'eyJhbGciOiJIUzUxMiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyfQ.qBrdUlMs_ae_DWdoNkQZzY4TYf7fXV2SZ5rMBtxPL_2OnxpIYwpjCYOjptI7DosdLFPW4fdUuklkMWxEybPbEw',
  },
  base64: {
    HS256: 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyfQ.eH9Velwz9MCpnaTC1TNnTkC5uGkiKE00_UZjC2rnhYk',
    HS384: 'eyJhbGciOiJIUzM4NCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyfQ.RBtyvGjUnanCqZjK47FVbDdXn8x5YCnjIf5hy4XKELW7wQ8EVQcPk0tjSjd8jv3B',
    HS512: 'eyJhbGciOiJIUzUxMiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyfQ.fzWavW9cRcugptH2zz3-yZNZX_Ct11dVMlRpJ3VbublNIm-GPaD2KB16yPAAGw5PU7IrDEc-i1o-L0aRxpJp8Q',
  },
};

const CUSTOM_TOKEN = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ1c2VyLTEiLCJyb2xlcyI6WyJhZG1pbiIsIm9wcyJdLCJhY3RpdmUiOnRydWUsImF0dGVtcHRzIjozfQ.O5dE3unMdW3POscxso9m2cWBEIzlXzR9y6NiG9vqfS0';

const symmetricAlgorithms = [
  { alg: 'HS256', label: 'HS256: HMAC-SHA256', keyDesc: '256 bit (32 byte) secret', verify: 'HMAC-SHA256' },
  { alg: 'HS384', label: 'HS384: HMAC-SHA384', keyDesc: '384 bit (48 byte) secret', verify: 'HMAC-SHA384' },
  { alg: 'HS512', label: 'HS512: HMAC-SHA512', keyDesc: '512 bit (64 byte) secret', verify: 'HMAC-SHA512' },
] as const;

const encodingCases = [
  { label: 'Raw Text', secret: TEXT_SECRET, tokens: tokens.text },
  { label: 'Hex Array', secret: HEX_SECRET, tokens: tokens.hex },
  { label: 'Base64', secret: BASE64_SECRET, tokens: tokens.base64 },
] as const;

const asymmetricAlgorithms = [
  { alg: 'ES256', label: 'ES256: ECDSA-SHA256', keyDesc: 'NIST P-256 elliptic curve key', verify: 'ECDSA-SHA256', kty: 'EC' },
  { alg: 'ES256K', label: 'ES256K: ECDSA-SHA256(secp256k1)', keyDesc: 'secp256k1 elliptic curve key', verify: 'ECDSA-SHA256(secp256k1)', kty: 'EC' },
  { alg: 'ES384', label: 'ES384: ECDSA-SHA384', keyDesc: 'NIST P-384 elliptic curve key', verify: 'ECDSA-SHA384', kty: 'EC' },
  { alg: 'ES512', label: 'ES512: ECDSA-SHA512', keyDesc: 'NIST P-521 elliptic curve key', verify: 'ECDSA-SHA512', kty: 'EC' },
  { alg: 'PS256', label: 'PS256: RSA-PSS-SHA256', keyDesc: 'RSA key of at least 2048 bit modulus length', verify: 'RSA-PSS-SHA256', kty: 'RSA' },
  { alg: 'PS384', label: 'PS384: RSA-PSS-SHA384', keyDesc: 'RSA key of at least 2048 bit modulus length', verify: 'RSA-PSS-SHA384', kty: 'RSA' },
  { alg: 'PS512', label: 'PS512: RSA-PSS-SHA512', keyDesc: 'RSA key of at least 2048 bit modulus length', verify: 'RSA-PSS-SHA512', kty: 'RSA' },
  { alg: 'RS256', label: 'RS256: RSA-SHA256', keyDesc: 'RSA key of at least 2048 bit modulus length', verify: 'RSA-SHA256', kty: 'RSA' },
  { alg: 'RS384', label: 'RS384: RSA-SHA384', keyDesc: 'RSA key of at least 2048 bit modulus length', verify: 'RSA-SHA384', kty: 'RSA' },
  { alg: 'RS512', label: 'RS512: RSA-SHA512', keyDesc: 'RSA key of at least 2048 bit modulus length', verify: 'RSA-SHA512', kty: 'RSA' },
] as const;

test.describe('Tool - JWT generator', () => {
  test('generates deterministic tokens for every HMAC algorithm and secret encoding', async ({ page }) => {
    await page.goto('/jwt-generator');
    await expect.poll(() => headerOutput(page)).toEqual({ alg: 'HS512', typ: 'JWT' });

    for (const algorithm of symmetricAlgorithms) {
      await chooseOption(page, algorithmSelect(page), algorithm.label);
      await expect(formItem(page, 'Description:')).toContainText(
        `${algorithm.alg}: ${algorithm.keyDesc} (verify with ${algorithm.verify})`,
      );
      await expect.poll(() => headerOutput(page)).toEqual({ alg: algorithm.alg, typ: 'JWT' });

      for (const encoding of encodingCases) {
        await chooseOption(page, encodingSelect(page), encoding.label);
        await secretInput(page).fill(encoding.secret);
        await secretInput(page).blur();
        await expect.poll(() => outputText(page)).toBe(encoding.tokens[algorithm.alg]);
      }
    }
  });

  test('generates verifiable keys and tokens for every asymmetric algorithm', async ({ page }) => {
    await page.goto('/jwt-generator');

    for (const algorithm of asymmetricAlgorithms) {
      await chooseOption(page, algorithmSelect(page), algorithm.label);
      await expect(formItem(page, 'Description:')).toContainText(
        `${algorithm.alg}: ${algorithm.keyDesc} (verify with ${algorithm.verify})`,
      );

      let lastError = '';
      await expect
        .poll(
          async () => {
            try {
              const publicJwkInput = formItem(page, 'Public Key (JWK):').locator('textarea');
              if ((await publicJwkInput.count()) === 0) {
                return '';
              }
              const publicJwkText = await publicJwkInput.inputValue();
              if (!publicJwkText.trim()) {
                return '';
              }
              const error = generatedCard(page).locator('.c-alert');
              if ((await error.count()) > 0) {
                const errorText = normalize(await error.innerText());
                lastError = errorText;
                return `error: ${errorText}`;
              }
              const token = await outputText(page);
              if (!token) {
                return '';
              }
              const key = await importJWK(JSON.parse(publicJwkText), algorithm.alg);
              const { payload } = await jwtVerify(token, key, { algorithms: [algorithm.alg] });
              const header = decodeProtectedHeader(token);
              if (header.alg !== algorithm.alg) {
                return '';
              }
              lastError = '';
              return JSON.stringify(payload);
            } catch (error: any) {
              lastError = String(error);
              return '';
            }
          },
          { timeout: 30000 },
        )
        .toBe(JSON.stringify(DEFAULT_PAYLOAD));

      expect(lastError).toBe('');
      await expect.poll(() => headerOutput(page)).toEqual({ alg: algorithm.alg, typ: 'JWT' });

      const publicPem = await formItem(page, 'Public Key (PEM):').locator('textarea').inputValue();
      const privatePem = await formItem(page, 'Private Key (PEM):').locator('textarea').inputValue();
      const publicJwk = JSON.parse(await formItem(page, 'Public Key (JWK):').locator('textarea').inputValue());
      const privateJwk = JSON.parse(await formItem(page, 'Private Key (JWK):').locator('textarea').inputValue());

      expect(publicPem).toContain('-----BEGIN PUBLIC KEY-----');
      expect(privatePem).toContain('-----BEGIN PRIVATE KEY-----');
      expect(publicJwk.kty).toBe(algorithm.kty);
      expect(privateJwk.kty).toBe(algorithm.kty);
    }
  });

  test('reports invalid secrets, payload and existing tokens clearly and recovers', async ({ page }) => {
    await page.goto('/jwt-generator');
    await chooseOption(page, algorithmSelect(page), 'HS256: HMAC-SHA256');
    await expect(formItem(page, 'Description:')).toContainText('HS256: 256 bit (32 byte) secret');

    await secretInput(page).fill(TEXT_SECRET);
    await secretInput(page).blur();
    await expect.poll(() => outputText(page)).toBe(tokens.text.HS256);

    await chooseOption(page, encodingSelect(page), 'Base64');
    await secretInput(page).fill('%%%');
    await secretInput(page).blur();
    await expect(generatedCard(page).locator('.c-alert')).toContainText("Cannot parse '%%%' as 'base64'");
    await expect(generatedCard(page).getByTestId('area-content')).toHaveCount(0);

    await secretInput(page).fill(BASE64_SECRET);
    await secretInput(page).blur();
    await expect(generatedCard(page).locator('.c-alert')).toHaveCount(0);
    await expect.poll(() => outputText(page)).toBe(tokens.base64.HS256);

    await chooseOption(page, encodingSelect(page), 'Hex Array');
    await secretInput(page).fill('zz');
    await secretInput(page).blur();
    await expect(generatedCard(page).locator('.c-alert')).toContainText("Cannot parse 'zz' as 'hex'");

    await secretInput(page).fill(HEX_SECRET);
    await secretInput(page).blur();
    await expect.poll(() => outputText(page)).toBe(tokens.hex.HS256);

    await payloadInput(page).fill('{bad');
    await payloadInput(page).blur();
    await expect(page.locator('.c-input-text.error .feedback')).toContainText('Invalid JSON string');
    await expect(generatedCard(page).locator('.c-alert')).toBeVisible();

    await chooseOption(page, encodingSelect(page), 'Raw Text');
    await secretInput(page).fill(TEXT_SECRET);
    await secretInput(page).blur();
    await payloadInput(page).fill("{ sub: 'user-1', roles: ['admin', 'ops'], active: true, attempts: 3 }");
    await payloadInput(page).blur();
    await expect(page.locator('.c-input-text.error .feedback')).toHaveCount(0);
    await expect(generatedCard(page).locator('.c-alert')).toHaveCount(0);
    await expect.poll(() => outputText(page)).toBe(CUSTOM_TOKEN);

    await page.getByText('Click to input a existing JWT token to modify', { exact: true }).click();
    const existingToken = page.getByPlaceholder('Paste your JWT token to edit...', { exact: true });
    await existingToken.fill('not-a-jwt');
    await existingToken.blur();
    await expect(page.locator('.c-card').first().locator('.c-alert')).toContainText('Invalid token specified');

    await existingToken.fill(CUSTOM_TOKEN);
    await existingToken.blur();
    await expect(page.locator('.c-card').first().locator('.c-alert')).toHaveCount(0);
    expect(JSON.parse(await payloadInput(page).inputValue())).toEqual(CUSTOM_PAYLOAD);
    await expect(algorithmSelect(page)).toContainText('HS256: HMAC-SHA256');
    await expect.poll(() => outputText(page)).toBe(CUSTOM_TOKEN);
  });
});