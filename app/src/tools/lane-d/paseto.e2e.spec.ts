import { type Locator, type Page, expect, test } from '@playwright/test';
import { decrypt, verify } from 'paseto-ts/v4';

const card = (page: Page, title: string) =>
  page.locator('.c-card-title').filter({ hasText: title }).first().locator('..');
const formItem = (page: Page, cardTitle: string, label: string) =>
  card(page, cardTitle).locator('.n-form-item').filter({ hasText: label });
const switchFor = (page: Page, cardTitle: string, label: string) =>
  formItem(page, cardTitle, label).getByRole('switch');

async function setSwitch(locator: Locator, checked: boolean) {
  if ((await locator.getAttribute('aria-checked')) !== String(checked)) {
    await locator.click();
  }
  await expect(locator).toHaveAttribute('aria-checked', String(checked));
}

async function readArea(area: Locator) {
  if ((await area.count()) === 0) {
    return '';
  }
  return (await area.first().innerText()).trim();
}

async function readJsonArea(area: Locator): Promise<unknown> {
  const text = await readArea(area);
  if (!text) {
    return null;
  }
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

async function expectJsonArea(area: Locator, expected: unknown) {
  await expect.poll(() => readJsonArea(area)).toEqual(expected);
}

function verifiedPayload(publicKey: string, token: string) {
  try {
    return verify<Record<string, unknown>>(publicKey, token, { validatePayload: false }).payload;
  } catch {
    return null;
  }
}

function hasClaims(payload: Record<string, unknown> | null, subject: string) {
  return payload !== null
    && payload.sub === subject
    && typeof payload.iat === 'string'
    && typeof payload.exp === 'string'
    && payload.exp > payload.iat;
}

function decryptedPayload(localKey: string, token: string) {
  try {
    return decrypt<Record<string, unknown>>(localKey, token, { validatePayload: false }).payload;
  } catch {
    return null;
  }
}

test.describe('Tool - PASETO public signing', () => {
  test('generates keys, signs both claim modes, verifies tokens, rotates keys and reports invalid input', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-01-01T00:00:00Z'));
    await page.goto('/paseto-signing');

    const keyCard = card(page, 'Key Pairs');
    const secretKeyInput = keyCard.getByLabel('Secret Key:', { exact: true });
    const publicKeyInput = keyCard.getByLabel('Public Key:', { exact: true });
    const signing = card(page, 'Signing');
    const payloadInput = signing.getByLabel('Payload:', { exact: true });
    const footerInput = signing.getByLabel('Footer:', { exact: true });
    const tokenInput = card(page, 'Verifying').getByLabel('Token:', { exact: true });
    const signedCard = card(page, 'Signed PASERK Token');
    const signedTokenArea = signedCard.getByTestId('area-content');
    const resultCard = card(page, 'Verification result');

    await expect.poll(() => secretKeyInput.inputValue()).toMatch(/^k4\.secret\./);
    await expect.poll(() => publicKeyInput.inputValue()).toMatch(/^k4\.public\./);
    const initialSecret = await secretKeyInput.inputValue();
    const initialPublic = await publicKeyInput.inputValue();
    await expect.poll(() => readArea(signedTokenArea)).toMatch(/^v4\.public\./);
    await expect(resultCard).toHaveCount(0);

    const payloadText = '{"sub":"alice","name":"Ada"}';
    const footerText = '{"kid":"lane-d"}';
    await payloadInput.fill(payloadText);
    await footerInput.fill(footerText);
    await setSwitch(switchFor(page, 'Signing', 'Add Exp'), false);
    await setSwitch(switchFor(page, 'Signing', 'Add IAT'), false);

    await expect.poll(async () => {
      const token = await readArea(signedTokenArea);
      return token ? verifiedPayload(await publicKeyInput.inputValue(), token) : null;
    }).toEqual({ sub: 'alice', name: 'Ada' });

    const tokenWithoutClaims = await readArea(signedTokenArea);
    await tokenInput.fill(tokenWithoutClaims);
    await expect(resultCard).toBeVisible();
    await expectJsonArea(resultCard.getByTestId('area-content').nth(0), { sub: 'alice', name: 'Ada' });
    await expectJsonArea(resultCard.getByTestId('area-content').nth(1), { kid: 'lane-d' });

    await setSwitch(switchFor(page, 'Signing', 'Add Exp'), true);
    await setSwitch(switchFor(page, 'Signing', 'Add IAT'), true);
    await expect.poll(async () => {
      const token = await readArea(signedTokenArea);
      const payload = token ? verifiedPayload(await publicKeyInput.inputValue(), token) : null;
      return hasClaims(payload, 'alice');
    }).toBe(true);

    const tokenWithClaims = await readArea(signedTokenArea);
    await tokenInput.fill(tokenWithClaims);
    await expect.poll(async () => {
      const payload = (await readJsonArea(resultCard.getByTestId('area-content').nth(0))) as Record<string, unknown> | null;
      return hasClaims(payload, 'alice');
    }).toBe(true);

    const signingValidate = switchFor(page, 'Signing', 'Validate Payload');
    const verifyingValidate = switchFor(page, 'Verifying', 'Validate Payload');
    await setSwitch(signingValidate, false);
    await expect(verifyingValidate).toHaveAttribute('aria-checked', 'false');
    await setSwitch(verifyingValidate, true);
    await expect(signingValidate).toHaveAttribute('aria-checked', 'true');

    await payloadInput.fill('{bad');
    await expect(signing.getByText('Invalid JSON string', { exact: true })).toBeVisible();
    await expect.poll(() => readArea(signedTokenArea)).toBe('');
    await expect(signedCard.locator('.c-alert')).toBeVisible();
    await payloadInput.fill(payloadText);
    await expect.poll(() => readArea(signedTokenArea)).toMatch(/^v4\.public\./);

    await footerInput.fill('{bad');
    await expect(signing.getByText('Invalid JSON string', { exact: true })).toBeVisible();
    await footerInput.fill(footerText);
    await expect.poll(() => readArea(signedTokenArea)).toMatch(/^v4\.public\./);
    await expect(signedCard.locator('.c-alert')).toHaveCount(0);

    const currentToken = await readArea(signedTokenArea);
    await tokenInput.fill('v4.public.invalid');
    await expect(resultCard).toBeVisible();
    await expect(resultCard.locator('.c-alert')).toBeVisible();
    await expect(resultCard.getByTestId('area-content')).toHaveCount(0);
    await tokenInput.fill(currentToken);
    await expect(resultCard.locator('.c-alert')).toHaveCount(0);
    await expect.poll(async () => {
      const payload = (await readJsonArea(resultCard.getByTestId('area-content').nth(0))) as Record<string, unknown> | null;
      return payload?.sub === 'alice';
    }).toBe(true);
    await tokenInput.fill('');
    await expect(card(page, 'Verification result')).toHaveCount(0);

    const tokenBeforeRefresh = await readArea(signedTokenArea);
    await keyCard.getByRole('button', { name: 'Refresh Key', exact: true }).click();
    await expect.poll(() => secretKeyInput.inputValue()).not.toBe(initialSecret);
    await expect.poll(() => publicKeyInput.inputValue()).not.toBe(initialPublic);
    const refreshedSecret = await secretKeyInput.inputValue();
    const refreshedPublic = await publicKeyInput.inputValue();
    await tokenInput.fill(tokenBeforeRefresh);
    await expect(resultCard.locator('.c-alert')).toBeVisible();
    await expect(resultCard.getByTestId('area-content')).toHaveCount(0);

    await expect.poll(async () => {
      const token = await readArea(signedTokenArea);
      return token ? verifiedPayload(refreshedPublic, token)?.sub : null;
    }).toBe('alice');
    await tokenInput.fill(await readArea(signedTokenArea));
    await expect(resultCard.locator('.c-alert')).toHaveCount(0);
    await expect.poll(async () => {
      const payload = (await readJsonArea(resultCard.getByTestId('area-content').nth(0))) as Record<string, unknown> | null;
      return payload?.sub === 'alice';
    }).toBe(true);

    await publicKeyInput.fill('not-a-key');
    await expect(resultCard.locator('.c-alert')).toBeVisible();
    await publicKeyInput.fill(refreshedPublic);
    await expect(resultCard.locator('.c-alert')).toHaveCount(0);

    await secretKeyInput.fill('not-a-key');
    await expect.poll(() => readArea(signedTokenArea)).toBe('');
    await expect(signedCard.locator('.c-alert')).toBeVisible();
    await secretKeyInput.fill(refreshedSecret);
    await expect.poll(() => readArea(signedTokenArea)).toMatch(/^v4\.public\./);
    await expect(signedCard.locator('.c-alert')).toHaveCount(0);
  });
});

