import { type Page, expect, test } from '@playwright/test';

const fixture = {
  "text": {
    "secret": "text-secret-key",
    "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJhbGljZSIsIm5hbWUiOiJBbGljZSBFeGFtcGxlIiwiaWF0IjoxNzAwMDAwMDAwLCJleHAiOjE3MDAwMDM2MDAsImFkbWluIjp0cnVlLCJyb2xlcyI6WyJhZG1pbiIsInVzZXIiXSwicHJvZmlsZSI6eyJjaXR5IjoiUGFyaXMiLCJ6aXAiOiI3NTAwMSJ9fQ.qJK9hklOUM9U9__Fmnpjg1SWGfMv7l8VrBtpwa_PX3k"
  },
  "base64": {
    "secret": "c3VwZXItc2VjcmV0LWtleQ==",
    "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJhbGljZSIsIm5hbWUiOiJBbGljZSBFeGFtcGxlIiwiaWF0IjoxNzAwMDAwMDAwLCJleHAiOjE3MDAwMDM2MDAsImFkbWluIjp0cnVlLCJyb2xlcyI6WyJhZG1pbiIsInVzZXIiXSwicHJvZmlsZSI6eyJjaXR5IjoiUGFyaXMiLCJ6aXAiOiI3NTAwMSJ9fQ.2GqVESVtyYip8kJYRBFlGx9Qbq0j8czSPi6-Tui2r2s"
  },
  "hex": {
    "secret": "00112233445566778899aabbccddeeff",
    "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJhbGljZSIsIm5hbWUiOiJBbGljZSBFeGFtcGxlIiwiaWF0IjoxNzAwMDAwMDAwLCJleHAiOjE3MDAwMDM2MDAsImFkbWluIjp0cnVlLCJyb2xlcyI6WyJhZG1pbiIsInVzZXIiXSwicHJvZmlsZSI6eyJjaXR5IjoiUGFyaXMiLCJ6aXAiOiI3NTAwMSJ9fQ.HvC8qzuner5PxfvSXYAkkHiNLuheaupSIm_DgTZYq4c"
  },
  "jwk": {
    "secret": "{\"kty\": \"oct\", \"k\": \"andrLXNlY3JldC1rZXk\"}",
    "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJhbGljZSIsIm5hbWUiOiJBbGljZSBFeGFtcGxlIiwiaWF0IjoxNzAwMDAwMDAwLCJleHAiOjE3MDAwMDM2MDAsImFkbWluIjp0cnVlLCJyb2xlcyI6WyJhZG1pbiIsInVzZXIiXSwicHJvZmlsZSI6eyJjaXR5IjoiUGFyaXMiLCJ6aXAiOiI3NTAwMSJ9fQ.n-yc-M1_VY7xQRxZmm_IriCWkqctT34BWiusZY6QZ8c"
  },
  "pem": {
    "secret": "-----BEGIN PUBLIC KEY-----\nMIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEA0D0+BN+cu4EMS7MX11xW\nfj48hV6J91lUVSOxY0S23HoNOo0dbOaNBtXYANuLBWOwn1PNOxoH800xGt466lpn\nIqGnhEm1Ll4Uxbu8yQ1Cp9GQwZQ1yH+407SjXFgIpYQ0aby5/CmtpqZTtHy8M97r\nUaYwVTuWIiAXoztDX3ezXufAM5v071QxSa757D4bVTCyraE1A8gyECD5Gvc2FGze\neVcW1SZ7/RwMplS/xd75k8kyL7KrGItlsjKgGAqk65lkLRxsYUHsCssdzDZPsu9q\nQtHDe23hXgV16FiZg8TYwUdyeTlyN+cBUqwwdcjvXtUX1BuCdj4zksPeHUbUJnKu\nywIDAQAB\n-----END PUBLIC KEY-----\n",
    "token": "eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJhbGljZSIsIm5hbWUiOiJBbGljZSBFeGFtcGxlIiwiaWF0IjoxNzAwMDAwMDAwLCJleHAiOjE3MDAwMDM2MDAsImFkbWluIjp0cnVlLCJyb2xlcyI6WyJhZG1pbiIsInVzZXIiXSwicHJvZmlsZSI6eyJjaXR5IjoiUGFyaXMiLCJ6aXAiOiI3NTAwMSJ9fQ.nMi7VY6spzvvpan69hU3ggSDWE6h8nOVwkLrlX2-tSvvotEVNvr1CdBjf1rXLe8SxBCsQncPccLgOrcmUNxIXm4hSqLoB1simqKtx01CoQmTAZAWKUB7qIJX_Uy_N1oN9fjcG_8jHdMuwESYtrU_wprR6xqWQXw6f9tj3Bnfh2z6APA03LNz39XowPeir2UBrx__cPG0xRcdnc5Sy5_aQkXp87r-8ZbS0LR8cxF5x-KAT5gQowjpeVE2SbFRLNhFHYfqZ1Ab4o0D4kdzzo-OoCHdmDS7GIFzTClj_S43QlcXcvZzgFBqexAtADz-i-trKBcsq3UVWXd3zl_MewViTw"
  },
  "defaultSecret": "your-256-bit-secret"
} as const;

