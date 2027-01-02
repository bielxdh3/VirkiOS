import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { chromium, expect } from '@playwright/test';
import { PDFDocument, PageSizes } from 'pdf-lib';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import { decompressFrames, parseGIF } from 'gifuct-js';

const baseUrl = (process.env.LANE_B_BASE_URL || 'http://127.0.0.1:8473').replace(/\/$/, '');
const pageFormats = [
  '4A0', '2A0', 'A0', 'A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7', 'A8', 'A9', 'A10',
  'B0', 'B1', 'B2', 'B3', 'B4', 'B5', 'B6', 'B7', 'B8', 'B9', 'B10',
  'C0', 'C1', 'C2', 'C3', 'C4', 'C5', 'C6', 'C7', 'C8', 'C9', 'C10',
  'RA0', 'RA1', 'RA2', 'RA3', 'RA4', 'SRA0', 'SRA1', 'SRA2', 'SRA3', 'SRA4',
  'Executive', 'Folio', 'Legal', 'Letter', 'Tabloid',
];

async function withTool(route, work) {
  const browser = await chromium.launch({ headless: true });
  try {
    const context = await browser.newContext({ locale: 'en-US', serviceWorkers: 'block', acceptDownloads: true });
    await context.addInitScript(() => window.localStorage.setItem('locale', 'en'));
    const page = await context.newPage();
    const response = await page.goto(baseUrl + route, { waitUntil: 'domcontentloaded', timeout: 120_000 });
    assert.equal(response?.status(), 200, route + ' should load the real tool');
    await page.locator('.vk-tool h1').waitFor({ state: 'visible', timeout: 30_000 });
    return await work(page);
  } finally {
    await browser.close();
  }
}

async function pngFixture(page, width, height, pixels) {
  const base64 = await page.evaluate(({ width, height, pixels }) => {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas is unavailable while creating the lane B image.');
    context.putImageData(new ImageData(new Uint8ClampedArray(pixels), width, height), 0, 0);
    return canvas.toDataURL('image/png').split(',')[1];
  }, { width, height, pixels });
  return Buffer.from(base64, 'base64');
}

async function imagePixels(page, bytes, mimeType, points) {
  return page.evaluate(async ({ base64, mimeType, points }) => {
    const image = new Image();
    image.src = 'data:' + mimeType + ';base64,' + base64;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) throw new Error('Canvas is unavailable while decoding the downloaded image.');
    context.drawImage(image, 0, 0);
    return {
      width: canvas.width,
      height: canvas.height,
      pixels: points.map(([x, y]) => [...context.getImageData(x, y, 1, 1).data]),
    };
  }, { base64: bytes.toString('base64'), mimeType, points });
}

function assertPixel(actual, expected, label, tolerance = 2) {
  assert.ok(actual, label + ' should be present');
  for (let channel = 0; channel < 4; channel += 1) {
    assert.ok(Math.abs(actual[channel] - expected[channel]) <= tolerance,
      label + ': expected ' + expected.join(',') + ', got ' + actual.join(','));
  }
}

async function setSegment(page, label, value) {
  const group = page.getByRole('radiogroup', { name: label });
  await group.getByRole('radio', { name: value, exact: true }).click();
}

async function selectOption(page, label, value, visibleName = value) {
  const combo = page.getByRole('combobox', { name: label });
  await combo.click();
  await page.getByRole('option', { name: visibleName, exact: true }).click();
}

async function setNumber(page, label, value) {
  const input = page.getByRole('spinbutton', { name: label });
  await input.fill(String(value));
  await input.press('Tab');
}

async function setSlider(page, label, edge) {
  const field = page.locator('.vk-field').filter({ hasText: label }).first();
  const handle = field.getByRole('slider', { name: label });
  const rail = field.locator('.n-slider-rail');
  const bounds = await rail.boundingBox();
  assert.ok(bounds && bounds.width > 2, label + ' should have a usable slider track');
  const endpoint = edge === 'Home' ? 'aria-valuemin' : 'aria-valuemax';
  const expected = await handle.getAttribute(endpoint);
  assert.notEqual(expected, null, label + ' should expose its slider limits');
  await rail.click({ position: { x: edge === 'Home' ? 1 : bounds.width - 1, y: bounds.height / 2 } });
  await expect(handle).toHaveAttribute('aria-valuenow', expected);
}

async function downloadResult(page, timeoutMs = 120_000, run = true) {
  const action = page.locator('[data-test="run"]:not([disabled]), [data-test="rerun"]:not([disabled])').first();
  if (run) {
    await action.waitFor({ state: 'visible', timeout: timeoutMs });
    await action.click();
  }
  const button = page.locator('[data-test="download-one"]:not([disabled])');
  const why = page.locator('.vk-why').first();
  let ready;
  try {
    ready = await Promise.race([
      button.waitFor({ state: 'visible', timeout: timeoutMs }).then(() => true),
      why.waitFor({ state: 'visible', timeout: timeoutMs }).then(() => false),
    ]);
  }
  catch (error) {
    throw new Error('The tool produced no downloadable output at ' + page.url() + ': ' + error.message);
  }
  if (!ready) {
    const summary = await why.innerText();
    let details = '';
    const copyDetails = page.locator('[data-test="copy-details"]').first();
    if (await copyDetails.count()) {
      try {
        await page.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(page.url()).origin });
        await copyDetails.click({ timeout: 5_000 });
        await expect(copyDetails).toContainText('Copied', { timeout: 5_000 });
        details = await page.evaluate(() => navigator.clipboard.readText());
      }
      catch (_) {
        details = '';
      }
    }
    throw new Error('The tool reported an error at ' + page.url() + ': ' + summary + (details ? '\nTechnical details:\n' + details : ''));
  }
  const [download] = await Promise.all([
    page.waitForEvent('download', { timeout: timeoutMs }),
    button.click(),
  ]);
  const filePath = await download.path();
  assert.ok(filePath, 'the tool should provide a downloadable output file');
  return { name: download.suggestedFilename(), bytes: await readFile(filePath) };
}

async function waitForFreshVisualResult(page, previousSource) {
  const preview = page.getByRole('img', { name: 'Result' });
  await expect(preview).toBeVisible();
  await expect.poll(() => preview.getAttribute('src'), { timeout: 120_000 })
    .not.toBe(previousSource);
}

async function assertWhyBox(page, label) {
  const why = page.locator('.vk-why').first();
  await why.waitFor({ state: 'visible', timeout: 60_000 });
  const text = await why.innerText();
  assert.ok(text.length > 20, label + ' should explain what went wrong and what to do');
  assert.equal(await page.locator('[data-test="download-one"]:enabled').count(), 0,
    label + ' must not offer an output for invalid input');
}

async function firstPdfImagePixel(bytes) {
  const document = await pdfjs.getDocument({
    data: new Uint8Array(bytes),
    isEvalSupported: false,
    isOffscreenCanvasSupported: false,
  }).promise;
  try {
    assert.equal(document.numPages, 1, 'the small known image should fit on one selected page');
    const page = await document.getPage(1);
    const operators = await page.getOperatorList();
    const at = operators.fnArray.indexOf(pdfjs.OPS.paintImageXObject);
    assert.notEqual(at, -1, 'the generated PDF should draw the known source image');
    const id = operators.argsArray[at][0];
    const image = await new Promise((resolve) =>
      (id.startsWith('g_') ? page.commonObjs : page.objs).get(id, resolve));
    if (image.kind === pdfjs.ImageKind.GRAYSCALE_1BPP) {
      const value = image.data[0] & 0x80 ? 255 : 0;
      return [value, value, value, 255];
    }
    const step = image.kind === pdfjs.ImageKind.RGBA_32BPP ? 4 : 3;
    const pixel = [...image.data.slice(0, step)];
    return step === 3 ? [...pixel, 255] : pixel;
  } finally {
    await document.destroy();
  }
}

test('OmniTools image color replacement checks the exact pixels and transparent-color switches', { timeout: 300_000 }, async () => {
  await withTool('/omni/image-generic/change-colors', async (page) => {
    const input = await pngFixture(page, 2, 1, [
      255, 255, 255, 255, 0, 0, 255, 255,
    ]);
    await page.locator('[data-test="file-input"]').setInputFiles({
      name: 'lane-b-color-pixels.png',
      mimeType: 'image/png',
      buffer: input,
    });
    const changed = await downloadResult(page, 120_000, false);
    assert.match(changed.name, /\.png$/i);
    let decoded = await imagePixels(page, changed.bytes, 'image/png', [[0, 0], [1, 0]]);
    assertPixel(decoded.pixels[0], [0, 0, 0, 255], 'white replaced with the default black');
    assertPixel(decoded.pixels[1], [0, 0, 255, 255], 'unmatched blue pixel');

    await page.getByRole('checkbox', { name: 'Make it transparent' }).check();
    const transparent = await downloadResult(page, 120_000, false);
    decoded = await imagePixels(page, transparent.bytes, 'image/png', [[0, 0], [1, 0]]);
    assertPixel(decoded.pixels[0], [0, 0, 0, 0], 'selected white pixel made transparent');
    assertPixel(decoded.pixels[1], [0, 0, 255, 255], 'unmatched blue pixel stays intact');

    const transparentInput = await pngFixture(page, 2, 1, [
      0, 0, 0, 0, 255, 255, 255, 255,
    ]);
    await page.locator('[data-test="file-input"]').setInputFiles({
      name: 'lane-b-transparent-pixels.png',
      mimeType: 'image/png',
      buffer: transparentInput,
    });
    await page.getByRole('checkbox', { name: 'Make it transparent' }).uncheck();
    await page.getByRole('checkbox', { name: 'Replace the transparent parts' }).check();
    await setSlider(page, 'Similarity (%)', 'Home');
    const filled = await downloadResult(page, 120_000, false);
    decoded = await imagePixels(page, filled.bytes, 'image/png', [[0, 0], [1, 0]]);
    assertPixel(decoded.pixels[0], [0, 0, 0, 255], 'transparent source pixel replaced with black');
    assertPixel(decoded.pixels[1], [255, 255, 255, 255], 'opaque white excluded from transparent-only replacement');
  });
});

