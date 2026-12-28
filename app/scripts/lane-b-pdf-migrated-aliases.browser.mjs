import assert from 'node:assert/strict';
import { PDFDocument } from 'pdf-lib';
import { definePDFJSModule, extractText, getDocumentProxy } from 'unpdf';
import test from 'node:test';
import { chromium } from '@playwright/test';

const baseUrl = (process.env.LANE_B_BASE_URL || 'http://127.0.0.1:8473').replace(/\/$/, '');
let pdfJsInitialization;

async function pdfFixture(marker) {
  const document = await PDFDocument.create();
  const page = document.addPage([400, 300]);
  page.drawText(marker, { x: 32, y: 250, size: 20 });
  return Buffer.from(await document.save());
}

async function parsedPdf(bytes) {
  pdfJsInitialization ??= definePDFJSModule(() => import('pdfjs-dist'));
  await pdfJsInitialization;
  const document = await getDocumentProxy(new Uint8Array(bytes));
  const extracted = await extractText(document, { mergePages: false });
  return {
    pages: extracted.totalPages,
    text: Array.isArray(extracted.text) ? extracted.text.join('\n') : extracted.text,
  };
}

async function openAlias(page, alias, expectedNativePath) {
  await page.addInitScript(() => localStorage.setItem('locale', 'en'));
  const response = await page.goto(`${baseUrl}${alias}`, { waitUntil: 'domcontentloaded', timeout: 60_000 });
  assert.equal(response?.status(), 200, `${alias} should open its native tool in the built app`);
  await page.waitForURL((url) => new URL(url).pathname === expectedNativePath, { timeout: 20_000 });
}

async function downloadFromFileUpload(page, files, buttonText) {
  const downloadPromise = page.waitForEvent('download', { timeout: 90_000 });
  await page.locator('input[type="file"]').first().setInputFiles(files);
  if (buttonText) await page.getByRole('button', { name: buttonText, exact: true }).click();
  return await downloadPromise;
}

async function readDownload(download) {
  const path = await download.path();
  assert.ok(path, 'the native PDF tool should return the output through a browser download');
  const { readFile } = await import('node:fs/promises');
  return await readFile(path);
}

async function selectVisibleOption(select, optionLabel) {
  await select.locator('.c-select-input').click();
  const option = select.locator('.c-select-dropdown-option').filter({ hasText: optionLabel });
  await option.click();
  assert.equal(await select.locator('.c-select-input').innerText(), optionLabel);
}

test('BentoPDF merge alias combines known PDF pages in UI order', { timeout: 120_000 }, async () => {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ acceptDownloads: true, serviceWorkers: 'block' });
  try {
    const page = await context.newPage();
    await openAlias(page, '/pdf/merge-pdf', '/pdf-concat');
    const first = await pdfFixture('LANE B MERGE PAGE ONE');
    const second = await pdfFixture('LANE B MERGE PAGE TWO');
    const downloadPromise = page.waitForEvent('download', { timeout: 90_000 });
    await page.locator('input[type="file"]').first().setInputFiles([
      { name: 'lane-b-first.pdf', mimeType: 'application/pdf', buffer: first },
      { name: 'lane-b-second.pdf', mimeType: 'application/pdf', buffer: second },
    ]);
    const pageRanges = page.getByPlaceholder('Qpdf Range');
    assert.equal(await pageRanges.count(), 2, 'each input should expose its page-range option');
    await pageRanges.nth(0).fill('1');
    await pageRanges.nth(1).fill('1');
    await page.getByRole('button', { name: 'Concat PDFs', exact: true }).click();
    const download = await downloadPromise;
    const output = await parsedPdf(await readDownload(download));
    assert.equal(output.pages, 2);
    assert.match(output.text, /LANE B MERGE PAGE ONE/);
    assert.match(output.text, /LANE B MERGE PAGE TWO/);
    assert.ok(output.text.indexOf('LANE B MERGE PAGE ONE') < output.text.indexOf('LANE B MERGE PAGE TWO'));
  } finally {
    try { await context.close(); } finally { await browser.close(); }
  }
});

