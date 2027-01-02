import { readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { type Page, type TestInfo, expect, test } from '@playwright/test';
import { JSDOM } from 'jsdom';
import JSZip from 'jszip';
import { extractText, getDocumentProxy } from 'unpdf';
import * as XLSX from 'xlsx';
import { parse } from 'yaml';

// Each test starts the LibreOffice WASM engine (hundreds of megabytes and pthread workers). Running several of
// these tests at once on the CI runner starves the engine and leaves conversions stuck in "running", so they take
// turns in one worker.
test.describe.configure({ mode: 'serial' });

const en = parse(readFileSync('locales/en.yml', 'utf8')) as Record<string, any>;
const fixtureDir = fileURLToPath(new URL('../../../smoke/lane-c/fixtures/office/', import.meta.url));
const fixture = (name: string) => readFileSync(join(fixtureDir, name));
const ACT = 240_000;
const OLE = 'd0cf11e0a1b11ae1';

type OfficeTool = 'convert-document' | 'convert-presentation' | 'convert-spreadsheet' | 'libreoffice-converter';
type TestFile = { name: string; mimeType: string; buffer: Buffer };

const officeFile = (name: string, buffer: Buffer): TestFile => ({ name, mimeType: 'application/octet-stream', buffer });
const corrupt = () => Buffer.from('this is not a zip archive or an office file');
const rtfProbe = Buffer.from(String.raw`{\rtf1\ansi\deff0{\fonttbl{\f0 Helvetica;}}\f0\fs24 Virki office RTF probe 42.\par Second line.}`);
const txtProbe = Buffer.from('Virki office text probe 42.\nSecond line.\n');
const htmlProbe = Buffer.from('<!doctype html><html><head><meta charset="utf-8"><title>Probe</title></head><body><h1>Virki office HTML probe 42.</h1><p>Second paragraph.</p></body></html>');
const htmProbe = Buffer.from('<!doctype html><html><head><meta charset="utf-8"><title>Probe</title></head><body><h1>Virki office HTM probe 43.</h1></body></html>');
const csvProbe = Buffer.from('Name,Value\nAlpha,42\nBeta,7\n');

type CfbEntry = { content?: Uint8Array | number[] };
type CfbContainer = object;
interface CfbApi {
  parse?: (data: Uint8Array, options?: { type: 'buffer' }) => CfbContainer;
  read?: (data: Uint8Array, options?: { type: 'buffer' }) => CfbContainer;
  find(container: CfbContainer, path: string): CfbEntry | null;
  write?: (container: CfbContainer, options?: { type: 'buffer' }) => Uint8Array | number[] | string;
}

const xlsxModule = XLSX as unknown as { CFB?: CfbApi; default?: { CFB?: CfbApi } };
const cfb = xlsxModule.CFB ?? xlsxModule.default?.CFB;

function parseCfb(data: Uint8Array): CfbContainer {
  const read = cfb?.parse ?? cfb?.read;
  if (!cfb || !read) {
    throw new Error('The CFB container reader is unavailable in the browser test runtime.');
  }
  return read.call(cfb, data, { type: 'buffer' });
}

function cfbStream(data: Uint8Array, path: string): Buffer {
  const entry = cfb?.find(parseCfb(data), path);
  if (!entry?.content) {
    throw new Error(`The Office fixture is missing its ${path} stream.`);
  }
  return Buffer.from(entry.content);
}

function rewriteCfbStream(data: Uint8Array, path: string, update: (content: Buffer) => Buffer): Buffer {
  const container = parseCfb(data);
  const entry = cfb?.find(container, path);
  if (!entry?.content || !cfb?.write) {
    throw new Error(`The Office fixture cannot rewrite its ${path} stream.`);
  }
  entry.content = update(Buffer.from(entry.content));
  return Buffer.from(cfb.write(container, { type: 'buffer' }));
}

function oversizedEncryptedPackage(sourceName: string): Buffer {
  return rewriteCfbStream(fixture(sourceName), '/EncryptedPackage', (content) => {
    if (content.length < 8) {
      throw new Error('The Office fixture has no encrypted package size header.');
    }
    content.writeBigUInt64LE(BigInt(16 * 1024 * 1024), 0);
    return content;
  });
}

function standardEncryptionInfo(headerSize: number): Buffer {
  const info = Buffer.alloc(32);
  info.writeUInt16LE(4, 0);
  info.writeUInt16LE(2, 2);
  info.writeUInt32LE(0x24, 4);
  info.writeUInt32LE(headerSize, 8);
  info.writeUInt32LE(0x24, 12);
  info.writeUInt32LE(0x660e, 20);
  info.writeUInt32LE(0x8004, 24);
  info.writeUInt32LE(128, 28);
  return info;
}

function malformedStandardInfo(sourceName: string, headerSize: number): Buffer {
  return rewriteCfbStream(fixture(sourceName), '/EncryptionInfo', () => standardEncryptionInfo(headerSize));
}

function isAgileFixture(name: string): boolean {
  const info = cfbStream(fixture(name), '/EncryptionInfo');
  return info.readUInt16LE(0) === 4 && info.readUInt16LE(2) === 4;
}

type ImportKeySpan = { start: number; end: number };

async function startImportKeyProbe(page: Page) {
  await page.evaluate(() => {
    const target = window as Window & { __officeImportKeySpans?: ImportKeySpan[] };
    const subtle = window.crypto.subtle;
    const original = subtle.importKey.bind(subtle);
    const spans: ImportKeySpan[] = [];
    const tracked = async (...args: any[]) => {
      const span = { start: performance.now(), end: Number.NaN };
      spans.push(span);
      const key = await (original as (...values: any[]) => Promise<CryptoKey>)(...args);
      span.end = performance.now();
      return key;
    };
    Object.defineProperty(subtle, 'importKey', { configurable: true, value: tracked });
    target.__officeImportKeySpans = spans;
  });
}

async function agileKeyDerivationGaps(page: Page): Promise<number[]> {
  return page.evaluate(() => {
    const target = window as Window & { __officeImportKeySpans?: ImportKeySpan[] };
    const spans = target.__officeImportKeySpans ?? [];
    return [
      (spans[2]?.start ?? Number.NaN) - (spans[1]?.end ?? Number.NaN),
      (spans[4]?.start ?? Number.NaN) - (spans[3]?.end ?? Number.NaN),
    ];
  });
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function squash(value: string) {
  return value.replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
}

function rowByName(page: Page, name: string) {
  return page.locator('.vk-file').filter({
    has: page.locator('.vk-file-label', { hasText: new RegExp(`^${escapeRegExp(name)}$`) }),
  });
}

function decodeEntities(value: string) {
  const named: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
  return value.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, code: string) => {
    if (!code.startsWith('#')) {
      return named[code] ?? match;
    }
    const number = code[1]?.toLowerCase() === 'x' ? Number.parseInt(code.slice(2), 16) : Number.parseInt(code.slice(1), 10);
    return Number.isFinite(number) ? String.fromCodePoint(number) : match;
  });
}

