import { type Page, expect, test } from '@playwright/test';

const SDK_EXAMPLE = 'MT:-24J0AFN00KA0648G00';
const defaultKeys = [
  'Manual pairing code',
  'Passcode (setup PIN)',
  'Discriminator',
  'Short discriminator',
  'Vendor ID',
  'Product ID',
  'Commissioning flow',
  'Discovery capabilities',
  'Version',
  'Raw payload (hex)',
];

const input = (page: Page) => page.getByLabel('Matter QR code payload', { exact: true });
const infoItems = (page: Page) => page.locator('[data-test-id="matter-info"] .c-key-value-list__item');
const itemValue = (page: Page, label: string) =>
  infoItems(page)
    .filter({ has: page.locator('.c-key-value-list__key').getByText(label, { exact: true }) })
    .locator('.c-key-value-list__value');
const cardWithTitle = (page: Page, title: string) =>
  page.locator('.c-card').filter({ has: page.locator('.c-card-title').getByText(title, { exact: true }) });

test.describe('Tool - Matter QR code decoder', () => {
  test('decodes the default payload and accepts lowercase input with surrounding whitespace', async ({ page }) => {
    await page.goto('/matter-qr-code-decoder');
    await expect(input(page)).toHaveValue(SDK_EXAMPLE);

    await expect(infoItems(page).locator('.c-key-value-list__key')).toHaveText(defaultKeys);
    await expect(infoItems(page).locator('.c-key-value-list__value')).toHaveText([
      '3497-011-2332',
      '20202021',
      '3840 (0xF00)',
      '15 (0xF)',
      '65521 (0xFFF1) - test vendor',
      '32769 (0x8001)',
      'Standard (0)',
      'On IP network (0x04)',
      '0',
      '88FF0F008400E04B846802',
    ]);

    await input(page).fill('  mt:-24j0afn00ka0648g00  ');
    await expect(itemValue(page, 'Manual pairing code')).toHaveText('3497-011-2332');
    await expect(itemValue(page, 'Raw payload (hex)')).toHaveText('88FF0F008400E04B846802');

    await input(page).fill('MT:Y.K9042C00KA0648G00');
    await expect(itemValue(page, 'Product ID')).toHaveText('32768 (0x8000)');
    await expect(itemValue(page, 'Discovery capabilities')).toHaveText('BLE (0x02)');
    await expect(itemValue(page, 'Manual pairing code')).toHaveText('3497-011-2332');
    await expect(itemValue(page, 'Discriminator')).toHaveText('3840 (0xF00)');
  });

  test('decodes concatenated devices, long pairing codes, optional TLV data, and warning payloads', async ({ page }) => {
    await page.goto('/matter-qr-code-decoder');

    await input(page).fill(`${SDK_EXAMPLE}*CS.1655A13YRG46Y900`);
    const first = cardWithTitle(page, 'Device 1');
    const second = cardWithTitle(page, 'Device 2');
    await expect(first).toHaveCount(1);
    await expect(second).toHaveCount(1);
    await expect(first.locator('.c-key-value-list__value').filter({ hasText: '3497-011-2332' })).toHaveCount(1);
    const secondItem = (label: string) =>
      second
        .locator('.c-key-value-list__item')
        .filter({ has: page.locator('.c-key-value-list__key').getByText(label, { exact: true }) })
        .locator('.c-key-value-list__value');
    await expect(secondItem('Manual pairing code')).toHaveText('0249-110-7530');
    await expect(secondItem('Vendor ID')).toHaveText('4660 (0x1234)');
    await expect(secondItem('Product ID')).toHaveText('22136 (0x5678)');
    await expect(secondItem('Discriminator')).toHaveText('291 (0x123)');
    await expect(secondItem('Short discriminator')).toHaveText('1 (0x1)');
    await expect(secondItem('Passcode (setup PIN)')).toHaveText('12345679');
    await expect(secondItem('Raw payload (hex)')).toHaveText('A091C0B38260249EC27801');

    await input(page).fill('MT:AVJP0SV.14N8Q36B420');
    await expect(itemValue(page, 'Manual pairing code')).toHaveText('2412-146-1031');
    await expect(itemValue(page, 'Manual pairing code (with vendor/product ID)')).toHaveText(
      '6412-146-1034-39810-00666',
    );
    await expect(itemValue(page, 'Passcode (setup PIN)')).toHaveText('99999998');
    await expect(itemValue(page, 'Vendor ID')).toHaveText('43981 (0xABCD)');
    await expect(itemValue(page, 'Product ID')).toHaveText('66 (0x0042)');
    await expect(itemValue(page, 'Discriminator')).toHaveText('2748 (0xABC)');
    await expect(itemValue(page, 'Short discriminator')).toHaveText('10 (0xA)');
    await expect(itemValue(page, 'Commissioning flow')).toHaveText('Custom (2)');
    await expect(itemValue(page, 'Discovery capabilities')).toHaveText('SoftAP, BLE, On IP network (0x07)');

    await input(page).fill('MT:-24J0AFN00KA064IJ3P0-C670384G1MFSK1UXSC1O0');
    await expect(page.getByText('Optional data', { exact: true })).toBeVisible();
    await expect(page.locator('.c-key-value-list__key')).toHaveText([
      ...defaultKeys,
      'Serial number [UTF-8 string]',
      'Vendor-specific (0x80) [Unsigned int (8 bits)]',
    ]);
    const optionalValue = (label: string) =>
      page
        .locator('.c-key-value-list__item')
        .filter({ has: page.locator('.c-key-value-list__key').getByText(label, { exact: true }) })
        .locator('.c-key-value-list__value');
    await expect(optionalValue('Serial number [UTF-8 string]')).toHaveText('SN-001');
    await expect(optionalValue('Vendor-specific (0x80) [Unsigned int (8 bits)]')).toHaveText('42');

    await input(page).fill('MT:.24J0AFN004QG46Y900');
    await expect(page.locator('.c-alert')).toHaveText([
      'Unsupported payload version 1 (only version 0 is defined)',
      'Passcode 12345678 is not allowed by the Matter specification',
    ]);
    await expect(itemValue(page, 'Manual pairing code')).toHaveText('3576-780-7533');
  });

  test('shows clear errors for malformed payloads and clears them when the input is emptied', async ({ page }) => {
    await page.goto('/matter-qr-code-decoder');
    const error = page.getByTestId('matter-error');

    for (const [value, message] of [
      ['XX:-24J0AFN00KA0648G00', "A Matter QR code payload must start with 'MT:'"],
      ['MT:', 'Empty Matter QR code payload'],
      ['MT:-24J0AFN00KA0648G0', 'Invalid Base-38 length: 18 characters'],
      ['MT:-24J0AFN00KA0648G0_', "Invalid Base-38 character: '_'"],
      ['MT:-24J0', 'Payload too short: 3 bytes, at least 11 expected'],
    ]) {
      await input(page).fill(value);
      await expect(error).toHaveText(message);
      await expect(infoItems(page)).toHaveCount(0);
    }

    await input(page).fill('');
    await expect(error).toHaveCount(0);
    await expect(infoItems(page)).toHaveCount(0);
  });
});