test.describe('Tool - PASETO local encryption', () => {
  test('encrypts and decrypts both claim modes, rotates keys and reports invalid input', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-01-01T00:00:00Z'));
    await page.goto('/paseto-encryption');

    const keyCard = card(page, 'Local Key');
    const localKeyInput = keyCard.getByLabel('Local Key:', { exact: true });
    const encryption = card(page, 'Encryption');
    const payloadInput = encryption.getByLabel('Payload:', { exact: true });
    const footerInput = encryption.getByLabel('Footer:', { exact: true });
    const tokenInput = card(page, 'Decryption').getByLabel('Token:', { exact: true });
    const generatedCard = card(page, 'Generated PASERK Token');
    const generatedTokenArea = generatedCard.getByTestId('area-content');
    const decodedCard = card(page, 'Decoded PASERK');

    await expect.poll(() => localKeyInput.inputValue()).toMatch(/^k4\.local\./);
    const initialKey = await localKeyInput.inputValue();
    await expect.poll(() => readArea(generatedTokenArea)).toMatch(/^v4\.local\./);
    await expect(decodedCard).toHaveCount(0);

    const payloadText = '{"sub":"bob","n":7}';
    const footerText = '{"kid":"local"}';
    await payloadInput.fill(payloadText);
    await footerInput.fill(footerText);
    await setSwitch(switchFor(page, 'Encryption', 'Add Exp'), false);
    await setSwitch(switchFor(page, 'Encryption', 'Add IAT'), false);

    await expect.poll(async () => {
      const token = await readArea(generatedTokenArea);
      return token ? decryptedPayload(await localKeyInput.inputValue(), token) : null;
    }).toEqual({ sub: 'bob', n: 7 });

    const tokenWithoutClaims = await readArea(generatedTokenArea);
    await tokenInput.fill(tokenWithoutClaims);
    await expect(decodedCard).toBeVisible();
    await expectJsonArea(decodedCard.getByTestId('area-content').nth(0), { sub: 'bob', n: 7 });
    await expectJsonArea(decodedCard.getByTestId('area-content').nth(1), { kid: 'local' });

    await setSwitch(switchFor(page, 'Encryption', 'Add Exp'), true);
    await setSwitch(switchFor(page, 'Encryption', 'Add IAT'), true);
    await expect.poll(async () => {
      const token = await readArea(generatedTokenArea);
      const payload = token ? decryptedPayload(await localKeyInput.inputValue(), token) : null;
      return hasClaims(payload, 'bob');
    }).toBe(true);

    const tokenWithClaims = await readArea(generatedTokenArea);
    await tokenInput.fill(tokenWithClaims);
    await expect.poll(async () => {
      const payload = (await readJsonArea(decodedCard.getByTestId('area-content').nth(0))) as Record<string, unknown> | null;
      return hasClaims(payload, 'bob');
    }).toBe(true);

    const encryptValidate = switchFor(page, 'Encryption', 'Validate Payload');
    const decryptValidate = formItem(page, 'Decryption', 'Validate Payload').locator('.n-checkbox');
    await expect(decryptValidate).toHaveClass(/n-checkbox--checked/);
    await decryptValidate.click();
    await expect(decryptValidate).not.toHaveClass(/n-checkbox--checked/);
    await expect(encryptValidate).toHaveAttribute('aria-checked', 'false');
    await decryptValidate.click();
    await expect(decryptValidate).toHaveClass(/n-checkbox--checked/);
    await expect(encryptValidate).toHaveAttribute('aria-checked', 'true');

    await payloadInput.fill('{bad');
    await expect(encryption.getByText('Invalid JSON string', { exact: true })).toBeVisible();
    await expect.poll(() => readArea(generatedTokenArea)).toBe('');
    await expect(generatedCard.locator('.c-alert')).toBeVisible();
    await payloadInput.fill(payloadText);
    await expect.poll(() => readArea(generatedTokenArea)).toMatch(/^v4\.local\./);

    await footerInput.fill('{bad');
    await expect(encryption.getByText('Invalid JSON string', { exact: true })).toBeVisible();
    await footerInput.fill(footerText);
    await expect.poll(() => readArea(generatedTokenArea)).toMatch(/^v4\.local\./);
    await expect(generatedCard.locator('.c-alert')).toHaveCount(0);

    await tokenInput.fill('v4.local.invalid');
    await expect(decodedCard).toBeVisible();
    await expect(decodedCard.locator('.c-alert')).toBeVisible();
    await expect(decodedCard.getByTestId('area-content')).toHaveCount(0);
    const currentToken = await readArea(generatedTokenArea);
    await tokenInput.fill(currentToken);
    await expect(decodedCard.locator('.c-alert')).toHaveCount(0);
    await expect.poll(async () => {
      const payload = (await readJsonArea(decodedCard.getByTestId('area-content').nth(0))) as Record<string, unknown> | null;
      return payload?.sub === 'bob';
    }).toBe(true);
    await tokenInput.fill('');
    await expect(card(page, 'Decoded PASERK')).toHaveCount(0);

    const tokenBeforeRefresh = await readArea(generatedTokenArea);
    await keyCard.getByRole('button', { name: 'Refresh Key', exact: true }).click();
    await expect.poll(() => localKeyInput.inputValue()).not.toBe(initialKey);
    const refreshedKey = await localKeyInput.inputValue();
    await tokenInput.fill(tokenBeforeRefresh);
    await expect(decodedCard.locator('.c-alert')).toBeVisible();
    await expect(decodedCard.getByTestId('area-content')).toHaveCount(0);

    await expect.poll(async () => {
      const token = await readArea(generatedTokenArea);
      return token ? decryptedPayload(refreshedKey, token)?.sub : null;
    }).toBe('bob');
    await tokenInput.fill(await readArea(generatedTokenArea));
    await expect(decodedCard.locator('.c-alert')).toHaveCount(0);
    await expect.poll(async () => {
      const payload = (await readJsonArea(decodedCard.getByTestId('area-content').nth(0))) as Record<string, unknown> | null;
      return payload?.sub === 'bob';
    }).toBe(true);

    await localKeyInput.fill('not-a-key');
    await expect.poll(() => readArea(generatedTokenArea)).toBe('');
    await expect(generatedCard.locator('.c-alert')).toBeVisible();
    await expect(decodedCard.locator('.c-alert')).toBeVisible();
    await localKeyInput.fill(refreshedKey);
    await expect.poll(() => readArea(generatedTokenArea)).toMatch(/^v4\.local\./);
    await expect(generatedCard.locator('.c-alert')).toHaveCount(0);
    await expect(decodedCard.locator('.c-alert')).toHaveCount(0);
  });
});