function xmlText(xml: string) {
  return squash(decodeEntities(xml.replace(/<[^>]+>/g, ' ')));
}

function expectMarkers(text: string, markers: string[]) {
  expect(text.length).toBeGreaterThan(0);
  for (const marker of markers) {
    expect(text).toContain(marker);
  }
}

function expectOle(bytes: Buffer) {
  expect(bytes.subarray(0, 8).toString('hex')).toBe(OLE);
}

async function zipPart(bytes: Buffer, part: string) {
  const zip = await JSZip.loadAsync(bytes);
  const entry = zip.file(part);
  if (!entry) {
    throw new Error(`missing ${part} inside the generated zip`);
  }
  return entry.async('string');
}

async function assertPdf(bytes: Buffer, markers: string[]) {
  const proxy = await getDocumentProxy(new Uint8Array(bytes));
  const extracted = await extractText(proxy, { mergePages: true });
  expect(extracted.totalPages).toBeGreaterThan(0);
  expectMarkers(squash(extracted.text), markers);
}

async function assertDocx(bytes: Buffer, markers: string[]) {
  const xml = await zipPart(bytes, 'word/document.xml');
  const text = squash([...xml.matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g)].map((match) => decodeEntities(match[1])).join(' '));
  expectMarkers(text, markers);
}

async function assertPptx(bytes: Buffer, markers: string[]) {
  const xml = await zipPart(bytes, 'ppt/slides/slide1.xml');
  const text = squash([...xml.matchAll(/<a:t(?:\s[^>]*)?>([\s\S]*?)<\/a:t>/g)].map((match) => decodeEntities(match[1])).join(' '));
  expectMarkers(text, markers);
}

