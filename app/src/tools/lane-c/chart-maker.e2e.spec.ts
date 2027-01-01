import { readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { type Locator, type Page, expect, test } from '@playwright/test';
import { parse } from 'yaml';

const en = parse(readFileSync('locales/en.yml', 'utf8'));
const tool = en.tools['chart-maker'];

interface ImageSnapshot {
  width: number;
  height: number;
  bytes: number[];
  colors: string[];
}

async function setColor(page: Page, value: string) {
  await page.locator('.vk-form .n-color-picker').click();
  const input = page.locator('.n-color-picker-panel:visible input').last();
  await expect(input).toBeVisible();
  await input.fill(value);
  await input.press('Enter');
  await page.keyboard.press('Escape');
}

async function setType(page: Page, value: 'bar' | 'line' | 'pie') {
  const group = page.getByRole('radiogroup', { name: tool.options.type.label, exact: true });
  const radio = group.getByRole('radio', { name: tool.options.type.values[value], exact: true });
  await radio.click();
  await expect(radio).toHaveAttribute('aria-checked', 'true');
}

async function setNumber(page: Page, label: string, value: string) {
  const input = page.getByRole('spinbutton', { name: label, exact: true });
  await input.fill(value);
  await input.press('Enter');
  await expect(input).toHaveValue(value);
}

async function setShowValues(page: Page, checked: boolean) {
  const checkbox = page.getByRole('checkbox', { name: tool.options.showValues.label, exact: true });
  if ((await checkbox.getAttribute('aria-checked')) !== String(checked)) {
    await checkbox.click();
  }
  await expect(checkbox).toHaveAttribute('aria-checked', String(checked));
}

async function render(page: Page, image: Locator): Promise<ImageSnapshot> {
  const previousSource = (await image.count()) > 0 ? await image.getAttribute('src') : null;
  await page.locator('[data-test="run"]').click();
  await expect(image).toBeVisible();
  if (previousSource !== null) {
    await expect.poll(() => image.getAttribute('src')).not.toBe(previousSource);
  }
  await expect
    .poll(() => image.evaluate((element) => (element as HTMLImageElement).complete && (element as HTMLImageElement).naturalWidth > 0))
    .toBe(true);

  return image.evaluate(async (element) => {
    const preview = element as HTMLImageElement;
    await preview.decode();
    const response = await fetch(preview.src);
    const bytes = Array.from(new Uint8Array(await response.arrayBuffer()));
    const canvas = document.createElement('canvas');
    canvas.width = preview.naturalWidth;
    canvas.height = preview.naturalHeight;
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Could not read the rendered chart pixels');
    }
    context.drawImage(preview, 0, 0);
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
    const colors = new Set<string>();
    for (let index = 0; index < pixels.length; index += 4) {
      colors.add(`${pixels[index]},${pixels[index + 1]},${pixels[index + 2]}`);
    }
    return { width: preview.naturalWidth, height: preview.naturalHeight, bytes, colors: [...colors] };
  });
}

test('chart-maker: renders all chart types and options in the downloaded PNG', async ({ page }) => {
  await page.goto('/chart-maker');

  const input = page.getByRole('textbox', { name: tool.input.label, exact: true });
  const title = page.getByRole('textbox', { name: tool.options.title.label, exact: true });
  const image = page.locator('[data-test="output-image"]');
  await input.fill('Alpha;4\nBeta\t2,5');
  await setType(page, 'bar');
  await title.fill('Lane C chart');
  await setColor(page, '#ff0000');
  await setNumber(page, tool.options.width.label, '320');
  await setNumber(page, tool.options.height.label, '240');
  await setShowValues(page, true);

  const barsWithValues = await render(page, image);
  expect(barsWithValues.width).toBe(320);
  expect(barsWithValues.height).toBe(240);
  expect(barsWithValues.bytes.slice(0, 8)).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
  expect(barsWithValues.colors).toContain('255,0,0');
  expect(barsWithValues.colors).toContain('255,255,255');

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('[data-test="save"]').click(),
  ]);
  expect(download.suggestedFilename()).toBe('chart.png');
  expect(await readFile(await download.path())).toEqual(Buffer.from(barsWithValues.bytes));

  await setShowValues(page, false);
  const barsWithoutValues = await render(page, image);
  expect(barsWithoutValues.bytes).not.toEqual(barsWithValues.bytes);
  await title.fill('');
  const barsWithoutTitle = await render(page, image);
  expect(barsWithoutTitle.bytes).not.toEqual(barsWithoutValues.bytes);

  await setType(page, 'line');
  await title.fill('Trend');
  await setColor(page, '#0000ff');
  await setNumber(page, tool.options.width.label, '400');
  await setNumber(page, tool.options.height.label, '280');
  const line = await render(page, image);
  expect(line.width).toBe(400);
  expect(line.height).toBe(280);
  expect(line.colors).toContain('0,0,255');
  expect(line.bytes).not.toEqual(barsWithoutTitle.bytes);

  await input.fill('A,4\nB,3\nC,2');
  await setType(page, 'pie');
  await title.fill('Share');
  await setShowValues(page, true);
  await setNumber(page, tool.options.width.label, '360');
  await setNumber(page, tool.options.height.label, '260');
  const pie = await render(page, image);
  expect(pie.width).toBe(360);
  expect(pie.height).toBe(260);
  expect(pie.colors).toContain('78,121,167');
  expect(pie.colors).toContain('242,142,43');
  expect(pie.colors).toContain('225,87,89');
  expect(pie.bytes).not.toEqual(line.bytes);
});

test('chart-maker: explains blank input and the exact invalid line without output', async ({ page }) => {
  await page.goto('/chart-maker');
  const input = page.getByRole('textbox', { name: tool.input.label, exact: true });
  const why = page.locator('.vk-why');
  const image = page.locator('[data-test="output-image"]');

  await page.locator('[data-test="run"]').click();
  await expect(why).toContainText('there are no numbers to draw.');
  await expect(image).toHaveCount(0);

  await input.fill('A, 12\nnot a number');
  await page.locator('[data-test="run"]').click();
  await expect(why).toContainText('The chart could not use lines 2.');
  await expect(image).toHaveCount(0);
});