test('BentoPDF compressor alias emits valid PDFs for every quality and compatibility choice', { timeout: 600_000 }, async () => {
  const qualities = [
    'Screen (smallest)',
    'eBook (balanced)',
    'Printer (high quality)',
    'Prepress (best quality)',
  ];
  const versions = ['PDF 1.4', 'PDF 1.5', 'PDF 1.6', 'PDF 1.7'];
  const input = await pdfFixture('LANE B COMPRESS PAGE ONE');
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ acceptDownloads: true, serviceWorkers: 'block' });
  try {
    const page = await context.newPage();
    await openAlias(page, '/pdf/compress-pdf', '/pdf-compressor');
    const selects = page.locator('.c-select');
    await selects.nth(1).waitFor({ state: 'visible', timeout: 20_000 });
    assert.equal(await selects.count(), 2, 'the compressor exposes quality and compatibility selectors');
    for (const quality of qualities) {
      for (const version of versions) {
        await selectVisibleOption(selects.nth(0), quality);
        await selectVisibleOption(selects.nth(1), version);
        const download = await downloadFromFileUpload(page, {
          name: 'lane-b-compress.pdf',
          mimeType: 'application/pdf',
          buffer: input,
        });
        const bytes = await readDownload(download);
        const pdf = await parsedPdf(bytes);
        assert.equal(pdf.pages, 1, `${quality} / ${version} output should have one page`);
        assert.match(pdf.text, /LANE B COMPRESS PAGE ONE/);
        const header = bytes.toString('latin1', 0, 32);
        assert.ok(header.startsWith(`%PDF-${version.slice(-3)}`), `${quality} output should use ${version}; header was ${header}`);
        await page.goto(`${baseUrl}/pdf/compress-pdf`);
        await page.waitForURL((url) => new URL(url).pathname === '/pdf-compressor', { timeout: 20_000 });
      }
    }
  } finally {
    try { await context.close(); } finally { await browser.close(); }
  }
});

test('BentoPDF linearize alias downloads a linearized PDF with the exact source text', { timeout: 120_000 }, async () => {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ acceptDownloads: true, serviceWorkers: 'block' });
  try {
    const page = await context.newPage();
    await openAlias(page, '/pdf/linearize-pdf', '/pdf-linearize');
    const input = await pdfFixture('LANE B LINEARIZE PAGE ONE');
    const download = await downloadFromFileUpload(page, {
      name: 'lane-b-linearize.pdf',
      mimeType: 'application/pdf',
      buffer: input,
    });
    const bytes = await readDownload(download);
    const output = await parsedPdf(bytes);
    assert.equal(output.pages, 1);
    assert.match(output.text, /LANE B LINEARIZE PAGE ONE/);
    assert.match(bytes.toString('latin1', 0, 2048), /\/Linearized\s+1(?:\.0)?/);
  } finally {
    try { await context.close(); } finally { await browser.close(); }
  }
});

test('BentoPDF signature-checker alias shows the exact unsigned-file result', { timeout: 60_000 }, async () => {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ serviceWorkers: 'block' });
  try {
    const page = await context.newPage();
    await openAlias(page, '/pdf/validate-signature-pdf', '/pdf-signature-checker');
    const input = await pdfFixture('LANE B UNSIGNED PDF');
    await page.locator('input[type="file"]').first().setInputFiles({
      name: 'lane-b-unsigned.pdf',
      mimeType: 'application/pdf',
      buffer: input,
    });
    await page.getByText('No signatures found in the provided file.', { exact: true }).waitFor({ state: 'visible' });
  } finally {
    try { await context.close(); } finally { await browser.close(); }
  }
});

test('BentoPDF compressor alias explains malformed PDF input in the UI', { timeout: 120_000 }, async () => {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ serviceWorkers: 'block' });
  try {
    const page = await context.newPage();
    await openAlias(page, '/pdf/compress-pdf', '/pdf-compressor');
    await page.locator('input[type="file"]').first().setInputFiles({
      name: 'lane-b-malformed.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('This is not a PDF document.'),
    });
    const error = page.locator('.c-alert');
    await error.waitFor({ state: 'visible', timeout: 90_000 });
    assert.match(await error.innerText(), /An error occured processing[\s\S]*compressed_lane-b-malformed\.pdf/i);
  } finally {
    try { await context.close(); } finally { await browser.close(); }
  }
});

