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