function assertCells(bytes: Buffer, markers: string[]) {
  const workbook = XLSX.read(bytes, { type: 'buffer' });
  expect(workbook.SheetNames.length).toBeGreaterThan(0);
  const rows = XLSX.utils.sheet_to_json(workbook.Sheets[workbook.SheetNames[0]], { header: 1, raw: false }) as unknown[][];
  const cells = rows.flat().map((value) => (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean' ? String(value) : ''));
  expectMarkers(squash(cells.join(' ')), markers);
}

function assertRtf(bytes: Buffer, markers: string[]) {
  const raw = bytes.toString('latin1');
  expect(raw.startsWith('{\\rtf')).toBe(true);
  const text = squash(raw.replace(/\\par[d]?/g, ' ').replace(/\\[a-z]+-?\d* ?/g, '').replace(/[{}]/g, ''));
  expectMarkers(text, markers);
}

function assertHtml(bytes: Buffer, markers: string[]) {
  const raw = bytes.toString('utf8');
  expect(raw).toMatch(/<html/i);
  const document = new JSDOM(raw).window.document;
  document.querySelectorAll('style, script').forEach((element) => element.remove());
  expectMarkers(squash(document.documentElement.textContent ?? ''), markers);
}

test('HTML output checks ignore script text before a spaced closing tag', () => {
  const html = Buffer.from('<html><body>visible marker<script>hidden marker</script ></body></html>');
  expect(() => assertHtml(html, ['visible marker', 'hidden marker'])).toThrow();
});

test('HTML output checks ignore script text before an end tag with attributes', () => {
  const html = Buffer.from('<html><body>visible marker<script>hidden marker</script \t\n bar></body></html>');
  expect(() => assertHtml(html, ['visible marker', 'hidden marker'])).toThrow();
});

function csvRows(bytes: Buffer) {
  const text = bytes.toString('utf8').replace(/^\uFEFF/, '').trim();
  return text
    .split(/\r?\n/)
    .filter((line) => line.trim().length > 0)
    .map((line) => line.split(/[;,\t]/).map((cell) => cell.trim().replace(/^"|"$/g, '').replace(/""/g, '"')));
}

function assertCsv(bytes: Buffer, markers: string[]) {
  const rows = csvRows(bytes);
  expect(rows.length).toBeGreaterThan(1);
  expectMarkers(squash(rows.flat().join(' ')), markers);
  expect(rows.some((row) => row.includes('Alpha') && row.includes('42'))).toBe(true);
}

async function assertOutput(format: string, bytes: Buffer, markers: string[]) {
  switch (format) {
    case 'pdf':
      await assertPdf(bytes, markers);
      break;
    case 'docx':
      await assertDocx(bytes, markers);
      break;
    case 'odt': {
      expect(await zipPart(bytes, 'mimetype')).toBe('application/vnd.oasis.opendocument.text');
      expectMarkers(xmlText(await zipPart(bytes, 'content.xml')), markers);
      break;
    }
    case 'xlsx':
      assertCells(bytes, markers);
      break;
    case 'xls':
      expectOle(bytes);
      assertCells(bytes, markers);
      break;
    case 'ods': {
      expect(await zipPart(bytes, 'mimetype')).toBe('application/vnd.oasis.opendocument.spreadsheet');
      expectMarkers(xmlText(await zipPart(bytes, 'content.xml')), markers);
      break;
    }
    case 'csv':
      assertCsv(bytes, markers);
      break;
    case 'html':
      assertHtml(bytes, markers);
      break;
    case 'rtf':
      assertRtf(bytes, markers);
      break;
    case 'txt':
      expectMarkers(squash(bytes.toString('utf8')), markers);
      break;
    case 'pptx':
      await assertPptx(bytes, markers);
      break;
    case 'ppt':
      expectOle(bytes);
      break;
    case 'odp': {
      expect(await zipPart(bytes, 'mimetype')).toBe('application/vnd.oasis.opendocument.presentation');
      expectMarkers(xmlText(await zipPart(bytes, 'content.xml')), markers);
      break;
    }
    default:
      throw new Error(`no parser for ${format}`);
  }
}

function outputLabel(toolId: OfficeTool, format: string) {
  return en.tools[toolId].options.to.values[format] as string;
}

async function chooseOutput(page: Page, toolId: OfficeTool, format: string) {
  const label = outputLabel(toolId, format);
  const field = page.locator('.vk-field').filter({ has: page.locator('.vk-field-label', { hasText: /^Convert to$/ }) });
  const select = field.locator('.n-base-selection');
  await expect(page.locator('.n-base-select-menu:visible')).toHaveCount(0);
  await select.click();
  const menu = page.locator('.n-base-select-menu:visible');
  await expect(menu).toHaveCount(1);
  const option = menu.locator('.n-base-select-option:visible').getByText(label, { exact: true });
  await expect(option).toHaveCount(1);
  await option.click();
  await expect(menu).toBeHidden();
  await expect(select).toContainText(label);
}

async function addFiles(page: Page, files: TestFile[]) {
  await page.locator('[data-test="file-input"]').setInputFiles(
    files.map((entry) => ({ name: entry.name, mimeType: entry.mimeType, buffer: entry.buffer })),
  );
  for (const entry of files) {
    await expect(rowByName(page, entry.name)).toHaveCount(1, { timeout: ACT });
  }
}

async function rejectWrongType(page: Page) {
  await page.locator('[data-test="file-input"]').setInputFiles({
    name: 'wrong.png',
    mimeType: 'image/png',
    buffer: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  });
  const message = String(en.vkParts.drop.wrongOne).replace('{name}', 'wrong.png');
  await expect(page.locator('.vk-toast-text', { hasText: message })).toBeVisible();
  await expect(page.locator('.vk-file')).toHaveCount(0);
  await page.locator('.vk-toast-close').click();
  await expect(page.locator('.vk-toast')).toHaveCount(0);
}

async function triggerRun(page: Page) {
  const rerun = page.locator('[data-test="rerun"]');
  await expect.poll(
    async () => (await rerun.count()) > 0 || (await page.locator('[data-test="run"]').count()) > 0,
    { timeout: 30_000 },
  ).toBe(true);
  if (await rerun.count()) {
    await expect(rerun).toBeEnabled({ timeout: ACT });
    await rerun.click();
    return;
  }
  const run = page.locator('[data-test="run"]');
  await expect(run).toBeEnabled({ timeout: ACT });
  await run.click();
}

async function waitStatuses(page: Page, expected: Record<string, string>) {
  await expect.poll(
    async () => {
      const statuses: Record<string, string | null> = {};
      for (const name of Object.keys(expected)) {
        const matches = await rowByName(page, name).count();
        statuses[name] = matches === 1 ? await rowByName(page, name).getAttribute('data-status') : `rows:${matches}`;
      }
      return statuses;
    },
    { timeout: ACT, intervals: [500, 1000, 2000, 5000] },
  ).toEqual(expected);
}

async function waitForSuccessfulConversion(page: Page, name: string) {
  await page.waitForFunction((fileName) => {
    const row = Array.from(document.querySelectorAll<HTMLElement>('.vk-file')).find(
      (candidate) => candidate.querySelector('.vk-file-label')?.textContent?.trim() === fileName,
    );
    const status = row?.getAttribute('data-status');
    return status === 'done' || status === 'error' || status === 'locked';
  }, name, { timeout: ACT });

  const row = rowByName(page, name);
  const status = await row.getAttribute('data-status');
  if (status !== 'done') {
    let details = (await row.locator('.vk-file-whybox').textContent())?.trim() || 'No error details were shown.';
    const copyDetails = row.locator('[data-test="copy-details"]');
    if (await copyDetails.count()) {
      try {
        await page.context().grantPermissions(
          ['clipboard-read', 'clipboard-write'],
          { origin: new URL(page.url()).origin },
        );
        await copyDetails.click();
        details = await page.evaluate(() => navigator.clipboard.readText()) || details;
      } catch (error) {
        details += ` Clipboard read failed: ${error instanceof Error ? error.message : String(error)}`;
      }
    }
    throw new Error(`Expected ${name} to convert, got ${status}: ${details}`);
  }
}

async function expectError(page: Page, toolId: OfficeTool, name: string, code: string) {
  const target = rowByName(page, name);
  await expect(target).toHaveAttribute('data-status', 'error');
  const why = target.locator('.vk-why');
  await expect(why).toContainText(en.vkParts.why.what);
  await expect(why).toContainText(en.tools[toolId].errors[code].what);
  await expect(why).toContainText(en.vkParts.why.todo);
  await expect(why).toContainText(en.tools[toolId].errors[code].todo);
  await expect(target.locator('.vk-file-size')).toContainText(en.vkParts.error.tag);
}

async function downloadMain(page: Page, resultName: string, testInfo: TestInfo) {
  const button = page.locator('[data-test="download-one"]');
  await expect(button).toBeVisible({ timeout: ACT });
  const [download] = await Promise.all([page.waitForEvent('download'), button.click()]);
  expect(download.suggestedFilename()).toBe(resultName);
  const path = testInfo.outputPath(resultName);
  await download.saveAs(path);
  return readFile(path);
}

async function downloadRow(page: Page, name: string, resultName: string, testInfo: TestInfo) {
  const button = rowByName(page, name).locator('[data-test="download"]');
  await expect(button).toBeVisible({ timeout: ACT });
  const [download] = await Promise.all([page.waitForEvent('download'), button.click()]);
  expect(download.suggestedFilename()).toBe(resultName);
  const path = testInfo.outputPath(resultName);
  await download.saveAs(path);
  return readFile(path);
}

async function assertRowDownload(page: Page, name: string, resultName: string, format: string, markers: string[], testInfo: TestInfo) {
  const bytes = await downloadRow(page, name, resultName, testInfo);
  await assertOutput(format, bytes, markers);
  return bytes;
}

async function removeRows(page: Page, names: string[]) {
  for (const name of names) {
    const target = rowByName(page, name);
    await expect(target).toHaveCount(1);
    await target.locator('[data-test="remove"]').click();
    await expect(target).toHaveCount(0);
  }
  await expect.poll(async () => page.locator('.vk-toast').count(), { timeout: 15_000, intervals: [500, 1000, 1000] }).toBe(0);
}

async function generateLegacy(page: Page, sourceName: string, source: Buffer, target: 'doc' | 'ppt' | 'xls', resultName: string, testInfo: TestInfo) {
  await page.goto('/libreoffice-converter');
  await chooseOutput(page, 'libreoffice-converter', target);
  await addFiles(page, [officeFile(sourceName, source)]);
  await triggerRun(page);
  await waitStatuses(page, { [sourceName]: 'done' });
  const bytes = await downloadMain(page, resultName, testInfo);
  expectOle(bytes);
  if (target === 'xls') {
    assertCells(bytes, ['Name', 'Value', 'Alpha', '42']);
  }
  return bytes;
}

test('convert-document converts DOC, DOCX, ODT and RTF to PDF, DOCX and ODT with clear errors', async ({ page }, testInfo) => {
  test.setTimeout(480_000);
  const toolId: OfficeTool = 'convert-document';
  const legacyDoc = await generateLegacy(page, 'legacy-text.docx', fixture('probe.docx'), 'doc', 'legacy-text.doc', testInfo);

  await page.goto('/convert-document');
  await rejectWrongType(page);
  await addFiles(page, [
    officeFile('legacy-text.doc', legacyDoc),
    officeFile('word-source.docx', fixture('probe.docx')),
    officeFile('odt-source.odt', fixture('probe.odt')),
    officeFile('rich-source.rtf', rtfProbe),
    officeFile('damaged-source.rtf', corrupt()),
  ]);
  await triggerRun(page);
  await waitStatuses(page, {
    'legacy-text.doc': 'done',
    'word-source.docx': 'done',
    'odt-source.odt': 'done',
    'rich-source.rtf': 'done',
    'damaged-source.rtf': 'error',
  });
  await expectError(page, toolId, 'damaged-source.rtf', 'convert-failed');
  await assertRowDownload(page, 'legacy-text.doc', 'legacy-text.pdf', 'pdf', ['Document conversion probe 42'], testInfo);
  await assertRowDownload(page, 'word-source.docx', 'word-source.pdf', 'pdf', ['Document conversion probe 42'], testInfo);
  await assertRowDownload(page, 'odt-source.odt', 'odt-source.pdf', 'pdf', ['Virki office probe ODT 42'], testInfo);
  await assertRowDownload(page, 'rich-source.rtf', 'rich-source.pdf', 'pdf', ['Virki office RTF probe 42'], testInfo);

  await chooseOutput(page, toolId, 'docx');
  await expect(page.locator('[data-test="stale"]')).toBeVisible();
  await triggerRun(page);
  await waitStatuses(page, {
    'legacy-text.doc': 'done',
    'word-source.docx': 'error',
    'odt-source.odt': 'done',
    'rich-source.rtf': 'done',
    'damaged-source.rtf': 'error',
  });
  await expectError(page, toolId, 'word-source.docx', 'same-format');
  await expectError(page, toolId, 'damaged-source.rtf', 'convert-failed');
  await assertRowDownload(page, 'legacy-text.doc', 'legacy-text.docx', 'docx', ['Document conversion probe 42'], testInfo);
  await assertRowDownload(page, 'odt-source.odt', 'odt-source.docx', 'docx', ['Virki office probe ODT 42'], testInfo);
  await assertRowDownload(page, 'rich-source.rtf', 'rich-source.docx', 'docx', ['Virki office RTF probe 42'], testInfo);

  await chooseOutput(page, toolId, 'odt');
  await expect(page.locator('[data-test="stale"]')).toBeVisible();
  await triggerRun(page);
  await waitStatuses(page, {
    'legacy-text.doc': 'done',
    'word-source.docx': 'done',
    'odt-source.odt': 'error',
    'rich-source.rtf': 'done',
    'damaged-source.rtf': 'error',
  });
  await expectError(page, toolId, 'odt-source.odt', 'same-format');
  await expectError(page, toolId, 'damaged-source.rtf', 'convert-failed');
  await assertRowDownload(page, 'legacy-text.doc', 'legacy-text.odt', 'odt', ['Document conversion probe 42'], testInfo);
  await assertRowDownload(page, 'word-source.docx', 'word-source.odt', 'odt', ['Document conversion probe 42'], testInfo);
  await assertRowDownload(page, 'rich-source.rtf', 'rich-source.odt', 'odt', ['Virki office RTF probe 42'], testInfo);
});

test('convert-presentation converts PPT, PPTX and ODP to PDF and PPTX with clear errors', async ({ page }, testInfo) => {
  test.setTimeout(480_000);
  const toolId: OfficeTool = 'convert-presentation';
  const legacyPpt = await generateLegacy(page, 'legacy-slides.pptx', fixture('probe.pptx'), 'ppt', 'legacy-slides.ppt', testInfo);

  await page.goto('/convert-presentation');
  await rejectWrongType(page);
  await addFiles(page, [
    officeFile('legacy-slides.ppt', legacyPpt),
    officeFile('slides-source.pptx', fixture('probe.pptx')),
    officeFile('odp-source.odp', fixture('probe.odp')),
    officeFile('damaged-source.odp', corrupt()),
  ]);
  await triggerRun(page);
  await waitStatuses(page, {
    'legacy-slides.ppt': 'done',
    'slides-source.pptx': 'done',
    'odp-source.odp': 'done',
    'damaged-source.odp': 'error',
  });
  await expectError(page, toolId, 'damaged-source.odp', 'convert-failed');
  await assertRowDownload(page, 'legacy-slides.ppt', 'legacy-slides.pdf', 'pdf', ['Presentation conversion probe 42'], testInfo);
  await assertRowDownload(page, 'slides-source.pptx', 'slides-source.pdf', 'pdf', ['Presentation conversion probe 42'], testInfo);
  await assertRowDownload(page, 'odp-source.odp', 'odp-source.pdf', 'pdf', ['Virki office probe ODP 42'], testInfo);

  await chooseOutput(page, toolId, 'pptx');
  await expect(page.locator('[data-test="stale"]')).toBeVisible();
  await triggerRun(page);
  await waitStatuses(page, {
    'legacy-slides.ppt': 'done',
    'slides-source.pptx': 'error',
    'odp-source.odp': 'done',
    'damaged-source.odp': 'error',
  });
  await expectError(page, toolId, 'slides-source.pptx', 'same-format');
  await expectError(page, toolId, 'damaged-source.odp', 'convert-failed');
  await assertRowDownload(page, 'legacy-slides.ppt', 'legacy-slides.pptx', 'pptx', ['Presentation conversion probe 42'], testInfo);
  await assertRowDownload(page, 'odp-source.odp', 'odp-source.pptx', 'pptx', ['Virki office probe ODP 42'], testInfo);
});

test('convert-spreadsheet converts XLS, XLSX, ODS and CSV to XLSX, ODS, CSV and PDF with clear errors', async ({ page }, testInfo) => {
  test.setTimeout(480_000);
  const toolId: OfficeTool = 'convert-spreadsheet';
  const legacyXls = await generateLegacy(page, 'legacy-sheet.xlsx', fixture('probe.xlsx'), 'xls', 'legacy-sheet.xls', testInfo);

  await page.goto('/convert-spreadsheet');
  await rejectWrongType(page);
  await addFiles(page, [
    officeFile('legacy-sheet.xls', legacyXls),
    officeFile('book-source.xlsx', fixture('probe.xlsx')),
    officeFile('ods-source.ods', fixture('probe.ods')),
    officeFile('table-source.csv', csvProbe),
    officeFile('damaged-source.xls', corrupt()),
  ]);
  await triggerRun(page);
  await waitStatuses(page, {
    'legacy-sheet.xls': 'done',
    'book-source.xlsx': 'error',
    'ods-source.ods': 'done',
    'table-source.csv': 'done',
    'damaged-source.xls': 'error',
  });
  await expectError(page, toolId, 'book-source.xlsx', 'same-format');
  await expectError(page, toolId, 'damaged-source.xls', 'convert-failed');
  await assertRowDownload(page, 'legacy-sheet.xls', 'legacy-sheet.xlsx', 'xlsx', ['Name', 'Value', 'Alpha', '42'], testInfo);
  await assertRowDownload(page, 'ods-source.ods', 'ods-source.xlsx', 'xlsx', ['Name', 'Value', 'Alpha', '42'], testInfo);
  await assertRowDownload(page, 'table-source.csv', 'table-source.xlsx', 'xlsx', ['Name', 'Value', 'Alpha', '42', 'Beta', '7'], testInfo);

  await chooseOutput(page, toolId, 'ods');
  await expect(page.locator('[data-test="stale"]')).toBeVisible();
  await triggerRun(page);
  await waitStatuses(page, {
    'legacy-sheet.xls': 'done',
    'book-source.xlsx': 'done',
    'ods-source.ods': 'error',
    'table-source.csv': 'done',
    'damaged-source.xls': 'error',
  });
  await expectError(page, toolId, 'ods-source.ods', 'same-format');
  await expectError(page, toolId, 'damaged-source.xls', 'convert-failed');
  await assertRowDownload(page, 'legacy-sheet.xls', 'legacy-sheet.ods', 'ods', ['Name', 'Value', 'Alpha', '42'], testInfo);
  await assertRowDownload(page, 'book-source.xlsx', 'book-source.ods', 'ods', ['Name', 'Value', 'Alpha', '42'], testInfo);
  await assertRowDownload(page, 'table-source.csv', 'table-source.ods', 'ods', ['Name', 'Value', 'Alpha', '42', 'Beta', '7'], testInfo);

  await chooseOutput(page, toolId, 'csv');
  await expect(page.locator('[data-test="stale"]')).toBeVisible();
  await triggerRun(page);
  await waitStatuses(page, {
    'legacy-sheet.xls': 'done',
    'book-source.xlsx': 'done',
    'ods-source.ods': 'done',
    'table-source.csv': 'error',
    'damaged-source.xls': 'error',
  });
  await expectError(page, toolId, 'table-source.csv', 'same-format');
  await expectError(page, toolId, 'damaged-source.xls', 'convert-failed');
  await assertRowDownload(page, 'legacy-sheet.xls', 'legacy-sheet.csv', 'csv', ['Name', 'Value', 'Alpha', '42'], testInfo);
  await assertRowDownload(page, 'book-source.xlsx', 'book-source.csv', 'csv', ['Name', 'Value', 'Alpha', '42'], testInfo);
  await assertRowDownload(page, 'ods-source.ods', 'ods-source.csv', 'csv', ['Name', 'Value', 'Alpha', '42'], testInfo);

  await chooseOutput(page, toolId, 'pdf');
  await expect(page.locator('[data-test="stale"]')).toBeVisible();
  await triggerRun(page);
  await waitStatuses(page, {
    'legacy-sheet.xls': 'done',
    'book-source.xlsx': 'done',
    'ods-source.ods': 'done',
    'table-source.csv': 'done',
    'damaged-source.xls': 'error',
  });
  await expectError(page, toolId, 'damaged-source.xls', 'convert-failed');
  await assertRowDownload(page, 'legacy-sheet.xls', 'legacy-sheet.pdf', 'pdf', ['Name', 'Alpha', '42'], testInfo);
  await assertRowDownload(page, 'book-source.xlsx', 'book-source.pdf', 'pdf', ['Name', 'Alpha', '42'], testInfo);
  await assertRowDownload(page, 'ods-source.ods', 'ods-source.pdf', 'pdf', ['Name', 'Alpha', '42'], testInfo);
  await assertRowDownload(page, 'table-source.csv', 'table-source.pdf', 'pdf', ['Name', 'Alpha', '42', 'Beta', '7'], testInfo);
});

test('libreoffice-converter covers every document input and output, same-format, unsupported pairs and damaged files', async ({ page }, testInfo) => {
  test.setTimeout(480_000);
  const toolId: OfficeTool = 'libreoffice-converter';
  await page.goto('/libreoffice-converter');
  await rejectWrongType(page);

  await chooseOutput(page, toolId, 'doc');
  await addFiles(page, [officeFile('text-base.txt', txtProbe)]);
  await triggerRun(page);
  await waitStatuses(page, { 'text-base.txt': 'done' });
  const generatedDoc = await downloadMain(page, 'text-base.doc', testInfo);
  expectOle(generatedDoc);

  await chooseOutput(page, toolId, 'pdf');
  await expect(page.locator('[data-test="stale"]')).toBeVisible();
  await addFiles(page, [
    officeFile('generated-text.doc', generatedDoc),
    officeFile('word-source.docx', fixture('probe.docx')),
    officeFile('odt-source.odt', fixture('probe.odt')),
    officeFile('rich-source.rtf', rtfProbe),
    officeFile('html-source.html', htmlProbe),
    officeFile('htm-source.htm', htmProbe),
  ]);
  await triggerRun(page);
  await waitStatuses(page, {
    'text-base.txt': 'done',
    'generated-text.doc': 'done',
    'word-source.docx': 'done',
    'odt-source.odt': 'done',
    'rich-source.rtf': 'done',
    'html-source.html': 'done',
    'htm-source.htm': 'done',
  });
  await assertRowDownload(page, 'text-base.txt', 'text-base.pdf', 'pdf', ['Virki office text probe 42'], testInfo);
  await assertRowDownload(page, 'generated-text.doc', 'generated-text.pdf', 'pdf', ['Virki office text probe 42'], testInfo);
  await assertRowDownload(page, 'word-source.docx', 'word-source.pdf', 'pdf', ['Document conversion probe 42'], testInfo);
  await assertRowDownload(page, 'odt-source.odt', 'odt-source.pdf', 'pdf', ['Virki office probe ODT 42'], testInfo);
  await assertRowDownload(page, 'rich-source.rtf', 'rich-source.pdf', 'pdf', ['Virki office RTF probe 42'], testInfo);
  await assertRowDownload(page, 'html-source.html', 'html-source.pdf', 'pdf', ['Virki office HTML probe 42'], testInfo);
  await assertRowDownload(page, 'htm-source.htm', 'htm-source.pdf', 'pdf', ['Virki office HTM probe 43'], testInfo);

  await removeRows(page, ['generated-text.doc', 'word-source.docx', 'odt-source.odt', 'rich-source.rtf', 'html-source.html', 'htm-source.htm']);
  for (const [format, marker] of [
    ['docx', 'Virki office text probe 42'],
    ['odt', 'Virki office text probe 42'],
    ['rtf', 'Virki office text probe 42'],
  ] as const) {
    await chooseOutput(page, toolId, format);
    await expect(page.locator('[data-test="stale"]')).toBeVisible();
    await triggerRun(page);
    await waitStatuses(page, { 'text-base.txt': 'done' });
    await assertRowDownload(page, 'text-base.txt', `text-base.${format}`, format, [marker], testInfo);
  }

  await chooseOutput(page, toolId, 'txt');
  await addFiles(page, [officeFile('word-source.docx', fixture('probe.docx'))]);
  await expect(page.locator('[data-test="stale"]')).toBeVisible();
  await triggerRun(page);
  await waitStatuses(page, { 'text-base.txt': 'error', 'word-source.docx': 'done' });
  await expectError(page, toolId, 'text-base.txt', 'same-format');
  await assertRowDownload(page, 'word-source.docx', 'word-source.txt', 'txt', ['Document conversion probe 42'], testInfo);

  await chooseOutput(page, toolId, 'html');
  await expect(page.locator('[data-test="stale"]')).toBeVisible();
  await triggerRun(page);
  await waitStatuses(page, { 'text-base.txt': 'done', 'word-source.docx': 'done' });
  await assertRowDownload(page, 'text-base.txt', 'text-base.html', 'html', ['Virki office text probe 42'], testInfo);
  await assertRowDownload(page, 'word-source.docx', 'word-source.html', 'html', ['Document conversion probe 42'], testInfo);

  await chooseOutput(page, toolId, 'xlsx');
  await expect(page.locator('[data-test="stale"]')).toBeVisible();
  await triggerRun(page);
  await waitStatuses(page, { 'text-base.txt': 'error', 'word-source.docx': 'error' });
  await expectError(page, toolId, 'text-base.txt', 'unsupported-pair');
  await expectError(page, toolId, 'word-source.docx', 'unsupported-pair');

  await removeRows(page, ['text-base.txt', 'word-source.docx']);
  await chooseOutput(page, toolId, 'txt');
  await addFiles(page, [officeFile('damaged-source.docx', corrupt())]);
  await triggerRun(page);
  await waitStatuses(page, { 'damaged-source.docx': 'error' });
  await expectError(page, toolId, 'damaged-source.docx', 'convert-failed');

  await removeRows(page, ['damaged-source.docx']);
  await chooseOutput(page, toolId, 'pdf');
  const protectedFiles = ['protected-probe.docx', 'protected-values.xlsx', 'protected-probe.pptx'];
  await addFiles(page, protectedFiles.map((name) => officeFile(name, fixture(name))));
  await triggerRun(page);
  await waitStatuses(page, Object.fromEntries(protectedFiles.map((name) => [name, 'locked'])));

  for (const name of protectedFiles) {
    await expect(rowByName(page, name).locator('input[type="password"]')).toBeVisible();
  }

  const protectedSheet = rowByName(page, 'protected-values.xlsx');
  await protectedSheet.locator('input[type="password"]').fill('s3cret');
  await protectedSheet.locator('[data-test="unlock"]').click();
  await waitForSuccessfulConversion(page, 'protected-values.xlsx');
  await assertRowDownload(page, 'protected-values.xlsx', 'protected-values.pdf', 'pdf', ['hello', '42', '3.14159', '007'], testInfo);

  const protectedWord = rowByName(page, 'protected-probe.docx');
  await protectedWord.locator('input[type="password"]').fill('incorrect-password');
  await protectedWord.locator('[data-test="unlock"]').click();
  await expect(protectedWord.locator('.vk-file-whybox')).toContainText(en.vkParts.locked.wrongWhat);
  await protectedWord.locator('input[type="password"]').fill('lane-c-test-password');
  await protectedWord.locator('[data-test="unlock"]').click();
  await waitStatuses(page, { 'protected-probe.docx': 'done' });
  await assertRowDownload(page, 'protected-probe.docx', 'protected-probe.pdf', 'pdf', ['Document conversion probe 42'], testInfo);

  const protectedPresentation = rowByName(page, 'protected-probe.pptx');
  await protectedPresentation.locator('input[type="password"]').fill('lane-c-test-password');
  await protectedPresentation.locator('[data-test="unlock"]').click();
  await waitStatuses(page, { 'protected-probe.pptx': 'done' });
  await assertRowDownload(page, 'protected-probe.pptx', 'protected-probe.pdf', 'pdf', ['Presentation conversion probe 42'], testInfo);
});

test('libreoffice-converter rejects oversized encrypted packages and truncated Standard metadata', async ({ page }) => {
  test.setTimeout(240_000);
  const toolId: OfficeTool = 'libreoffice-converter';
  const malformedFiles = [
    { name: 'oversized-package.docx', buffer: oversizedEncryptedPackage('protected-probe.docx'), password: 'lane-c-test-password', error: 'declares more plaintext than its ciphertext can contain' },
    { name: 'oversized-package.xlsx', buffer: oversizedEncryptedPackage('protected-values.xlsx'), password: 's3cret', error: 'declares more plaintext than its ciphertext can contain' },
    { name: 'short-standard-header.docx', buffer: malformedStandardInfo('protected-probe.docx', 0), password: 'test-password', error: 'The Standard encryption header is too small.' },
    { name: 'truncated-standard-verifier.docx', buffer: malformedStandardInfo('protected-probe.docx', 20), password: 'test-password', error: 'The Office encryption metadata is truncated.' },
  ];

  await page.goto('/libreoffice-converter');
  await chooseOutput(page, toolId, 'pdf');
  await addFiles(page, malformedFiles.map(({ name, buffer }) => officeFile(name, buffer)));
  await triggerRun(page);
  await waitStatuses(page, Object.fromEntries(malformedFiles.map(({ name }) => [name, 'locked'])));
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(page.url()).origin });

  const failures: string[] = [];
  for (const file of malformedFiles) {
    const row = rowByName(page, file.name);
    await row.locator('input[type="password"]').fill(file.password);
    await row.locator('[data-test="unlock"]').click();
    await waitStatuses(page, { [file.name]: 'error' });
    await expectError(page, toolId, file.name, 'convert-failed');
    const copyDetails = row.locator('[data-test="copy-details"]');
    if (!(await copyDetails.count())) {
      failures.push(`${file.name}: technical details were not available`);
      continue;
    }
    await copyDetails.click();
    await expect(copyDetails).toContainText(en.vkParts.why.copied);
    const details = await page.evaluate(() => navigator.clipboard.readText());
    if (!details.includes(file.error)) {
      failures.push(`${file.name}: did not report the expected specific error`);
    }
  }
  expect(failures).toEqual([]);
});

