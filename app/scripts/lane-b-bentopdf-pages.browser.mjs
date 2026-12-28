import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { chromium } from '@playwright/test';
import JSZip from 'jszip';
import { PDFDocument, PDFName, PDFString, PageSizes, StandardFonts, degrees, rgb } from 'pdf-lib';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';

const baseUrl = (process.env.LANE_B_BASE_URL || 'http://127.0.0.1:8473').replace(/\/$/, '');

const RED = [255, 0, 0];
const GREEN = [0, 255, 0];
const BLUE = [0, 0, 255];
const BLACK = [0, 0, 0];
const WHITE = [255, 255, 255];

async function withTool(route, work, locale = 'en') {
  const browser = await chromium.launch({ headless: true });
  try {
    const context = await browser.newContext({ locale: 'en-US', serviceWorkers: 'block', acceptDownloads: true });
    await context.addInitScript((value) => window.localStorage.setItem('locale', value), locale);
    const page = await context.newPage();
    page.consoleLog = [];
    page.on('console', (message) => { if (message.type() !== 'log') page.consoleLog.push(message.text()); });
    const response = await page.goto(`${baseUrl}/pdf/${route}`, { waitUntil: 'domcontentloaded', timeout: 120_000 });
    assert.equal(response?.status(), 200, `${route} should load`);
    await page.locator('#tool-uploader h1').waitFor({ state: 'visible', timeout: 30_000 });
    return await work(page);
  } finally {
    await browser.close();
  }
}

function upload(page, ...buffers) {
  return page.locator('#file-input').setInputFiles(
    buffers.map((buffer, index) => ({ name: `file${index + 1}.pdf`, mimeType: 'application/pdf', buffer })),
  );
}

async function setRange(page, id, value) {
  const input = page.locator(`#${id}`);
  await input.evaluate((element, next) => {
    element.value = String(next);
    element.dispatchEvent(new Event('input', { bubbles: true }));
    element.dispatchEvent(new Event('change', { bubbles: true }));
  }, value);
  assert.equal(await input.inputValue(), String(value), `#${id} should accept ${value}`);
}

async function download(page, button = '#process-btn') {
  const existingAlert = page.locator('#alert-modal:not(.hidden)');
  if (await existingAlert.isVisible()) {
    const title = await page.locator('#alert-title').innerText();
    if (/success|complete|finished/i.test(title)) {
      await page.locator('#alert-ok').click();
      await existingAlert.waitFor({ state: 'hidden', timeout: 5_000 });
    }
  }
  const [file] = await Promise.all([
    page.waitForEvent('download', { timeout: 180_000 }),
    page.locator(button).click(),
  ]).catch(async (error) => {
    const alert = await page.evaluate(() => `${document.querySelector('#alert-title')?.textContent?.trim()}: ${document.querySelector('#alert-message')?.textContent?.trim()}`);
    throw new Error(`${error.message}\nOn screen: ${alert}\nConsole: ${page.consoleLog.join(' | ').slice(0, 2000)}`);
  });
  const result = { name: file.suggestedFilename(), bytes: await readFile(file) };
  if (new URL(page.url()).pathname.endsWith('/adjust-colors')) {
    const modal = page.locator('#alert-modal:not(.hidden)');
    await modal.waitFor({ state: 'visible', timeout: 5_000 });
    await page.locator('#alert-ok').click();
    await modal.waitFor({ state: 'hidden', timeout: 5_000 });
  }
  return result;
}

async function readFile(file) {
  return readFileSync(await file.path());
}

