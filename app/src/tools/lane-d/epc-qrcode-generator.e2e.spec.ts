import { Buffer } from 'node:buffer';
import { readFile } from 'node:fs/promises';
import { type Page, expect, test } from '@playwright/test';

const formItem = (page: Page, label: string) =>
  page.locator('.n-form-item').filter({ has: page.getByText(label, { exact: true }) }).first();

const image = (page: Page) => page.locator('img[alt="wifi-qrcode"]');
const alert = (page: Page) => page.locator('.n-alert');
const generateButton = (page: Page) => page.getByRole('button', { name: 'Generate QR', exact: true });
const downloadButton = (page: Page) => page.getByRole('button', { name: 'Download QRCode', exact: true });
const copyButton = (page: Page) => page.getByRole('button', { name: 'Copy QRCode text', exact: true });

function textInput(page: Page, label: string) {
  return page.getByRole('textbox', { name: label, exact: true });
}

function numberInput(page: Page, label: string) {
  return formItem(page, label).locator('.n-input-number input').first();
}

async function setNumber(page: Page, label: string, value: string) {
  const input = numberInput(page, label);
  await input.fill(value);
  await input.blur();
  if (value !== '') {
    await expect(input).toHaveValue(value);
  }
}

async function chooseVersion(page: Page, label: 'V1' | 'V2') {
  const select = formItem(page, 'Version:').locator('.n-select');
  await select.click();
  const option = page.locator('.n-base-select-option:visible').getByText(label, { exact: true });
  await expect(option).toHaveCount(1);
  await option.click();
  await expect(select.locator('.n-base-selection')).toContainText(label);
}

async function setColor(page: Page, index: number, value: string) {
  await page.locator('.n-color-picker').nth(index).click();
  const input = page.locator('.n-color-picker-panel:visible input').last();
  await expect(input).toBeVisible();
  await input.fill(value);
  await input.press('Enter');
  await page.keyboard.press('Escape');
}

async function imageColors(page: Page) {
  return page.evaluate(async () => {
    const img = document.querySelector('img[alt="wifi-qrcode"]') as HTMLImageElement | null;
    if (!img) {
      return [];
    }
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const context = canvas.getContext('2d');
    if (!context) {
      return [];
    }
    context.drawImage(img, 0, 0);
    const data = context.getImageData(0, 0, canvas.width, canvas.height).data;
    const colors = new Set<string>();
    for (let i = 0; i < data.length && colors.size < 8; i += 4) {
      colors.add(`${data[i]},${data[i + 1]},${data[i + 2]}`);
    }
    return [...colors];
  });
}

async function decodeInApp(page: Page, png: Buffer) {
  await page.goto('/qr-code-decoder');
  await page.locator('input[type=file]').setInputFiles({ name: 'epc-qr.png', mimeType: 'image/png', buffer: png });
  const decoded = page.getByTestId('area-content').first();
  await expect(decoded).toBeVisible();
  await expect.poll(async () => (await decoded.innerText()).replace(/\r\n/g, '\n')).toContain('BCD');
  return (await decoded.innerText()).replace(/\r\n/g, '\n');
}

async function fillValidBase(page: Page) {
  await textInput(page, 'Beneficiary Name:').fill('Ada Lovelace');
  await textInput(page, 'Account (IBAN):').fill('DE89370400440532013000');
  await setNumber(page, 'Amount (EUR):', '12.34');
  await textInput(page, 'Payment Reference:').fill('INV-1');
  await textInput(page, 'Purpose:').fill('Rent');
}

