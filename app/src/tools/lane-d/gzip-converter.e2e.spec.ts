import { Buffer } from 'node:buffer';
import { gunzipSync, inflateRawSync, inflateSync } from 'node:zlib';
import { type Page, expect, test } from '@playwright/test';

const TEXT = 'Hello, 世界! 😊\nsecond line';

const rawInput = (page: Page) =>
  page.getByPlaceholder('Put your string here...', { exact: true });
const compressedInput = (page: Page) =>
  page.getByPlaceholder('Your compressed string...', { exact: true });
const output = (page: Page, index: number) => page.getByTestId('area-content').nth(index);

async function readOutput(page: Page, index: number) {
  return ((await output(page, index).innerText()) ?? '').replace(/\r\n/g, '\n').trim();
}

test.describe('Tool - GZip/Deflate converter', () => {
  test('compresses text in gzip, zlib and deflate formats and decompresses every format', async ({ page }) => {
    await page.goto('/gzip-converter');
    await expect(page).toHaveTitle('GZip/Deflate converter - Virki OS');

    await expect.poll(() => readOutput(page, 0)).toBe('');
    await expect.poll(() => readOutput(page, 1)).toBe('');
    await expect.poll(() => readOutput(page, 2)).toBe('');
    await expect.poll(() => readOutput(page, 3)).toBe('');

    await rawInput(page).fill(TEXT);
    await expect.poll(async () => (await readOutput(page, 0)).length > 0).toBe(true);
    await expect.poll(async () => (await readOutput(page, 1)).length > 0).toBe(true);
    await expect.poll(async () => (await readOutput(page, 2)).length > 0).toBe(true);

    const gzipBase64 = await readOutput(page, 0);
    const zlibBase64 = await readOutput(page, 1);
    const deflateBase64 = await readOutput(page, 2);

    const gzip = Buffer.from(gzipBase64, 'base64');
    expect([...gzip.subarray(0, 3)]).toEqual([0x1f, 0x8b, 0x08]);
    expect(gunzipSync(gzip).toString('utf8')).toBe(TEXT);

    const zlib = Buffer.from(zlibBase64, 'base64');
    expect(zlib[0]).toBe(0x78);
    expect(inflateSync(zlib).toString('utf8')).toBe(TEXT);

    const deflate = Buffer.from(deflateBase64, 'base64');
    expect(inflateRawSync(deflate).toString('utf8')).toBe(TEXT);

    for (const compressed of [gzipBase64, zlibBase64, deflateBase64]) {
      await compressedInput(page).fill(compressed);
      await expect.poll(() => readOutput(page, 3)).toBe(TEXT);
      await expect(page.locator('.n-alert')).toHaveCount(0);
    }

    await compressedInput(page).fill(
      `${gzipBase64.slice(0, 12)}\n${gzipBase64.slice(12)}`,
    );
    await expect.poll(() => readOutput(page, 3)).toBe(TEXT);
  });

  test('reports clear errors for invalid base64 and invalid compressed data', async ({ page }) => {
    await page.goto('/gzip-converter');
    const input = compressedInput(page);

    await input.fill('not base64!');
    await expect(page.locator('.n-alert')).toContainText('Invalid base64 string');
    await expect.poll(() => readOutput(page, 3)).toBe('');

    await input.fill('AAAA');
    await expect(page.locator('.n-alert')).toContainText('Invalid compressed data');
    await expect.poll(() => readOutput(page, 3)).toBe('');

    await input.fill('   ');
    await expect(page.locator('.n-alert')).toHaveCount(0);
    await expect.poll(() => readOutput(page, 3)).toBe('');

    await rawInput(page).fill('');
    await expect.poll(() => readOutput(page, 0)).toBe('');
    await expect.poll(() => readOutput(page, 1)).toBe('');
    await expect.poll(() => readOutput(page, 2)).toBe('');
  });
});