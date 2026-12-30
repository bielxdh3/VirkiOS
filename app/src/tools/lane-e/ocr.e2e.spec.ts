import { Buffer } from 'node:buffer';
import { type Page, expect, test } from '@playwright/test';
import { PDFDocument } from 'pdf-lib';
import { download, file, upload } from './helpers';

// Large black words on white, one picture per call.
async function words(page: Page, text: string) {
  const url = await page.evaluate((text) => {
    const canvas = Object.assign(document.createElement('canvas'), { width: 800, height: 200 });
    const context = canvas.getContext('2d')!;
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, 800, 200);
    context.fillStyle = '#000000';
    context.font = '64px sans-serif';
    context.fillText(text, 40, 120);
    return canvas.toDataURL('image/png');
  }, text);
  return Buffer.from(url.slice(url.indexOf(',') + 1), 'base64');
}

test('ocr-image reads pictures and every PDF page with the bundled languages', async ({ page }) => {
  test.setTimeout(240_000);
  const text = async () => (await download(page, () => page.getByRole('button', { name: 'Download', exact: true }).click())).bytes.toString().trim();
  for (const language of ['eng', 'chi_sim']) {
    await page.goto(`/ocr-image?lang=${language}`);
    await upload(page, file('words.png', await words(page, 'HELLO 2468'), 'image/png'));
    await expect(page.getByRole('button', { name: 'Download', exact: true })).toBeVisible({ timeout: 90_000 });
    await expect.poll(text, { timeout: 90_000 }).toMatch(/HELLO\s*2468/);
  }

  await page.goto('/ocr-image?lang=eng');
  const pdf = await PDFDocument.create();
  for (const word of ['FIRST PAGE', 'SECOND PAGE']) {
    // The tool renders pages at 1.5x: size the page so the picture keeps its own pixels.
    const [width, height] = [800 / 1.5, 200 / 1.5];
    pdf.addPage([width, height]).drawImage(await pdf.embedPng(await words(page, word)), { x: 0, y: 0, width, height });
  }
  await upload(page, file('pages.pdf', Buffer.from(await pdf.save()), 'application/pdf'));
  await expect.poll(async () => (await page.locator('.n-statistic').filter({ hasText: 'Pages' }).textContent()) ?? '', { timeout: 90_000 }).toContain('2');
  expect(await text()).toMatch(/^FIRST PAGE\s+=============\s+SECOND PAGE$/);

  await upload(page, file('broken.png', 'this is not an image', 'image/png'));
  await expect(page.locator('.c-alert')).toContainText('The text in this file could not be read', { timeout: 90_000 });
});
