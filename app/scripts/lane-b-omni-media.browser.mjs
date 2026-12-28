import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { chromium } from '@playwright/test';
import { PDFDocument, PageSizes } from 'pdf-lib';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';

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
  const slider = page.getByRole('slider', { name: label });
  await slider.focus();
  await slider.press(edge);
}

async function downloadResult(page, timeoutMs = 120_000, run = true) {
  const action = page.locator('[data-test="run"]:not([disabled]), [data-test="rerun"]:not([disabled])').first();
  if (run) {
    await action.waitFor({ state: 'visible', timeout: timeoutMs });
    await action.click();
  }
  const button = page.locator('[data-test="download-one"]:not([disabled])');
  await button.waitFor({ state: 'visible', timeout: timeoutMs });
  const [download] = await Promise.all([
    page.waitForEvent('download', { timeout: timeoutMs }),
    button.click(),
  ]);
  const filePath = await download.path();
  assert.ok(filePath, 'the tool should provide a downloadable output file');
  return { name: download.suggestedFilename(), bytes: await readFile(filePath) };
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
    const changed = await downloadResult(page);
    assert.match(changed.name, /\.png$/i);
    let decoded = await imagePixels(page, changed.bytes, 'image/png', [[0, 0], [1, 0]]);
    assertPixel(decoded.pixels[0], [0, 0, 0, 255], 'white replaced with the default black');
    assertPixel(decoded.pixels[1], [0, 0, 255, 255], 'unmatched blue pixel');

    await page.getByRole('checkbox', { name: 'Make it transparent' }).check();
    const transparent = await downloadResult(page);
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
    const filled = await downloadResult(page);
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

    await setSegment(page, 'How to apply', 'Gradient');
    await setSlider(page, 'Opacity', 'End');
    await setSegment(page, 'Gradient type', 'Linear');
    await setSegment(page, 'Circular gradient direction', 'Inside out');
    await page.getByRole('button', { name: /Advanced/ }).click();
    await page.getByRole('region', { name: 'Advanced options' }).waitFor({ state: 'visible' });
    await setNumber(page, 'Distance from the left', 10);
    await setNumber(page, 'Distance from the top', 10);
    await setNumber(page, 'Area width', 80);
    await setNumber(page, 'Area height', 80);

    output = await downloadResult(page, 120_000, false);
    decoded = await imagePixels(page, output.bytes, 'image/png', [[10, 50], [89, 50], [5, 50]]);
    assertPixel(decoded.pixels[0], [255, 255, 255, 255], 'linear gradient starts with the selected white color', 3);
    assertPixel(decoded.pixels[1], [0, 0, 255, 255], 'linear gradient fades to the source image', 12);
    assertPixel(decoded.pixels[2], [0, 0, 255, 255], 'linear gradient stays inside the selected area', 3);

    await setSegment(page, 'Gradient type', 'Circular');
    await setSegment(page, 'Circular gradient direction', 'Inside out');
    output = await downloadResult(page, 120_000, false);
    decoded = await imagePixels(page, output.bytes, 'image/png', [[50, 50], [10, 50]]);
    assertPixel(decoded.pixels[0], [255, 255, 255, 255], 'inside-out radial gradient paints the center', 3);
    assertPixel(decoded.pixels[1], [0, 0, 255, 255], 'inside-out radial gradient fades at the edge', 12);

    await setSegment(page, 'Circular gradient direction', 'Outside in');
    output = await downloadResult(page);
    decoded = await imagePixels(page, output.bytes, 'image/png', [[50, 50], [10, 50]]);
    assertPixel(decoded.pixels[0], [0, 0, 255, 255], 'outside-in radial gradient leaves the center clear', 12);
    assertPixel(decoded.pixels[1], [255, 255, 255, 255], 'outside-in radial gradient paints the edge', 3);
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

    await setSlider(page, 'Tolerance (%)', 'Home');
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
    const decoded = await imagePixels(page, custom.bytes, 'image/png', [[7, 21], [35, 21]]);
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
      const run = page.locator('[data-test="run"]:not([disabled]), [data-test="rerun"]:not([disabled])').first();
      if (await run.count()) await run.click();
      await assertWhyBox(page, route);
    });
  });
}