test('OmniTools image opacity checks solid, color background, linear and radial gradient outputs', { timeout: 300_000 }, async () => {
  await withTool('/omni/image-generic/change-opacity', async (page) => {
    const blue = [0, 0, 255, 255];
    const pixels = Array.from({ length: 100 * 100 }, () => blue).flat();
    const input = await pngFixture(page, 100, 100, pixels);
    await page.locator('[data-test="file-input"]').setInputFiles({
      name: 'lane-b-blue-square.png',
      mimeType: 'image/png',
      buffer: input,
    });

    let output = await downloadResult(page, 120_000, false);
    let decoded = await imagePixels(page, output.bytes, 'image/png', [[50, 50]]);
    assertPixel(decoded.pixels[0], [0, 0, 255, 128], 'solid 50 percent opacity', 3);

    await setSegment(page, 'Background', 'Color');
    output = await downloadResult(page, 120_000, false);
    decoded = await imagePixels(page, output.bytes, 'image/png', [[50, 50]]);
    assertPixel(decoded.pixels[0], [127, 127, 255, 255], 'solid opacity over the default white background', 3);

    const beforeLinear = await page.getByRole('img', { name: 'Result' }).getAttribute('src');
    await setSegment(page, 'How to apply', 'Gradient');
    await setSlider(page, 'Opacity', 'End');
    await page.getByRole('button', { name: /Advanced/ }).click();
    await page.getByRole('region', { name: 'Advanced options' }).waitFor({ state: 'visible' });
    await setSegment(page, 'Gradient type', 'Linear');
    await setSegment(page, 'Circular gradient direction', 'Inside out');
    await setNumber(page, 'Distance from the left', 10);
    await setNumber(page, 'Distance from the top', 10);
    await setNumber(page, 'Area width', 80);
    await setNumber(page, 'Area height', 80);

    await waitForFreshVisualResult(page, beforeLinear);
    output = await downloadResult(page, 120_000, false);
    decoded = await imagePixels(page, output.bytes, 'image/png', [[10, 50], [89, 50], [5, 50]]);
    assertPixel(decoded.pixels[0], [255, 255, 255, 255], 'linear gradient starts with the selected white color', 3);
    assertPixel(decoded.pixels[1], [0, 0, 255, 255], 'linear gradient fades to the source image', 12);
    assertPixel(decoded.pixels[2], [0, 0, 255, 255], 'linear gradient stays inside the selected area', 3);

    const beforeCircular = await page.getByRole('img', { name: 'Result' }).getAttribute('src');
    await setSegment(page, 'Gradient type', 'Circular');
    await setSegment(page, 'Circular gradient direction', 'Inside out');
    await waitForFreshVisualResult(page, beforeCircular);
    output = await downloadResult(page, 120_000, false);
    decoded = await imagePixels(page, output.bytes, 'image/png', [[50, 50], [10, 50]]);
    // Canvas samples each pixel at its center, half a pixel away from this gradient's geometric center.
    assertPixel(decoded.pixels[0], [255, 255, 255, 255], 'inside-out radial gradient paints the center', 8);
    assertPixel(decoded.pixels[1], [0, 0, 255, 255], 'inside-out radial gradient fades at the edge', 12);

    const beforeOutsideIn = await page.getByRole('img', { name: 'Result' }).getAttribute('src');
    await setSegment(page, 'Circular gradient direction', 'Outside in');
    await waitForFreshVisualResult(page, beforeOutsideIn);
    output = await downloadResult(page, 120_000, false);
    decoded = await imagePixels(page, output.bytes, 'image/png', [[50, 50], [10, 50]]);
    assertPixel(decoded.pixels[0], [0, 0, 255, 255], 'outside-in radial gradient leaves the center clear', 12);
    assertPixel(decoded.pixels[1], [255, 255, 255, 255], 'outside-in radial gradient paints the edge', 8);
  });
});

test('OmniTools image compression keeps decoded pixels while honoring size and quality settings', { timeout: 300_000 }, async () => {
  await withTool('/omni/image-generic/compress', async (page) => {
    const input = await page.evaluate(() => {
      const canvas = document.createElement('canvas');
      canvas.width = 1024;
      canvas.height = 1024;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Canvas is unavailable while creating the JPEG fixture.');
      const image = context.createImageData(canvas.width, canvas.height);
      let state = 27;
      for (let index = 0; index < image.data.length; index += 4) {
        state = (state * 48271) % 2147483647;
        image.data[index] = state & 255;
        image.data[index + 1] = (state >>> 8) & 255;
        image.data[index + 2] = (state >>> 16) & 255;
        image.data[index + 3] = 255;
      }
      for (const [left, top, color] of [
        [128, 128, [255, 0, 0]],
        [448, 448, [0, 255, 0]],
        [832, 832, [0, 0, 255]],
      ]) {
        for (let y = top; y < top + 128; y += 1) {
          for (let x = left; x < left + 128; x += 1) {
            const offset = (y * canvas.width + x) * 4;
            image.data[offset] = color[0];
            image.data[offset + 1] = color[1];
            image.data[offset + 2] = color[2];
          }
        }
      }
      context.putImageData(image, 0, 0);
      return canvas.toDataURL('image/jpeg', 0.98).split(',')[1];
    });
    const inputBytes = Buffer.from(input, 'base64');
    assert.ok(inputBytes.length > 500_000, 'the noisy JPEG should be large enough to exercise compression');
    await page.locator('[data-test="file-input"]').setInputFiles({
      name: 'lane-b-noisy-photo.jpg',
      mimeType: 'image/jpeg',
      buffer: inputBytes,
    });
    await setNumber(page, 'Largest size per image (MB)', 0.5);
    await setNumber(page, 'Quality (%)', 80);
    const highQuality = await downloadResult(page);
    assert.match(highQuality.name, /\.jpg$/i);
    assert.ok(highQuality.bytes.length <= 524_288, 'the selected 0.5 MB size limit should bound the downloaded JPEG');
    let decoded = await imagePixels(page, highQuality.bytes, 'image/jpeg', [[1, 1]]);
    assert.ok(decoded.width <= 1024 && decoded.height <= 1024, 'compression should not upscale the image');
    assert.equal(decoded.width, decoded.height, 'compression should preserve the square aspect ratio');
    const samplePoints = [[192, 192], [512, 512], [896, 896]].map(([x, y]) => [
      Math.round(x * decoded.width / 1024),
      Math.round(y * decoded.height / 1024),
    ]);
    decoded = await imagePixels(page, highQuality.bytes, 'image/jpeg', samplePoints);
    assertPixel(decoded.pixels[0], [255, 0, 0, 255], 'compressed red fixture region', 36);
    assertPixel(decoded.pixels[1], [0, 255, 0, 255], 'compressed green fixture region', 36);
    assertPixel(decoded.pixels[2], [0, 0, 255, 255], 'compressed blue fixture region', 36);

    await setNumber(page, 'Quality (%)', 30);
    const lowerQuality = await downloadResult(page);
    decoded = await imagePixels(page, lowerQuality.bytes, 'image/jpeg', [[1, 1]]);
    assert.ok(decoded.width <= 1024 && decoded.height <= 1024, 'lower quality should not upscale the image');
    assert.equal(decoded.width, decoded.height, 'lower quality should preserve the square aspect ratio');
    const lowerQualityPoints = [[192, 192], [512, 512], [896, 896]].map(([x, y]) => [
      Math.round(x * decoded.width / 1024),
      Math.round(y * decoded.height / 1024),
    ]);
    decoded = await imagePixels(page, lowerQuality.bytes, 'image/jpeg', lowerQualityPoints);
    assertPixel(decoded.pixels[0], [255, 0, 0, 255], 'lower-quality red fixture region', 36);
    assertPixel(decoded.pixels[1], [0, 255, 0, 255], 'lower-quality green fixture region', 36);
    assertPixel(decoded.pixels[2], [0, 0, 255, 255], 'lower-quality blue fixture region', 36);
    assert.ok(lowerQuality.bytes.length < highQuality.bytes.length,
      'lower selected quality should create a smaller file while preserving the image aspect ratio');
  });
});