// Two text lines, encrypted with the user password "virki-epub" (standard handler, 40-bit).
const lockedPdf = Buffer.from('JVBERi0xLjQKMSAwIG9iago8PC9UeXBlL0NhdGFsb2cvUGFnZXMgMiAwIFI+PgplbmRvYmoKMiAwIG9iago8PC9UeXBlL1BhZ2VzL0tpZHNbMyAwIFJdL0NvdW50IDE+PgplbmRvYmoKMyAwIG9iago8PC9UeXBlL1BhZ2UvUGFyZW50IDIgMCBSL01lZGlhQm94WzAgMCAzMDAgMzAwXS9SZXNvdXJjZXM8PC9Gb250PDwvRjEgNSAwIFI+Pj4+L0NvbnRlbnRzIDQgMCBSPj4KZW5kb2JqCjQgMCBvYmoKPDwvTGVuZ3RoIDcyPj4Kc3RyZWFtCvN+yaX65PGxyTD3igzNK+aJSKDqG42ISL1FJ7nNQ0KyY7h9NNHwcS5HJTOiTgQHFCF0X+3PRQsXLnoTuGp/BFD6a79a+5HWXwplbmRzdHJlYW0KZW5kb2JqCjUgMCBvYmoKPDwvVHlwZS9Gb250L1N1YnR5cGUvVHlwZTEvQmFzZUZvbnQvSGVsdmV0aWNhPj4KZW5kb2JqCjYgMCBvYmoKPDwvRmlsdGVyL1N0YW5kYXJkL1YgMS9SIDIvTzw1NjI0MDE1YjUyZDE3YjU3ZGY5ZDJmZWEzOGE5ZTVlMmI4NjQ2ZWRkNTI5ZDgwYzMzMTdjZjVjMWQ0MjA3ZTg0Pi9VPGQyMzhhMTE4OGQxMTAxYzFkMTFjYTI1MzFiMWU2ODBlOGIyMTg1ZDBmMmViNmQxMWVhOTlhYjYzYzI3ZTJkZjM+L1AgLTQ+PgplbmRvYmoKeHJlZgowIDcKMDAwMDAwMDAwMCA2NTUzNSBmIAowMDAwMDAwMDA5IDAwMDAwIG4gCjAwMDAwMDAwNTQgMDAwMDAgbiAKMDAwMDAwMDEwNSAwMDAwMCBuIAowMDAwMDAwMjE3IDAwMDAwIG4gCjAwMDAwMDAzMzcgMDAwMDAgbiAKMDAwMDAwMDQwMCAwMDAwMCBuIAp0cmFpbGVyCjw8L1NpemUgNy9Sb290IDEgMCBSL0VuY3J5cHQgNiAwIFIvSURbPGExYmVlM2FlYTkyMmRjMGU0ZGQ2MWMwZTU2ZjZjMzc3PjxhMWJlZTNhZWE5MjJkYzBlNGRkNjFjMGU1NmY2YzM3Nz5dPj4Kc3RhcnR4cmVmCjU4NQolJUVPRgo=', 'base64');

async function epubFixture() {
  const document = await PDFDocument.create();
  const first = document.addPage([400, 300]);
  first.drawText('Chapter One', { x: 32, y: 200, size: 24 });
  first.drawText('Tom & Jerry <ran>', { x: 32, y: 150, size: 12 });
  const second = document.addPage([400, 300]);
  second.drawText('Second Heading', { x: 32, y: 200, size: 24 });
  second.drawText('more words here', { x: 32, y: 150, size: 12 });
  return Buffer.from(await document.save());
}

async function withEpubTool(action) {
  const browser = await chromium.launch({ headless: true });
  try {
    const context = await browser.newContext({ locale: 'en-US', serviceWorkers: 'block', acceptDownloads: true });
    const page = await context.newPage();
    await openAlias(page, '/omni/pdf/pdf-to-epub', '/pdf-to-epub');
    await page.locator('[data-test="file-input"]').waitFor({ state: 'attached', timeout: 60_000 });
    await action(page);
  } finally {
    await browser.close();
  }
}

