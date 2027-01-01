import { readFileSync } from 'node:fs';
import { type Locator, type Page, expect, test } from '@playwright/test';
import { parse } from 'yaml';

const en = parse(readFileSync('locales/en.yml', 'utf8'));
const texts = (tool: string) => en.tools[tool].texts;

const formItem = (page: Page, label: string) =>
  page.locator('.n-form-item').filter({
    has: page.locator('.n-form-item-label').getByText(label, { exact: true }),
  });

async function setNumber(input: Locator, value: string) {
  await input.fill(value);
  await input.press('Enter');
  await input.blur();
  await expect(input).toHaveValue(value);
}

async function chooseCustomSelect(page: Page, nth: number, option: string) {
  await expect(page.locator('.c-select-dropdown-option:visible')).toHaveCount(0);
  await page.locator('.c-select-input').nth(nth).click();
  const search = page.getByPlaceholder('Search...', { exact: true });
  if (await search.isVisible()) {
    await search.fill(option);
  }
  const entry = page.locator('.c-select-dropdown-option:visible').getByText(option, { exact: true });
  await expect(entry).toHaveCount(1);
  await entry.click();
  await expect(page.locator('.c-select-dropdown-option:visible')).toHaveCount(0);
  await expect(page.locator('.c-select-input').nth(nth)).toContainText(option);
}

async function chooseNSelect(select: Locator, option: string) {
  const page = select.page();
  await expect(page.locator('.n-base-select-menu:visible')).toHaveCount(0);
  await select.click();
  const menu = page.locator('.n-base-select-menu:visible');
  await expect(menu).toHaveCount(1);
  const entry = menu.locator('.n-base-select-option:visible').getByText(option, { exact: true });
  if ((await entry.count()) === 0) {
    const list = menu.locator('.v-vl');
    if ((await list.count()) > 0) {
      await list.evaluate((element) => {
        (element as HTMLElement).scrollTop = 0;
      });
      await page.waitForTimeout(100);
      for (;;) {
        if ((await entry.count()) > 0) {
          break;
        }
        const moved = await list.evaluate((element) => {
          const target = element as HTMLElement;
          const before = target.scrollTop;
          target.scrollTop += Math.max(target.clientHeight, 40);
          return target.scrollTop !== before;
        });
        if (!moved) {
          break;
        }
        await page.waitForTimeout(50);
      }
    }
  }
  await expect(entry).toHaveCount(1);
  await entry.click();
  await expect(menu).toBeHidden();
}

async function setColor(page: Page, index: number, color: string) {
  await page.locator('.tool-content .n-color-picker').nth(index).click();
  const input = page.locator('.n-color-picker-panel:visible input').last();
  await expect(input).toBeVisible();
  await input.fill(color);
  await input.press('Enter');
  await page.keyboard.press('Escape');
}

async function downloadFile(button: Locator) {
  const downloadPromise = button.page().waitForEvent('download');
  await button.click();
  const download = await downloadPromise;
  return { filename: download.suggestedFilename(), path: await download.path() };
}

test('gtin-validator: shows exact GTIN format, minification and check digit and rejects an invalid check digit', async ({
  page,
}) => {
  const tool = texts('gtin-validator');
  await page.goto('/gtin-validator');
  const input = page.getByLabel(tool['label-gtin'], { exact: true });
  const values = page.locator('.c-input-text input');

  await input.fill('4006381333931');
  await expect(page.getByText(tool['tag-gtin-is-valid'], { exact: true })).toBeVisible();
  await expect.poll(async () => values.evaluateAll((els) => els.map((el) => (el as HTMLInputElement).value))).toEqual([
    '4006381333931',
    'GTIN-13',
    '4006381333931',
    'GTIN-13',
    '1',
  ]);

  await input.fill('0000012341238');
  await expect.poll(async () => values.evaluateAll((els) => els.map((el) => (el as HTMLInputElement).value))).toEqual([
    '0000012341238',
    'GTIN-13',
    '000012341238',
    'GTIN-12',
    '8',
  ]);

  await input.fill('4006381333932');
  await expect(page.locator('.n-alert')).toContainText('Invalid GTIN');
  await expect(page.getByText(tool['tag-gtin-is-valid'], { exact: true })).toHaveCount(0);
  await expect.poll(async () => values.evaluateAll((els) => els.map((el) => (el as HTMLInputElement).value))).toEqual([
    '4006381333932',
    'Error: Invalid GTIN: GTIN check digit is invalid.',
    'Error: Invalid GTIN: GTIN check digit is invalid.',
    'Error: Invalid GTIN: GTIN check digit is invalid.',
    '1',
  ]);

  await input.fill('');
  await expect(page.locator('.n-card')).toHaveCount(0);
});