test('OmniTools transparent PNG honors the tolerance range in the decoded alpha channel', { timeout: 180_000 }, async () => {
  await withTool('/omni/image-generic/create-transparent', async (page) => {
    const input = await pngFixture(page, 3, 1, [
      255, 255, 255, 255, 240, 240, 240, 255, 0, 0, 255, 255,
    ]);
    await page.locator('[data-test="file-input"]').setInputFiles({
      name: 'lane-b-white-background.png',
      mimeType: 'image/png',
      buffer: input,
    });
    let output = await downloadResult(page, 120_000, false);
    let decoded = await imagePixels(page, output.bytes, 'image/png', [[0, 0], [1, 0], [2, 0]]);
    assert.equal(decoded.pixels[0][3], 0, 'the selected white should become transparent');
    assert.equal(decoded.pixels[1][3], 0, 'the default tolerance should remove a near-white pixel');
    assertPixel(decoded.pixels[2], [0, 0, 255, 255], 'blue is outside the selected color');

    const tolerance = page.getByRole('slider', { name: 'Tolerance (%)' });
    await setSlider(page, 'Tolerance (%)', 'Home');
    assert.equal(await tolerance.getAttribute('aria-valuenow'), '0', 'the tolerance control should reach its zero endpoint');
    output = await downloadResult(page, 120_000, false);
    decoded = await imagePixels(page, output.bytes, 'image/png', [[0, 0], [1, 0]]);
    assert.equal(decoded.pixels[0][3], 0, 'zero tolerance still removes exact white');
    assert.equal(decoded.pixels[1][3], 255, 'zero tolerance leaves the near-white pixel');
  });
});

test('OmniTools image rotation checks all preset angles and the custom angle', { timeout: 300_000 }, async () => {
  await withTool('/omni/image-generic/rotate', async (page) => {
    const input = await pngFixture(page, 40, 20, Array.from({ length: 40 * 20 }, (_, index) => {
      const x = index % 40;
      return x < 20 ? [255, 0, 0, 255] : [0, 0, 255, 255];
    }).flat());
    await page.locator('[data-test="file-input"]').setInputFiles({
      name: 'lane-b-red-blue.png',
      mimeType: 'image/png',
      buffer: input,
    });
    for (const angle of ['90', '180', '270']) {
      await setSegment(page, 'How to choose the angle', 'Preset');
      await selectOption(page, 'Preset angle', angle, angle + ' degrees');
      const output = await downloadResult(page);
      assert.match(output.name, /\.png$/i);
      const points = angle === '180' ? [[5, 10], [35, 10]] : [[10, 5], [10, 35]];
      const decoded = await imagePixels(page, output.bytes, 'image/png', points);
      if (angle === '180') {
        assert.deepEqual([decoded.width, decoded.height], [40, 20]);
        assertPixel(decoded.pixels[0], [0, 0, 255, 255], 'left side after 180 degrees');
        assertPixel(decoded.pixels[1], [255, 0, 0, 255], 'right side after 180 degrees');
      } else {
        assert.deepEqual([decoded.width, decoded.height], [20, 40]);
        const top = angle === '90' ? [255, 0, 0, 255] : [0, 0, 255, 255];
        const bottom = angle === '90' ? [0, 0, 255, 255] : [255, 0, 0, 255];
        assertPixel(decoded.pixels[0], top, 'top half after ' + angle + ' degrees');
        assertPixel(decoded.pixels[1], bottom, 'bottom half after ' + angle + ' degrees');
      }
    }

    await setSegment(page, 'How to choose the angle', 'Custom');
    await setNumber(page, 'Custom angle (degrees)', 45);
    const custom = await downloadResult(page);
    const decoded = await imagePixels(page, custom.bytes, 'image/png', [[10, 21], [32, 21]]);
    assert.deepEqual([decoded.width, decoded.height], [42, 42]);
    assertPixel(decoded.pixels[0], [255, 0, 0, 255], 'red side after custom 45 degrees', 20);
    assertPixel(decoded.pixels[1], [0, 0, 255, 255], 'blue side after custom 45 degrees', 20);

    await setNumber(page, 'Custom angle (degrees)', '');
    const run = page.locator('[data-test="rerun"]:not([disabled]), [data-test="run"]:not([disabled])').first();
    if (await run.count()) await run.click();
    await assertWhyBox(page, 'an empty custom angle');
  });
});

test('OmniTools image-to-pages parses every offered paper size and the selected unit settings', { timeout: 600_000 }, async () => {
  await withTool('/omni/image-generic/split-to-pages', async (page) => {
    const input = await pngFixture(page, 40, 20, Array.from({ length: 40 * 20 }, (_, index) => {
      const x = index % 40;
      return x < 20 ? [255, 0, 0, 255] : [0, 0, 255, 255];
    }).flat());
    await page.locator('[data-test="file-input"]').setInputFiles({
      name: 'lane-b-map.png',
      mimeType: 'image/png',
      buffer: input,
    });
    await setSegment(page, 'Unit', 'Points');
    await setNumber(page, 'Margin around each page', 0);
    await setNumber(page, 'Pixels in the image', 100);
    await setNumber(page, 'Number of squares', 1);
    await setNumber(page, 'Printed size of one square', 72);

    for (const unit of [
      { label: 'Points', size: 72 },
      { label: 'Millimetres', size: 25.4 },
      { label: 'Inches', size: 1 },
    ]) {
      await setSegment(page, 'Unit', unit.label);
      await setNumber(page, 'Margin around each page', 0);
      await setNumber(page, 'Pixels in the image', 100);
      await setNumber(page, 'Number of squares', 1);
      await setNumber(page, 'Printed size of one square', unit.size);

      for (const format of pageFormats) {
        await selectOption(page, 'Paper size', format);
        const output = await downloadResult(page);
        assert.match(output.name, /\.pdf$/i);
        const document = await PDFDocument.load(output.bytes);
        const pages = document.getPages();
        assert.equal(pages.length, 1, format + ' should keep this small image on one page');
        assert.deepEqual(pages[0].getSize(), { width: PageSizes[format][0], height: PageSizes[format][1] },
          format + ' should use its selected paper dimensions in ' + unit.label);
        assertPixel(await firstPdfImagePixel(output.bytes), [255, 0, 0, 255],
          format + ' should preserve the first red image pixel');
      }
    }

    await setNumber(page, 'Margin around each page', 500);
    const run = page.locator('[data-test="rerun"]:not([disabled]), [data-test="run"]:not([disabled])').first();
    if (await run.count()) await run.click();
    await assertWhyBox(page, 'a margin larger than the selected page');
  });
});

for (const [route, name, mimeType] of [
  ['/omni/image-generic/change-colors', 'bad.png', 'image/png'],
  ['/omni/image-generic/change-opacity', 'bad.png', 'image/png'],
  ['/omni/image-generic/compress', 'bad.svg', 'image/svg+xml'],
  ['/omni/image-generic/create-transparent', 'bad.png', 'image/png'],
  ['/omni/image-generic/rotate', 'bad.png', 'image/png'],
  ['/omni/image-generic/split-to-pages', 'bad.png', 'image/png'],
]) {
  test(route + ' explains an unreadable or unsupported image and offers no result', { timeout: 180_000 }, async () => {
    await withTool(route, async (page) => {
      await page.locator('[data-test="file-input"]').setInputFiles({
        name,
        mimeType,
        buffer: Buffer.from('not a supported image'),
      });
      if (![
        '/omni/image-generic/change-colors',
        '/omni/image-generic/change-opacity',
        '/omni/image-generic/create-transparent',
      ].includes(route)) {
        const run = page.locator('[data-test="run"]:not([disabled]), [data-test="rerun"]:not([disabled])').first();
        if (await run.count()) await run.click();
      }
      await assertWhyBox(page, route);
    });
  });
}

function waveFixture(frequency, seconds = 1, sampleRate = 16_000, channels = 1) {
  const sampleCount = Math.round(seconds * sampleRate);
  const dataBytes = sampleCount * 2 * channels;
  const bytes = Buffer.alloc(44 + dataBytes);
  bytes.write('RIFF', 0);
  bytes.writeUInt32LE(36 + dataBytes, 4);
  bytes.write('WAVEfmt ', 8);
  bytes.writeUInt32LE(16, 16);
  bytes.writeUInt16LE(1, 20);
  bytes.writeUInt16LE(channels, 22);
  bytes.writeUInt32LE(sampleRate, 24);
  bytes.writeUInt32LE(sampleRate * channels * 2, 28);
  bytes.writeUInt16LE(channels * 2, 32);
  bytes.writeUInt16LE(16, 34);
  bytes.write('data', 36);
  bytes.writeUInt32LE(dataBytes, 40);
  for (let sample = 0; sample < sampleCount; sample += 1) {
    const value = Math.round(Math.sin(2 * Math.PI * frequency * sample / sampleRate) * 8_000);
    for (let channel = 0; channel < channels; channel += 1) {
      bytes.writeInt16LE(value, 44 + (sample * channels + channel) * 2);
    }
  }
  return bytes;
}

async function withMediaContext(work) {
  const browser = await chromium.launch({
    headless: true,
    args: ['--autoplay-policy=no-user-gesture-required'],
  });
  try {
    const context = await browser.newContext({ locale: 'en-US', serviceWorkers: 'block', acceptDownloads: true });
    await context.addInitScript(() => window.localStorage.setItem('locale', 'en'));
    return await work(context);
  } finally {
    await browser.close();
  }
}

async function withMediaPage(context, route, work) {
  const page = await context.newPage();
  try {
    const response = await page.goto(baseUrl + route, { waitUntil: 'domcontentloaded', timeout: 120_000 });
    assert.equal(response?.status(), 200, route + ' should load the actual media tool');
    await page.locator('.vk-tool h1').waitFor({ state: 'visible', timeout: 30_000 });
    return await work(page);
  } finally {
    await page.close();
  }
}

