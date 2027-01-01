import { Buffer } from 'node:buffer';
import { readFile } from 'node:fs/promises';
import { type Page, expect, test } from '@playwright/test';

async function setColor(page: Page, index: number, value: string) {
  await page.locator('.n-color-picker').nth(index).click();
  const input = page.locator('.n-color-picker-panel:visible input').last();
  await expect(input).toBeVisible();
  await input.fill(value);
  await input.press('Enter');
  await page.keyboard.press('Escape');
}

async function decodeInApp(page: Page, png: Buffer) {
  await page.goto('/qr-code-decoder');
  await page.locator('input[type=file]').setInputFiles({ name: 'contact-qr.png', mimeType: 'image/png', buffer: png });
  const decoded = page.getByTestId('area-content').first();
  await expect(decoded).toBeVisible();
  return (await decoded.innerText()).replace(/\r\n/g, '\n');
}

async function imageColors(page: Page) {
  return page.evaluate(async () => {
    const img = document.querySelector('img[alt="contact-info-qrcode"]') as HTMLImageElement | null;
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

test.describe('Tool - QR contact info generator', () => {
  const image = (page: Page) => page.locator('img[alt="contact-info-qrcode"]');
  const alert = (page: Page) => page.locator('.c-alert');
  const downloadButton = (page: Page) => page.getByRole('button', { name: 'Download QR Code', exact: true });

  test('encodes every contact field into a downloadable vCard QR code', async ({ page }) => {
    await page.goto('/qr-contact-info-generator');
    await expect(image(page)).toHaveCount(0);
    await expect(downloadButton(page)).toHaveCount(0);

    await page.getByLabel('Full Name', { exact: true }).fill('Ada Lovelace');
    await page.getByLabel('Job Role', { exact: true }).fill('Software Engineer');
    await page.getByLabel('Phone Number', { exact: true }).fill('+1 234 567 8901');
    await page.getByLabel('Email Address', { exact: true }).fill('ada@example.test');
    await page.getByLabel('Website', { exact: true }).fill('https://example.test/ada');
    await page.getByLabel('Company Address', { exact: true }).fill('123 Main St, City');

    await expect(image(page)).toBeVisible();
    await expect(image(page)).toHaveAttribute('src', /^data:image\/png;base64,/);
    await expect(alert(page)).toHaveCount(0);

    const [download] = await Promise.all([page.waitForEvent('download'), downloadButton(page).click()]);
    expect(download.suggestedFilename()).toBe('contact-info-qr.png');
    const bytes = await readFile((await download.path())!);
    expect(bytes.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
    expect(bytes.readUInt32BE(16)).toBe(1024);
    expect(bytes.readUInt32BE(20)).toBe(1024);

    const decoded = await decodeInApp(page, bytes);
    expect(decoded).toBe(
      [
        'BEGIN:VCARD',
        'VERSION:3.0',
        'FN:Ada Lovelace',
        'TITLE:Software Engineer',
        'TEL:+1 234 567 8901',
        'EMAIL:ada@example.test',
        'URL:https://example.test/ada',
        'ADR:123 Main St\\, City',
        'END:VCARD',
      ].join('\n'),
    );
  });

  test('escapes text values, applies both colors, clears empty input and reports oversized data', async ({ page }) => {
    await page.goto('/qr-contact-info-generator');
    await page.getByLabel('Full Name', { exact: true }).fill('Ada; Lovelace, A\\B');
    await page.getByLabel('Job Role', { exact: true }).fill('Lead Engineer');

    const source = await image(page).getAttribute('src');
    expect(source).toMatch(/^data:image\/png;base64,/);
    const decoded = await decodeInApp(page, Buffer.from(source!.split(',')[1], 'base64'));
    expect(decoded).toBe(
      ['BEGIN:VCARD', 'VERSION:3.0', 'FN:Ada\\; Lovelace\\, A\\\\B', 'TITLE:Lead Engineer', 'END:VCARD'].join('\n'),
    );

    await page.goto('/qr-contact-info-generator');
    await page.getByLabel('Full Name', { exact: true }).fill('Grace Hopper');
    await expect(image(page)).toBeVisible();
    await expect.poll(async () => (await imageColors(page)).length).toBeGreaterThanOrEqual(2);

    const defaultColors = await imageColors(page);
    expect(defaultColors).toContain('0,0,0');
    expect(defaultColors).toContain('255,255,255');
    const defaultSource = await image(page).getAttribute('src');

    await setColor(page, 0, '#ff0000');
    await setColor(page, 1, '#0000ff');
    await expect.poll(() => image(page).getAttribute('src')).not.toBe(defaultSource);
    await expect.poll(async () => (await imageColors(page)).includes('255,0,0')).toBe(true);
    await expect.poll(async () => (await imageColors(page)).includes('0,0,255')).toBe(true);

    await page.getByLabel('Full Name', { exact: true }).fill('');
    await expect(image(page)).toHaveCount(0);
    await expect(downloadButton(page)).toHaveCount(0);

    await page.getByLabel('Full Name', { exact: true }).fill('A'.repeat(4000));
    await expect(alert(page)).toBeVisible();
    await expect(alert(page)).toContainText('Failed to generate QR code');
    await expect(image(page)).toHaveCount(0);
    await expect(downloadButton(page)).toHaveCount(0);

    await page.getByLabel('Full Name', { exact: true }).fill('Grace Hopper');
    await expect(alert(page)).toHaveCount(0);
    await expect(image(page)).toBeVisible();
    await expect(downloadButton(page)).toBeVisible();
  });
});