test('matter-qr-code-decoder: decodes the Matter SDK example and rejects malformed payloads', async ({ page }) => {
  const tool = texts('matter-qr-code-decoder');
  await page.goto('/matter-qr-code-decoder');
  const input = page.getByPlaceholder(tool['placeholder-matter-qr-code-payload'], { exact: true });
  const info = page.getByTestId('matter-info');
  const key = (label: string) =>
    info.locator('.c-key-value-list__item').filter({
      has: page.locator('.c-key-value-list__key').getByText(label, { exact: true }),
    });

  await expect(key(tool['label-manual-pairing-code'])).toContainText('3497-011-2332');
  await expect(key(tool['label-passcode'])).toContainText('20202021');
  await expect(key(tool['label-discriminator'])).toContainText('3840 (0xF00)');
  await expect(key(tool['label-short-discriminator'])).toContainText('15 (0xF)');
  await expect(key(tool['label-vendor-id'])).toContainText('65521 (0xFFF1) - test vendor');
  await expect(key(tool['label-product-id'])).toContainText('32769 (0x8001)');
  await expect(key(tool['label-commissioning-flow'])).toContainText('Standard (0)');
  await expect(key(tool['label-discovery-capabilities'])).toContainText('On IP network (0x04)');
  await expect(key(tool['label-version'])).toContainText('0');
  await expect(key(tool['label-raw-payload'])).toContainText('88FF0F008400E04B846802');
  await expect(info.locator('.c-key-value-list__item')).toHaveCount(10);

  await input.fill('  mt:-24j0afn00ka0648g00  ');
  await expect(key(tool['label-passcode'])).toContainText('20202021');

  await input.fill('XX:-24J0AFN00KA0648G00');
  await expect(page.getByTestId('matter-error')).toContainText('MT:');
  await expect(info).toHaveCount(0);

  await input.fill('');
  await expect(page.getByTestId('matter-error')).toHaveCount(0);
  await expect(info).toHaveCount(0);
});

