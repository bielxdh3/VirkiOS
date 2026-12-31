import { type Page, expect, test } from '@playwright/test';

const fixture = {
  "text": {
    "secret": "text-secret-key",
    "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJhbGljZSIsIm5hbWUiOiJBbGljZSBFeGFtcGxlIiwiaWF0IjoxNzAwMDAwMDAwLCJleHAiOjQxMDI0NDQ4MDAsImFkbWluIjp0cnVlLCJyb2xlcyI6WyJhZG1pbiIsInVzZXIiXSwicHJvZmlsZSI6eyJjaXR5IjoiUGFyaXMiLCJ6aXAiOiI3NTAwMSJ9fQ.Vy7HYYvOZKOwP8-mGP8uwTbvWSsqmWVvC4o9ccog-yg"
  },
  "base64": {
    "secret": "c3VwZXItc2VjcmV0LWtleQ==",
    "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJhbGljZSIsIm5hbWUiOiJBbGljZSBFeGFtcGxlIiwiaWF0IjoxNzAwMDAwMDAwLCJleHAiOjQxMDI0NDQ4MDAsImFkbWluIjp0cnVlLCJyb2xlcyI6WyJhZG1pbiIsInVzZXIiXSwicHJvZmlsZSI6eyJjaXR5IjoiUGFyaXMiLCJ6aXAiOiI3NTAwMSJ9fQ.w7WupkO6RWef_M6fpyfrPgSby9kDVzlr1z9kjritLgQ"
  },
  "hex": {
    "secret": "00112233445566778899aabbccddeeff",
    "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJhbGljZSIsIm5hbWUiOiJBbGljZSBFeGFtcGxlIiwiaWF0IjoxNzAwMDAwMDAwLCJleHAiOjQxMDI0NDQ4MDAsImFkbWluIjp0cnVlLCJyb2xlcyI6WyJhZG1pbiIsInVzZXIiXSwicHJvZmlsZSI6eyJjaXR5IjoiUGFyaXMiLCJ6aXAiOiI3NTAwMSJ9fQ.ndxUOGmQVdFmmUiIMzSMvpBfZn7b42CL3xdG9vOg02k"
  },
  "jwk": {
    "secret": "{\"kty\": \"oct\", \"k\": \"andrLXNlY3JldC1rZXk\"}",
    "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJhbGljZSIsIm5hbWUiOiJBbGljZSBFeGFtcGxlIiwiaWF0IjoxNzAwMDAwMDAwLCJleHAiOjQxMDI0NDQ4MDAsImFkbWluIjp0cnVlLCJyb2xlcyI6WyJhZG1pbiIsInVzZXIiXSwicHJvZmlsZSI6eyJjaXR5IjoiUGFyaXMiLCJ6aXAiOiI3NTAwMSJ9fQ.qQdV0oBd7y6WesY_dspUrajexEO36WdXgtaizUIuN8c"
  },
  "pem": {
    "secret": "-----BEGIN PUBLIC KEY-----\nMIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAncfGbSuXjmYyC35ivxKO\nuvdxn3sncr6y/UFu7uno4a3BP5+N4q/IGuePaAJ2ZnWguonqRt97On4iRKH1uZ0T\npqlftSUPHun0CyUR1/x7dd8sXT22U55VgDBpBguTDrSOh+2+IMFEqsJlHVLuA0W+\nKuSuUMeuDGEMGoA/+ZyMRG+iJQ/TH6kQReMn/Dw24d4VYPia4FaieCQspgz9oqqN\n2GuecQj0hu7NaQ9YcQYKyM3zMB1g19tUuhCYfVM9WGJ8/VbdFaGgdCebVmdYAzZ2\nwSCLSS+ZwolBJMjnE9gmJAgRcRgobaHnCF1NxCaa5m65guGa0L0EmOtGtG1Nw5Ti\nPwIDAQAB\n-----END PUBLIC KEY-----\n",
    "token": "eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJhbGljZSIsIm5hbWUiOiJBbGljZSBFeGFtcGxlIiwiaWF0IjoxNzAwMDAwMDAwLCJleHAiOjQxMDI0NDQ4MDAsImFkbWluIjp0cnVlLCJyb2xlcyI6WyJhZG1pbiIsInVzZXIiXSwicHJvZmlsZSI6eyJjaXR5IjoiUGFyaXMiLCJ6aXAiOiI3NTAwMSJ9fQ.JLkwIyf4lSdg2bfARQPFNnM7anLW-tS4dO_j7L9jbxpU54F0udVVK_9bJOT9NLKhcTXyvZRP4qbhcEqgUdjbDBHKUTERAzF75-w-qHuX6Vq-hPCTMQnCPk0Q9Rfxp2KMA9VFHKzMAOGM15pYhzpSK9lg4wluB9ReKN8EVkBC-1ykgNHDcVlxpLY86_u9Z8tgZaAEXt6yxmaHxuumOMX5Dsh1-Qd-xdICqbSRuz9d3z4KDFSNl5mZIiqJzO4VfTqgt9DF5LI-pydNYOCGGUm4qf1IzWbNnGCAJNDXPXipLlpIWiKaxe471m5DFmqHPoGQuvnj3nMZzTGWEW9P0E_3XA"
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
      '4102444800',
      'admin',
      'admin,user',
      '2023',
      '2100',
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
