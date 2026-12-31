import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { chromium } from '@playwright/test';
import JSZip from 'jszip';
import { PDFDocument, PDFName, PDFString, StandardFonts, rgb } from 'pdf-lib';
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
  ['/pdf/pdf-layers', 'bad.pdf', 'application/pdf'],
  ['/pdf/form-filler', 'bad.pdf', 'application/pdf'],
  ['/pdf/crop-pdf', 'bad.pdf', 'application/pdf', '#file-input', '#crop-button'],
  ['/pdf/bookmark', 'bad.pdf', 'application/pdf'],
  ['/pdf/extract-tables', 'bad.pdf', 'application/pdf'],
  ['/pdf/table-of-contents', 'bad.pdf', 'application/pdf', '#file-input', '#generate-btn'],
  ['/pdf/prepare-pdf-for-ai', 'bad.pdf', 'application/pdf'],
  ['/pdf/pdf-to-jpg', 'bad.pdf', 'application/pdf'],
  ['/pdf/pdf-to-png', 'bad.pdf', 'application/pdf'],
  ['/pdf/pdf-to-webp', 'bad.pdf', 'application/pdf'],
  ['/pdf/pdf-to-tiff', 'bad.pdf', 'application/pdf'],
  ['/pdf/pdf-to-cbz', 'bad.pdf', 'application/pdf'],
  ['/pdf/pdf-to-pdfa', 'bad.pdf', 'application/pdf'],
  ['/pdf/jpg-to-pdf', 'bad.jpg', 'image/jpeg'],
  ['/pdf/cbz-to-pdf', 'bad.cbz', 'application/vnd.comicbook+zip'],
  ['/pdf/email-to-pdf', 'bad.eml', 'message/rfc822'],
  ['/pdf/word-to-pdf', 'bad.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
  ['/pdf/powerpoint-to-pdf', 'bad.pptx', 'application/vnd.openxmlformats-officedocument.presentationml.presentation'],
];

async function withTool(route, work, locale = 'en') {
  const browser = await chromium.launch({ headless: true });
  try {
    const context = await browser.newContext({ locale: 'en-US', serviceWorkers: 'block', acceptDownloads: true });
    await context.addInitScript((value) => window.localStorage.setItem('locale', value), locale);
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
    if (shown === 'button' && await target.isEnabled()) await target.click();
    await page.waitForFunction(errorShown, undefined, { timeout: 90_000 }).catch(() => {});
  }
  return { message: await readMessage(page), downloads: seen };
}

function errorShown() {
  const modal = document.querySelector('#alert-modal');
  if (modal && !modal.classList.contains('hidden')) return true;
  const customModalTitle = document.querySelector('#modal-container .modal-overlay h3')?.textContent ?? '';
  if (/error|invalid|failed/i.test(customModalTitle)) return true;
  const status = document.querySelector('#status-message')?.textContent ?? '';
  return /error|fail|invalid|could not|unable/i.test(status);
}

