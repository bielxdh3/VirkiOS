import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';

test.describe('Text - mermaid-exporter', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/mermaid-exporter');
    await expect(page.locator('.viewport svg')).toBeVisible({ timeout: 30_000 });
  });

  test('renders the default diagram and updates the preview for new code', async ({ page }) => {
    const svg = page.locator('.viewport svg');
    await expect(svg).toHaveAttribute('xmlns', 'http://www.w3.org/2000/svg');
    await expect(svg).toContainText('Start');
    await expect(svg).toContainText('Is it working?');
    await expect(svg).toContainText('Great!');
    await expect(svg).toContainText('Fix it!');

    await page.getByLabel('Your Mermaid to convert:').fill('graph LR\n  X[Alpha] --> Y[Beta]');
    await expect(svg).toContainText('Alpha');
    await expect(svg).toContainText('Beta');
    await expect(svg).not.toContainText('Great!');
  });

  test('exports SVG, PNG, and JPG with the rendered diagram inside', async ({ page }) => {
    const buttons = page.locator('.buttons button');
    await expect(buttons).toHaveCount(3);

    const svgDownloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Export as SVG', exact: true }).click();
    const svgDownload = await svgDownloadPromise;
    expect(svgDownload.suggestedFilename()).toBe('diagram.svg');
    const svg = await readFile(await svgDownload.path(), 'utf8');
    expect(svg).toMatch(/^<svg[^>]*xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
    expect(svg).toMatch(/<svg[^>]*width="\d+(\.\d+)?"/);
    expect(svg).toMatch(/<svg[^>]*height="\d+(\.\d+)?"/);
    expect(svg).toContain('Start');
    expect(svg).toContain('Great!');

    const pngDownloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Export as PNG', exact: true }).click();
    const pngDownload = await pngDownloadPromise;
    expect(pngDownload.suggestedFilename()).toBe('diagram.png');
    const png = await readFile(await pngDownload.path());
    expect([...png.subarray(0, 8)]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    expect(png.readUInt32BE(16)).toBeGreaterThan(0);
    expect(png.readUInt32BE(20)).toBeGreaterThan(0);
    expect(png.length).toBeGreaterThan(1000);

    const jpgDownloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Export as JPG', exact: true }).click();
    const jpgDownload = await jpgDownloadPromise;
    expect(jpgDownload.suggestedFilename()).toBe('diagram.jpg');
    const jpg = await readFile(await jpgDownload.path());
    expect([...jpg.subarray(0, 3)]).toEqual([0xff, 0xd8, 0xff]);
    expect(jpg.length).toBeGreaterThan(1000);
  });

  test('zooms, fits, pans by keyboard, and toggles fullscreen', async ({ page }) => {
    const zoomLevel = page.getByTestId('zoom-level');
    await expect(zoomLevel).toHaveText('100%');
    await page.getByTestId('zoom-in').click();
    await expect(zoomLevel).toHaveText('125%');
    await zoomLevel.click();
    await expect(zoomLevel).toHaveText('100%');

    const canvas = page.locator('.canvas');
    const before = await canvas.evaluate((element) => getComputedStyle(element).transform);
    await page.locator('.viewport').focus();
    await page.keyboard.press('ArrowRight');
    await expect.poll(async () => canvas.evaluate((element) => getComputedStyle(element).transform)).not.toBe(before);

    await page.getByTestId('fit-view').click();
    const fullscreen = page.getByTestId('toggle-fullscreen');
    if (await fullscreen.count()) {
      await fullscreen.click();
      await expect.poll(() => page.evaluate(() => Boolean(document.fullscreenElement))).toBe(true);
      await expect(fullscreen).toHaveAttribute('title', 'Exit fullscreen');
      await fullscreen.click();
      await expect.poll(() => page.evaluate(() => Boolean(document.fullscreenElement))).toBe(false);
    }
  });

  test('keeps the last valid diagram and blocks exports on syntax errors', async ({ page }) => {
    const input = page.getByLabel('Your Mermaid to convert:');
    await input.fill('graph TD\nA --> not valid {{{');
    await expect(page.locator('.error-overlay')).toContainText('Invalid Mermaid syntax');
    await expect(page.locator('.error-overlay')).toContainText('Showing the last valid diagram');
    await expect(page.locator('.canvas.stale')).toBeVisible();
    await expect(page.locator('.viewport svg')).toContainText('Start');
    await expect(page.getByRole('button', { name: 'Export as PNG', exact: true })).toBeDisabled();
    await expect(page.getByRole('button', { name: 'Export as JPG', exact: true })).toBeDisabled();
    await expect(page.getByRole('button', { name: 'Export as SVG', exact: true })).toBeDisabled();

    await input.fill('graph TD\nA[Fixed] --> B[Works]');
    await expect(page.locator('.error-overlay')).toHaveCount(0);
    await expect(page.locator('.viewport svg')).toContainText('Fixed');
    await expect(page.getByRole('button', { name: 'Export as SVG', exact: true })).toBeEnabled();
  });
});