test('libreoffice-converter reuses Agile password derivation and preserves real output', async ({ page }, testInfo) => {
  test.setTimeout(480_000);
  const protectedFixtures = [
    { name: 'protected-probe.docx', password: 'lane-c-test-password', output: 'protected-probe.pdf', markers: ['Document conversion probe 42'] },
    { name: 'protected-values.xlsx', password: 's3cret', output: 'protected-values.pdf', markers: ['hello', '42', '3.14159', '007'] },
    { name: 'protected-probe.pptx', password: 'lane-c-test-password', output: 'protected-probe.pdf', markers: ['Presentation conversion probe 42'] },
  ];
  const agileFixture = protectedFixtures.find(({ name }) => isAgileFixture(name));
  if (!agileFixture) {
    throw new Error('The protected Office fixtures do not include an Agile encrypted document.');
  }

  const toolId: OfficeTool = 'libreoffice-converter';
  await page.goto('/libreoffice-converter');
  await chooseOutput(page, toolId, 'pdf');
  await addFiles(page, [officeFile(agileFixture.name, fixture(agileFixture.name))]);
  await triggerRun(page);
  await waitStatuses(page, { [agileFixture.name]: 'locked' });

  await startImportKeyProbe(page);
  const row = rowByName(page, agileFixture.name);
  await row.locator('input[type="password"]').fill(agileFixture.password);
  await row.locator('[data-test="unlock"]').click();
  await waitStatuses(page, { [agileFixture.name]: 'done' });

  const gaps = await agileKeyDerivationGaps(page);
  expect(gaps.every(Number.isFinite)).toBe(true);
  for (const gap of gaps) {
    expect(gap, 'Agile verifier keys should reuse the shared spin-count derivation').toBeLessThan(100);
  }
  await assertRowDownload(page, agileFixture.name, agileFixture.output, 'pdf', agileFixture.markers, testInfo);
});

