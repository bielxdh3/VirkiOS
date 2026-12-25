import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { chromium } from '@playwright/test';
import { PDFDocument, rgb } from 'pdf-lib';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import * as XLSX from 'xlsx';

const baseUrl = (process.env.LANE_B_BASE_URL || 'http://127.0.0.1:8473').replace(/\/$/, '');
const marker = 'DATA_SENTINEL_27C4';

// Bytes that are not a valid file of any of the advertised formats.
const garbage = Buffer.from(Array.from({ length: 512 }, (_, index) => (index * 37 + 11) % 256));

const invalidCases = [
  ['/pdf/bmp-to-pdf', 'bad.bmp', 'image/bmp'],
  ['/pdf/png-to-pdf', 'bad.png', 'image/png'],
  ['/pdf/webp-to-pdf', 'bad.webp', 'image/webp'],
  ['/pdf/svg-to-pdf', 'bad.svg', 'image/svg+xml'],
  ['/pdf/tiff-to-pdf', 'bad.tiff', 'image/tiff'],
  ['/pdf/image-to-pdf', 'bad.png', 'image/png'],
  ['/pdf/csv-to-pdf', 'bad.csv', 'text/csv'],
  ['/pdf/rtf-to-pdf', 'bad.rtf', 'application/rtf'],
  ['/pdf/xml-to-pdf', 'bad.xml', 'application/xml'],
  ['/pdf/epub-to-pdf', 'bad.epub', 'application/epub+zip'],
  ['/pdf/fb2-to-pdf', 'bad.fb2', 'application/xml'],
  ['/pdf/odt-to-pdf', 'bad.odt', 'application/vnd.oasis.opendocument.text'],
  ['/pdf/ods-to-pdf', 'bad.ods', 'application/vnd.oasis.opendocument.spreadsheet'],
  ['/pdf/odp-to-pdf', 'bad.odp', 'application/vnd.oasis.opendocument.presentation'],
  ['/pdf/excel-to-pdf', 'bad.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
  ['/pdf/json-to-pdf', 'bad.json', 'application/json', '#jsonFiles', '#convertBtn'],
  ['/pdf/pdf-to-json', 'bad.pdf', 'application/pdf', '#pdfFiles', '#convertBtn'],
  ['/pdf/pdf-to-csv', 'bad.pdf', 'application/pdf'],
  ['/pdf/pdf-to-excel', 'bad.pdf', 'application/pdf'],
  ['/pdf/pdf-to-word', 'bad.pdf', 'application/pdf'],
  ['/pdf/pdf-to-svg', 'bad.pdf', 'application/pdf'],
  ['/pdf/pdf-to-bmp', 'bad.pdf', 'application/pdf'],
  ['/pdf/pdf-to-markdown', 'bad.pdf', 'application/pdf'],
];

async function withTool(route, work) {
  const browser = await chromium.launch({ headless: true });
  try {
    const context = await browser.newContext({ locale: 'en-US', serviceWorkers: 'block', acceptDownloads: true });
    await context.addInitScript(() => window.localStorage.setItem('locale', 'en'));
    const page = await context.newPage();
    const response = await page.goto(`${baseUrl}${route}`, { waitUntil: 'domcontentloaded', timeout: 120_000 });
    assert.equal(response?.status(), 200, `${route} should load`);
    await page.locator('#tool-uploader h1').waitFor({ state: 'visible', timeout: 30_000 });
    return await work(page);
  } finally {
    await browser.close();
  }
}

// Resolves with the first thing the user sees: a download, a dialog, or an error status line.
async function outcomeOf(page, button) {
  const seen = [];
  page.on('download', (download) => seen.push(download.suggestedFilename()));
  // Some pages reject the file on selection and never show the button.
  const early = await readMessage(page);
  if (!early) {
    const target = page.locator(button);
    const shown = await Promise.race([
      target.waitFor({ state: 'visible', timeout: 60_000 }).then(() => 'button'),
      page.waitForFunction(errorShown, undefined, { timeout: 60_000 }).then(() => 'message'),
    ]);
    if (shown === 'button') await target.click();
    await page.waitForFunction(errorShown, undefined, { timeout: 90_000 }).catch(() => {});
  }
  return { message: await readMessage(page), downloads: seen };
}

function errorShown() {
  const modal = document.querySelector('#alert-modal');
  if (modal && !modal.classList.contains('hidden')) return true;
  const status = document.querySelector('#status-message')?.textContent ?? '';
  return /error|fail|invalid|could not|unable/i.test(status);
}

async function readMessage(page) {
  return page.evaluate(() => {
    const modal = document.querySelector('#alert-modal');
    if (modal && !modal.classList.contains('hidden')) {
      return `${document.querySelector('#alert-title')?.textContent?.trim()}: ${document.querySelector('#alert-message')?.textContent?.trim()}`;
    }
    const status = document.querySelector('#status-message')?.textContent?.trim() ?? '';
    return /error|fail|invalid|could not|unable/i.test(status) ? status : '';
  });
}

for (const [route, name, mimeType, input = '#file-input', button = '#process-btn'] of invalidCases) {
  test(`${route} shows a clear error for an invalid file`, { timeout: 300_000 }, async () => {
    await withTool(route, async (page) => {
      await page.locator(input).setInputFiles({ name, mimeType, buffer: garbage });
      const { message, downloads } = await outcomeOf(page, button);
      assert.deepEqual(downloads, [], `${route} must not download anything for an invalid file`);
      assert.match(message, /error|fail|invalid|could not|unable|no tables/i, `${route} should explain the problem`);
      assert.doesNotMatch(message, /success/i);
    });
  });
}

async function download(page, button = '#process-btn') {
  const [file] = await Promise.all([
    page.waitForEvent('download', { timeout: 180_000 }),
    page.locator(button).click(),
  ]);
  return { name: file.suggestedFilename(), bytes: await readFile(await file.path()) };
}

async function pdfPages(bytes, work) {
  const document = await pdfjs.getDocument({ data: new Uint8Array(bytes), isEvalSupported: false, isOffscreenCanvasSupported: false }).promise;
  try {
    const pages = [];
    for (let index = 1; index <= document.numPages; index += 1) pages.push(await work(await document.getPage(index)));
    return pages;
  } finally {
    await document.destroy();
  }
}

// RGB of the top-left pixel of the first image drawn on a one-page PDF.
async function firstImagePixel(bytes) {
  const pixels = await pdfPages(bytes, async (page) => {
    const operators = await page.getOperatorList();
    const at = operators.fnArray.indexOf(pdfjs.OPS.paintImageXObject);
    assert.notEqual(at, -1, 'the PDF should draw an image');
    const id = operators.argsArray[at][0];
    const image = await new Promise((resolve) => (id.startsWith('g_') ? page.commonObjs : page.objs).get(id, resolve));
    return [...image.data.slice(0, 3)];
  });
  assert.equal(pixels.length, 1, 'one input image makes one page');
  return pixels[0];
}

function assertColor(actual, expected, label) {
  assert.ok(expected.every((value, index) => Math.abs(actual[index] - value) <= 40), `${label}: expected about ${expected}, got ${actual}`);
}

async function canvasImage(page, type) {
  const url = await page.evaluate((mimeType) => {
    const canvas = document.createElement('canvas');
    canvas.width = 16;
    canvas.height = 16;
    const drawing = canvas.getContext('2d');
    drawing.fillStyle = '#e42615';
    drawing.fillRect(0, 0, 16, 16);
    return canvas.toDataURL(mimeType, 0.95);
  }, type);
  assert.ok(url.startsWith(`data:${type};`), `Chromium should encode ${type}`);
  return Buffer.from(url.split(',')[1], 'base64');
}

const svgSquare = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"><rect width="16" height="16" fill="#e42615"/></svg>');

function tiffPixel() {
  const result = Buffer.alloc(143);
  result.write('II', 0);
  result.writeUInt16LE(42, 2);
  result.writeUInt32LE(8, 4);
  result.writeUInt16LE(10, 8);
  const tags = [[256, 4, 1, 1], [257, 4, 1, 1], [258, 3, 3, 134], [259, 3, 1, 1], [262, 3, 1, 2], [273, 4, 1, 140], [277, 3, 1, 3], [278, 4, 1, 1], [279, 4, 1, 3], [284, 3, 1, 1]];
  tags.forEach(([id, type, count, value], index) => {
    const at = 10 + index * 12;
    result.writeUInt16LE(id, at);
    result.writeUInt16LE(type, at + 2);
    result.writeUInt32LE(count, at + 4);
    result.writeUInt32LE(value, at + 8);
  });
  for (const at of [134, 136, 138]) result.writeUInt16LE(8, at);
  result.set([0xe4, 0x26, 0x15], 140);
  return result;
}

const qualityCases = [
  ['/pdf/png-to-pdf', '#jpg-pdf-quality', 'red.png', 'image/png', (page) => canvasImage(page, 'image/png')],
  ['/pdf/webp-to-pdf', '#jpg-pdf-quality', 'red.webp', 'image/webp', (page) => canvasImage(page, 'image/webp')],
  ['/pdf/svg-to-pdf', '#jpg-pdf-quality', 'red.svg', 'image/svg+xml', () => svgSquare],
  ['/pdf/tiff-to-pdf', '#tiff-pdf-quality', 'red.tiff', 'image/tiff', () => tiffPixel()],
  ['/pdf/image-to-pdf', '#jpg-pdf-quality', 'red.png', 'image/png', (page) => canvasImage(page, 'image/png')],
];

for (const [route, select, name, mimeType, make] of qualityCases) {
  test(`${route} keeps the picture's color at every quality`, { timeout: 600_000 }, async () => {
    for (const quality of ['high', 'medium', 'low']) {
      await withTool(route, async (page) => {
        await page.locator('#file-input').setInputFiles({ name, mimeType, buffer: await make(page) });
        await page.locator(select).selectOption(quality);
        const result = await download(page);
        assertColor(await firstImagePixel(result.bytes), [0xe4, 0x26, 0x15], `${route} ${quality}`);
      });
    }
  });
}

test('/pdf/bmp-to-pdf keeps the bitmap pixels', { timeout: 300_000 }, async () => {
  const bitmap = Buffer.alloc(54 + 48 * 16);
  bitmap.write('BM', 0);
  bitmap.writeUInt32LE(bitmap.length, 2);
  bitmap.writeUInt32LE(54, 10);
  bitmap.writeUInt32LE(40, 14);
  bitmap.writeInt32LE(16, 18);
  bitmap.writeInt32LE(16, 22);
  bitmap.writeUInt16LE(1, 26);
  bitmap.writeUInt16LE(24, 28);
  for (let at = 54; at < bitmap.length; at += 3) bitmap.set([0x15, 0x26, 0xe4], at);
  await withTool('/pdf/bmp-to-pdf', async (page) => {
    await page.locator('#file-input').setInputFiles({ name: 'red.bmp', mimeType: 'image/bmp', buffer: bitmap });
    const result = await download(page);
    assertColor(await firstImagePixel(result.bytes), [0xe4, 0x26, 0x15], 'BMP');
  });
});

// Left half red, right half white, on a 240 x 120 point page.
async function halfRedPdf() {
  const document = await PDFDocument.create();
  document.addPage([240, 120]).drawRectangle({ x: 0, y: 0, width: 120, height: 120, color: rgb(1, 0, 0) });
  return Buffer.from(await document.save());
}

test('/pdf/pdf-to-bmp renders the page pixels', { timeout: 300_000 }, async () => {
  await withTool('/pdf/pdf-to-bmp', async (page) => {
    await page.locator('#file-input').setInputFiles({ name: 'half.pdf', mimeType: 'application/pdf', buffer: await halfRedPdf() });
    const { bytes } = await download(page);
    const width = bytes.readInt32LE(18);
    const height = bytes.readInt32LE(22);
    const depth = bytes.readUInt16LE(28) / 8;
    const stride = Math.ceil((width * depth) / 4) * 4;
    const pixel = (x, y) => {
      const at = bytes.readUInt32LE(10) + (height > 0 ? height - 1 - y : y) * stride + x * depth;
      return [bytes[at + 2], bytes[at + 1], bytes[at]];
    };
    assertColor(pixel(Math.floor(width / 4), Math.floor(Math.abs(height) / 2)), [255, 0, 0], 'left half');
    assertColor(pixel(Math.floor((width * 3) / 4), Math.floor(Math.abs(height) / 2)), [255, 255, 255], 'right half');
  });
});

test('/pdf/pdf-to-svg draws the page content', { timeout: 300_000 }, async () => {
  await withTool('/pdf/pdf-to-svg', async (page) => {
    await page.locator('#file-input').setInputFiles({ name: 'half.pdf', mimeType: 'application/pdf', buffer: await halfRedPdf() });
    const { bytes } = await download(page);
    const colors = await page.evaluate(async (url) => {
      const image = new Image();
      image.src = url;
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = 240;
      canvas.height = 120;
      const drawing = canvas.getContext('2d');
      drawing.fillStyle = '#ffffff';
      drawing.fillRect(0, 0, 240, 120);
      drawing.drawImage(image, 0, 0, 240, 120);
      return [[60, 60], [180, 60]].map(([x, y]) => [...drawing.getImageData(x, y, 1, 1).data.slice(0, 3)]);
    }, `data:image/svg+xml;base64,${bytes.toString('base64')}`);
    assertColor(colors[0], [255, 0, 0], 'left half');
    assertColor(colors[1], [255, 255, 255], 'right half');
  });
});

for (const [extension, mimeType, bookType] of [['xls', 'application/vnd.ms-excel', 'biff8'], ['csv', 'text/csv', 'csv']]) {
  test(`/pdf/excel-to-pdf converts .${extension} cells`, { timeout: 600_000 }, async () => {
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([['Marker'], [marker]]), 'Fixture');
    const buffer = XLSX.write(workbook, { bookType, type: 'buffer' });
    await withTool('/pdf/excel-to-pdf', async (page) => {
      await page.locator('#file-input').setInputFiles({ name: `fixture.${extension}`, mimeType, buffer });
      const { bytes } = await download(page);
      const text = await pdfPages(bytes, async (pdfPage) => (await pdfPage.getTextContent()).items.map((item) => item.str).join(''));
      assert.ok(text.join('').includes(marker), `expected ${marker} in ${JSON.stringify(text)}`);
    });
  });
}