// poppler renders a page at 72 dpi, so one point is one pixel; y counts from the top.
function render(bytes, pageNumber = 1) {
  const directory = mkdtempSync(path.join(tmpdir(), 'lane-b-'));
  try {
    const input = path.join(directory, 'in.pdf');
    writeFileSync(input, bytes);
    execFileSync('pdftoppm', ['-cropbox', '-r', '72', '-f', String(pageNumber), '-l', String(pageNumber), '-singlefile', input, path.join(directory, 'out')]);
    const ppm = readFileSync(path.join(directory, 'out.ppm'));
    const header = /^P6\s+(\d+)\s+(\d+)\s+255\s/.exec(ppm.subarray(0, 64).toString('latin1'));
    assert.ok(header, 'pdftoppm should write a PPM picture');
    const [width, height] = [Number(header[1]), Number(header[2])];
    return {
      size: [width, height],
      at: (x, y) => [...ppm.subarray(header[0].length + (y * width + x) * 3, header[0].length + (y * width + x) * 3 + 3)],
    };
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

function pdfText(bytes) {
  return execFileSync('pdftotext', ['-', '-'], { input: bytes }).toString().trim();
}

function assertColor(actual, expected, label) {
  assert.ok(expected.every((value, index) => Math.abs(actual[index] - value) <= 40), `${label}: expected about ${expected}, got ${actual}`);
}

function assertPixels(picture, pixels) {
  for (const [x, y, color] of pixels) assertColor(picture.at(x, y), color, `pixel ${x},${y}`);
}

// 240 x 120 points: left half red, a black square inside the white right half.
async function colorPdf() {
  const document = await PDFDocument.create();
  const page = document.addPage([240, 120]);
  page.drawRectangle({ x: 0, y: 0, width: 120, height: 120, color: rgb(1, 0, 0) });
  page.drawRectangle({ x: 160, y: 40, width: 40, height: 40, color: rgb(0, 0, 0) });
  return Buffer.from(await document.save());
}

async function solidPdf(...colors) {
  const document = await PDFDocument.create();
  for (const color of colors) document.addPage([240, 120]).drawRectangle({ x: 0, y: 0, width: 240, height: 120, color });
  return Buffer.from(await document.save());
}

async function variedColorPdf() {
  const document = await PDFDocument.create();
  const page = document.addPage([240, 120]);
  const colors = [rgb(0.72, 0.31, 0.16), rgb(0.22, 0.57, 0.78), rgb(0.34, 0.68, 0.29), rgb(0.72, 0.42, 0.61)];
  page.drawRectangle({ x: 0, y: 0, width: 120, height: 60, color: colors[0] });
  page.drawRectangle({ x: 120, y: 0, width: 120, height: 60, color: colors[1] });
  page.drawRectangle({ x: 0, y: 60, width: 120, height: 60, color: colors[2] });
  page.drawRectangle({ x: 120, y: 60, width: 120, height: 60, color: colors[3] });
  return Buffer.from(await document.save());
}

async function twoPageTextPdf() {
  const document = await PDFDocument.create();
  const font = await document.embedFont(StandardFonts.HelveticaBold);
  for (const marker of ['SCAN PAGE ONE', 'SCAN PAGE TWO']) {
    document.addPage([240, 120]).drawText(marker, { x: 20, y: 55, size: 18, font });
  }
  return Buffer.from(await document.save({ useObjectStreams: false }));
}

async function textPdf(text) {
  const document = await PDFDocument.create();
  const font = await document.embedFont(StandardFonts.HelveticaBold);
  document.addPage([240, 120]).drawText(text, { x: 10, y: 55, size: 18, font });
  return Buffer.from(await document.save({ useObjectStreams: false }));
}

const darkPixels = (picture) => {
  let count = 0;
  for (let y = 0; y < picture.size[1]; y += 1) {
    for (let x = 0; x < picture.size[0]; x += 1) if (picture.at(x, y)[0] < 100) count += 1;
  }
  return count;
};

const options = { timeout: 600_000 };

const garbage = Buffer.from(Array.from({ length: 512 }, (_, index) => (index * 37 + 11) % 256));

for (const route of [
  'invert-colors', 'background-color', 'text-color', 'pdf-to-greyscale', 'remove-annotations',
  'combine-single-page', 'rotate-custom', 'rasterize-pdf', 'repair-pdf', 'font-to-outline',
  'adjust-colors', 'scanner-effect',
  'divide-pages', 'extract-pages', 'fix-page-size', 'posterize-pdf',
  'duplex-collate', 'organize-pdf', 'remove-blank-pages', 'pdf-booklet', 'sanitize-pdf',
]) {
  test(`/pdf/${route} shows a clear error for an invalid file`, options, async () => {
    await withTool(route, async (page) => {
      const downloads = [];
      page.on('download', (file) => downloads.push(file.suggestedFilename()));
      await upload(page, garbage);
      const failed = () => {
        const modal = document.querySelector('#alert-modal');
        if (modal && !modal.classList.contains('hidden')) return document.querySelector('#alert-message')?.textContent?.trim() || false;
        return false;
      };
      // Some pages reject the file on selection, others only when asked to process it.
      const early = await page.waitForFunction(failed, undefined, { timeout: 20_000 }).catch(() => null);
      if (!early) await page.locator(route === 'pdf-booklet' ? '#download-btn' : '#process-btn').click();
      const message = await (await page.waitForFunction(failed, undefined, { timeout: 90_000 })).jsonValue();
      assert.match(message, /error|fail|invalid|could not|unable|corrupt|repair/i);
      assert.doesNotMatch(message, /success/i);
      assert.deepEqual(downloads, []);
    });
  });
}

test('/pdf/invert-colors inverts every color and keeps the page size', options, async () => {
  await withTool('invert-colors', async (page) => {
    await upload(page, await colorPdf());
    const picture = render((await download(page)).bytes);
    assert.deepEqual(picture.size, [240, 120]);
    assertPixels(picture, [[60, 60, [0, 255, 255]], [140, 60, BLACK], [180, 60, WHITE]]);
  });
});

test('/pdf/adjust-colors applies every slider endpoint to the downloaded page', options, async () => {
  await withTool('adjust-colors', async (page) => {
    await upload(page, await variedColorPdf());
    const samplePoints = [[30, 30], [210, 30], [30, 90], [210, 90]];
    const initial = render((await download(page)).bytes);
    assert.deepEqual(initial.size, [240, 120]);

    const defaults = [
      ['setting-brightness', 0],
      ['setting-contrast', 0],
      ['setting-saturation', 0],
      ['setting-hue-shift', 0],
      ['setting-temperature', 0],
      ['setting-tint', 0],
      ['setting-gamma', 1],
      ['setting-sepia', 0],
    ];
    const settings = [
      ['setting-brightness', -100, 100],
      ['setting-contrast', -100, 100],
      ['setting-saturation', -100, 100],
      ['setting-hue-shift', 0, 180],
      ['setting-temperature', -50, 50],
      ['setting-tint', -50, 50],
      ['setting-gamma', 0.2, 5],
      ['setting-sepia', 0, 100],
    ];
    for (const [id, minimum, maximum] of settings) {
      for (const [control, value] of defaults) await setRange(page, control, value);
      const results = [];
      for (const value of [minimum, maximum]) {
        await setRange(page, id, value);
        const bytes = (await download(page)).bytes;
        assert.equal((await PDFDocument.load(bytes)).getPageCount(), 1, `${id} at ${value} should keep one page`);
        const picture = render(bytes);
        assert.deepEqual(picture.size, [240, 120], `${id} at ${value} should keep the page size`);
        results.push(samplePoints.map(([x, y]) => picture.at(x, y)));
      }
      const difference = results[0].flat().reduce((sum, channel, index) => sum + Math.abs(channel - results[1].flat()[index]), 0);
      assert.ok(difference > 0, `${id} should visibly distinguish its minimum and maximum values`);
    }
    for (const [control, value] of defaults) await setRange(page, control, value);
    await setRange(page, 'setting-hue-shift', 360);
    const fullTurn = render((await download(page)).bytes);
    assert.deepEqual(fullTurn.at(30, 30), initial.at(30, 30), 'a full turn should return the sampled pixel to its original hue');
  });
});

test('/pdf/scanner-effect keeps the page sequence and rasterizes every selected scan setting', options, async () => {
  await withTool('scanner-effect', async (page) => {
    await upload(page, await twoPageTextPdf());
    const baselineBytes = (await download(page)).bytes;
    const baseline = render(baselineBytes);
    assert.equal((await PDFDocument.load(baselineBytes)).getPageCount(), 2);
    assert.equal(pdfText(baselineBytes), '', 'the scan output should be raster content instead of selectable source text');
    const completedAlert = page.locator('#alert-modal:not(.hidden)');
    if (await completedAlert.isVisible()) {
      await page.locator('#alert-ok').click();
      await completedAlert.waitFor({ state: 'hidden', timeout: 5_000 });
    }

    for (const id of ['setting-grayscale', 'setting-border']) {
      const checkbox = page.locator(`#${id}`);
      if (!(await checkbox.isChecked())) {
        const toggle = page.locator('label').filter({ has: checkbox });
        await toggle.scrollIntoViewIfNeeded();
        await toggle.evaluate((element) => element.click());
      }
      assert.equal(await checkbox.isChecked(), true, `#${id} should enable the selected scan setting`);
    }
    for (const [id, value] of [
      ['setting-rotate', 2],
      ['setting-rotate-variance', 1],
      ['setting-brightness', 20],
      ['setting-contrast', 15],
      ['setting-blur', 1],
      ['setting-noise', 25],
      ['setting-yellowish', 10],
      ['setting-resolution', 200],
    ]) {
      await setRange(page, id, value);
    }
    const processedBytes = (await download(page)).bytes;
    assert.equal((await PDFDocument.load(processedBytes)).getPageCount(), 2, 'the output should retain both source pages');
    assert.equal(pdfText(processedBytes), '', 'the adjusted output should stay rasterized');
    const processed = render(processedBytes);
    assert.ok(processed.size[0] > 0 && processed.size[1] > 0, 'the scan should retain visible page content');
    assert.ok(darkPixels(processed) > darkPixels(baseline), 'the selected border should add dark pixels around the scan');
  });
});

test('/pdf/background-color paints only the background', options, async () => {
  await withTool('background-color', async (page) => {
    await upload(page, await colorPdf());
    await page.locator('#background-color').fill('#00ff00');
    const picture = render((await download(page)).bytes);
    assert.deepEqual(picture.size, [240, 120]);
    assertPixels(picture, [[60, 60, RED], [140, 60, GREEN], [180, 60, BLACK]]);
  });
});

test('/pdf/text-color recolors only the dark content and keeps the page size', options, async () => {
  await withTool('text-color', async (page) => {
    await upload(page, await colorPdf());
    await page.locator('#text-color-input').fill('#00ff00');
    const picture = render((await download(page)).bytes);
    assert.deepEqual(picture.size, [240, 120]);
    assertPixels(picture, [[60, 60, RED], [140, 60, WHITE], [180, 60, GREEN]]);
  });
});

test('/pdf/pdf-to-greyscale removes the color and keeps the page size', options, async () => {
  await withTool('pdf-to-greyscale', async (page) => {
    await upload(page, await colorPdf());
    const picture = render((await download(page)).bytes);
    assert.deepEqual(picture.size, [240, 120]);
    const gray = picture.at(60, 60);
    assert.ok(Math.max(...gray) - Math.min(...gray) <= 6 && gray[0] > 30 && gray[0] < 160, `red should become gray, got ${gray}`);
    assertPixels(picture, [[140, 60, WHITE], [180, 60, BLACK]]);
  });
});

test('/pdf/remove-annotations drops every annotation and keeps the page', options, async () => {
  const document = await PDFDocument.load(await colorPdf());
  const annotation = (extra) => document.context.register(document.context.obj({ Type: 'Annot', Rect: [10, 10, 40, 40], ...extra }));
  document.getPage(0).node.set(PDFName.of('Annots'), document.context.obj([
    annotation({ Subtype: 'Text', Contents: PDFString.of('NOTE_27C4') }),
    annotation({ Subtype: 'Link', A: { Type: 'Action', S: 'URI', URI: PDFString.of('https://example.test/') } }),
  ]));
  const buffer = Buffer.from(await document.save({ useObjectStreams: false }));
  await withTool('remove-annotations', async (page) => {
    await upload(page, buffer);
    const { bytes } = await download(page);
    assert.equal((await PDFDocument.load(bytes)).getPage(0).node.Annots()?.size() ?? 0, 0);
    assert.ok(!bytes.includes('NOTE_27C4'), 'the note text should be gone from the file');
    assertPixels(render(bytes), [[60, 60, RED], [180, 60, BLACK]]);
  });
});

test('/pdf/combine-single-page honors orientation, spacing, background and separator', options, async () => {
  const buffer = await solidPdf(rgb(1, 0, 0), rgb(0, 0, 1));
  const run = async (configure) => withTool('combine-single-page', async (page) => {
    await upload(page, buffer);
    await page.locator('#process-btn').waitFor({ state: 'visible' });
    await configure(page);
    return render((await download(page)).bytes);
  });

  const vertical = await run(async () => {});
  assert.deepEqual(vertical.size, [240, 240]);
  assertPixels(vertical, [[120, 60, RED], [120, 180, BLUE]]);

  const horizontal = await run((page) => page.locator('#combine-orientation').selectOption('horizontal'));
  assert.deepEqual(horizontal.size, [480, 120]);
  assertPixels(horizontal, [[120, 60, RED], [360, 60, BLUE]]);

  const spaced = await run(async (page) => {
    await page.locator('#page-spacing').fill('10');
    await page.locator('#background-color').fill('#00ff00');
  });
  assert.deepEqual(spaced.size, [240, 250]);
  assertPixels(spaced, [[120, 60, RED], [120, 125, GREEN], [120, 190, BLUE]]);

  const separated = await run(async (page) => {
    await page.locator('#page-spacing').fill('10');
    await page.locator('#add-separator').check();
    await page.locator('#separator-thickness').fill('4');
    await page.locator('#separator-color').fill('#00ff00');
  });
  assertPixels(separated, [[120, 121, WHITE], [120, 125, GREEN], [120, 129, WHITE]]);
});

test('/pdf/rotate-custom turns clockwise for a positive angle, as its help says', options, async () => {
  const run = (buffer, angle) => withTool('rotate-custom', async (page) => {
    await upload(page, buffer);
    await page.locator('#batch-custom-angle').fill(angle);
    await page.locator('#batch-apply').click();
    // The preview must turn the same way as the download.
    assert.equal(await page.locator('.thumbnail-wrapper').first().evaluate((node) => node.style.transform), `rotate(${angle}deg)`);
    return render((await download(page)).bytes);
  });
  const square = (picture) => assert.ok(picture.size.every((side) => Math.abs(side - 255) <= 2), `expected a square, got ${picture.size}`);

  // Turned clockwise, the red left half goes to the top.
  const quarter = await run(await colorPdf(), '90');
  assert.deepEqual(quarter.size, [120, 240]);
  assertPixels(quarter, [[60, 60, RED], [60, 180, BLACK]]);

  const eighth = await run(await colorPdf(), '45');
  square(eighth);
  assertPixels(eighth, [[85, 85, RED], [170, 170, BLACK]]);

  // A page already turned a quarter keeps that turn and adds the new angle.
  const added = await run(await turnedPdf(), '45');
  square(added);
  assertPixels(added, [[170, 85, RED], [85, 170, BLACK]]);
});

test('/pdf/rotate-custom steps the angle for all pages with the batch buttons', options, async () => {
  await withTool('rotate-custom', async (page) => {
    await upload(page, await colorPdf());
    const batch = page.locator('#batch-custom-angle');
    await batch.fill('88');
    await page.locator('#batch-increment').click();
    await page.locator('#batch-increment').click();
    await page.locator('#batch-increment').click();
    await page.locator('#batch-decrement').click();
    assert.equal(await batch.inputValue(), '90');
    await page.locator('#batch-apply').click();
    const picture = render((await download(page)).bytes);
    assert.deepEqual(picture.size, [120, 240]);
    assertPixels(picture, [[60, 60, RED]]);
  });
});

test('/pdf/rotate-custom turns a single page with its own controls', options, async () => {
  const two = await PDFDocument.load(await colorPdf());
  const [copy] = await two.copyPages(two, [0]);
  two.addPage(copy);
  const buffer = Buffer.from(await two.save());
  await withTool('rotate-custom', async (page) => {
    await upload(page, buffer);
    const second = page.locator('#page-angle-1');
    await second.waitFor({ state: 'visible' });
    const controls = second.locator('..').locator('button');
    await controls.nth(1).click();
    assert.equal(await second.inputValue(), '1');
    await controls.nth(0).click();
    assert.equal(await second.inputValue(), '0');
    await second.fill('90');
    const { bytes } = await download(page);
    assert.deepEqual(render(bytes, 1).size, [240, 120]);
    assert.deepEqual(render(bytes, 2).size, [120, 240]);
    assertPixels(render(bytes, 2), [[60, 60, RED]]);
  });
});

test('/pdf/rasterize-pdf honors every resolution, format and grayscale', options, async () => {
  const buffer = await colorPdf();
  const run = (configure) => withTool('rasterize-pdf', async (page) => {
    await upload(page, buffer);
    await page.locator('#process-btn').waitFor({ state: 'visible' });
    await configure(page);
    return (await download(page)).bytes;
  });
  const imageWidth = async (bytes) => {
    const document = await PDFDocument.load(bytes);
    const images = document.context.enumerateIndirectObjects()
      .filter(([, object]) => object.dict?.get(PDFName.of('Subtype')) === PDFName.of('Image'))
      .map(([, object]) => object.dict.get(PDFName.of('Width')).asNumber());
    return Math.max(...images);
  };

  for (const dpi of ['72', '150', '200', '300', '600']) {
    const bytes = await run((page) => page.locator('#rasterize-dpi').selectOption(dpi));
    assert.ok(Math.abs((await imageWidth(bytes)) - (240 * Number(dpi)) / 72) <= 1, `${dpi} DPI picture width`);
    assertPixels(render(bytes), [[60, 60, RED], [180, 60, BLACK]]);
  }

  const jpeg = await run((page) => page.locator('#rasterize-format').selectOption('jpeg'));
  assert.ok(jpeg.includes('/DCTDecode'), 'JPEG output should store a JPEG picture');
  assertPixels(render(jpeg), [[60, 60, RED]]);

  const gray = render(await run((page) => page.locator('#rasterize-grayscale').check())).at(60, 60);
  assert.ok(Math.max(...gray) - Math.min(...gray) <= 6, `grayscale output should be gray, got ${gray}`);
});

test('/pdf/rasterize-pdf zips several files', options, async () => {
  await withTool('rasterize-pdf', async (page) => {
    await upload(page, await solidPdf(rgb(1, 0, 0)), await solidPdf(rgb(0, 0, 1)));
    const { name, bytes } = await download(page);
    assert.equal(name, 'rasterized-pdfs.zip');
    const archive = await JSZip.loadAsync(bytes);
    for (const [entry, color] of [['file1.pdf', RED], ['file2.pdf', BLUE]]) {
      assertPixels(render(await archive.file(entry).async('nodebuffer')), [[120, 60, color]]);
    }
  });
});

test('/pdf/repair-pdf rebuilds a damaged cross-reference table, for one file or several', options, async () => {
  const damage = (buffer) => Buffer.from(buffer.toString('latin1').replace(/startxref\s+\d+/, 'startxref\n7'), 'latin1');
  await withTool('repair-pdf', async (page) => {
    await upload(page, await textPdf('REPAIR_INTACT'));
    assert.equal(pdfText((await download(page)).bytes), 'REPAIR_INTACT');
  });
  await withTool('repair-pdf', async (page) => {
    await upload(page, damage(await textPdf('REPAIR_ONE')));
    const { bytes } = await download(page);
    assert.equal(pdfText(bytes), 'REPAIR_ONE');
    assert.ok(!bytes.toString('latin1').includes('startxref\n7\n'), 'the broken offset should be replaced');
  });
  await withTool('repair-pdf', async (page) => {
    await upload(page, damage(await textPdf('REPAIR_ONE')), damage(await textPdf('REPAIR_TWO')));
    const archive = await JSZip.loadAsync((await download(page)).bytes);
    const texts = await Promise.all(Object.values(archive.files).map(async (file) => pdfText(await file.async('nodebuffer'))));
    assert.deepEqual(texts.sort(), ['REPAIR_ONE', 'REPAIR_TWO']);
  });
});

test('/pdf/font-to-outline draws the text as shapes, for one file or several', options, async () => {
  const assertOutlined = (bytes) => {
    assert.equal(pdfText(bytes), '', 'no selectable text should remain');
    assert.ok(darkPixels(render(bytes)) > 150, 'the letters should still be drawn');
  };
  await withTool('font-to-outline', async (page) => {
    await upload(page, await textPdf('OUTLINE_ONE'));
    assertOutlined((await download(page)).bytes);
  });
  await withTool('font-to-outline', async (page) => {
    await upload(page, await textPdf('OUTLINE_ONE'), await textPdf('OUTLINE_TWO'));
    const { name, bytes } = await download(page);
    assert.equal(name, 'outlined_pdfs.zip');
    const files = Object.values((await JSZip.loadAsync(bytes)).files);
    assert.equal(files.length, 2);
    for (const file of files) assertOutlined(await file.async('nodebuffer'));
  });
});

// SheetJS cannot write cell styles, so the workbook is built by hand: one cell with a red fill.
async function styledXlsx() {
  const zip = new JSZip();
  const main = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  const rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const type = 'application/vnd.openxmlformats-officedocument.spreadsheetml';
  zip.file('[Content_Types].xml', `<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${type}.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="${type}.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="${type}.styles+xml"/></Types>`);
  zip.file('_rels/.rels', `<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`);
  zip.file('xl/workbook.xml', `<?xml version="1.0"?><workbook xmlns="${main}" xmlns:r="${rel}"><sheets><sheet name="Fixture" sheetId="1" r:id="rId1"/></sheets></workbook>`);
  zip.file('xl/_rels/workbook.xml.rels', `<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${rel}/styles" Target="styles.xml"/></Relationships>`);
  zip.file('xl/styles.xml', `<?xml version="1.0"?><styleSheet xmlns="${main}"><fonts count="1"><font><sz val="11"/><name val="Arial"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFF0000"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="2"><xf/><xf fillId="2" applyFill="1"/></cellXfs></styleSheet>`);
  zip.file('xl/worksheets/sheet1.xml', `<?xml version="1.0"?><worksheet xmlns="${main}"><cols><col min="1" max="1" width="30" customWidth="1"/></cols><sheetData><row r="1"><c r="A1" s="1" t="inlineStr"><is><t>FILLED_27C4</t></is></c></row></sheetData></worksheet>`);
  return zip.generateAsync({ type: 'nodebuffer' });
}

test('/pdf/excel-to-pdf keeps the cell colors of an .xlsx', options, async () => {
  const buffer = await styledXlsx();
  await withTool('excel-to-pdf', async (page) => {
    await page.locator('#file-input').setInputFiles({ name: 'styled.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer });
    const { bytes } = await download(page);
    assert.ok(pdfText(bytes).includes('FILLED_27C4'));
    const picture = render(bytes);
    let red = 0;
    for (let y = 0; y < picture.size[1]; y += 1) {
      for (let x = 0; x < picture.size[0]; x += 1) {
        const [r, g, b] = picture.at(x, y);
        if (r > 200 && g < 60 && b < 60) red += 1;
      }
    }
    assert.ok(red > 500, `the red fill should be drawn, found ${red} red pixels`);
  });
});

test('/pdf/pdf-to-pdfa keeps the XMP metadata equal to the document information', options, async () => {
  const buffer = await textPdf('PDFA_INFO');
  await withTool('pdf-to-pdfa', async (page) => {
    await upload(page, buffer);
    await page.locator('#pdfa-level').selectOption('PDF/A-1b');
    const { bytes } = await download(page);
    const info = await PDFDocument.load(bytes, { updateMetadata: false });
    // The packet the catalog points at; an orphaned older packet can still sit in the file.
    const packet = Buffer.from(info.context.lookup(info.catalog.get(PDFName.of('Metadata'))).getContents()).toString('latin1');
    assert.match(packet, /pdfaid:part(?:>|=['"])1/, 'the XMP should declare PDF/A-1');
    const xmp = (name) => new RegExp(`${name}(?:>|=['"])([^<'"]+)`).exec(packet)?.[1];
    assert.equal(xmp('pdf:Producer'), info.getProducer(), 'XMP producer should match the Info dictionary');
    assert.equal(new Date(xmp('xmp:CreateDate')).getTime(), info.getCreationDate().getTime(), 'XMP creation date should match the Info dictionary');
  });
});

test('/pdf/xml-to-pdf accepts a document with an internal DTD', options, async () => {
  const buffer = Buffer.from('<?xml version="1.0"?>\n<!DOCTYPE note [<!ENTITY a "b">]>\n<note><item><name>DTD_SENTINEL_27C4</name></item></note>');
  await withTool('xml-to-pdf', async (page) => {
    await page.locator('#file-input').setInputFiles({ name: 'note.xml', mimeType: 'application/xml', buffer });
    assert.ok(pdfText((await download(page)).bytes).includes('DTD_SENTINEL_27C4'));
  });
});

// colorPdf shown turned a quarter clockwise: 120 x 240 with the red half on top.
async function turnedPdf() {
  const document = await PDFDocument.load(await colorPdf());
  document.getPage(0).setRotation(degrees(90));
  return Buffer.from(await document.save());
}

const pageCount = async (bytes) => (await PDFDocument.load(bytes)).getPageCount();

async function alertText(page) {
  await page.locator('#alert-modal').waitFor({ state: 'visible', timeout: 60_000 });
  return (await page.locator('#alert-message').textContent()).trim();
}

async function numberedPdf(count) {
  const document = await PDFDocument.create();
  const font = await document.embedFont(StandardFonts.HelveticaBold);
  for (let number = 1; number <= count; number += 1) {
    document.addPage([240, 120]).drawText(`SHEET_${number}`, { x: 10, y: 55, size: 18, font });
  }
  return Buffer.from(await document.save({ useObjectStreams: false }));
}

test('/pdf/divide-pages splits vertically, horizontally and only the chosen pages', options, async () => {
  const run = (buffer, configure) => withTool('divide-pages', async (page) => {
    await upload(page, buffer);
    await page.locator('#split-type').waitFor({ state: 'visible' });
    await configure(page);
    return (await download(page)).bytes;
  });

  const vertical = await run(await colorPdf(), async () => {});
  assert.equal(await pageCount(vertical), 2);
  assert.deepEqual(render(vertical, 1).size, [120, 120]);
  assertPixels(render(vertical, 1), [[60, 60, RED]]);
  assertPixels(render(vertical, 2), [[20, 60, WHITE], [60, 60, BLACK]]);

  const horizontal = await run(await colorPdf(), (page) => page.locator('#split-type').selectOption('horizontal'));
  assert.deepEqual(render(horizontal, 1).size, [240, 60]);
  assertPixels(render(horizontal, 1), [[60, 30, RED], [180, 50, BLACK]]);
  assertPixels(render(horizontal, 2), [[60, 30, RED], [180, 10, BLACK]]);

  const chosen = await run(await numberedPdf(3), (page) => page.locator('#page-range').fill('2'));
  assert.equal(await pageCount(chosen), 4);
  assert.deepEqual(render(chosen, 1).size, [240, 120]);
  assert.deepEqual(render(chosen, 2).size, [120, 120]);
});

test('/pdf/divide-pages splits a rotated page the way it is shown', options, async () => {
  await withTool('divide-pages', async (page) => {
    await upload(page, await turnedPdf());
    await page.locator('#split-type').waitFor({ state: 'visible' });
    const { bytes } = await download(page);
    // Left and right halves of the 120 x 240 page as displayed.
    assert.deepEqual(render(bytes, 1).size, [60, 240]);
    assertPixels(render(bytes, 1), [[30, 60, RED]]);
    assertPixels(render(bytes, 2), [[30, 60, RED]]);
  });
});

test('/pdf/divide-pages rejects a page range outside the document', options, async () => {
  await withTool('divide-pages', async (page) => {
    await upload(page, await colorPdf());
    await page.locator('#page-range').fill('9');
    await page.locator('#process-btn').click();
    assert.match(await alertText(page), /valid page range/i);
  });
});

test('/pdf/extract-pages zips exactly the chosen pages and rejects a bad choice', options, async () => {
  const buffer = await numberedPdf(3);
  await withTool('extract-pages', async (page) => {
    await upload(page, buffer);
    await page.locator('#pages-to-extract').waitFor({ state: 'visible' });
    await page.locator('#process-btn').click();
    assert.match(await alertText(page), /enter page numbers/i);
    await page.locator('#alert-ok').click();
    await page.locator('#pages-to-extract').fill('9');
    await page.locator('#process-btn').click();
    assert.match(await alertText(page), /no valid page/i);
    await page.locator('#alert-ok').click();
    await page.locator('#pages-to-extract').fill('1,3');
    const { name, bytes } = await download(page);
    assert.equal(name, 'file1_extracted_pages.zip');
    const archive = await JSZip.loadAsync(bytes);
    assert.deepEqual(Object.keys(archive.files).sort(), ['file1_page_1.pdf', 'file1_page_3.pdf']);
    for (const number of [1, 3]) {
      assert.equal(pdfText(await archive.file(`file1_page_${number}.pdf`).async('nodebuffer')), `SHEET_${number}`);
    }
  });
});

test('/pdf/fix-page-size honors every size, unit, orientation, scaling and color', options, async () => {
  const run = (buffer, configure) => withTool('fix-page-size', async (page) => {
    await upload(page, buffer);
    await page.locator('#target-size').waitFor({ state: 'visible' });
    await configure(page);
    return (await download(page)).bytes;
  });
  const size = async (bytes) => {
    const { width, height } = (await PDFDocument.load(bytes)).getPage(0).getSize();
    return [Math.round(width), Math.round(height)];
  };
  const buffer = await colorPdf();

  // The source is wider than tall, so the automatic orientation is landscape.
  for (const [target, expected] of [['A4', [842, 595]], ['Letter', [792, 612]], ['Legal', [1008, 612]], ['A3', [1191, 842]], ['A5', [595, 420]], ['Tabloid', [1224, 792]]]) {
    assert.deepEqual(await size(await run(buffer, (page) => page.locator('#target-size').selectOption(target))), expected, target);
  }
  const custom = (unit, width, height) => async (page) => {
    await page.locator('#target-size').selectOption('Custom');
    await page.locator('#custom-units').selectOption(unit);
    await page.locator('#custom-width').fill(width);
    await page.locator('#custom-height').fill(height);
    await page.locator('#orientation').selectOption('portrait');
  };
  assert.deepEqual(await size(await run(buffer, custom('in', '5', '7'))), [360, 504]);
  assert.deepEqual(await size(await run(buffer, custom('mm', '100', '200'))), [283, 567]);
  assert.deepEqual(await size(await run(buffer, (page) => page.locator('#orientation').selectOption('portrait'))), [595, 842]);
  assert.deepEqual(await size(await run(buffer, (page) => page.locator('#orientation').selectOption('landscape'))), [842, 595]);

  const fit = render(await run(buffer, (page) => page.locator('#background-color').fill('#00ff00')));
  assertPixels(fit, [[100, 20, GREEN], [100, 297, RED]]);
  const fill = render(await run(buffer, async (page) => {
    await page.locator('#background-color').fill('#00ff00');
    await page.locator('input[name="scaling-mode"][value="fill"]').check();
  }));
  assertPixels(fill, [[100, 20, RED], [100, 297, RED]]);
});

test('/pdf/fix-page-size keeps a rotated page upright', options, async () => {
  await withTool('fix-page-size', async (page) => {
    await upload(page, await turnedPdf());
    await page.locator('#target-size').waitFor({ state: 'visible' });
    const picture = render((await download(page)).bytes);
    assert.ok(picture.size[1] > picture.size[0], `a tall page should stay tall, got ${picture.size}`);
    assertPixels(picture, [[297, 100, RED]]);
  });
});

test('/pdf/posterize-pdf honors rows, columns, paper, orientation, scaling and page range', options, async () => {
  const run = (buffer, configure) => withTool('posterize-pdf', async (page) => {
    await upload(page, buffer);
    await page.locator('#posterize-rows').waitFor({ state: 'visible' });
    await configure(page);
    return (await download(page)).bytes;
  });
  const size = async (bytes) => {
    const { width, height } = (await PDFDocument.load(bytes)).getPage(0).getSize();
    return [Math.round(width), Math.round(height)];
  };
  const buffer = await colorPdf();

  const two = await run(buffer, async () => {});
  assert.equal(await pageCount(two), 2);
  assert.deepEqual(await size(two), [842, 595]);
  assertPixels(render(two, 1), [[421, 297, RED], [20, 297, WHITE]]);
  assertPixels(render(two, 2), [[20, 297, WHITE]]);

  const filled = await run(buffer, (page) => page.locator('input[name="scaling-mode"][value="fill"]').check());
  assertPixels(render(filled, 1), [[20, 297, RED]]);

  const grid = await run(buffer, async (page) => {
    await page.locator('#posterize-rows').fill('2');
    await page.locator('#posterize-cols').fill('3');
  });
  assert.equal(await pageCount(grid), 6);

  for (const [paper, expected] of [['Letter', [612, 792]], ['Legal', [612, 1008]], ['A3', [842, 1191]], ['A5', [420, 595]]]) {
    const bytes = await run(buffer, async (page) => {
      await page.locator('#output-page-size').selectOption(paper);
      await page.locator('#output-orientation').selectOption('portrait');
    });
    assert.deepEqual(await size(bytes), expected, paper);
  }
  assert.deepEqual(await size(await run(buffer, (page) => page.locator('#output-orientation').selectOption('landscape'))), [842, 595]);

  const chosen = await run(await numberedPdf(3), (page) => page.locator('#page-range').fill('2'));
  assert.equal(await pageCount(chosen), 2);
});

test('/pdf/posterize-pdf repeats the requested strip on neighboring sheets in every unit', options, async () => {
  const buffer = await colorPdf();
  // The source is 240 points wide and is rendered at two pixels per point. Whatever the two tiles
  // hold beyond 480 pixels is printed on both sheets, so it must equal the length that was typed.
  for (const [unit, value, points] of [['pt', '20', 20], ['in', '0.25', 18], ['mm', '10', 28.35]]) {
    await withTool('posterize-pdf', async (page) => {
      await upload(page, buffer);
      await page.locator('#posterize-rows').waitFor({ state: 'visible' });
      await page.locator('#overlap').fill(value);
      await page.locator('#overlap-units').selectOption(unit);
      const document = await PDFDocument.load((await download(page)).bytes);
      const widths = document.context.enumerateIndirectObjects()
        .filter(([, object]) => object.dict?.get(PDFName.of('Subtype')) === PDFName.of('Image'))
        .map(([, object]) => object.dict.get(PDFName.of('Width')).asNumber());
      const repeated = (2 * Math.max(...widths) - 480) / 2;
      assert.ok(Math.abs(repeated - points) <= 1, `${value} ${unit} was typed, ${repeated} points are repeated`);
    });
  }
});

test('/pdf/posterize-pdf explains the overlap as the total repeated strip, in English and Portuguese', options, async () => {
  for (const [locale, expected] of [['en', /total strip repeated on two neighboring sheets/i], ['pt', /faixa total repetida em duas folhas vizinhas/i]]) {
    await withTool('posterize-pdf', async (page) => {
      await upload(page, await colorPdf());
      const help = page.locator('p[data-i18n="tools:posterizePdf.overlapHelp"]').first();
      await help.waitFor({ state: 'visible' });
      await page.waitForFunction((pattern) => new RegExp(pattern, 'i').test(document.querySelector('p[data-i18n="tools:posterizePdf.overlapHelp"]').textContent), expected.source, { timeout: 10_000 });
    }, locale);
  }
});

const sheets = (bytes) => pdfText(bytes).match(/SHEET_\d/g).map((name) => Number(name.slice(6)));

test('/pdf/duplex-collate honors split point, back order and grouping', options, async () => {
  const buffer = await numberedPdf(6);
  const run = (configure) => withTool('duplex-collate', async (page) => {
    await upload(page, buffer);
    await page.locator('#split-page').waitFor({ state: 'visible' });
    await configure(page);
    return download(page);
  });

  assert.deepEqual(sheets((await run(async () => {})).bytes), [1, 6, 2, 5, 3, 4]);
  assert.deepEqual(sheets((await run((page) => page.locator('#back-order').selectOption('keep'))).bytes), [1, 4, 2, 5, 3, 6]);
  const reset = await run(async (page) => {
    await page.locator('#split-page').fill('2');
    await page.locator('#auto-split-btn').click();
  });
  assert.deepEqual(sheets(reset.bytes), [1, 6, 2, 5, 3, 4]);

  const uneven = await withTool('duplex-collate', async (page) => {
    await upload(page, buffer);
    await page.locator('#split-page').fill('2');
    const downloads = [];
    page.on('download', (file) => downloads.push(file.suggestedFilename()));
    await page.locator('#process-btn').click();
    await page.locator('#confirm-cancel').click();
    await page.locator('#confirm-cancel').waitFor({ state: 'hidden' });
    assert.deepEqual(downloads, [], 'cancelling should not produce a file');
    await page.locator('#process-btn').click();
    await page.locator('#confirm-proceed').waitFor({ state: 'visible' });
    return download(page, '#confirm-proceed');
  });
  assert.deepEqual(sheets(uneven.bytes), [1, 6, 2, 5, 4, 3]);

  const grouped = await run(async (page) => {
    await page.locator('#export-grouped').check();
    await page.locator('#pages-per-document').fill('2');
  });
  assert.equal(grouped.name, 'file1_collated_grouped.zip');
  const archive = await JSZip.loadAsync(grouped.bytes);
  const entries = await Promise.all([1, 2, 3].map((number) => archive.file(`file1_doc_${number}.pdf`).async('nodebuffer')));
  assert.deepEqual(entries.map(sheets), [[1, 6], [2, 5], [3, 4]]);
});

test('/pdf/duplex-collate explains a one-page file and a bad group size', options, async () => {
  await withTool('duplex-collate', async (page) => {
    await upload(page, await numberedPdf(1));
    // The page may refuse on upload or only when asked to collate.
    if (!(await page.locator('#alert-modal').isVisible())) await page.locator('#process-btn').click({ timeout: 10_000 }).catch(() => {});
    assert.match(await alertText(page), /at least 2 pages/i);
  });
  await withTool('duplex-collate', async (page) => {
    await upload(page, await numberedPdf(4));
    await page.locator('#export-grouped').check();
    await page.locator('#pages-per-document').fill('0');
    await page.locator('#process-btn').click();
    assert.match(await alertText(page), /valid number of pages/i);
  });
});

test('/pdf/organize-pdf reorders, duplicates and deletes pages', options, async () => {
  const buffer = await numberedPdf(3);
  const run = (configure) => withTool('organize-pdf', async (page) => {
    await upload(page, buffer);
    await page.locator('.page-thumbnail').nth(2).waitFor({ state: 'visible' });
    await configure(page);
    return sheets((await download(page)).bytes);
  });

  assert.deepEqual(await run(async (page) => {
    await page.locator('#page-order-input').fill('3,1,2');
    await page.locator('#apply-order-btn').click();
    await page.locator('#alert-ok').click();
  }), [3, 1, 2]);
  assert.deepEqual(await run((page) => page.locator('.page-thumbnail .duplicate-btn').first().click()), [1, 1, 2, 3]);
  assert.deepEqual(await run((page) => page.locator('.page-thumbnail .delete-btn').nth(1).click()), [1, 3]);
});

test('/pdf/organize-pdf rejects an incomplete, repeated or non-numeric order', options, async () => {
  await withTool('organize-pdf', async (page) => {
    await upload(page, await numberedPdf(3));
    await page.locator('.page-thumbnail').nth(2).waitFor({ state: 'visible' });
    for (const [order, message] of [['1,2', /does not match/i], ['1,1,2', /unique/i], ['a,b,c', /positive numbers/i]]) {
      await page.locator('#page-order-input').fill(order);
      await page.locator('#apply-order-btn').click();
      assert.match(await alertText(page), message, order);
      await page.locator('#alert-ok').click();
    }
  });
});

test('/pdf/remove-blank-pages honors the sensitivity and a deselected page', options, async () => {
  // Text page, empty page, and a page with a mark covering 2% of it.
  const document = await PDFDocument.load(await numberedPdf(1));
  document.getPage(0).drawRectangle({ x: 120, y: 20, width: 100, height: 60, color: rgb(0, 0, 0) });
  document.addPage([240, 120]);
  document.addPage([240, 120]).drawRectangle({ x: 10, y: 10, width: 24, height: 24, color: rgb(0, 0, 0) });
  const buffer = Buffer.from(await document.save());
  const run = (sensitivity, configure = async () => {}) => withTool('remove-blank-pages', async (page) => {
    await upload(page, buffer);
    await page.locator('#detect-btn').waitFor({ state: 'visible' });
    await page.locator('#sensitivity-slider').fill(sensitivity);
    await page.locator('#detect-btn').click();
    await page.locator('#blank-pages-preview [data-selected]').first().waitFor({ state: 'visible' });
    await configure(page);
    return pageCount((await download(page)).bytes);
  });

  // At the lowest sensitivity up to 5% of ink still counts as blank; at the highest only 0.1% does.
  assert.equal(await run('0'), 1);
  assert.equal(await run('100'), 2);
  assert.equal(await run('0', (page) => page.locator('#blank-pages-preview [data-page-index="2"]').click()), 2);
});

async function booklet(buffer, configure = async () => {}) {
  return withTool('pdf-booklet', async (page) => {
    await upload(page, buffer);
    await page.locator('#download-btn').waitFor({ state: 'visible' });
    await configure(page);
    await page.locator('#preview-btn').click();
    return (await download(page, '#download-btn')).bytes;
  });
}

const firstSize = async (bytes) => {
  const { width, height } = (await PDFDocument.load(bytes)).getPage(0).getSize();
  return [Math.round(width), Math.round(height)];
};

test('/pdf/pdf-booklet imposes pages for every grid, orientation and paper size', { timeout: 900_000 }, async () => {
  const buffer = await numberedPdf(4);
  const folded = await booklet(buffer);
  assert.equal(await pageCount(folded), 2);
  assert.deepEqual(await firstSize(folded), [792, 612]);
  assert.deepEqual(sheets(folded), [4, 1, 2, 3]);

  const many = await numberedPdf(9);
  for (const [grid, count] of [['2x2', 3], ['2x4', 2], ['4x4', 1]]) {
    const bytes = await booklet(many, (page) => page.locator(`input[name="grid-mode"][value="${grid}"]`).check());
    assert.equal(await pageCount(bytes), count, grid);
    assert.deepEqual(sheets(bytes).sort(), [1, 2, 3, 4, 5, 6, 7, 8, 9], grid);
  }

  for (const [orientation, expected] of [['portrait', [612, 792]], ['landscape', [792, 612]]]) {
    const bytes = await booklet(buffer, (page) => page.locator(`input[name="orientation"][value="${orientation}"]`).check());
    assert.deepEqual(await firstSize(bytes), expected, orientation);
  }

  await withTool('pdf-booklet', async (page) => {
    await upload(page, buffer);
    await page.locator('#paper-size').waitFor({ state: 'visible' });
    const papers = await page.locator('#paper-size option').evaluateAll((list) => list.map((option) => option.value));
    assert.equal(papers.length, 29);
    for (const paper of papers) {
      await upload(page, buffer);
      await page.locator('#paper-size').selectOption(paper);
      await page.locator('#preview-btn').click();
      // pdf-lib has no Ledger entry; it is the 11 x 17 inch sheet.
      const [width, height] = paper === 'Ledger' ? [792, 1224] : PageSizes[paper];
      assert.deepEqual(await firstSize((await download(page, '#download-btn')).bytes), [Math.round(height), Math.round(width)], paper);
      await page.locator('#alert-ok').click();
    }
  });
});

test('/pdf/pdf-booklet turns the pages for every rotation choice', options, async () => {
  // Offset from the red area to the black square: to the right when the page is not turned.
  const direction = (picture) => {
    const centre = (match) => {
      let [x, y, count] = [0, 0, 0];
      for (let row = 0; row < picture.size[1]; row += 2) {
        for (let column = 0; column < picture.size[0]; column += 2) {
          if (match(...picture.at(column, row))) { x += column; y += row; count += 1; }
        }
      }
      assert.ok(count > 0, 'the page should be drawn');
      return [x / count, y / count];
    };
    const red = centre((r, g, b) => r > 200 && g < 60 && b < 60);
    const black = centre((r, g, b) => r < 60 && g < 60 && b < 60);
    const [dx, dy] = [black[0] - red[0], black[1] - red[1]];
    if (Math.abs(dx) > Math.abs(dy)) return dx > 0 ? 'none' : 'half';
    return dy > 0 ? '90cw' : '90ccw';
  };
  const single = await colorPdf();
  const two = await PDFDocument.load(single);
  const [copy] = await two.copyPages(two, [0]);
  two.addPage(copy);
  const pair = Buffer.from(await two.save());
  const rotation = (value) => (page) => Promise.all([
    page.locator(`input[name="rotation"][value="${value}"]`).check(),
  ]).then(() => page.locator('input[name="grid-mode"][value="2x2"]').check());

  for (const value of ['none', '90cw', '90ccw']) {
    assert.equal(direction(render(await booklet(single, rotation(value)))), value, value);
  }
  // Alternate turns odd pages one way and even pages the other, side by side on the first sheet.
  const picture = render(await booklet(pair, rotation('alternate')));
  const half = (offset) => ({ size: [picture.size[0] / 2, picture.size[1]], at: (x, y) => picture.at(x + offset, y) });
  assert.equal(direction(half(0)), '90cw');
  assert.equal(direction(half(Math.floor(picture.size[0] / 2))), '90ccw');
});

async function dirtyPdf() {
  const document = await PDFDocument.create();
  const font = await document.embedFont(StandardFonts.Helvetica);
  const page = document.addPage([240, 120]);
  page.drawText('CLEAN_ME', { x: 10, y: 90, size: 14, font });
  document.setTitle('TITLE_27C4');
  document.getForm().createTextField('field').addToPage(page, { x: 10, y: 10, width: 80, height: 20 });
  const { context, catalog } = document;
  for (const extra of [{ Subtype: 'Text', Contents: PDFString.of('NOTE_27C4') }, { Subtype: 'Link', A: { Type: 'Action', S: 'URI', URI: PDFString.of('https://example.test/') } }]) {
    page.node.addAnnot(context.register(context.obj({ Type: 'Annot', Rect: [100, 10, 130, 30], ...extra })));
  }
  catalog.set(PDFName.of('OpenAction'), context.obj({ Type: 'Action', S: 'JavaScript', JS: PDFString.of('app.alert(1)') }));
  await document.attach(Buffer.from('attached'), 'inside.txt', { mimeType: 'text/plain' });
  catalog.set(PDFName.of('OCProperties'), context.obj({ OCGs: [], D: {} }));
  catalog.set(PDFName.of('StructTreeRoot'), context.register(context.obj({ Type: 'StructTreeRoot' })));
  catalog.set(PDFName.of('MarkInfo'), context.obj({ Marked: true }));
  // A font with an embedded program, so that removing fonts has something to remove.
  const program = context.register(context.stream('FONT_PROGRAM'));
  const descriptor = context.register(context.obj({ Type: 'FontDescriptor', FontName: 'Fixture', FontFile2: program }));
  page.node.setFontDictionary(PDFName.of('FX'), context.register(context.obj({ Type: 'Font', Subtype: 'TrueType', BaseFont: 'Fixture', FontDescriptor: descriptor })));
  return Buffer.from(await document.save({ useObjectStreams: false }));
}

test('/pdf/sanitize-pdf removes exactly what each option names', { timeout: 900_000 }, async () => {
  const buffer = await dirtyPdf();
  const boxes = ['flatten-forms', 'remove-metadata', 'remove-annotations', 'remove-javascript', 'remove-embedded-files', 'remove-layers', 'remove-links', 'remove-structure-tree', 'remove-markinfo', 'remove-fonts'];
  const inspect = async (bytes) => {
    const document = await PDFDocument.load(bytes, { updateMetadata: false });
    const subtypes = (document.getPage(0).node.Annots()?.asArray() ?? []).map((ref) => String(document.context.lookup(ref)?.get?.(PDFName.of('Subtype'))));
    const names = document.catalog.lookup(PDFName.of('Names'));
    const action = document.catalog.lookup(PDFName.of('OpenAction'));
    const embedsFont = document.context.enumerateIndirectObjects().some(([, object]) => object.has?.(PDFName.of('FontFile2')));
    return {
      'flatten-forms': document.getForm().getFields().length === 0,
      'remove-metadata': !document.getTitle(),
      'remove-annotations': !subtypes.includes('/Text'),
      'remove-javascript': String(action?.get?.(PDFName.of('S'))) !== '/JavaScript',
      'remove-embedded-files': !names?.has(PDFName.of('EmbeddedFiles')),
      'remove-layers': !document.catalog.has(PDFName.of('OCProperties')),
      'remove-links': !subtypes.includes('/Link'),
      'remove-structure-tree': !document.catalog.has(PDFName.of('StructTreeRoot')),
      'remove-markinfo': !document.catalog.has(PDFName.of('MarkInfo')),
      'remove-fonts': !embedsFont,
    };
  };
  const run = (chosen) => withTool('sanitize-pdf', async (page) => {
    await upload(page, buffer);
    await page.locator('#flatten-forms').waitFor({ state: 'visible' });
    for (const box of boxes) await page.locator(`#${box}`).setChecked(chosen.includes(box));
    return (await download(page)).bytes;
  });

  // One option at a time; removing annotations necessarily takes the links with them.
  for (const box of boxes) {
    const state = await inspect(await run([box]));
    assert.equal(state[box], true, `${box} should remove its content`);
    for (const other of ['remove-metadata', 'remove-javascript', 'remove-embedded-files', 'remove-layers', 'remove-structure-tree', 'remove-markinfo', 'remove-fonts']) {
      if (other !== box) assert.equal(state[other], false, `${box} should not apply ${other}`);
    }
  }
  const all = await inspect(await run(boxes));
  assert.ok(Object.values(all).every(Boolean), JSON.stringify(all));
});

async function alertMessage(page) {
  await page.locator('#alert-modal:not(.hidden)').waitFor({ state: 'visible', timeout: 90_000 });
  return page.locator('#alert-message').innerText();
}

const dismissAlert = (page) => page.locator('#alert-ok').click();

async function pageLabels(bytes) {
  const document = await pdfjs.getDocument({ data: new Uint8Array(bytes), isEvalSupported: false }).promise;
  try {
    return await document.getPageLabels();
  } finally {
    await document.destroy();
  }
}

async function addRule(page, index, { range = '', style = 'DecimalArabic', prefix = '', start = 1, progress = false }) {
  if (index) await page.locator('#add-rule-btn').click();
  const card = page.locator('#label-rules > div').nth(index);
  await card.locator('input[type="text"]').nth(0).fill(range);
  await card.locator('select').selectOption(style);
  await card.locator('input[type="text"]').nth(1).fill(prefix);
  await card.locator('input[type="number"]').fill(String(start));
  await card.locator('input[type="checkbox"]').setChecked(progress);
}

test('/pdf/add-page-labels writes every label style, prefix, start value and range', options, async () => {
  const buffer = await numberedPdf(6);
  for (const [rules, expected] of [
    [[{ range: '1-2', style: 'LowercaseRoman' }, { range: '3-4', prefix: 'A-', start: 5 }, { range: '5-6', style: 'UppercaseLetters' }], ['i', 'ii', 'A-5', 'A-6', 'A', 'B']],
    [[{ range: '1-2', style: 'UppercaseRoman' }, { range: '3-4', style: 'LowercaseLetters' }, { range: '5-6', style: 'NoLabelPrefixOnly', prefix: 'Z' }], ['I', 'II', 'a', 'b', 'Z', 'Z']],
  ]) {
    await withTool('add-page-labels', async (page) => {
      await upload(page, buffer);
      await page.locator('#options-panel').waitFor({ state: 'visible' });
      for (const [index, rule] of rules.entries()) await addRule(page, index, rule);
      assert.deepEqual(await pageLabels((await download(page)).bytes), expected);
    });
  }
});

test('/pdf/add-page-labels continues numbering across disjoint ranges only when asked', options, async () => {
  const buffer = await numberedPdf(6);
  for (const [progress, expected] of [[true, ['1', '2', 'M1', 'M2', '3', '4']], [false, ['1', '2', 'M1', 'M2', '1', '2']]]) {
    await withTool('add-page-labels', async (page) => {
      await upload(page, buffer);
      await page.locator('#options-panel').waitFor({ state: 'visible' });
      await addRule(page, 0, { range: '1-2,5-6', progress });
      await addRule(page, 1, { range: '3-4', prefix: 'M' });
      assert.deepEqual(await pageLabels((await download(page)).bytes), expected);
    });
  }
});

test('/pdf/add-page-labels removes or keeps the existing labels and explains bad input', options, async () => {
  const document = await PDFDocument.load(await numberedPdf(4));
  document.catalog.set(PDFName.of('PageLabels'), document.context.obj({ Nums: [0, { S: 'D', P: PDFString.of('OLD-') }] }));
  const buffer = Buffer.from(await document.save());
  for (const remove of [true, false]) {
    await withTool('add-page-labels', async (page) => {
      await upload(page, buffer);
      await page.locator('#options-panel').waitFor({ state: 'visible' });
      await page.locator('#remove-existing-labels').setChecked(remove);
      await addRule(page, 0, { range: '3-4', prefix: 'N-' });
      const labels = await pageLabels((await download(page)).bytes);
      assert.deepEqual(labels.slice(2), ['N-1', 'N-2']);
      if (remove) assert.ok(labels.every((label) => !label.startsWith('OLD-')), `old labels should be gone: ${labels}`);
      else assert.deepEqual(labels.slice(0, 2), ['OLD-1', 'OLD-2']);
    });
  }
  await withTool('add-page-labels', async (page) => {
    await upload(page, buffer);
    await page.locator('#options-panel').waitFor({ state: 'visible' });
    await addRule(page, 0, { range: '9-12' });
    await page.locator('#process-btn').click();
    assert.match(await alertMessage(page), /invalid page range/i);
  });
  await withTool('add-page-labels', async (page) => {
    await upload(page, garbage);
    assert.match(await alertMessage(page), /failed to load/i);
  });
});

// Box of the first word of the text, in points from the top left corner of page 1.
function wordBoxes(bytes) {
  const xml = execFileSync('pdftotext', ['-bbox', '-', '-'], { input: bytes }).toString();
  return [...xml.matchAll(/<word xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)">([^<]*)<\/word>/g)]
    .map(([, xMin, yMin, xMax, yMax, text]) => ({ xMin: Number(xMin), yMin: Number(yMin), xMax: Number(xMax), yMax: Number(yMax), text }));
}

const flatText = (bytes) => pdfText(bytes).replace(/\s+/g, ' ');

async function blankPdf(count = 1) {
  const document = await PDFDocument.create();
  for (let index = 0; index < count; index += 1) document.addPage([600, 400]);
  return Buffer.from(await document.save());
}

async function batesReady(page, ...buffers) {
  await upload(page, ...buffers);
  await page.locator('#options-panel').waitFor({ state: 'visible' });
  await page.locator('#bates-start').fill('7');
  await page.locator('#file-start').fill('2');
}

test('/pdf/bates-numbering writes every preset template and padding', options, async () => {
  const buffer = await blankPdf();
  const templates = { full: 'Exhibit 2 Case XYZ # Page 1', 'no-page': 'Exhibit 2 Case XYZ #', case: 'Case XYZ #', bates: '#' };
  await withTool('bates-numbering', async (page) => {
    for (const [family, template] of Object.entries(templates)) {
      for (const padding of [6, 5, 4, 3, 0]) {
        await batesReady(page, buffer);
        await page.locator('#style-preset').selectOption(`${family}-${padding}`);
        const { bytes } = await download(page);
        assert.equal(flatText(bytes), template.replace('#', '7'.padStart(padding, '0')), `${family}-${padding}`);
        assert.match(await alertMessage(page), /7 through 7/);
        await dismissAlert(page);
      }
    }
  });
});

test('/pdf/bates-numbering honors the custom template, padding and several files', options, async () => {
  const [two, one] = [await blankPdf(2), await blankPdf(1)];
  await withTool('bates-numbering', async (page) => {
    for (const padding of ['6', '5', '4', '3', '0']) {
      await batesReady(page, two);
      await page.locator('#style-preset').selectOption('custom');
      await page.locator('#bates-template').fill('[FILENAME] [FILE]-[BATES]-[PAGE]');
      await page.locator('#bates-padding').selectOption(padding);
      const { name, bytes } = await download(page);
      const width = Number(padding);
      assert.equal(name, 'file1.pdf');
      assert.equal(flatText(bytes).replace(/\f/g, ''), `file1 2-${'7'.padStart(width, '0')}-1 file1 2-${'8'.padStart(width, '0')}-2`);
      await alertMessage(page);
      await dismissAlert(page);
    }
    await batesReady(page, two, one);
    await page.locator('#style-preset').selectOption('bates-0');
    const { name, bytes } = await download(page);
    assert.equal(name, 'bates_numbered.zip');
    const archive = await JSZip.loadAsync(bytes);
    assert.deepEqual(Object.keys(archive.files).sort(), ['file1.pdf', 'file2.pdf']);
    assert.equal(flatText(await archive.file('file1.pdf').async('nodebuffer')), '7 8');
    assert.equal(flatText(await archive.file('file2.pdf').async('nodebuffer')), '9');
  });
});

test('/pdf/bates-numbering honors position, font, size and color', options, async () => {
  const buffer = await blankPdf();
  const run = async (page, { position = 'bottom-center', font = 'Helvetica', size = '10', color = '#000000' }) => {
    await batesReady(page, buffer);
    await page.locator('#style-preset').selectOption('bates-6');
    await page.locator('#position').selectOption(position);
    await page.locator('#font-family').selectOption(font);
    await page.locator('#font-size').fill(size);
    await page.locator('#text-color').fill(color);
    const { bytes } = await download(page);
    await alertMessage(page);
    await dismissAlert(page);
    return bytes;
  };
  await withTool('bates-numbering', async (page) => {
    for (const position of ['top-center', 'top-left', 'top-right', 'bottom-center', 'bottom-left', 'bottom-right']) {
      const [box] = wordBoxes(await run(page, { position }));
      const [vertical, horizontal] = position.split('-');
      assert.ok(vertical === 'top' ? box.yMin < 40 : box.yMax > 360, `${position}: ${JSON.stringify(box)}`);
      const where = horizontal === 'left' ? box.xMin < 40 : horizontal === 'right' ? box.xMax > 560 : Math.abs((box.xMin + box.xMax) / 2 - 300) < 3;
      assert.ok(where, `${position}: ${JSON.stringify(box)}`);
    }
    for (const [font, expected] of [['Helvetica', /Helvetica/], ['TimesRoman', /Times-Roman/], ['Courier', /Courier/]]) {
      assert.match(execFileSync('pdffonts', ['-'], { input: await run(page, { font }) }).toString(), expected);
    }
    const [small] = wordBoxes(await run(page, { size: '10' }));
    const [large] = wordBoxes(await run(page, { size: '30' }));
    assert.ok(Math.abs((large.xMax - large.xMin) / (small.xMax - small.xMin) - 3) < 0.1, 'text should be three times as wide');
    const picture = render(await run(page, { size: '30', color: '#ff0000' }));
    let red = 0;
    for (let y = 340; y < 400; y += 1) {
      for (let x = 200; x < 400; x += 1) {
        const [r, g, b] = picture.at(x, y);
        if (r > 200 && g < 80 && b < 80) red += 1;
      }
    }
    assert.ok(red > 100, `the number should be red, found ${red} red pixels`);
  });
});

test('/pdf/bates-numbering explains an invalid file', options, async () => {
  await withTool('bates-numbering', async (page) => {
    await upload(page, garbage);
    assert.match(await alertMessage(page), /failed to load|valid PDF/i);
  });
});

async function blockPdf(x, color, texts) {
  const document = await PDFDocument.create();
  const font = await document.embedFont(StandardFonts.Helvetica);
  for (const text of texts) {
    const page = document.addPage([240, 120]);
    page.drawRectangle({ x, y: 20, width: 120, height: 60, color: rgb(...color) });
    page.drawText(text, { x: 10, y: 100, size: 12, font });
  }
  return Buffer.from(await document.save());
}

async function overlay(page, base, stamp, { mode = 'overlay', range = '', repeat = true }) {
  await page.locator('#base-file-input').setInputFiles({ name: 'base.pdf', mimeType: 'application/pdf', buffer: base });
  await page.locator('#overlay-file-input').setInputFiles({ name: 'stamp.pdf', mimeType: 'application/pdf', buffer: stamp });
  await page.locator('#mode-select').selectOption(mode);
  await page.locator('#page-range').fill(range);
  await page.locator('#repeat-toggle').setChecked(repeat);
}

const stampsByPage = (bytes) => pdfText(bytes).split('\f').map((text) => text.match(/STAMP\d/)?.[0] ?? '-');

test('/pdf/overlay-pdf honors overlay or underlay, page range and repeat', options, async () => {
  const base = await blockPdf(0, [1, 0, 0], ['BASE1', 'BASE2', 'BASE3']);
  // The stamp text sits to the right of the base text so both stay readable.
  const stamps = await PDFDocument.create();
  const font = await stamps.embedFont(StandardFonts.Helvetica);
  for (const text of ['STAMP1', 'STAMP2']) {
    const page = stamps.addPage([240, 120]);
    page.drawRectangle({ x: 60, y: 20, width: 120, height: 60, color: rgb(0, 0, 1) });
    page.drawText(text, { x: 160, y: 100, size: 12, font });
  }
  const stamp = Buffer.from(await stamps.save());
  for (const [settings, expected, top] of [
    [{}, ['STAMP1', 'STAMP2', 'STAMP1'], BLUE],
    [{ mode: 'underlay' }, ['STAMP1', 'STAMP2', 'STAMP1'], RED],
    [{ repeat: false }, ['STAMP1', 'STAMP2', '-'], BLUE],
    [{ repeat: false, range: '2-3' }, ['-', 'STAMP1', 'STAMP2'], null],
    [{ range: '3' }, ['-', '-', 'STAMP1'], null],
  ]) {
    await withTool('overlay-pdf', async (page) => {
      await overlay(page, base, stamp, settings);
      const { bytes } = await download(page);
      assert.deepEqual(stampsByPage(bytes).slice(0, 3), expected, JSON.stringify(settings));
      assert.deepEqual(pdfText(bytes).match(/BASE\d/g), ['BASE1', 'BASE2', 'BASE3']);
      // x 90 is where the red base block and the blue stamp block cross.
      if (top) assertPixels(render(bytes), [[90, 70, top]]);
    });
  }
  await withTool('overlay-pdf', async (page) => {
    await overlay(page, garbage, stamp, {});
    await page.locator('#process-btn').click();
    assert.match(await alertMessage(page), /error occurred/i);
  });
});

async function comic(page, settings) {
  await upload(page, await colorPdf());
  await page.locator('#options-panel').waitFor({ state: 'visible' });
  await page.locator('#cbz-format').selectOption('png');
  for (const id of ['grayscale', 'manga', 'metadata']) await page.locator(`#cbz-${id}`).setChecked(Boolean(settings[id]));
  return JSZip.loadAsync((await download(page)).bytes);
}

test('/pdf/pdf-to-cbz writes every metadata field, manga and grayscale', options, async () => {
  await withTool('pdf-to-cbz', async (page) => {
    await upload(page, await colorPdf());
    await page.locator('#options-panel').waitFor({ state: 'visible' });
    const fields = { title: 'T & U', series: 'Series27', number: '3', volume: '2', author: 'Writer27', publisher: 'House27', tags: 'action, drama', year: '2024', rating: '4.5' };
    for (const [id, value] of Object.entries(fields)) await page.locator(`#cbz-${id}`).fill(value);
    const archive = await comic(page, { grayscale: true, manga: true, metadata: true });
    const info = await archive.file('ComicInfo.xml').async('string');
    for (const line of [
      '<Title>T &amp; U</Title>', '<Series>Series27</Series>', '<Number>3</Number>', '<Volume>2</Volume>', '<Writer>Writer27</Writer>',
      '<Publisher>House27</Publisher>', '<Genre>action, drama</Genre>', '<Year>2024</Year>', '<CommunityRating>4.5</CommunityRating>',
      '<PageCount>1</PageCount>', '<BlackAndWhite>Yes</BlackAndWhite>', '<Manga>YesAndRightToLeft</Manga>',
    ]) assert.ok(info.includes(line), `ComicInfo.xml should hold ${line}: ${info}`);
    const opf = await archive.file('metadata.opf').async('string');
    assert.match(opf, /<dc:creator opf:role="aut">Writer27<\/dc:creator>/);
    assert.match(opf, /calibre:series_index" content="3"/);
    const picture = execFileSync('convert', ['png:-', '-depth', '8', 'rgb:-'], { input: await archive.file('1.png').async('nodebuffer') });
    assert.ok(Math.abs(picture[0] - picture[1]) <= 2 && Math.abs(picture[1] - picture[2]) <= 2 && picture[0] < 160, 'the red corner should be gray');
  });
});

test('/pdf/pdf-to-cbz keeps color and leaves metadata out when unchecked', options, async () => {
  await withTool('pdf-to-cbz', async (page) => {
    const archive = await comic(page, {});
    assert.deepEqual(Object.keys(archive.files), ['1.png']);
    const picture = execFileSync('convert', ['png:-', '-depth', '8', 'rgb:-'], { input: await archive.file('1.png').async('nodebuffer') });
    assertColor([...picture.subarray(0, 3)], RED, 'first pixel');
  });
});

test('/pdf/pdf-to-cbz explains impossible year, rating, number and volume', options, async () => {
  await withTool('pdf-to-cbz', async (page) => {
    await upload(page, await colorPdf());
    await page.locator('#options-panel').waitFor({ state: 'visible' });
    for (const [id, value, message] of [
      ['year', '1800', 'Year must be between 1900 and 2100'],
      ['rating', '9', 'Rating must be between 0 and 5'],
      ['number', '-1', 'Must be a positive number'],
      ['volume', '0', 'Must be a positive integer'],
    ]) {
      await page.locator(`#cbz-${id}`).fill(value);
      assert.equal(await page.locator(`#cbz-${id}-error`).innerText(), message);
    }
  });
});

async function textToPdf(page, { text, font = 'helv', size = '12', color = '#000000', pageSize = 'A4' }) {
  await page.locator('#txt-mode-text-btn').click();
  await page.locator('#text-input').fill(text);
  await page.locator('#font-family').selectOption(font);
  await page.locator('#font-size').fill(size);
  await page.locator('#text-color').fill(color);
  await page.locator('#page-size').selectOption(pageSize);
  const { name, bytes } = await download(page);
  assert.equal(name, 'text_to_pdf.pdf');
  await alertMessage(page);
  await dismissAlert(page);
  return bytes;
}

test('/pdf/txt-to-pdf gives every page size the measurements in its label', options, async () => {
  await withTool('txt-to-pdf', async (page) => {
    await page.locator('#txt-mode-text-btn').click();
    const sizes = await page.locator('#page-size option').evaluateAll((list) => list.map((option) => [option.value, option.textContent]));
    assert.ok(sizes.length > 5);
    const wrong = [];
    for (const [value, label] of sizes) {
      const measure = label.match(/([\d.]+)\s*[×x]\s*([\d.]+)\s*(mm|in)/);
      assert.ok(measure, `no measurements in the label ${label}`);
      const unit = measure[3] === 'mm' ? 72 / 25.4 : 72;
      const document = await PDFDocument.load(await textToPdf(page, { text: 'SIZE27', pageSize: value, size: '6' }));
      const { width, height } = document.getPage(0).getSize();
      if (Math.abs(width - measure[1] * unit) > 3 || Math.abs(height - measure[2] * unit) > 3) wrong.push(`${label}: got ${width} x ${height} pt`);
    }
    assert.deepEqual(wrong, []);
  });
});

test('/pdf/txt-to-pdf honors the typed text, font, size and color', options, async () => {
  await withTool('txt-to-pdf', async (page) => {
    // MuPDF embeds its Nimbus clones of Helvetica, Times and Courier.
    for (const [font, expected] of [['helv', /Nimbus ?Sans/], ['tiro', /Nimbus ?Roman/], ['cour', /Nimbus ?Mono/], ['times', /Nimbus ?Roman/]]) {
      const bytes = await textToPdf(page, { text: 'First line 27\nSecond line 27', font });
      assert.equal(pdfText(bytes).trim(), 'First line 27\nSecond line 27', font);
      assert.match(execFileSync('pdffonts', ['-'], { input: bytes }).toString(), expected, font);
    }
    const [small] = wordBoxes(await textToPdf(page, { text: 'WIDTH', size: '12' }));
    const [large] = wordBoxes(await textToPdf(page, { text: 'WIDTH', size: '36' }));
    assert.ok(Math.abs((large.xMax - large.xMin) / (small.xMax - small.xMin) - 3) < 0.1, 'text should be three times as wide');
    const picture = render(await textToPdf(page, { text: 'RED RED RED', size: '36', color: '#ff0000' }));
    let red = 0;
    for (let y = 40; y < 160; y += 1) {
      for (let x = 40; x < 300; x += 1) {
        const [r, g, b] = picture.at(x, y);
        if (r > 200 && g < 80 && b < 80) red += 1;
      }
    }
    assert.ok(red > 100, `the text should be red, found ${red} red pixels`);
  });
});

test('/pdf/txt-to-pdf explains text that cannot fit on the page', options, async () => {
  await withTool('txt-to-pdf', async (page) => {
    await page.locator('#txt-mode-text-btn').click();
    await page.locator('#text-input').fill('BIG');
    await page.locator('#font-size').fill('200');
    await page.locator('#page-size').selectOption('A10');
    await page.locator('#process-btn').click();
    assert.match(await alertMessage(page), /does not fit on this page size/i);
  });
});

const textFile = (name, text) => ({ name, mimeType: 'text/plain', buffer: Buffer.from(text) });

test('/pdf/txt-to-pdf joins text files in order and explains bad input', options, async () => {
  await withTool('txt-to-pdf', async (page) => {
    await page.locator('#process-btn').click();
    assert.match(await alertMessage(page), /select at least one text file/i);
    await dismissAlert(page);
    await page.locator('#file-input').setInputFiles({ name: 'photo.png', mimeType: 'image/png', buffer: garbage });
    assert.match(await alertMessage(page), /only text files are allowed/i);
    await dismissAlert(page);
    await page.locator('#file-input').setInputFiles([textFile('one.txt', 'ALPHA27'), textFile('two.txt', 'Ação BRAVO27')]);
    assert.equal(pdfText((await download(page)).bytes).replace(/\s+/g, ' ').trim(), 'ALPHA27 Ação BRAVO27');
    await alertMessage(page);
    await dismissAlert(page);
    await page.locator('#txt-mode-text-btn').click();
    await page.locator('#process-btn').click();
    assert.match(await alertMessage(page), /enter some text/i);
  });
});

test('/pdf/txt-to-pdf file list can be sorted, dragged, trimmed and cleared', options, async () => {
  await withTool('txt-to-pdf', async (page) => {
    const names = () => page.locator('#file-display-area span.truncate').allTextContents();
    // Set the files from the page so that each one gets its own modification date.
    const add = (files) => page.locator('#file-input').evaluate((input, list) => {
      const transfer = new DataTransfer();
      for (const [name, text, lastModified] of list) transfer.items.add(new File([text], name, { type: 'text/plain', lastModified }));
      input.files = transfer.files;
      input.dispatchEvent(new Event('change', { bubbles: true }));
    }, files);
    await add([['c.txt', 'CC', 3000], ['a.txt', 'AAAAAAAAAA', 2000], ['b.txt', 'BBBBB', 1000]]);
    const sort = async (label) => {
      await page.getByRole('button', { name: 'Sort by' }).click();
      await page.getByRole('menuitemradio', { name: label, exact: true }).click();
    };
    for (const [field, order] of [['Name', 'abc'], ['Size', 'cba'], ['Modified date', 'bac'], ['None', 'cab']]) {
      await sort(field);
      await sort('Ascending');
      assert.deepEqual(await names(), [...order].map((letter) => `${letter}.txt`), `${field} ascending`);
      await sort('Descending');
      assert.deepEqual(await names(), [...order].reverse().map((letter) => `${letter}.txt`), `${field} descending`);
    }
    await sort('Ascending');
    const handles = page.locator('#file-display-area .drag-handle');
    await handles.nth(2).dragTo(page.locator('#file-display-area > div').nth(0));
    assert.deepEqual(await names(), ['b.txt', 'c.txt', 'a.txt']);
    await page.locator('#file-display-area > div').nth(1).locator('button').click();
    assert.deepEqual(await names(), ['b.txt', 'a.txt']);
    const chooser = page.waitForEvent('filechooser');
    await page.locator('#add-more-btn').click();
    await (await chooser).setFiles(textFile('d.txt', 'DDD'));
    assert.deepEqual(await names(), ['b.txt', 'a.txt', 'd.txt']);
    assert.equal(pdfText((await download(page)).bytes).replace(/\s+/g, ' ').trim(), 'BBBBB AAAAAAAAAA DDD');
    await alertMessage(page);
    await dismissAlert(page);
    await add([['c.txt', 'CC', 3000]]);
    await page.locator('#clear-files-btn').click();
    assert.deepEqual(await names(), []);
    await page.locator('#process-btn').click();
    assert.match(await alertMessage(page), /select at least one text file/i);
  });
});