test('libreoffice-converter covers every spreadsheet input and output', async ({ page }, testInfo) => {
  test.setTimeout(480_000);
  const toolId: OfficeTool = 'libreoffice-converter';
  await page.goto('/libreoffice-converter');

  await chooseOutput(page, toolId, 'xls');
  await addFiles(page, [officeFile('sheet-base.xlsx', fixture('probe.xlsx'))]);
  await triggerRun(page);
  await waitStatuses(page, { 'sheet-base.xlsx': 'done' });
  const generatedXls = await downloadMain(page, 'sheet-base.xls', testInfo);
  await assertOutput('xls', generatedXls, ['Name', 'Value', 'Alpha', '42']);

  await chooseOutput(page, toolId, 'pdf');
  await expect(page.locator('[data-test="stale"]')).toBeVisible();
  await addFiles(page, [
    officeFile('generated-sheet.xls', generatedXls),
    officeFile('ods-source.ods', fixture('probe.ods')),
    officeFile('table-source.csv', csvProbe),
  ]);
  await triggerRun(page);
  await waitStatuses(page, {
    'sheet-base.xlsx': 'done',
    'generated-sheet.xls': 'done',
    'ods-source.ods': 'done',
    'table-source.csv': 'done',
  });
  await assertRowDownload(page, 'sheet-base.xlsx', 'sheet-base.pdf', 'pdf', ['Name', 'Alpha', '42'], testInfo);
  await assertRowDownload(page, 'generated-sheet.xls', 'generated-sheet.pdf', 'pdf', ['Name', 'Alpha', '42'], testInfo);
  await assertRowDownload(page, 'ods-source.ods', 'ods-source.pdf', 'pdf', ['Name', 'Alpha', '42'], testInfo);
  await assertRowDownload(page, 'table-source.csv', 'table-source.pdf', 'pdf', ['Name', 'Alpha', '42', 'Beta', '7'], testInfo);

  await removeRows(page, ['generated-sheet.xls', 'table-source.csv']);
  await chooseOutput(page, toolId, 'xlsx');
  await expect(page.locator('[data-test="stale"]')).toBeVisible();
  await triggerRun(page);
  await waitStatuses(page, { 'sheet-base.xlsx': 'error', 'ods-source.ods': 'done' });
  await expectError(page, toolId, 'sheet-base.xlsx', 'same-format');
  await assertRowDownload(page, 'ods-source.ods', 'ods-source.xlsx', 'xlsx', ['Name', 'Value', 'Alpha', '42'], testInfo);

  await chooseOutput(page, toolId, 'ods');
  await expect(page.locator('[data-test="stale"]')).toBeVisible();
  await triggerRun(page);
  await waitStatuses(page, { 'sheet-base.xlsx': 'done', 'ods-source.ods': 'error' });
  await expectError(page, toolId, 'ods-source.ods', 'same-format');
  await assertRowDownload(page, 'sheet-base.xlsx', 'sheet-base.ods', 'ods', ['Name', 'Value', 'Alpha', '42'], testInfo);

  await chooseOutput(page, toolId, 'csv');
  await expect(page.locator('[data-test="stale"]')).toBeVisible();
  await triggerRun(page);
  await waitStatuses(page, { 'sheet-base.xlsx': 'done', 'ods-source.ods': 'done' });
  await assertRowDownload(page, 'sheet-base.xlsx', 'sheet-base.csv', 'csv', ['Name', 'Value', 'Alpha', '42'], testInfo);
  await assertRowDownload(page, 'ods-source.ods', 'ods-source.csv', 'csv', ['Name', 'Value', 'Alpha', '42'], testInfo);

  await chooseOutput(page, toolId, 'html');
  await expect(page.locator('[data-test="stale"]')).toBeVisible();
  await triggerRun(page);
  await waitStatuses(page, { 'sheet-base.xlsx': 'done', 'ods-source.ods': 'done' });
  await assertRowDownload(page, 'sheet-base.xlsx', 'sheet-base.html', 'html', ['Name', 'Alpha', '42'], testInfo);
  await assertRowDownload(page, 'ods-source.ods', 'ods-source.html', 'html', ['Name', 'Alpha', '42'], testInfo);
});