async function videoFixture(page, { withAudio = false, variant = 'red-blue', durationMs = 1_500, frameRate = 10 } = {}) {
  const base64 = await page.evaluate(async ({ withAudio, variant, durationMs, frameRate }) => {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 32;
    const drawing = canvas.getContext('2d');
    if (!drawing) throw new Error('Canvas is unavailable while creating the synthetic video.');
    const colors = variant === 'green-yellow'
      ? ['#00ff00', '#ffff00', '#00ffff', '#ffffff']
      : ['#ff0000', '#00ff00', '#0000ff', '#ffff00'];
    const sequenceColors = [
      '#ff0000', '#00ff00', '#0000ff', '#ffff00', '#ff00ff', '#00ffff', '#ff8000', '#8000ff',
      '#00ff80', '#ff0080', '#80ff00', '#0080ff', '#800000', '#008000', '#000080', '#808000',
      '#800080', '#008080', '#808080', '#c0c0c0',
    ];
    let sequenceIndex = 0;
    const paint = () => {
      if (variant === 'frame-sequence') {
        drawing.fillStyle = sequenceColors[sequenceIndex++ % sequenceColors.length];
        drawing.fillRect(0, 0, 64, 32);
        return;
      }
      drawing.fillStyle = colors[0];
      drawing.fillRect(0, 0, 32, 16);
      drawing.fillStyle = colors[1];
      drawing.fillRect(32, 0, 32, 16);
      drawing.fillStyle = colors[2];
      drawing.fillRect(0, 16, 32, 16);
      drawing.fillStyle = colors[3];
      drawing.fillRect(32, 16, 32, 16);
    };
    paint();
    const stream = canvas.captureStream(frameRate);
    let audioContext;
    if (withAudio) {
      audioContext = new AudioContext();
      await audioContext.resume();
      const oscillator = audioContext.createOscillator();
      const gain = audioContext.createGain();
      const destination = audioContext.createMediaStreamDestination();
      oscillator.frequency.value = 220;
      gain.gain.value = 0.12;
      oscillator.connect(gain).connect(destination);
      oscillator.start();
      stream.addTrack(destination.stream.getAudioTracks()[0]);
    }
    const requested = withAudio ? 'video/webm;codecs=vp8,opus' : 'video/webm;codecs=vp8';
    const mimeType = MediaRecorder.isTypeSupported(requested) ? requested : 'video/webm';
    const recorder = new MediaRecorder(stream, { mimeType });
    const chunks = [];
    recorder.ondataavailable = (event) => {
      if (event.data.size) chunks.push(event.data);
    };
    const stopped = new Promise((resolve) => { recorder.onstop = resolve; });
    recorder.start(100);
    const timer = setInterval(paint, 1000 / frameRate);
    await new Promise((resolve) => setTimeout(resolve, durationMs));
    clearInterval(timer);
    recorder.stop();
    await stopped;
    stream.getTracks().forEach((track) => track.stop());
    if (audioContext) await audioContext.close();
    const blob = new Blob(chunks, { type: mimeType });
    return btoa(String.fromCharCode(...new Uint8Array(await blob.arrayBuffer())));
  }, { withAudio, variant, durationMs, frameRate });
  return Buffer.from(base64, 'base64');
}

async function mediaAudio(page, bytes, sampleTimes = [0.2]) {
  return page.evaluate(async ({ base64, sampleTimes }) => {
    const binary = atob(base64);
    const input = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) input[index] = binary.charCodeAt(index);
    const context = new AudioContext();
    try {
      const decoded = await context.decodeAudioData(input.buffer.slice(0));
      const samples = decoded.getChannelData(0);
      const frequencyAt = (seconds) => {
        const start = Math.min(samples.length - 1, Math.max(0, Math.floor(seconds * decoded.sampleRate)));
        const count = Math.min(Math.floor(decoded.sampleRate * 0.2), samples.length - start);
        let crossings = 0;
        for (let index = start + 1; index < start + count; index += 1) {
          if (samples[index - 1] <= 0 && samples[index] > 0) crossings += 1;
        }
        return count ? crossings * decoded.sampleRate / count : 0;
      };
      const rmsAt = (seconds) => {
        const start = Math.min(samples.length - 1, Math.max(0, Math.floor(seconds * decoded.sampleRate)));
        const count = Math.min(Math.floor(decoded.sampleRate * 0.2), samples.length - start);
        let sum = 0;
        for (let index = start; index < start + count; index += 1) sum += samples[index] * samples[index];
        return count ? Math.sqrt(sum / count) : 0;
      };
      const toneAt = (seconds, frequency) => {
        const start = Math.min(samples.length - 1, Math.max(0, Math.floor(seconds * decoded.sampleRate)));
        const count = Math.min(Math.floor(decoded.sampleRate * 0.2), samples.length - start);
        let real = 0;
        let imaginary = 0;
        for (let offset = 0; offset < count; offset += 1) {
          const angle = 2 * Math.PI * frequency * offset / decoded.sampleRate;
          real += samples[start + offset] * Math.cos(angle);
          imaginary -= samples[start + offset] * Math.sin(angle);
        }
        return count ? 2 * Math.hypot(real, imaginary) / count : 0;
      };
      return {
        duration: decoded.duration,
        frequencies: sampleTimes.map(frequencyAt),
        levels: sampleTimes.map(rmsAt),
        tones: sampleTimes.map((seconds) => [220, 440].map((frequency) => toneAt(seconds, frequency))),
      };
    } finally {
      await context.close();
    }
  }, { base64: bytes.toString('base64'), sampleTimes });
}

async function mediaVideo(page, bytes, mimeType = 'video/mp4', seconds = 0.2, points = [[8, 8], [56, 8], [8, 24], [56, 24]]) {
  return page.evaluate(async ({ base64, mimeType, seconds, points }) => {
    const binary = atob(base64);
    const input = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) input[index] = binary.charCodeAt(index);
    const url = URL.createObjectURL(new Blob([input], { type: mimeType }));
    const video = document.createElement('video');
    video.muted = true;
    video.preload = 'auto';
    video.src = url;
    try {
      await new Promise((resolve, reject) => {
        video.onloadedmetadata = resolve;
        video.onerror = () => reject(new Error('Chromium could not read the video output.'));
      });
      const currentTime = Math.min(seconds, Math.max(0, video.duration - 0.05));
      if (currentTime > 0) {
        video.currentTime = currentTime;
        await new Promise((resolve, reject) => {
          video.onseeked = resolve;
          video.onerror = () => reject(new Error('Chromium could not seek the video output.'));
        });
      }
      await video.play();
      await new Promise((resolve, reject) => {
        const timeout = setTimeout(() => {
          video.pause();
          reject(new Error('Chromium did not present a decoded video frame.'));
        }, 10_000);
        video.requestVideoFrameCallback(() => {
          clearTimeout(timeout);
          resolve();
        });
      });
      video.pause();
      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const context = canvas.getContext('2d', { willReadFrequently: true });
      if (!context) throw new Error('Canvas is unavailable while reading the video output.');
      context.drawImage(video, 0, 0);
      return {
        duration: video.duration,
        width: canvas.width,
        height: canvas.height,
        pixels: points.map(([x, y]) => [...context.getImageData(
          Math.min(canvas.width - 1, x),
          Math.min(canvas.height - 1, y),
          1,
          1,
        ).data]),
      };
    } finally {
      URL.revokeObjectURL(url);
    }
  }, { base64: bytes.toString('base64'), mimeType, seconds, points });
}

async function mediaVideoColorCount(page, bytes, mimeType = 'video/mp4') {
  return page.evaluate(async ({ base64, mimeType }) => {
    const binary = atob(base64);
    const input = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) input[index] = binary.charCodeAt(index);
    const url = URL.createObjectURL(new Blob([input], { type: mimeType }));
    const video = document.createElement('video');
    video.muted = true;
    video.preload = 'auto';
    video.src = url;
    try {
      await new Promise((resolve, reject) => {
        video.onloadedmetadata = resolve;
        video.onerror = () => reject(new Error('Chromium could not read the video output.'));
      });
      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Canvas is unavailable while counting decoded frames.');
      const colors = new Set();
      await new Promise((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error('Chromium did not finish the video frame sequence.')), 15_000);
        const finish = () => {
          clearTimeout(timeout);
          resolve();
        };
        video.addEventListener('ended', finish, { once: true });
        video.addEventListener('error', () => {
          clearTimeout(timeout);
          reject(new Error('Chromium could not decode the video frame sequence.'));
        }, { once: true });
        const sample = () => video.requestVideoFrameCallback(() => {
          context.drawImage(video, 0, 0);
          const [red, green, blue] = context.getImageData(32, 16, 1, 1).data;
          colors.add(`${red >> 4},${green >> 4},${blue >> 4}`);
          if (!video.ended) sample();
        });
        video.addEventListener('playing', sample, { once: true });
        video.play().catch(reject);
      });
      return { duration: video.duration, colorCount: colors.size };
    } finally {
      URL.revokeObjectURL(url);
    }
  }, { base64: bytes.toString('base64'), mimeType });
}

function gifInfo(bytes) {
  const data = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  const gif = parseGIF(data);
  const frames = decompressFrames(gif, true);
  return { width: gif.lsd.width, height: gif.lsd.height, frames };
}

function vorbisInfo(bytes) {
  const header = Buffer.from([1, ...Buffer.from('vorbis')]);
  const offset = bytes.indexOf(header);
  assert.ok(offset >= 0, 'the downloaded OGG should contain a Vorbis identification header');
  return {
    channels: bytes[offset + 11],
    sampleRate: bytes.readUInt32LE(offset + 12),
    nominalBitrate: bytes.readInt32LE(offset + 20),
  };
}