async function readMessage(page) {
  return page.evaluate(() => {
    const modal = document.querySelector('#alert-modal');
    if (modal && !modal.classList.contains('hidden')) {
      return `${document.querySelector('#alert-title')?.textContent?.trim()}: ${document.querySelector('#alert-message')?.textContent?.trim()}`;
    }
    const customModal = document.querySelector('#modal-container .modal-overlay');
    if (customModal) {
      const title = customModal.querySelector('h3')?.textContent?.trim() ?? '';
      const message = customModal.querySelector('p')?.textContent?.trim() ?? '';
      return `${title}: ${message}`;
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
    if (image.kind === pdfjs.ImageKind.GRAYSCALE_1BPP) return Array(3).fill(image.data[0] & 0x80 ? 255 : 0);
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
  ['/pdf/jpg-to-pdf', '#jpg-pdf-quality', 'red.jpg', 'image/jpeg', (page) => canvasImage(page, 'image/jpeg')],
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

// ImageMagick (preinstalled on the runner) decodes every raster format, including each TIFF compression.
function decodeRaster(bytes) {
  const ppm = execFileSync('convert', ['-[0]', '-depth', '8', 'ppm:-'], { input: bytes, maxBuffer: 64 * 1024 * 1024 });
  const header = /^P6\s+(\d+)\s+(\d+)\s+255\s/.exec(ppm.subarray(0, 64).toString('latin1'));
  assert.ok(header, 'ImageMagick should decode the output');
  const [width, height] = [Number(header[1]), Number(header[2])];
  const at = (x, y) => [...ppm.subarray(header[0].length + (y * width + x) * 3, header[0].length + (y * width + x) * 3 + 3)];
  return { left: at(Math.floor(width / 4), Math.floor(height / 2)), right: at(Math.floor((width * 3) / 4), Math.floor(height / 2)) };
}

function assertHalfRed(bytes, mode, label) {
  const { left, right } = decodeRaster(bytes);
  assertColor(right, [255, 255, 255], `${label} right half`);
  if (mode === 'rgb') assertColor(left, [255, 0, 0], `${label} left half`);
  else assert.ok(left[0] < 160 && left[0] === left[1] && left[1] === left[2], `${label} left half should be a dark gray, got ${left}`);
}

async function uploadHalfRed(page) {
  await page.locator('#file-input').setInputFiles({ name: 'half.pdf', mimeType: 'application/pdf', buffer: await halfRedPdf() });
}

for (const format of ['jpg', 'png', 'webp']) {
  test(`/pdf/pdf-to-${format} renders the page pixels`, { timeout: 300_000 }, async () => {
    await withTool(`/pdf/pdf-to-${format}`, async (page) => {
      await uploadHalfRed(page);
      assertHalfRed((await download(page)).bytes, 'rgb', format);
    });
  });
}

test('/pdf/pdf-to-tiff keeps the page pixels in every compression and color mode', { timeout: 900_000 }, async () => {
  for (const [compression, mode] of [['lzw', 'rgb'], ['deflate', 'greyscale'], ['ccittfax4', 'bw'], ['jpeg', 'rgb'], ['packbits', 'greyscale'], ['none', 'bw']]) {
    await withTool('/pdf/pdf-to-tiff', async (page) => {
      await uploadHalfRed(page);
      await page.locator('#tiff-compression').selectOption(compression);
      await page.locator('#tiff-color-mode').selectOption(mode);
      assertHalfRed((await download(page)).bytes, mode, `${compression}/${mode}`);
    });
  }
});

test('/pdf/pdf-to-cbz keeps the page pixels in every image format', { timeout: 600_000 }, async () => {
  for (const format of ['jpeg', 'png', 'webp']) {
    await withTool('/pdf/pdf-to-cbz', async (page) => {
      await uploadHalfRed(page);
      await page.locator('#cbz-format').selectOption(format);
      const archive = await JSZip.loadAsync((await download(page)).bytes);
      const image = archive.file(`1.${format === 'jpeg' ? 'jpg' : format}`);
      assert.ok(image, `CBZ should hold a ${format} page`);
      assertHalfRed(await image.async('nodebuffer'), 'rgb', `CBZ ${format}`);
    });
  }
});

test('/pdf/jpg-to-pdf and /pdf/image-to-pdf keep the picture pixels in every format', { timeout: 900_000 }, async () => {
  const red = [0xe4, 0x26, 0x15];
  const redGif = Buffer.from('47494638396101000100800000' + 'e42615000000' + '2c000000000100010000' + '0202440100' + '3b', 'hex');
  const cases = [
    ['/pdf/jpg-to-pdf', 'jpg', 'image/jpeg', (page) => canvasImage(page, 'image/jpeg'), red],
    ['/pdf/image-to-pdf', 'jpg', 'image/jpeg', (page) => canvasImage(page, 'image/jpeg'), red],
    ['/pdf/image-to-pdf', 'jpeg', 'image/jpeg', (page) => canvasImage(page, 'image/jpeg'), red],
    ['/pdf/image-to-pdf', 'webp', 'image/webp', (page) => canvasImage(page, 'image/webp'), red],
    ['/pdf/image-to-pdf', 'svg', 'image/svg+xml', () => svgSquare, red],
    ['/pdf/image-to-pdf', 'tiff', 'image/tiff', () => tiffPixel(), red],
    ['/pdf/image-to-pdf', 'tif', 'image/tiff', () => tiffPixel(), red],
    ['/pdf/image-to-pdf', 'gif', 'image/gif', () => redGif, red],
    ['/pdf/image-to-pdf', 'bmp', 'image/bmp', () => execFileSync('convert', ['-size', '16x16', 'xc:#e42615', 'bmp3:-']), red],
    ['/pdf/image-to-pdf', 'pnm', 'image/x-portable-anymap', () => Buffer.from('P3\n2 2\n255\n228 38 21 0 0 0\n0 0 0 0 0 0\n'), [228, 38, 21]],
    ['/pdf/image-to-pdf', 'ppm', 'image/x-portable-pixmap', () => Buffer.from('P3\n2 2\n255\n255 0 0 0 0 0\n0 0 0 0 0 0\n'), [255, 0, 0]],
    ['/pdf/image-to-pdf', 'pgm', 'image/x-portable-graymap', () => Buffer.from('P2\n2 2\n255\n100 0\n0 0\n'), [100, 100, 100]],
    ['/pdf/image-to-pdf', 'pbm', 'image/x-portable-bitmap', () => Buffer.from('P1\n2 2\n1 0\n0 0\n'), [0, 0, 0]],
    ['/pdf/image-to-pdf', 'pam', 'image/x-portable-arbitrarymap', () => Buffer.concat([Buffer.from('P7\nWIDTH 1\nHEIGHT 1\nDEPTH 3\nMAXVAL 255\nTUPLTYPE RGB\nENDHDR\n'), Buffer.from([255, 0, 0])]), [255, 0, 0]],
  ];
  const failures = [];
  for (const [route, extension, mimeType, make, color] of cases) {
    try {
      await withTool(route, async (page) => {
        await page.locator('#file-input').setInputFiles({ name: `red.${extension}`, mimeType, buffer: await make(page) });
        assertColor(await firstImagePixel((await download(page)).bytes), color, `${route} .${extension}`);
      });
    } catch (error) {
      failures.push(`${route} .${extension}: ${error.message}`);
    }
  }
  assert.deepEqual(failures, []);
});

async function pdfText(bytes) {
  return (await pdfPages(bytes, async (page) => (await page.getTextContent()).items.map((item) => item.str).join(''))).join('');
}

const accented = 'Ação 27C4';
for (const [label, buffer] of [
  ['Windows-1252', Buffer.from(`Marker\n${accented}\n`, 'latin1')],
  ['UTF-16', Buffer.from(`\ufeffMarker\n${accented}\n`, 'utf16le')],
]) {
  test(`/pdf/excel-to-pdf keeps accented text of a ${label} CSV`, { timeout: 600_000 }, async () => {
    await withTool('/pdf/excel-to-pdf', async (page) => {
      await page.locator('#file-input').setInputFiles({ name: 'accent.csv', mimeType: 'text/csv', buffer });
      const text = await pdfText((await download(page)).bytes);
      assert.ok(text.includes(accented), `expected ${accented} in ${JSON.stringify(text)}`);
    });
  });
}

test('/pdf/excel-to-pdf converts several files into one ZIP', { timeout: 600_000 }, async () => {
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([['XLSX_SENTINEL_27C4']]), 'Fixture');
  await withTool('/pdf/excel-to-pdf', async (page) => {
    // This conversion has hung now and then: keep what the converter logged to say where.
    const log = [];
    page.on('console', (message) => log.push(message.text()));
    page.on('pageerror', (error) => log.push(`pageerror: ${error.message}`));
    const files = [
      { name: 'first.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: XLSX.write(workbook, { bookType: 'xlsx', type: 'buffer' }) },
      { name: 'second.csv', mimeType: 'text/csv', buffer: Buffer.from('CSV_SENTINEL_27C4\n') },
    ];
    await page.locator('#file-input').setInputFiles(files);
    // Three rounds in one page, to make the intermittent hang show itself.
    for (let round = 1; round <= 3; round += 1) {
      if (round > 1) await page.locator('#alert-ok').click();
      if (round > 1) await page.locator('#file-input').setInputFiles(files);
      const { name, bytes } = await download(page).catch(async (error) => {
        const screen = await page.locator('body').innerText({ timeout: 10_000 }).catch(() => 'page not responding');
        throw new Error(`round ${round}: ${error.message}\nOn screen: ${screen.slice(-600)}\nConsole: ${log.slice(-30).join(' | ')}`);
      });
      assert.equal(name, 'excel-converted.zip');
      const archive = await JSZip.loadAsync(bytes);
      assert.deepEqual(Object.keys(archive.files).sort(), ['first.pdf', 'second.pdf']);
      assert.ok((await pdfText(await archive.file('first.pdf').async('nodebuffer'))).includes('XLSX_SENTINEL_27C4'));
      assert.ok((await pdfText(await archive.file('second.pdf').async('nodebuffer'))).includes('CSV_SENTINEL_27C4'));
      await page.locator('#alert-modal:not(.hidden)').waitFor({ state: 'visible', timeout: 30_000 });
    }
  });
});

test('/pdf/pdf-to-pdfa converts a PDF whose dates are not in the PDF format', { timeout: 600_000 }, async () => {
  const document = await PDFDocument.create();
  const font = await document.embedFont(StandardFonts.Helvetica);
  document.addPage([240, 120]).drawText(marker, { x: 12, y: 60, size: 10, font });
  const info = document.context.lookup(document.context.trailerInfo.Info);
  info.set(PDFName.of('CreationDate'), PDFString.of('2020-01-01'));
  info.set(PDFName.of('ModDate'), PDFString.of('yesterday'));
  const buffer = Buffer.from(await document.save());
  await withTool('/pdf/pdf-to-pdfa', async (page) => {
    await page.locator('#file-input').setInputFiles({ name: 'dates.pdf', mimeType: 'application/pdf', buffer });
    assert.ok((await pdfText((await download(page)).bytes)).includes(marker));
  });
});

test('/pdf/pdf-to-zip rejects a non-PDF in Portuguese', { timeout: 300_000 }, async () => {
  await withTool('/pdf/pdf-to-zip', async (page) => {
    await page.locator('#file-input').setInputFiles({ name: 'note.txt', mimeType: 'text/plain', buffer: Buffer.from('not a PDF') });
    await page.locator('#alert-modal:not(.hidden)').waitFor({ state: 'visible', timeout: 30_000 });
    assert.equal(await page.locator('#alert-message').innerText(), 'Somente arquivos PDF podem ser adicionados ao arquivo ZIP.');
  }, 'pt');
});

test('/pdf/extract-attachments explains a corrupted PDF in Portuguese', { timeout: 300_000 }, async () => {
  await withTool('/pdf/extract-attachments', async (page) => {
    await page.locator('#file-input').setInputFiles({ name: 'bad.pdf', mimeType: 'application/pdf', buffer: garbage });
    await page.locator('#process-btn').click();
    await page.getByText('Erro: Falha ao carregar o arquivo PDF.', { exact: true }).waitFor({ state: 'visible', timeout: 30_000 });
  }, 'pt');
});

for (const format of ['jpg', 'png', 'webp', 'tiff']) {
  test(`/pdf/pdf-to-${format} zips one picture per page`, { timeout: 300_000 }, async () => {
    const document = await PDFDocument.create();
    for (const color of [rgb(1, 0, 0), rgb(0, 0, 1)]) document.addPage([240, 120]).drawRectangle({ x: 0, y: 0, width: 240, height: 120, color });
    const buffer = Buffer.from(await document.save());
    await withTool(`/pdf/pdf-to-${format}`, async (page) => {
      await page.locator('#file-input').setInputFiles({ name: 'two.pdf', mimeType: 'application/pdf', buffer });
      const archive = await JSZip.loadAsync((await download(page)).bytes);
      const names = Object.keys(archive.files).sort();
      assert.equal(names.length, 2, `expected two pictures, got ${names}`);
      for (const [index, color] of [[255, 0, 0], [0, 0, 255]].entries()) {
        assertColor(decodeRaster(await archive.file(names[index]).async('nodebuffer')).left, color, names[index]);
      }
    });
  });
}

test('/pdf/pdf-to-pdfa flattens form fields first when asked', { timeout: 600_000 }, async () => {
  const document = await PDFDocument.create();
  const form = document.getForm();
  const field = form.createTextField('name');
  field.setText('FLAT_VALUE_27C4');
  field.addToPage(document.addPage([240, 120]), { x: 12, y: 50, width: 200, height: 24, borderWidth: 0 });
  const buffer = Buffer.from(await document.save());
  await withTool('/pdf/pdf-to-pdfa', async (page) => {
    await page.locator('#file-input').setInputFiles({ name: 'form.pdf', mimeType: 'application/pdf', buffer });
    await page.locator('#pre-flatten').check();
    const { bytes } = await download(page);
    // Flattening first rasterizes the page, so the value must show up as dark pixels of the page picture.
    const [dark] = await pdfPages(bytes, async (pdfPage) => {
      const operators = await pdfPage.getOperatorList();
      const at = operators.fnArray.indexOf(pdfjs.OPS.paintImageXObject);
      assert.notEqual(at, -1, 'the flattened page should be a picture');
      const id = operators.argsArray[at][0];
      const image = await new Promise((resolve) => (id.startsWith('g_') ? pdfPage.commonObjs : pdfPage.objs).get(id, resolve));
      const step = image.kind === pdfjs.ImageKind.RGBA_32BPP ? 4 : 3;
      let count = 0;
      for (let offset = 0; offset < image.data.length; offset += step) if (image.data[offset] < 100) count += 1;
      return count;
    });
    assert.ok(dark > 200, `the field value should be drawn, found ${dark} dark pixels`);
    assert.equal((await PDFDocument.load(bytes)).getForm().getFields().length, 0, 'no form field should remain');
  });
});

// The upload box is on screen before the translations arrive, and only then does the page listen to it.
test('/pdf/pdf-to-zip keeps a file picked while the page is still loading', { timeout: 300_000 }, async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    const context = await browser.newContext({ locale: 'en-US', serviceWorkers: 'block' });
    await context.route('**/locales/**', async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 3_000));
      await route.continue();
    });
    const page = await context.newPage();
    await page.goto(`${baseUrl}/pdf/pdf-to-zip`, { waitUntil: 'commit', timeout: 120_000 });
    await page.locator('#file-input').setInputFiles({ name: 'note.txt', mimeType: 'text/plain', buffer: Buffer.from('not a PDF') });
    await page.locator('#alert-modal:not(.hidden)').waitFor({ state: 'visible', timeout: 30_000 });
    assert.equal(await page.locator('#alert-message').innerText(), 'Only PDF files can be added to the ZIP archive.');
  } finally {
    await browser.close();
  }
});