async function chooseAndRun(page, name, buffer) {
  await page.locator('[data-test="file-input"]').setInputFiles({ name, mimeType: 'application/pdf', buffer });
  await page.locator('[data-test="run"]').click();
}

async function downloadedBook(page) {
  const pending = page.waitForEvent('download', { timeout: 90_000 });
  await page.locator('[data-test="download-one"]').click();
  const download = await pending;
  const module = await import('jszip');
  const bytes = await readDownload(download);
  const zip = await (module.default ?? module).loadAsync(bytes);
  const read = (path) => zip.file(path).async('string');
  return { name: download.suggestedFilename(), bytes, zip, read };
}

test('OmniTools PDF-to-EPUB address writes one chapter per page with the escaped text', { timeout: 180_000 }, async () => {
  await withEpubTool(async (page) => {
    await chooseAndRun(page, 'My & Book.pdf', await epubFixture());
    const { name, bytes, zip, read } = await downloadedBook(page);
    assert.equal(name, 'My & Book.epub');
    // An EPUB starts with its uncompressed "mimetype" entry.
    assert.equal(bytes.subarray(30, 58).toString(), 'mimetypeapplication/epub+zip');
    assert.match(await read('META-INF/container.xml'), /full-path="OEBPS\/content\.opf"/);
    const opf = await read('OEBPS/content.opf');
    assert.match(opf, /<dc:title>My &amp; Book<\/dc:title>/);
    assert.match(opf, /<dc:language>en<\/dc:language>/);
    assert.deepEqual([...opf.matchAll(/<itemref idref="([^"]+)"/g)].map((match) => match[1]), ['chapter1', 'chapter2']);
    assert.match(await read('OEBPS/toc.ncx'), /<text>Chapter One<\/text>[\s\S]*<text>Second Heading<\/text>/);
    const one = await read('OEBPS/chapter1.xhtml');
    assert.match(one, /<h1>Chapter One<\/h1>\s*<p>Tom &amp; Jerry &lt;ran&gt;<\/p>/);
    assert.match(await read('OEBPS/chapter2.xhtml'), /<h1>Second Heading<\/h1>\s*<p>more words here<\/p>/);
    assert.equal(zip.file('OEBPS/chapter3.xhtml'), null);
  });
});

test('OmniTools PDF-to-EPUB address explains a PDF without text and a damaged file', { timeout: 180_000 }, async () => {
  const blank = await PDFDocument.create();
  blank.addPage([400, 300]);
  const cases = [
    ['blank.pdf', Buffer.from(await blank.save()), /has no text to put in the book/],
    ['broken.pdf', Buffer.from('this is not a pdf'), /could not read this PDF/],
  ];
  for (const [name, buffer, message] of cases) {
    await withEpubTool(async (page) => {
      await chooseAndRun(page, name, buffer);
      // The message is on screen and repeated for screen readers: read the announced one.
      await page.locator('[data-test="run-alert"]').filter({ hasText: message }).waitFor({ state: 'attached', timeout: 60_000 });
      assert.equal(await page.locator('[data-test="download-one"]:enabled').count(), 0);
    });
  }
});

test('OmniTools PDF-to-EPUB address asks for the password, rejects a wrong one and converts with the right one', { timeout: 180_000 }, async () => {
  await withEpubTool(async (page) => {
    await chooseAndRun(page, 'locked.pdf', lockedPdf);
    const password = page.locator('input[type="password"]');
    await password.fill('wrong');
    await page.locator('[data-test="unlock"]').click();
    await page.locator('[data-status="locked"] [role="alert"]').waitFor({ timeout: 60_000 });
    await password.fill('virki-epub');
    await page.locator('[data-test="unlock"]').click();
    const { read } = await downloadedBook(page);
    assert.match(await read('OEBPS/chapter1.xhtml'), /Secret Heading[\s\S]*locked words/);
  });
});