function gifHasColor(frame, expected, tolerance = 48) {
  const patch = frame.patch;
  for (let offset = 0; offset < patch.length; offset += 4) {
    if (expected.every((channel, index) => Math.abs(patch[offset + index] - channel) <= tolerance)
      && patch[offset + 3] > 200) return true;
  }
  return false;
}

function assertNearRgb(actual, expected, label, tolerance = 36) {
  assert.ok(actual, label + ' pixel should be present');
  for (let channel = 0; channel < 3; channel += 1) {
    assert.ok(Math.abs(actual[channel] - expected[channel]) <= tolerance,
      label + ': expected about ' + expected.join(',') + ', got ' + actual.join(','));
  }
}

test('OmniTools audio, GIF and video routes parse the content produced from known media', { timeout: 2_700_000 }, async (suite) => {
  let sampleGif;
  let fastSampleGif;
  await withMediaContext(async (context) => {
    await suite.test('audio converter outputs every offered format with the known tone', { timeout: 600_000 }, async () => {
      const input = waveFixture(440, 1);
      for (const format of ['mp3', 'aac', 'ogg', 'wav', 'flac']) {
        await withMediaPage(context, '/omni/converters/audio-converter', async (page) => {
          await page.locator('[data-test="file-input"]').setInputFiles({
            name: 'lane-b-440hz.wav',
            mimeType: 'audio/wav',
            buffer: input,
          });
          await selectOption(page, 'Output format', format, format.toUpperCase());
          let output;
          try {
            output = await downloadResult(page, 90_000);
          }
          catch (error) {
            throw new Error(format.toUpperCase() + ' conversion failed: ' + error.message);
          }
          assert.match(output.name, new RegExp('\\.' + format + '$', 'i'));
          const decoded = await mediaAudio(page, output.bytes, [0.2, 0.6]);
          assert.ok(Math.abs(decoded.duration - 1) < 0.25, format + ' should preserve the one-second tone');
          for (const frequency of decoded.frequencies) {
            assert.ok(Math.abs(frequency - 440) < 35, format + ' should preserve the 440 Hz tone, got ' + frequency);
          }
        });
      }
      await withMediaPage(context, '/omni/converters/audio-converter', async (page) => {
        await page.locator('[data-test="file-input"]').setInputFiles({
          name: 'lane-b-stereo-44100.wav',
          mimeType: 'audio/wav',
          buffer: waveFixture(440, 1, 44_100, 2),
        });
        await selectOption(page, 'Output format', 'ogg', 'OGG');
        const output = await downloadResult(page, 90_000);
        const vorbis = vorbisInfo(output.bytes);
        assert.deepEqual([vorbis.channels, vorbis.sampleRate], [2, 44_100]);
        assert.notEqual(vorbis.nominalBitrate, 64_000,
          'stereo 44.1 kHz OGG should not be forced to the low-rate mono recording bitrate');
        const decoded = await mediaAudio(page, output.bytes, [0.2]);
        assert.ok(Math.abs(decoded.frequencies[0] - 440) < 35, 'the stereo OGG should keep the known 440 Hz tone');
      });
    });

    await suite.test('audio speed exercises each output format and slow, default and fast settings', { timeout: 600_000 }, async () => {
      const input = waveFixture(440, 1);
      const cases = [
        { format: 'wav', speed: 0.1, duration: 10 },
        { format: 'mp3', speed: 0.5, duration: 2 },
        { format: 'aac', speed: 2, duration: 0.5 },
        { format: 'wav', speed: 4, duration: 0.25 },
      ];
      for (const item of cases) {
        await withMediaPage(context, '/omni/audio/change-speed', async (page) => {
          await page.locator('[data-test="file-input"]').setInputFiles({
            name: 'lane-b-speed-tone.wav',
            mimeType: 'audio/wav',
            buffer: input,
          });
          await setNumber(page, 'New speed', item.speed);
          await setSegment(page, 'Output format', item.format.toUpperCase());
          const output = await downloadResult(page, 300_000);
          assert.match(output.name, new RegExp('\\.' + item.format + '$', 'i'));
          const decoded = await mediaAudio(page, output.bytes, [0.1]);
          assert.ok(Math.abs(decoded.duration - item.duration) < 0.25,
            item.speed + 'x should produce about ' + item.duration + ' seconds, got ' + decoded.duration);
          assert.ok(Math.abs(decoded.frequencies[0] - 440) < 35, 'changing speed should keep the known pitch');
        });
      }
    });

    await suite.test('audio extraction writes AAC, MP3 and WAV with the video tone', { timeout: 600_000 }, async () => {
      for (const format of ['aac', 'mp3', 'wav']) {
        await withMediaPage(context, '/omni/audio/extract-audio', async (page) => {
          const input = await videoFixture(page, { withAudio: true, durationMs: 1_200 });
          await page.locator('[data-test="file-input"]').setInputFiles({
            name: 'lane-b-tone-video.webm',
            mimeType: 'video/webm',
            buffer: input,
          });
          await setSegment(page, 'Output format', format.toUpperCase());
          let output;
          try {
            output = await downloadResult(page, 90_000);
          }
          catch (error) {
            throw new Error(format.toUpperCase() + ' extraction failed: ' + error.message);
          }
          assert.match(output.name, new RegExp('\\.' + format + '$', 'i'));
          const decoded = await mediaAudio(page, output.bytes, [0.25]);
          assert.ok(Math.abs(decoded.duration - 1.2) < 0.3,
            format + ' should keep the video sound duration');
          assert.ok(Math.abs(decoded.frequencies[0] - 220) < 35,
            format + ' should retain the known 220 Hz video sound');
        });
      }
    });

    await suite.test('audio loop plays the known tone exactly two and three times', { timeout: 500_000 }, async () => {
      const input = waveFixture(440, 1);
      for (const loops of [1, 2, 3]) {
        await withMediaPage(context, '/omni/audio/loop', async (page) => {
          await page.locator('[data-test="file-input"]').setInputFiles({
            name: 'lane-b-loop-tone.wav',
            mimeType: 'audio/wav',
            buffer: input,
          });
          await setNumber(page, 'How many times the audio plays', loops);
          const output = await downloadResult(page, 300_000);
          const decoded = await mediaAudio(page, output.bytes, [0.2, loops - 0.2]);
          assert.ok(Math.abs(decoded.duration - loops) < 0.25,
            loops + ' loops should make ' + loops + ' seconds, got ' + decoded.duration);
          assert.ok(decoded.frequencies.every((frequency) => Math.abs(frequency - 440) < 35),
            'every repeated section should contain the known tone');
        });
      }
    });

    await suite.test('audio merge keeps both tones in order in each offered format', { timeout: 600_000 }, async () => {
      for (const format of ['mp3', 'aac', 'wav']) {
        await withMediaPage(context, '/omni/audio/merge-audio', async (page) => {
          await page.locator('[data-test="file-input"]').setInputFiles([
            { name: 'first-440hz.wav', mimeType: 'audio/wav', buffer: waveFixture(440, 1) },
            { name: 'second-880hz.wav', mimeType: 'audio/wav', buffer: waveFixture(880, 1) },
          ]);
          await setSegment(page, 'Output format', format.toUpperCase());
          const output = await downloadResult(page, 300_000);
          assert.match(output.name, new RegExp('\\.' + format + '$', 'i'));
          const decoded = await mediaAudio(page, output.bytes, [0.2, 1.2]);
          assert.ok(Math.abs(decoded.duration - 2) < 0.3, 'two one-second files should make a two-second file');
          assert.ok(Math.abs(decoded.frequencies[0] - 440) < 40,
            'the first output section should contain the first file');
          assert.ok(Math.abs(decoded.frequencies[1] - 880) < 45,
            'the second output section should contain the second file');
        });
      }
    });

    await suite.test('audio trim keeps the selected interval in each offered format', { timeout: 600_000 }, async () => {
      for (const format of ['mp3', 'aac', 'wav']) {
        await withMediaPage(context, '/omni/audio/trim', async (page) => {
          await page.locator('[data-test="file-input"]').setInputFiles({
            name: 'lane-b-trim-tone.wav',
            mimeType: 'audio/wav',
            buffer: waveFixture(440, 2),
          });
          await page.getByRole('textbox', { name: 'Start of the part' }).fill('0:00:00.25');
          await page.getByRole('textbox', { name: 'End of the part' }).fill('0:00:01.25');
          await setSegment(page, 'Output format', format.toUpperCase());
          const output = await downloadResult(page, 300_000);
          assert.match(output.name, new RegExp('\\.' + format + '$', 'i'));
          const decoded = await mediaAudio(page, output.bytes, [0.2]);
          assert.ok(Math.abs(decoded.duration - 1) < 0.25,
            format + ' should contain the selected one-second interval');
          assert.ok(Math.abs(decoded.frequencies[0] - 440) < 35, 'the selected interval should retain the tone');
        });
      }
    });

    await suite.test('images to GIF honors both timing modes and keeps both picture frames', { timeout: 600_000 }, async () => {
      await withMediaPage(context, '/omni/gif/images-to-gif', async (page) => {
        const red = await pngFixture(page, 32, 16, Array.from({ length: 32 * 16 }, () => [255, 0, 0, 255]).flat());
        const blue = await pngFixture(page, 32, 16, Array.from({ length: 32 * 16 }, () => [0, 0, 255, 255]).flat());
        await page.locator('[data-test="file-input"]').setInputFiles([
          { name: 'first-red.png', mimeType: 'image/png', buffer: red },
          { name: 'second-blue.png', mimeType: 'image/png', buffer: blue },
        ]);
        await setSegment(page, 'Set the timing as', 'Per second');
        await setNumber(page, 'Value', 10);
        let output = await downloadResult(page, 300_000);
        let info = gifInfo(output.bytes);
        assert.deepEqual([info.width, info.height], [32, 16]);
        assert.equal(info.frames.length, 3, 'the final picture is repeated once so the GIF concat demuxer keeps its duration');
        assert.ok(info.frames.slice(0, 2).every((frame) => Math.abs(frame.delay - 100) <= 30),
          '10 pictures per second should give each source picture about 100 ms');
        assert.ok(gifHasColor(info.frames[0], [255, 0, 0]), 'the first frame should contain the red source image');
        assert.ok(info.frames.slice(1).every((frame) => gifHasColor(frame, [0, 0, 255])),
          'the second picture and its duration sentinel should contain the blue source image');

        await setSegment(page, 'Set the timing as', 'Per picture');
        await setNumber(page, 'Value', 500);
        output = await downloadResult(page, 300_000);
        info = gifInfo(output.bytes);
        assert.equal(info.frames.length, 3);
        assert.ok(info.frames.slice(0, 2).every((frame) => Math.abs(frame.delay - 500) <= 30),
          '500 ms per source picture should be visible in the downloaded GIF timing');
        assert.ok(gifHasColor(info.frames[0], [255, 0, 0]));
        assert.ok(info.frames.slice(1).every((frame) => gifHasColor(frame, [0, 0, 255])));
        sampleGif = output.bytes;

        await setSegment(page, 'Set the timing as', 'Per second');
        await setNumber(page, 'Value', 25);
        output = await downloadResult(page, 300_000);
        info = gifInfo(output.bytes);
        assert.ok(info.frames.slice(0, 2).every((frame) => Math.abs(frame.delay - 40) <= 20),
          '25 pictures per second should write 40 ms source frame delays');
        fastSampleGif = output.bytes;
      });
    });

    await suite.test('GIF speed changes each known frame duration without losing its pixels', { timeout: 600_000 }, async () => {
      assert.ok(sampleGif, 'the input GIF should come from the known two-frame browser conversion');
      const sourceDelays = gifInfo(sampleGif).frames.slice(0, 2).map((frame) => frame.delay);
      for (const speed of [0.25, 0.5, 2, 4]) {
        await withMediaPage(context, '/omni/gif/change-speed', async (page) => {
          await page.locator('[data-test="file-input"]').setInputFiles({
            name: 'lane-b-two-colors.gif',
            mimeType: 'image/gif',
            buffer: sampleGif,
          });
          await setNumber(page, 'Speed', speed);
          const output = await downloadResult(page, 300_000);
          const info = gifInfo(output.bytes);
          assert.equal(info.frames.length, 3);
          const outputDelays = info.frames.slice(0, 2).map((frame) => frame.delay);
          assert.ok(outputDelays.every((delay, index) => Math.abs(delay - sourceDelays[index] / speed) <= 30),
            speed + 'x should scale each source picture duration [' + sourceDelays.join(', ') + '] ms, got [' + outputDelays.join(', ') + '] ms');
          assert.ok(gifHasColor(info.frames[0], [255, 0, 0]), 'the first output frame should stay red');
          assert.ok(info.frames.slice(1).every((frame) => gifHasColor(frame, [0, 0, 255])),
            'the second picture and its duration sentinel should stay blue');
        });
      }
      assert.ok(fastSampleGif, 'the input should include a 25 picture-per-second GIF');
      await withMediaPage(context, '/omni/gif/change-speed', async (page) => {
        await page.locator('[data-test="file-input"]').setInputFiles({
          name: 'lane-b-fast-two-colors.gif',
          mimeType: 'image/gif',
          buffer: fastSampleGif,
        });
        await setNumber(page, 'Speed', 4);
        await page.locator('[data-test="run"]:not([disabled])').click();
        const explanation = page.locator('.vk-file-whybox').first();
        await explanation.waitFor({ state: 'visible', timeout: 30_000 });
        assert.match(await explanation.innerText(), /20\s*ms/i,
          'the tool should explain that this speed cannot be represented by a 20 ms minimum frame delay');
        assert.equal(await page.locator('[data-test="download-one"]').count(), 0,
          'the tool should not download an output that plays slower than the selected speed');
      });
    });

    await suite.test('video to GIF exercises every quality and the chosen time range', { timeout: 900_000 }, async () => {
      const qualities = [
        { key: 'low', label: 'Low', width: 240 },
        { key: 'mid', label: 'Medium', width: 320 },
        { key: 'high', label: 'High', width: 480 },
        { key: 'ultra', label: 'Ultra', width: 640 },
      ];
      for (const quality of qualities) {
        await withMediaPage(context, '/omni/converters/video-to-gif', async (page) => {
          const input = await videoFixture(page, { durationMs: 1_600 });
          await page.locator('[data-test="file-input"]').setInputFiles({
            name: 'lane-b-color-video.webm',
            mimeType: 'video/webm',
            buffer: input,
          });
          await selectOption(page, 'Quality', quality.key, quality.label);
          await page.getByRole('textbox', { name: 'Part (start - end)' }).fill('0.2 - 1.2');
          let output;
          try {
            output = await downloadResult(page, 90_000);
          }
          catch (error) {
            throw new Error(quality.label + ' quality failed: ' + error.message);
          }
          assert.match(output.name, /\.gif$/i);
          const info = gifInfo(output.bytes);
          assert.deepEqual([info.width, info.height], [quality.width, quality.width / 2],
            quality.label + ' quality should use its advertised output size');
          assert.ok(info.frames.length >= (quality.key === 'low' ? 3 : 7),
            quality.label + ' should write frames from the selected one-second part');
          assert.ok(info.frames.some((frame) => gifHasColor(frame, [255, 0, 0])),
            quality.label + ' should keep the red marker from the video');
          assert.ok(info.frames.some((frame) => gifHasColor(frame, [0, 0, 255])),
            quality.label + ' should keep the blue marker from the video');
        });
      }
    });

    await suite.test('video speed preserves the frame markers at each offered boundary', { timeout: 900_000 }, async () => {
      for (const speed of [0.25, 0.5, 2, 4]) {
        await withMediaPage(context, '/omni/video/change-speed', async (page) => {
          const input = await videoFixture(page, { durationMs: 1_600 });
          await page.locator('[data-test="file-input"]').setInputFiles({
            name: 'lane-b-speed-video.webm',
            mimeType: 'video/webm',
            buffer: input,
          });
          await setNumber(page, 'Speed', speed);
          const output = await downloadResult(page, 300_000);
          const decoded = await mediaVideo(page, output.bytes, 'video/mp4', 0.2);
          const expectedDuration = 1.6 / speed;
          // MediaRecorder writes no finite WebM duration; compare the MP4 with the known requested fixture time.
          const frameTolerance = 0.15;
          assert.ok(Math.abs(decoded.duration - expectedDuration) < frameTolerance,
            speed + 'x should produce about ' + expectedDuration.toFixed(3) + ' seconds, got ' + decoded.duration.toFixed(3));
          assert.deepEqual([decoded.width, decoded.height], [64, 32]);
          assertNearRgb(decoded.pixels[0], [255, 0, 0], 'speed output keeps the top-left red marker', 55);
          assertNearRgb(decoded.pixels[3], [255, 255, 0], 'speed output keeps the bottom-right yellow marker', 55);
        });
      }
      await withMediaPage(context, '/omni/video/change-speed', async (page) => {
        const input = await videoFixture(page, { variant: 'frame-sequence', durationMs: 2_000, frameRate: 10 });
        const source = await mediaVideoColorCount(page, input);
        await page.locator('[data-test="file-input"]').setInputFiles({
          name: 'lane-b-frame-sequence.webm',
          mimeType: 'video/webm',
          buffer: input,
        });
        await setNumber(page, 'Speed', 4);
        const output = await downloadResult(page, 300_000);
        const decoded = await mediaVideoColorCount(page, output.bytes);
        assert.ok(Math.abs(decoded.duration - 0.5) < 0.15,
          'the 2 second frame sequence should become about half a second at 4x');
        assert.ok(decoded.colorCount >= 17,
          'speed conversion should keep nearly all 20 known source frames; got ' + decoded.colorCount +
          ' distinct output frames from ' + source.colorCount + ' distinct input frames');
      });
    });

    await suite.test('video compression honors all widths and the CRF range in parsed MP4 outputs', { timeout: 900_000 }, async () => {
      const inputWidths = [240, 360, 480, 720, 1080];
      for (const width of inputWidths) {
        await withMediaPage(context, '/omni/video/compress', async (page) => {
          const input = await videoFixture(page, { durationMs: 1_200 });
          await page.locator('[data-test="file-input"]').setInputFiles({
            name: 'lane-b-compress-video.webm',
            mimeType: 'video/webm',
            buffer: input,
          });
          await selectOption(page, 'Video width', String(width), width + 'p');
          const output = await downloadResult(page, 300_000);
          const decoded = await mediaVideo(page, output.bytes, 'video/mp4', 0.2);
          assert.deepEqual([decoded.width, decoded.height], [width, width / 2],
            'the selected ' + width + 'p width should be written to the MP4');
          assertNearRgb(decoded.pixels[0], [255, 0, 0], 'compressed top-left red marker', 60);
        });
      }
      for (const crf of [0, 23, 51]) {
        await withMediaPage(context, '/omni/video/compress', async (page) => {
          const input = await videoFixture(page, { durationMs: 1_200 });
          await page.locator('[data-test="file-input"]').setInputFiles({
            name: 'lane-b-crf-video.webm',
            mimeType: 'video/webm',
            buffer: input,
          });
          await selectOption(page, 'Video width', '240', '240p');
          await setNumber(page, 'Quality (CRF)', crf);
          const output = await downloadResult(page, 300_000);
          const decoded = await mediaVideo(page, output.bytes, 'video/mp4', 0.2);
          assert.deepEqual([decoded.width, decoded.height], [240, 120]);
          assertNearRgb(decoded.pixels[0], [255, 0, 0], 'CRF ' + crf + ' output keeps its source marker', 65);
        });
      }
    });

    await suite.test('video crop and flip produce the expected pixel layout', { timeout: 900_000 }, async () => {
      await withMediaPage(context, '/omni/video/crop-video', async (page) => {
        const input = await videoFixture(page, { durationMs: 1_200 });
        await page.locator('[data-test="file-input"]').setInputFiles({
          name: 'lane-b-crop-video.webm',
          mimeType: 'video/webm',
          buffer: input,
        });
        const box = page.locator('[data-test="crop"]');
        await box.waitFor({ state: 'visible', timeout: 30_000 });
        await box.focus();
        await box.press('ArrowRight');
        await box.press('Shift+ArrowRight');
        await box.press('Shift+ArrowDown');
        const output = await downloadResult(page, 300_000);
        const decoded = await mediaVideo(page, output.bytes, 'video/mp4', 0.2, [[5, 5], [47, 5], [5, 21], [47, 21]]);
        assert.deepEqual([decoded.width, decoded.height], [52, 26],
          'moving and resizing the default crop box should define the downloaded picture size');
        assertNearRgb(decoded.pixels[0], [255, 0, 0], 'cropped top-left marker', 55);
        assertNearRgb(decoded.pixels[1], [0, 255, 0], 'cropped top-right marker', 55);

        for (const direction of ['Horizontal', 'Vertical']) {
          await withMediaPage(context, '/omni/video/flip', async (flipPage) => {
            const fixture = await videoFixture(flipPage, { durationMs: 1_200 });
            await flipPage.locator('[data-test="file-input"]').setInputFiles({
              name: 'lane-b-flip-video.webm',
              mimeType: 'video/webm',
              buffer: fixture,
            });
            await setSegment(flipPage, 'Direction', direction);
            const flipped = await downloadResult(flipPage, 300_000);
            const pixels = await mediaVideo(flipPage, flipped.bytes, 'video/mp4', 0.2);
            assert.deepEqual([pixels.width, pixels.height], [64, 32]);
            if (direction === 'Horizontal') {
              assertNearRgb(pixels.pixels[0], [0, 255, 0], 'horizontal flip moves top-right green to the left', 55);
              assertNearRgb(pixels.pixels[1], [255, 0, 0], 'horizontal flip moves top-left red to the right', 55);
            } else {
              assertNearRgb(pixels.pixels[0], [0, 0, 255], 'vertical flip moves bottom-left blue to the top', 55);
              assertNearRgb(pixels.pixels[2], [255, 0, 0], 'vertical flip moves top-left red to the bottom', 55);
            }
          });
        }
      });
    });

    await suite.test('video loop and merge preserve duration, order and frame markers', { timeout: 900_000 }, async () => {
      for (const loops of [1, 2, 3]) {
        await withMediaPage(context, '/omni/video/loop', async (page) => {
          const input = await videoFixture(page, { durationMs: 1_200 });
          await page.locator('[data-test="file-input"]').setInputFiles({
            name: 'lane-b-loop-video.webm',
            mimeType: 'video/webm',
            buffer: input,
          });
          await setNumber(page, 'How many times it plays', loops);
          const output = await downloadResult(page, 300_000);
          const outputType = loops === 1 ? 'video/webm' : 'video/mp4';
          const decoded = await mediaVideo(page, output.bytes, outputType, 0.2);
          if (loops === 1) {
            // The tool preserves the original MediaRecorder WebM at one play. Such WebM files can have no Duration
            // element, so Chromium reports Infinity even though the encoded frame timestamps are intact.
            assert.deepEqual(output.bytes, input, 'one play should preserve the original WebM bytes and frame timestamps');
          }
          else {
            const expectedDuration = 1.2 * loops;
            assert.ok(Math.abs(decoded.duration - expectedDuration) < 0.35,
              loops + ' plays should produce about ' + expectedDuration.toFixed(3) + ' seconds, got ' + decoded.duration.toFixed(3));
          }
          assertNearRgb(decoded.pixels[0], [255, 0, 0], 'loop output keeps the red marker', 55);
        });
      }

      await withMediaPage(context, '/omni/video/merge-video', async (page) => {
        const first = await videoFixture(page, { variant: 'red-blue', durationMs: 1_200 });
        const second = await videoFixture(page, { variant: 'green-yellow', durationMs: 1_200 });
        await page.locator('[data-test="file-input"]').setInputFiles([
          { name: 'first-red-blue.webm', mimeType: 'video/webm', buffer: first },
          { name: 'second-green-yellow.webm', mimeType: 'video/webm', buffer: second },
        ]);
        const output = await downloadResult(page, 300_000);
        const firstPart = await mediaVideo(page, output.bytes, 'video/mp4', 0.2);
        const secondPart = await mediaVideo(page, output.bytes, 'video/mp4', 1.8);
        assert.ok(Math.abs(firstPart.duration - 2.4) < 0.4,
          'merging two clips should preserve their combined duration');
        assertNearRgb(firstPart.pixels[0], [255, 0, 0], 'the first clip stays first', 55);
        assertNearRgb(secondPart.pixels[0], [0, 255, 0], 'the second clip stays second', 55);
      });
    });

    await suite.test('video resize and rotation exercise every offered size and angle', { timeout: 900_000 }, async () => {
      for (const width of [240, 360, 480, 720, 1080]) {
        await withMediaPage(context, '/omni/video/resize', async (page) => {
          const input = await videoFixture(page, { durationMs: 1_200 });
          await page.locator('[data-test="file-input"]').setInputFiles({
            name: 'lane-b-resize-video.webm',
            mimeType: 'video/webm',
            buffer: input,
          });
          await selectOption(page, 'Preset (width)', String(width), width + 'p');
          const output = await downloadResult(page, 300_000);
          const decoded = await mediaVideo(page, output.bytes, 'video/mp4', 0.2, [
            [Math.floor(width / 4), Math.floor(width / 8)],
            [Math.floor(width * 3 / 4), Math.floor(width / 8)],
          ]);
          assert.deepEqual([decoded.width, decoded.height], [width, width / 2],
            'preset ' + width + 'p should keep the source proportions');
          assertNearRgb(decoded.pixels[0], [255, 0, 0], width + 'p should keep the red top-left marker', 65);
          assertNearRgb(decoded.pixels[1], [0, 255, 0], width + 'p should keep the green top-right marker', 65);
        });
      }
      for (const keepRatio of [true, false]) {
        await withMediaPage(context, '/omni/video/resize', async (page) => {
          const input = await videoFixture(page, { durationMs: 1_200 });
          await page.locator('[data-test="file-input"]').setInputFiles({
            name: 'lane-b-custom-resize.webm',
            mimeType: 'video/webm',
            buffer: input,
          });
          await setSegment(page, 'How to choose the size', 'Custom');
          const ratio = page.getByRole('checkbox', { name: 'Keep the proportion' });
          if (keepRatio) {
            await ratio.check();
            await setNumber(page, 'Width', 123);
          }
          else {
            await ratio.uncheck();
            await setNumber(page, 'Height', 77);
            await setNumber(page, 'Width', 123);
            await expect(ratio).not.toBeChecked();
          }
          const output = await downloadResult(page, 300_000);
          const expectedSize = keepRatio ? [124, 62] : [124, 78];
          const decoded = await mediaVideo(page, output.bytes, 'video/mp4', 0.2, [
            [Math.floor(expectedSize[0] / 4), Math.floor(expectedSize[1] / 4)],
            [Math.floor(expectedSize[0] * 3 / 4), Math.floor(expectedSize[1] / 4)],
          ]);
          assert.deepEqual([decoded.width, decoded.height], expectedSize,
            'custom dimensions should honor even sizing and the proportion switch');
          assertNearRgb(decoded.pixels[0], [255, 0, 0], 'custom width should keep the red top-left marker', 65);
          assertNearRgb(decoded.pixels[1], [0, 255, 0], 'custom width should keep the green top-right marker', 65);
        });
      }
      for (const rotation of ['90', '180', '270']) {
        await withMediaPage(context, '/omni/video/rotate', async (page) => {
          const input = await videoFixture(page, { durationMs: 1_200 });
          await page.locator('[data-test="file-input"]').setInputFiles({
            name: 'lane-b-rotate-video.webm',
            mimeType: 'video/webm',
            buffer: input,
          });
          await setSegment(page, 'Turn clockwise', rotation + '°');
          const output = await downloadResult(page, 300_000);
          const points = rotation === '180'
            ? [[16, 8], [48, 8], [16, 24], [48, 24]]
            : [[8, 16], [24, 16], [8, 48], [24, 48]];
          const decoded = await mediaVideo(page, output.bytes, 'video/mp4', 0.2, points);
          assert.deepEqual([decoded.width, decoded.height],
            rotation === '180' ? [64, 32] : [32, 64],
            rotation + ' degrees should set the expected frame dimensions');
          const expected = rotation === '90'
            ? [[0, 0, 255], [255, 0, 0], [255, 255, 0], [0, 255, 0]]
            : rotation === '180'
              ? [[255, 255, 0], [0, 0, 255], [0, 255, 0], [255, 0, 0]]
              : [[0, 255, 0], [255, 255, 0], [255, 0, 0], [0, 0, 255]];
          expected.forEach((color, index) => assertNearRgb(decoded.pixels[index], color,
            rotation + ' degrees should put quadrant ' + index + ' in the expected position', 65));
        });
      }
    });

    await suite.test('video trim keeps both a bounded section and the rest of the video', { timeout: 600_000 }, async () => {
      for (const range of ['0.2 - 0.8', '0.2 -']) {
        await withMediaPage(context, '/omni/video/trim', async (page) => {
          const input = await videoFixture(page, { durationMs: 1_600 });
          await page.locator('[data-test="file-input"]').setInputFiles({
            name: 'lane-b-trim-video.webm',
            mimeType: 'video/webm',
            buffer: input,
          });
          await page.getByRole('textbox', { name: 'Part (start - end)' }).fill(range);
          const output = await downloadResult(page, 300_000);
          const decoded = await mediaVideo(page, output.bytes, 'video/mp4', 0.2);
          const expected = range === '0.2 - 0.8' ? 0.6 : 1.6 - 0.2;
          assert.ok(Math.abs(decoded.duration - expected) < 0.3,
            'the selected video range should produce about ' + expected.toFixed(3) + ' seconds, got ' + decoded.duration.toFixed(3));
          assertNearRgb(decoded.pixels[0], [255, 0, 0], 'trimmed output keeps the first marker', 55);
        });
      }
    });

    await suite.test('video audio controls produce the expected tone and timing', { timeout: 900_000 }, async () => {
      const videoInput = await withMediaPage(context, '/omni/video/compress', async (page) => {
        const input = await videoFixture(page, { withAudio: true, durationMs: 1_500 });
        await page.locator('[data-test="file-input"]').setInputFiles({
          name: 'lane-b-add-audio-source.webm',
          mimeType: 'video/webm',
          buffer: input,
        });
        await selectOption(page, 'Video width', '240', '240p');
        const output = await downloadResult(page, 300_000);
        assert.match(output.name, /\.mp4$/i, 'the source clip should be converted to a format accepted by the audio tool');
        return output.bytes;
      });
      const cases = [
        { timing: 'Through the whole video', mode: 'Replace', loop: true, volume: 0, start: '00:00:00', end: '00:00:00', noToneAt: [0.2, 1.2] },
        { timing: 'Through the whole video', mode: 'Replace', loop: true, volume: 100, minTone: 0.15, maxTone: 0.35, start: '00:00:00', end: '00:00:00', hasToneAt: [0.2, 1.2] },
        { timing: 'From a moment on', mode: 'Replace', loop: false, volume: 50, minTone: 0.06, maxTone: 0.2, start: '00:00:00.50', end: '00:00:00', hasToneAt: [0.7, 1.2], noToneAt: [0.2] },
        { timing: 'Until a moment', mode: 'Replace', loop: true, volume: 100, minTone: 0.15, maxTone: 0.35, start: '00:00:00', end: '00:00:00.80', hasToneAt: [0.2], noToneAt: [1.2] },
        { timing: 'Between two moments', mode: 'Mix', loop: false, volume: 200, minTone: 0.3, maxTone: 0.65, start: '00:00:00.30', end: '00:00:00.90', hasToneAt: [0.5], noToneAt: [0.05, 1.2], keepOriginalTone: true },
      ];
      for (const item of cases) {
        await withMediaPage(context, '/omni/video/add-audio', async (page) => {
          await page.locator('[data-test="file-input"]').setInputFiles({
            name: 'lane-b-add-audio.mp4',
            mimeType: 'video/mp4',
            buffer: videoInput,
          });
          await page.locator('.vk-field').filter({ hasText: 'Audio file' }).locator('input[type="file"]').setInputFiles({
            name: 'lane-b-added-tone.wav',
            mimeType: 'audio/wav',
            buffer: waveFixture(440, 1),
          });
          await setSegment(page, 'What to do with the sound', item.mode);
          const loop = page.getByRole('checkbox', { name: 'Repeat the audio until the video ends' });
          if (item.loop) await loop.check();
          else await loop.uncheck();
          await setNumber(page, 'Audio volume', item.volume);
          await selectOption(page, 'When the audio plays',
            item.timing === 'Through the whole video' ? 'default'
              : item.timing === 'From a moment on' ? 'start'
                : item.timing === 'Until a moment' ? 'end' : 'startEnd',
            item.timing);
          await page.getByRole('textbox', { name: 'Starts at' }).fill(item.start);
          await page.getByRole('textbox', { name: 'Ends at' }).fill(item.end);
          const output = await downloadResult(page, 300_000);
          const decoded = await mediaVideo(page, output.bytes, 'video/mp4', 0.2);
          assertNearRgb(decoded.pixels[0], [255, 0, 0], item.timing + ' should keep the video picture', 55);
          const toneSamples = item.hasToneAt ?? [];
          const sound = await mediaAudio(page, output.bytes, toneSamples);
          assert.ok(sound.duration >= 0.8 && sound.duration <= 1.8,
            item.timing + ' should keep the expected video duration');
          for (const seconds of toneSamples) {
            const index = toneSamples.indexOf(seconds);
            assert.ok(sound.tones[index][1] >= item.minTone && sound.tones[index][1] <= item.maxTone,
              item.timing + ' should include the added 440 Hz tone at the selected volume at ' + seconds + ' seconds, got ' + sound.tones[index][1]);
          }
          for (const seconds of item.noToneAt ?? []) {
            const samples = await mediaAudio(page, output.bytes, [seconds]);
            assert.ok(samples.tones[0][1] < 0.04,
              item.timing + ' should not include the added 440 Hz tone at ' + seconds + ' seconds');
          }
          if (item.keepOriginalTone) {
            const samples = await mediaAudio(page, output.bytes, [0.2, 0.5, 1.2]);
            assert.ok(samples.tones.every((tones) => tones[0] > 0.04),
              'mix mode should keep the original 220 Hz video sound for the whole clip');
          }
        });
      }
    });

    await suite.test('invalid input is explained by each OmniTools media route', { timeout: 1_200_000 }, async () => {
      const routes = [
        ['/omni/converters/audio-converter', 'bad.wav', 'audio/wav'],
        ['/omni/audio/change-speed', 'bad.wav', 'audio/wav'],
        ['/omni/audio/extract-audio', 'bad.webm', 'video/webm'],
        ['/omni/audio/loop', 'bad.wav', 'audio/wav'],
        ['/omni/audio/merge-audio', 'bad.wav', 'audio/wav'],
        ['/omni/audio/trim', 'bad.wav', 'audio/wav'],
        ['/omni/video/add-audio', 'bad.webm', 'video/webm'],
        ['/omni/video/change-speed', 'bad.webm', 'video/webm'],
        ['/omni/video/compress', 'bad.webm', 'video/webm'],
        ['/omni/video/crop-video', 'bad.webm', 'video/webm'],
        ['/omni/video/flip', 'bad.webm', 'video/webm'],
        ['/omni/gif/change-speed', 'bad.gif', 'image/gif'],
        ['/omni/gif/images-to-gif', 'bad.png', 'image/png'],
        ['/omni/video/loop', 'bad.webm', 'video/webm'],
        ['/omni/video/merge-video', 'bad.webm', 'video/webm'],
        ['/omni/video/resize', 'bad.webm', 'video/webm'],
        ['/omni/video/rotate', 'bad.webm', 'video/webm'],
        ['/omni/video/trim', 'bad.webm', 'video/webm'],
        ['/omni/converters/video-to-gif', 'bad.webm', 'video/webm'],
      ];
      for (const [route, name, mimeType] of routes) {
        await withMediaPage(context, route, async (page) => {
          const invalid = (suffix = '') => ({
            name: name.replace(/\.(\w+)$/, suffix + '.$1'),
            mimeType,
            buffer: Buffer.from('not a valid media file'),
          });
          const input = page.locator('[data-test="file-input"]');
          if (route === '/omni/audio/merge-audio' || route === '/omni/video/merge-video' || route === '/omni/gif/images-to-gif') {
            await input.setInputFiles([invalid(), invalid('-second')]);
          }
          else {
            await input.setInputFiles(invalid());
          }
          if (route === '/omni/video/add-audio') {
            await page.locator('.vk-field').filter({ hasText: 'Audio file' }).locator('input[type="file"]').setInputFiles({
              name: 'valid-added-audio.wav',
              mimeType: 'audio/wav',
              buffer: waveFixture(440, 1),
            });
          }
          const run = page.locator('[data-test="run"]:not([disabled])').first();
          if (await run.count()) await run.click();
          await assertWhyBox(page, route);
        });
      }
    });
  });
});