test('epc-qrcode-generator: validates fields, copies the exact SEPA payload for both versions and renders a QR code', async ({
  page,
}) => {
  const tool = texts('epc-qrcode-generator');
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/epc-qrcode-generator');
  const button = page.getByRole('button', { name: tool['tag-generate-qr'], exact: true });
  const field = (label: string) => formItem(page, label).locator('input');

  await button.click();
  await expect(page.locator('.n-alert')).toContainText('Please fix validation errors.');
  await expect(page.getByAltText('wifi-qrcode')).toHaveCount(0);

  const versionSelect = formItem(page, tool['label-version']).locator('.n-select');
  await chooseNSelect(versionSelect, tool['label-v1']);
  await field(tool['label-beneficiary-name']).fill('ACME');
  await field(tool['label-account-iban']).fill('FR7630006000011234567890189');
  await field(tool['label-bic']).fill('BNPAFRPPXXX');
  const amount = field(tool['label-amount-eur']);
  await amount.fill('42.5');
  await amount.press('Enter');
  await amount.blur();
  await field(tool['label-payment-reference']).fill('REF-123');
  await field(tool['label-purpose']).fill('Invoice');

  await button.click();
  const v1Payload = [
    'BCD',
    '001',
    '1',
    'SCT',
    'BNPAFRPPXXX',
    'ACME',
    'FR7630006000011234567890189',
    'EUR42.50',
    '',
    'REF-123',
    'Invoice',
  ].join('\n');
  await expect(page.locator('.n-alert')).toHaveCount(0);
  await expect(page.getByAltText('wifi-qrcode')).toHaveAttribute('width', '256');
  await expect(page.getByAltText('wifi-qrcode')).toHaveAttribute('src', /^data:image\/png;base64,/);
  await page.getByRole('button', { name: tool['tag-copy-qrcode-text'], exact: true }).click();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(v1Payload);

  await chooseNSelect(versionSelect, tool['label-v2']);
  await field(tool['label-bic']).fill('');
  const size = formItem(page, tool['label-qr-size']).locator('input');
  await setNumber(size, '512');
  await setColor(page, 0, '#ff0000');
  await setColor(page, 1, '#00ff00');
  await button.click();
  await expect(page.locator('.n-alert')).toHaveCount(0);
  const img = page.getByAltText('wifi-qrcode');
  await expect(img).toHaveAttribute('width', '512');
  await expect(img).toHaveAttribute('src', /^data:image\/png;base64,/);
  const v2Payload = [
    'BCD',
    '002',
    '1',
    'SCT',
    '',
    'ACME',
    'FR7630006000011234567890189',
    'EUR42.50',
    '',
    'REF-123',
    'Invoice',
  ].join('\n');
  await page.getByRole('button', { name: tool['tag-copy-qrcode-text'], exact: true }).click();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(v2Payload);

  const download = await downloadFile(
    page.getByRole('button', { name: tool['tag-download-qrcode'], exact: true }),
  );
  expect(download.filename).toBe('qr-code.png');
  expect(await readFileSync(download.path!).subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');

  await field(tool['label-beneficiary-name']).fill('x'.repeat(71));
  await button.click();
  await expect(page.locator('.n-alert')).toContainText('Please fix validation errors.');
});

test('wifi-qr-code-generator: copies the exact connection string for every encryption method, EAP option and color', async ({
  page,
}) => {
  const tool = texts('wifi-qr-code-generator');
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/wifi-qrcode-generator');
  const ssid = page.getByLabel(tool['label-ssid'], { exact: true });
  const password = () => page.getByLabel(tool['label-password'], { exact: true });
  const hidden = page.getByRole('checkbox', { name: tool['tag-hidden-ssid'], exact: true });
  const anonymous = page.getByRole('checkbox', { name: tool['tag-anonymous'], exact: true });
  const copy = page.getByRole('button', { name: tool['tag-copy-connection-string'], exact: true });
  const expectCopied = async (expected: string) => {
    await expect
      .poll(async () => {
        await copy.click();
        return page.evaluate(() => navigator.clipboard.readText());
      })
      .toBe(expected);
  };

  await expect(page.getByAltText('wifi-qrcode')).toHaveCount(0);
  await ssid.fill('MyNet');
  await expect(page.getByAltText('wifi-qrcode')).toHaveCount(0);

  await password().fill('p:a;ss');
  await expect(page.getByAltText('wifi-qrcode')).toHaveAttribute('src', /^data:image\/png;base64,/);
  await expectCopied('WIFI:S:MyNet;T:WPA;P:p\\:a\\;ss;;');
  await hidden.click();
  await expectCopied('WIFI:S:MyNet;T:WPA;P:p\\:a\\;ss;H:true;');
  await hidden.click();

  await chooseCustomSelect(page, 0, tool['label-wpa3-only-no-wpa2-fallback']);
  await expectCopied('WIFI:S:MyNet;T:WPA3;P:p\\:a\\;ss;R:1;;');
  await hidden.click();
  await expectCopied('WIFI:S:MyNet;T:WPA3;P:p\\:a\\;ss;H:true;R:1;;');
  await hidden.click();

  await chooseCustomSelect(page, 0, tool['label-wpa2-wpa3-mixed-mode']);
  await expectCopied('WIFI:S:MyNet;T:WPA3;P:p\\:a\\;ss;;');
  await hidden.click();
  await expectCopied('WIFI:S:MyNet;T:WPA3;P:p\\:a\\;ss;H:true;;');
  await hidden.click();

  await chooseCustomSelect(page, 0, tool['label-wep']);
  await expectCopied('WIFI:S:MyNet;T:WEP;P:p\\:a\\;ss;;');

  await chooseCustomSelect(page, 0, tool['label-no-password']);
  await expect(password()).toHaveCount(0);
  await expectCopied('WIFI:S:MyNet;;');

  await chooseCustomSelect(page, 0, tool['label-wpa2-eap']);
  await expect(password()).toBeVisible();
  await expect(page.getByAltText('wifi-qrcode')).toHaveCount(0);
  await chooseCustomSelect(page, 1, 'PEAP');
  await expect(page.getByAltText('wifi-qrcode')).toHaveCount(0);
  await chooseCustomSelect(page, 2, 'MSCHAPV2');
  await expect(page.getByAltText('wifi-qrcode')).toHaveCount(0);
  const identity = page.getByLabel(tool['label-identity'], { exact: true });
  await identity.fill('alice');
  await expectCopied('WIFI:S:MyNet;T:WPA2-EAP;P:p\\:a\\;ss;E:PEAP;PH2:MSCHAPV2;I:alice;;');
  await anonymous.click();
  await expectCopied('WIFI:S:MyNet;T:WPA2-EAP;P:p\\:a\\;ss;E:PEAP;PH2:MSCHAPV2;A:anon;;');
  await hidden.click();
  await expectCopied('WIFI:S:MyNet;T:WPA2-EAP;P:p\\:a\\;ss;E:PEAP;PH2:MSCHAPV2;A:anon;H:true;');
  await chooseCustomSelect(page, 2, 'None');
  await expectCopied('WIFI:S:MyNet;T:WPA2-EAP;P:p\\:a\\;ss;E:PEAP;A:anon;H:true;');

  const beforeColor = await page.getByAltText('wifi-qrcode').getAttribute('src');
  await setColor(page, 0, '#ff0000');
  await setColor(page, 1, '#00ff00');
  await expect.poll(async () => (await page.getByAltText('wifi-qrcode').getAttribute('src')) !== beforeColor).toBe(true);

  const download = await downloadFile(
    page.getByRole('button', { name: tool['tag-download-qr-code'], exact: true }),
  );
  expect(download.filename).toBe('qr-code.png');
  expect(await readFileSync(download.path!).subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
});

test('qr-contact-info-generator: updates the vCard QR image for every field, color and downloads a PNG', async ({ page }) => {
  const tool = texts('qr-contact-info-generator');
  await page.goto('/qr-contact-info-generator');
  const img = page.getByAltText('contact-info-qrcode');

  await expect(img).toHaveAttribute('src', /^data:image\/png;base64,/);
  const initial = await img.getAttribute('src');
  let previous = initial;

  for (const [key, value] of [
    ['label-full-name', 'Ada Lovelace'],
    ['label-job-role', 'Engineer'],
    ['label-phone-number', '+1 234 567 8901'],
    ['label-email-address', 'ada@example.com'],
    ['label-website', 'https://example.com'],
    ['label-company-address', '123 Main St'],
  ] as const) {
    const input = page.getByLabel(tool[key], { exact: true });
    await input.fill(value);
    await expect(input).toHaveValue(value);
    await expect.poll(async () => (await img.getAttribute('src')) !== previous).toBe(true);
    previous = await img.getAttribute('src');
  }
  expect(previous).not.toBe(initial);

  const filled = await img.getAttribute('src');
  await setColor(page, 0, '#ff0000');
  await expect.poll(async () => (await img.getAttribute('src')) !== filled).toBe(true);
  const foregroundChanged = await img.getAttribute('src');
  await setColor(page, 1, '#00ff00');
  await expect.poll(async () => (await img.getAttribute('src')) !== foregroundChanged).toBe(true);

  const download = await downloadFile(page.getByRole('button', { name: tool['tag-download-qr-code'], exact: true }));
  expect(download.filename).toBe('contact-info-qr.png');
  expect(await readFileSync(download.path!).subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
});