const jwtInput = (page: Page) => page.getByLabel('JWT to decode', { exact: true });
const secretInput = (page: Page) => page.getByLabel('Secret or Public Key (SPKI or JWK)', { exact: true });
const successAlert = (page: Page) => page.locator('.n-alert');
const errorAlert = (page: Page) => page.locator('.c-alert');

async function chooseEncoding(page: Page, label: string) {
  await page.locator('.c-select-input').click();
  const option = page.locator('.c-select-dropdown-option:visible').getByText(label, { exact: true });
  await expect(option).toHaveCount(1);
  await option.click();
  await expect(page.locator('.c-select-input')).toHaveText(label);
}

test.describe('Tool - JWT parser', () => {
  test('decodes the default token, reports invalid tokens and shows custom claims', async ({ page }) => {
    await page.goto('/jwt-parser');
    const table = page.locator('table');
    await expect(table).toBeVisible();
    await expect(table).toContainText('HS256');
    await expect(table).toContainText('HMAC using SHA-256');
    await expect(table).toContainText('John Doe');
    await expect(table).toContainText('1516239022');
    await expect(table).toContainText('2018');

    await secretInput(page).fill(fixture.defaultSecret);
    await expect(successAlert(page)).toContainText('Signature verified');
    await expect(errorAlert(page)).toHaveCount(0);

    await jwtInput(page).fill('not-a-jwt');
    await expect(page.getByText('Invalid JWT', { exact: true })).toBeVisible();
    await expect(page.locator('table')).toHaveCount(0);

    await jwtInput(page).fill('');
    await expect(page.getByText('Invalid JWT', { exact: true })).toBeVisible();
    await expect(page.locator('table')).toHaveCount(0);

    await jwtInput(page).fill(fixture.text.token);
    await expect(page.locator('table')).toBeVisible();
    for (const text of [
      'alice',
      'Alice Example',
      '1700000000',
      '1700003600',
      'admin',
      'admin,user',
      '2023',
      'Paris',
    ]) {
      await expect(page.locator('table')).toContainText(text);
    }
  });

  test('verifies tokens for every secret encoding and reports wrong secrets and malformed keys', async ({ page }) => {
    await page.goto('/jwt-parser');
    const cases = [
      { label: 'Secret - Raw Text', secret: fixture.text.secret, token: fixture.text.token },
      { label: 'Secret - Hex Array', secret: fixture.hex.secret, token: fixture.hex.token },
      { label: 'Secret - Base64', secret: fixture.base64.secret, token: fixture.base64.token },
      { label: 'JWK Key', secret: fixture.jwk.secret, token: fixture.jwk.token },
      { label: 'PEM Public Key', secret: fixture.pem.secret, token: fixture.pem.token },
    ] as const;

    for (const item of cases) {
      await chooseEncoding(page, item.label);
      await jwtInput(page).fill(item.token);
      await secretInput(page).fill('definitely-wrong-secret');
      await expect(errorAlert(page)).toContainText('Key or secret or verification error:');
      await expect(successAlert(page)).toHaveCount(0);

      await secretInput(page).fill(item.secret);
      await expect(successAlert(page)).toContainText('Signature verified');
      await expect(errorAlert(page)).toHaveCount(0);
    }

    await chooseEncoding(page, 'Secret - Base64');
    await secretInput(page).fill('%%%');
    await expect(errorAlert(page)).toContainText("Cannot parse '%%%' as 'base64'");

    await chooseEncoding(page, 'Secret - Hex Array');
    await secretInput(page).fill('zz');
    await expect(errorAlert(page)).toContainText("Cannot parse 'zz' as 'hex'");
    await expect(successAlert(page)).toHaveCount(0);

    await chooseEncoding(page, 'JWK Key');
    await secretInput(page).fill('{bad');
    await expect(errorAlert(page)).toContainText('Key or secret or verification error:');
    await expect(successAlert(page)).toHaveCount(0);

    await chooseEncoding(page, 'PEM Public Key');
    await secretInput(page).fill('not a public key');
    await expect(errorAlert(page)).toContainText('Key or secret or verification error:');
    await expect(successAlert(page)).toHaveCount(0);
  });
});
