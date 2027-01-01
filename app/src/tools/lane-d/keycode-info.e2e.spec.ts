import { type Page, expect, test } from '@playwright/test';

const field = (page: Page, label: string) =>
  page
    .locator('.n-input-group')
    .filter({ has: page.locator('.n-input-group-label').getByText(label, { exact: true }) })
    .locator('input');
const layoutSelect = (page: Page) => page.locator('.c-select-input');

async function chooseLayout(page: Page, label: string) {
  await expect(page.locator('.c-select-dropdown-option:visible')).toHaveCount(0);
  await layoutSelect(page).click();
  const option = page.locator('.c-select-dropdown-option:visible').getByText(label, { exact: true });
  await expect(option).toHaveCount(1);
  await option.click();
  await expect(page.locator('.c-select-dropdown-option:visible')).toHaveCount(0);
  await expect(layoutSelect(page)).toContainText(label);
}

async function pressKey(page: Page, key: string) {
  await page.locator('.c-card').first().click();
  await page.keyboard.press(key);
}

async function expectEvent(
  page: Page,
  expected: {
    key: string;
    keycode: string;
    code: string;
    scancodeHex: string;
    scancodeDec: string;
    location: string;
    modifiers?: string;
  },
) {
  await expect(field(page, 'Key :')).toHaveValue(expected.key);
  await expect(field(page, 'Keycode :')).toHaveValue(expected.keycode);
  await expect(field(page, 'Code :')).toHaveValue(expected.code);
  await expect(field(page, 'Scancode (hex) :')).toHaveValue(expected.scancodeHex);
  await expect(field(page, 'Scancode (dec) :')).toHaveValue(expected.scancodeDec);
  await expect(field(page, 'Location :')).toHaveValue(expected.location);
  if (expected.modifiers !== undefined) {
    await expect(field(page, 'Modifiers :')).toHaveValue(expected.modifiers);
  }
}

test.describe('Tool - Keycode info', () => {
  test('reports every field for the pressed key and applies every keyboard layout', async ({ page }) => {
    await page.goto('/keycode-info');
    await expect(page.locator('.n-input-group')).toHaveCount(0);
    await expect(
      page.getByText(
        'Press the key on your keyboard you want to get info about this key',
        { exact: true },
      ),
    ).toBeVisible();

    const cases = [
      { layout: 'AZERTY', key: 'q', browserKey: 'q', keycode: '81', code: 'KeyQ', hex: '1e', dec: '30' },
      { layout: 'QWERTY', key: 'q', browserKey: 'q', keycode: '81', code: 'KeyQ', hex: '10', dec: '16' },
      { layout: 'QWERTZ', key: 'z', browserKey: 'z', keycode: '90', code: 'KeyZ', hex: '15', dec: '21' },
      { layout: 'DVORAK', key: 'q', browserKey: 'q', keycode: '81', code: 'KeyQ', hex: '28', dec: '40' },
      { layout: 'JIS', key: 'q', browserKey: 'q', keycode: '81', code: 'KeyQ', hex: '10', dec: '16' },
      { layout: 'RUSSIAN', key: 'q', browserKey: 'q', keycode: '81', code: 'KeyQ', hex: '10', dec: '16' },
      { layout: 'NORDIC', key: 'q', browserKey: 'q', keycode: '81', code: 'KeyQ', hex: '10', dec: '16' },
    ];

    for (const item of cases) {
      await chooseLayout(page, item.layout);
      await pressKey(page, item.key);
      await expectEvent(page, {
        key: item.browserKey,
        keycode: item.keycode,
        code: item.code,
        scancodeHex: item.hex,
        scancodeDec: item.dec,
        location: '0',
        modifiers: '',
      });
    }
  });

  test('reports shifted and combined modifiers, non-zero locations, and navigation keys', async ({ page }) => {
    await page.goto('/keycode-info');
    await chooseLayout(page, 'QWERTY');

    await pressKey(page, 'Shift+ArrowLeft');
    await expectEvent(page, {
      key: 'ArrowLeft',
      keycode: '37',
      code: 'ArrowLeft',
      scancodeHex: '4b',
      scancodeDec: '75',
      location: '0',
      modifiers: 'Shift',
    });

    await page.locator('.c-card').first().click();
    await page.keyboard.down('Control');
    await page.keyboard.down('Alt');
    await page.keyboard.press('ArrowUp');
    await page.keyboard.up('Alt');
    await page.keyboard.up('Control');
    await expectEvent(page, {
      key: 'ArrowUp',
      keycode: '38',
      code: 'ArrowUp',
      scancodeHex: '48',
      scancodeDec: '72',
      location: '0',
      modifiers: 'Ctrl + Alt',
    });

    await pressKey(page, 'Meta+ArrowRight');
    await expect(field(page, 'Modifiers :')).toHaveValue('Meta');

    await pressKey(page, 'Shift');
    await expectEvent(page, {
      key: 'Shift',
      keycode: '16',
      code: 'ShiftLeft',
      scancodeHex: '2a',
      scancodeDec: '42',
      location: '1',
    });
  });
});