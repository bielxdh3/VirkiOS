import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { chromium } from '@playwright/test';

const baseUrl = (process.env.LANE_B_BASE_URL || 'http://127.0.0.1:8473').replace(/\/$/, '');

async function colorFixture(page) {
  const base64 = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 40;
    canvas.height = 20;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas 2D is unavailable while creating the synthetic input.');
    context.fillStyle = '#ff0000';
    context.fillRect(0, 0, 20, 20);
    context.fillStyle = '#0000ff';
    context.fillRect(20, 0, 20, 20);
    return canvas.toDataURL('image/png').split(',')[1];
  });
  return Buffer.from(base64, 'base64');
}

async function parseDownloadedImage(page, download) {
  const filePath = await download.path();
  assert.ok(filePath, 'the image editor should produce a user download');
  const data = await readFile(filePath);
  return await page.evaluate(async (bytes) => {
    const image = new Image();
    image.src = `data:${bytes.mimeType};base64,${bytes.base64}`;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas 2D is unavailable while checking the saved image.');
    context.drawImage(image, 0, 0);
    const pixel = (x, y) => [...context.getImageData(x, y, 1, 1).data];
    return { width: canvas.width, height: canvas.height, top: pixel(10, 5), bottom: pixel(10, 35) };
  }, { base64: data.toString('base64'), mimeType: `image/${download.suggestedFilename().split('.').at(-1) === 'jpg' ? 'jpeg' : download.suggestedFilename().split('.').at(-1)}` });
}

function assertNearColor(actual, expected, label) {
  assert.ok(actual, `${label} pixel should be present`);
  for (let channel = 0; channel < 3; channel += 1) {
    assert.ok(Math.abs(actual[channel] - expected[channel]) <= 16, `${label} pixel should be close to ${expected.join(',')}; received ${actual.join(',')}`);
  }
}

test('OmniTools image editor rotates the UI input and saves every offered image format', { timeout: 120_000 }, async () => {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ locale: 'en-US', acceptDownloads: true, serviceWorkers: 'block' });
  const pageErrors = [];
  const consoleErrors = [];
  try {
    const page = await context.newPage();
    page.on('pageerror', (error) => pageErrors.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error') consoleErrors.push(message.text());
    });
    const response = await page.goto(`${baseUrl}/omni/image-generic/editor`, {
      waitUntil: 'domcontentloaded',
      timeout: 60_000,
    });
    assert.equal(response?.status(), 200, 'the real image editor should load');
    const fixture = await colorFixture(page);
    assert.deepEqual([fixture.readUInt32BE(16), fixture.readUInt32BE(20)], [40, 20], 'the synthetic input should be a 40x20 PNG');
    await page.locator('input[type="file"]').first().setInputFiles({
      name: 'lane-b-color-blocks.png',
      mimeType: 'image/png',
      buffer: fixture,
    });

    try {
      await page.waitForFunction(() => {
        const canvases = [...document.querySelectorAll('.FIE_canvas-container canvas')];
        return canvases.some((canvas) => {
          const context = canvas.getContext('2d');
          if (!context || !canvas.width || !canvas.height) return false;
          const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
          let redPixels = 0;
          let bluePixels = 0;
          for (let index = 0; index < pixels.length; index += 4) {
            if (pixels[index] > 180 && pixels[index + 1] < 100 && pixels[index + 2] < 100) redPixels += 1;
            if (pixels[index + 2] > 180 && pixels[index] < 100 && pixels[index + 1] < 100) bluePixels += 1;
            if (redPixels > 10 && bluePixels > 10) return true;
          }
          return false;
        });
      }, undefined, { timeout: 30_000 });
    } catch (error) {
      const state = await page.evaluate(() => [...document.querySelectorAll('.FIE_canvas-container canvas')].map((canvas) => ({
        width: canvas.width,
        height: canvas.height,
        visible: canvas.getClientRects().length > 0,
      })));
      throw new Error(`OmniTools image editor did not render the uploaded red and blue image; canvases=${JSON.stringify(state)}; pageErrors=${JSON.stringify(pageErrors)}; consoleErrors=${JSON.stringify(consoleErrors)}; waitError=${error.message}`);
    }

    const resizeTab = page.locator('.FIE_tabs .FIE_tab').filter({ hasText: 'Resize' });
    await resizeTab.click();
    const resizeWidth = page.locator('.FIE_resize-width-option input');
    const resizeHeight = page.locator('.FIE_resize-height-option input');
    await resizeWidth.waitFor({ state: 'visible', timeout: 10_000 });
    await resizeWidth.fill('40');
    await resizeHeight.fill('20');
    assert.deepEqual([await resizeWidth.inputValue(), await resizeHeight.inputValue()], ['40', '20']);
    await page.locator('.FIE_tabs .FIE_tab').first().click();

    const rotateTool = page.locator('.FIE_rotate-tool-button');
    await rotateTool.waitFor({ state: 'visible', timeout: 30_000 });
    await rotateTool.click();
    const rotationInput = page.locator('.FIE_rotate-slider input[type="range"]');
    await rotationInput.evaluate((input) => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
      setter?.call(input, '90');
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await page.getByText('90°', { exact: true }).waitFor({ state: 'visible', timeout: 10_000 });

    const saveButton = page.locator('.FIE_topbar-save-button');
    try {
      await saveButton.waitFor({ state: 'visible', timeout: 30_000 });
    } catch (error) {
      const state = await page.evaluate(() => ({
        title: document.title,
        path: location.pathname,
        visibleButtons: [...document.querySelectorAll('button')]
          .filter((button) => button.getClientRects().length > 0)
          .map((button) => ({ text: button.innerText.trim(), className: button.className, ariaLabel: button.getAttribute('aria-label') })),
        editorTools: [...document.querySelectorAll('[class*="tool-button"], [class*="topbar-"]')]
          .filter((element) => element.getClientRects().length > 0)
          .map((element) => ({ className: element.className, text: element.textContent.trim() })),
      }));
      throw new Error(`OmniTools image editor save control was not visible; state=${JSON.stringify(state)}; pageErrors=${JSON.stringify(pageErrors)}; consoleErrors=${JSON.stringify(consoleErrors)}; waitError=${error.message}`);
    }
    const formats = ['png', 'jpeg', 'jpg', 'webp'];
    for (const format of formats) {
      await saveButton.click();
      const saveModal = page.locator('.FIE_save-modal');
      await saveModal.waitFor({ state: 'visible', timeout: 10_000 });
      const extensionSelector = saveModal.locator('.FIE_save-extension-selector');
      await extensionSelector.click();
      await page.locator('.SfxMenu-root:visible').getByText(format, { exact: true }).click();
      const downloadPromise = page.waitForEvent('download', { timeout: 30_000 });
      await saveModal.getByRole('button', { name: /save/i }).click();
      const download = await downloadPromise;
      assert.match(download.suggestedFilename(), new RegExp(`\\.${format}$`, 'i'));
      const image = await parseDownloadedImage(page, download);
      assert.deepEqual([image.width, image.height], [20, 40], `${format} output should contain the 90 degree rotation; image=${JSON.stringify(image)}`);
      assertNearColor(image.top, [255, 0, 0], `${format} top marker`);
      assertNearColor(image.bottom, [0, 0, 255], `${format} bottom marker`);
    }
  } finally {
    try {
      await context.close();
    } finally {
      await browser.close();
    }
  }
});