test('libreoffice-converter covers every presentation input and output', async ({ page }, testInfo) => {
  test.setTimeout(480_000);
  const toolId: OfficeTool = 'libreoffice-converter';
  await page.goto('/libreoffice-converter');

  await chooseOutput(page, toolId, 'ppt');
  await addFiles(page, [officeFile('slides-base.pptx', fixture('probe.pptx'))]);
  await triggerRun(page);
  await waitStatuses(page, { 'slides-base.pptx': 'done' });
  const generatedPpt = await downloadMain(page, 'slides-base.ppt', testInfo);
  expectOle(generatedPpt);

  await chooseOutput(page, toolId, 'pdf');
  await expect(page.locator('[data-test="stale"]')).toBeVisible();
  await addFiles(page, [
    officeFile('generated-slides.ppt', generatedPpt),
    officeFile('odp-source.odp', fixture('probe.odp')),
  ]);
  await triggerRun(page);
  await waitStatuses(page, {
    'slides-base.pptx': 'done',
    'generated-slides.ppt': 'done',
    'odp-source.odp': 'done',
  });
  await assertRowDownload(page, 'slides-base.pptx', 'slides-base.pdf', 'pdf', ['Presentation conversion probe 42'], testInfo);
  await assertRowDownload(page, 'generated-slides.ppt', 'generated-slides.pdf', 'pdf', ['Presentation conversion probe 42'], testInfo);
  await assertRowDownload(page, 'odp-source.odp', 'odp-source.pdf', 'pdf', ['Virki office probe ODP 42'], testInfo);

  await removeRows(page, ['generated-slides.ppt']);
  await chooseOutput(page, toolId, 'pptx');
  await expect(page.locator('[data-test="stale"]')).toBeVisible();
  await triggerRun(page);
  await waitStatuses(page, { 'slides-base.pptx': 'error', 'odp-source.odp': 'done' });
  await expectError(page, toolId, 'slides-base.pptx', 'same-format');
  await assertRowDownload(page, 'odp-source.odp', 'odp-source.pptx', 'pptx', ['Virki office probe ODP 42'], testInfo);

  await chooseOutput(page, toolId, 'odp');
  await expect(page.locator('[data-test="stale"]')).toBeVisible();
  await triggerRun(page);
  await waitStatuses(page, { 'slides-base.pptx': 'done', 'odp-source.odp': 'error' });
  await expectError(page, toolId, 'odp-source.odp', 'same-format');
  await assertRowDownload(page, 'slides-base.pptx', 'slides-base.odp', 'odp', ['Presentation conversion probe 42'], testInfo);

  await chooseOutput(page, toolId, 'html');
  await expect(page.locator('[data-test="stale"]')).toBeVisible();
  await triggerRun(page);
  await waitStatuses(page, { 'slides-base.pptx': 'done', 'odp-source.odp': 'done' });
  await assertRowDownload(page, 'slides-base.pptx', 'slides-base.html', 'html', ['Presentation conversion probe 42'], testInfo);
  await assertRowDownload(page, 'odp-source.odp', 'odp-source.html', 'html', ['Virki office probe ODP 42'], testInfo);
});
