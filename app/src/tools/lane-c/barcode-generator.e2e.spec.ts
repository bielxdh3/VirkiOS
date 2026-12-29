import { readFile } from 'node:fs/promises';
import { type Locator, type Page, expect, test } from '@playwright/test';
import { toSVG } from 'bwip-js/browser';

async function downloadPngMatchesCanvas(page: Page, canvas: Locator) {
  const dataUrl = await canvas.evaluate((element) => (element as HTMLCanvasElement).toDataURL('image/png'));
  expect(dataUrl).toMatch(/^data:image\/png;base64,/);

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Download PNG barcode', exact: true }).click(),
  ]);

  expect(download.suggestedFilename()).toBe('barcode.png');
  const file = await readFile(await download.path());
  expect(file).toEqual(Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64'));
}

async function setColor(page: Page, index: number, color: string) {
  await page.locator('.tool-content .n-color-picker').nth(index).click();
  const input = page.locator('.n-color-picker-panel:visible input').last();
  await expect(input).toBeVisible();
  await input.fill(color);
  await input.press('Enter');
  await page.keyboard.press('Escape');
}

async function setNumericOption(page: Page, index: number, value: string) {
  const input = page.locator('.tool-content .n-input-number input').nth(index);
  await input.fill(value);
  await input.press('Enter');
}

async function selectFormat(page: Page, label: string) {
  const select = page.locator('.tool-content .c-select-input');
  await select.click();
  const option = page.locator('.c-select-dropdown-option').filter({ hasText: new RegExp(`^${label}$`) });
  await expect(option).toHaveCount(1);
  await option.click();
  await expect(select).toHaveText(label);
}

async function setCheckboxOption(page: Page, label: string, checked: boolean) {
  const checkbox = page
    .locator('.tool-content .n-form-item')
    .filter({ hasText: label })
    .locator('.n-checkbox');
  await expect(checkbox).toHaveCount(1);

  if ((await checkbox.getAttribute('aria-checked')) !== String(checked)) {
    await checkbox.click();
  }
  await expect(checkbox).toHaveAttribute('aria-checked', String(checked));
}

async function openBarcodeGenerator(page: Page) {
  await page.goto('/barcode-generator');
  await page.evaluate(() => {
    for (const key of [
      'barcode-gen:fg',
      'barcode-gen:bg',
      'barcode-gen:scale',
      'barcode-gen:height',
      'barcode-gen:margin',
      'barcode-gen:format',
      'barcode-gen:display',
    ]) {
      localStorage.removeItem(key);
    }
    window.history.replaceState(window.history.state, '', window.location.pathname);
  });
  await page.reload();
}

test('barcode-generator: downloads the exact visible PNG and SVG for Code 128', async ({ page }) => {
  await openBarcodeGenerator(page);

  const canvas = page.locator('.tool-content canvas');
  const text = page.getByRole('textbox', { name: 'Text:', exact: true });
  await text.fill('123456789');
  await expect(text).toHaveValue('123456789');
  await selectFormat(page, 'Code 128');
  await setColor(page, 0, '#000000');
  await setColor(page, 1, '#FFFFFF');
  await setNumericOption(page, 0, '2');
  await setNumericOption(page, 1, '25');
  await setNumericOption(page, 2, '10');
  await setCheckboxOption(page, 'Display text:', true);
  await expect.poll(async () => canvas.evaluate((element) => (element as HTMLCanvasElement).toDataURL())).toMatch(
    /^data:image\/png;base64,/,
  );

  await downloadPngMatchesCanvas(page, canvas);

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Download SVG barcode', exact: true }).click(),
  ]);
  expect(download.suggestedFilename()).toBe('barcode.svg');
  const svg = await readFile(await download.path(), 'utf8');
  const expectedSvgOptions = {
    bcid: 'code128',
    text: '123456789',
    barcolor: '#000000',
    textcolor: '#000000',
    backgroundcolor: '#FFFFFF',
    scale: 2,
    height: 25,
    padding: 10,
    includetext: true,
    textxalign: 'center' as const,
  };
  expect(svg).toBe(toSVG(expectedSvgOptions));
});

test('barcode-generator: applies the selected format, colors, dimensions, and hidden text', async ({ page }) => {
  await openBarcodeGenerator(page);

  const canvas = page.locator('.tool-content canvas');
  await expect.poll(async () => canvas.evaluate((element) => (element as HTMLCanvasElement).toDataURL())).toMatch(
    /^data:image\/png;base64,/,
  );
  const defaultPng = await canvas.evaluate((element) => (element as HTMLCanvasElement).toDataURL());
  await page.getByRole('textbox', { name: 'Text:', exact: true }).fill('ABC-123');

  await selectFormat(page, 'Code 39');
  await setColor(page, 0, '#ff0000');
  await setColor(page, 1, '#00ff00');

  await setNumericOption(page, 0, '3');
  await setNumericOption(page, 1, '40');
  await setNumericOption(page, 2, '4');

  await setCheckboxOption(page, 'Display text:', true);
  await setCheckboxOption(page, 'Display text:', false);
  await expect.poll(async () => canvas.evaluate((element) => (element as HTMLCanvasElement).toDataURL())).not.toBe(
    defaultPng,
  );

  const colors = await canvas.evaluate((element) => {
    const output = element as HTMLCanvasElement;
    const context = output.getContext('2d');
    if (!context) {
      throw new Error('Barcode canvas has no 2D context');
    }

    const { data } = context.getImageData(0, 0, output.width, output.height);
    const found = new Set<string>();
    for (let index = 0; index < data.length; index += 4) {
      found.add(`${data[index]},${data[index + 1]},${data[index + 2]}`);
    }
    return [...found];
  });
  expect(colors).toContain('255,0,0');
  expect(colors).toContain('0,255,0');
  await downloadPngMatchesCanvas(page, canvas);

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Download SVG barcode', exact: true }).click(),
  ]);
  const svg = await readFile(await download.path(), 'utf8');
  const expectedSvgOptions = {
    bcid: 'code39',
    text: 'ABC-123',
    barcolor: '#ff0000',
    textcolor: '#ff0000',
    backgroundcolor: '#00ff00',
    scale: 3,
    height: 40,
    padding: 4,
    includetext: false,
    textxalign: 'center' as const,
  };
  expect(svg).toBe(toSVG(expectedSvgOptions));
});