test.describe('Tool - EPC QR code generator', () => {
  test('builds, copies, downloads and decodes a version 1 EPC QR with every payment field', async ({ page }) => {
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.goto('/epc-qrcode-generator');
    await expect(image(page)).toHaveCount(0);
    await expect(alert(page)).toHaveCount(0);
    await expect(downloadButton(page)).toHaveCount(0);
    await expect(copyButton(page)).toHaveCount(0);

    const expectedPayload = [
      'BCD',
      '001',
      '1',
      'SCT',
      'BNPAFRPPXXX',
      'Ada Lovelace',
      'DE89370400440532013000',
      'EUR1234.56',
      '',
      'INV-2026-0042',
      'Consulting services March',
    ].join('\n');

    await textInput(page, 'Beneficiary Name:').fill('Ada Lovelace');
    await textInput(page, 'Account (IBAN):').fill('DE89370400440532013000');
    await textInput(page, 'BIC:').fill('BNPAFRPPXXX');
    await setNumber(page, 'Amount (EUR):', '1234.56');
    await textInput(page, 'Payment Reference:').fill('INV-2026-0042');
    await textInput(page, 'Purpose:').fill('Consulting services March');
    await chooseVersion(page, 'V1');

    await generateButton(page).click();
    await expect(alert(page)).toHaveCount(0);
    await expect(image(page)).toBeVisible();
    await expect(image(page)).toHaveAttribute('src', /^data:image\/png;base64,/);
    await expect(downloadButton(page)).toBeVisible();
    await expect(copyButton(page)).toBeVisible();

    await copyButton(page).click();
    await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(expectedPayload);

    const [download] = await Promise.all([page.waitForEvent('download'), downloadButton(page).click()]);
    expect(download.suggestedFilename()).toBe('qr-code.png');
    const bytes = await readFile((await download.path())!);
    expect(bytes.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
    expect(bytes.readUInt32BE(16)).toBe(256);
    expect(bytes.readUInt32BE(20)).toBe(256);

    expect(await decodeInApp(page, bytes)).toBe(expectedPayload);
  });

  test('omits the optional version 2 BIC, applies colors and size, and clears stale output when inputs change', async ({
    page,
  }) => {
    await page.goto('/epc-qrcode-generator');
    await expect(formItem(page, 'Version:').locator('.n-base-selection')).toContainText('V2');

    await textInput(page, 'Beneficiary Name:').fill('Grace Hopper');
    await textInput(page, 'Account (IBAN):').fill('FR7630006000011234567890189');
    await setNumber(page, 'Amount (EUR):', '42.50');
    await textInput(page, 'Purpose:').fill('Rent April');
    await setNumber(page, 'QR Size:', '320');
    await setColor(page, 0, '#ff0000');
    await setColor(page, 1, '#0000ff');

    await generateButton(page).click();
    await expect(alert(page)).toHaveCount(0);
    await expect(image(page)).toBeVisible();
    await expect(image(page)).toHaveAttribute('width', '320');
    await expect.poll(async () => (await imageColors(page)).includes('255,0,0')).toBe(true);
    await expect.poll(async () => (await imageColors(page)).includes('0,0,255')).toBe(true);

    await textInput(page, 'Beneficiary Name:').fill('Grace Hopper 2');
    await expect(image(page)).toHaveCount(0);
    await expect(downloadButton(page)).toHaveCount(0);
    await expect(copyButton(page)).toHaveCount(0);

    await generateButton(page).click();
    await expect(image(page)).toBeVisible();
    await setColor(page, 0, '#00aa00');
    await expect(image(page)).toHaveCount(0);
    await generateButton(page).click();
    await expect(image(page)).toBeVisible();
    await expect.poll(async () => (await imageColors(page)).includes('0,170,0')).toBe(true);
    await expect.poll(async () => (await imageColors(page)).includes('0,0,255')).toBe(true);

    const [download] = await Promise.all([page.waitForEvent('download'), downloadButton(page).click()]);
    const bytes = await readFile((await download.path())!);
    expect(bytes.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
    expect(bytes.readUInt32BE(16)).toBe(320);
    expect(bytes.readUInt32BE(20)).toBe(320);

    const expectedPayload = [
      'BCD',
      '002',
      '1',
      'SCT',
      '',
      'Grace Hopper 2',
      'FR7630006000011234567890189',
      'EUR42.50',
      '',
      '',
      'Rent April',
    ].join('\n');
    expect(await decodeInApp(page, bytes)).toBe(expectedPayload);
  });

  test('shows clear localized errors for every invalid field and keeps the QR cleared', async ({ page }) => {
    await page.goto('/epc-qrcode-generator');
    const fieldError = (label: string) => formItem(page, label).locator('.n-form-item-feedback').first();
    const expectInvalid = async (label: string, message: string) => {
      await generateButton(page).click();
      await expect(alert(page)).toHaveText('Please fix validation errors.');
      await expect(fieldError(label)).toHaveText(message);
      await expect(image(page)).toHaveCount(0);
      await expect(downloadButton(page)).toHaveCount(0);
    };

    await fillValidBase(page);

    await textInput(page, 'Beneficiary Name:').fill('');
    await expectInvalid('Beneficiary Name:', 'Beneficiary name is required.');
    await textInput(page, 'Beneficiary Name:').fill('   ');
    await expectInvalid('Beneficiary Name:', 'Beneficiary name is required.');
    await textInput(page, 'Beneficiary Name:').fill('A'.repeat(71));
    await expectInvalid('Beneficiary Name:', 'Beneficiary name must be 70 characters or fewer.');
    await textInput(page, 'Beneficiary Name:').fill('Ada Lovelace');

    await textInput(page, 'Account (IBAN):').fill('');
    await expectInvalid('Account (IBAN):', 'No IBAN provided');
    await textInput(page, 'Account (IBAN):').fill('FR7630006060011234567890189');
    await expectInvalid('Account (IBAN):', 'Wrong account bank branch checksum, Wrong IBAN checksum');
    await textInput(page, 'Account (IBAN):').fill('DE89370400440532013000');

    await chooseVersion(page, 'V1');
    await textInput(page, 'BIC:').fill('BAD');
    await expectInvalid('BIC:', 'Invalid or empty BIC.');
    await textInput(page, 'BIC:').fill('');
    await expectInvalid('BIC:', 'Invalid or empty BIC.');
    await chooseVersion(page, 'V2');

    await setNumber(page, 'Amount (EUR):', '');
    await expectInvalid('Amount (EUR):', 'Amount must be greater than zero.');
    await setNumber(page, 'Amount (EUR):', '12.34');

    await textInput(page, 'Payment Reference:').fill('R'.repeat(36));
    await expectInvalid('Payment Reference:', 'Payment reference must be 35 characters or fewer.');
    await textInput(page, 'Payment Reference:').fill('INV-1');

    await textInput(page, 'Purpose:').fill('P'.repeat(141));
    await expectInvalid('Purpose:', 'Purpose must be 140 characters or fewer.');
    await textInput(page, 'Purpose:').fill('Rent');

    await setNumber(page, 'QR Size:', '');
    await expectInvalid('QR Size:', 'QR size must be between 128 and 2048.');
    await setNumber(page, 'QR Size:', '256');

    await generateButton(page).click();
    await expect(alert(page)).toHaveCount(0);
    await expect(image(page)).toBeVisible();
    await expect(formItem(page, 'Beneficiary Name:').locator('.n-form-item-feedback')).toHaveCount(0);
    await expect(formItem(page, 'Account (IBAN):').locator('.n-form-item-feedback')).toHaveCount(0);
    await expect(formItem(page, 'BIC:').locator('.n-form-item-feedback')).toHaveCount(0);
    await expect(formItem(page, 'Amount (EUR):').locator('.n-form-item-feedback')).toHaveCount(0);
    await expect(formItem(page, 'Payment Reference:').locator('.n-form-item-feedback')).toHaveCount(0);
    await expect(formItem(page, 'Purpose:').locator('.n-form-item-feedback')).toHaveCount(0);
    await expect(formItem(page, 'QR Size:').locator('.n-form-item-feedback')).toHaveCount(0);
  });
});