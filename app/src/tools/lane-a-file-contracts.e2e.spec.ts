import { readFile } from 'node:fs/promises';
import { expect, test, type ConsoleMessage, type Page, type Request, type TestInfo } from '@playwright/test';
import { decompressFrames, parseGIF } from 'gifuct-js';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import markdownDocx, { Packer } from 'markdown-docx';
import piexif from 'piexifjs';
import { PDFDocument, PageSizes, StandardFonts } from 'pdf-lib';
import { getDocument, OPS } from 'pdfjs-dist';
import { BOY_JB2_DJVU } from './djvu-converter/fixtures';
import { laneAPortrait } from './lane-a-fixtures';

const routeInput = (name: string, content: string, mimeType: string) => ({
  name,
  mimeType,
  buffer: Buffer.from(content, 'utf8'),
});

// 32 x 16 solid pictures: one 1-component greyscale JPEG and one 3-component colour JPEG, same size and encoder.
const GRAY_JPEG = Buffer.from('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAIBAQEBAQIBAQECAgICAgQDAgICAgUEBAMEBgUGBgYFBgYGBwkIBgcJBwYGCAsICQoKCgoKBggLDAsKDAkKCgr/wAALCAAQACABAREA/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/9oACAEBAAA/ACiiiiiiiv/Z', 'base64');
const COLOR_JPEG = Buffer.from('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAIBAQEBAQIBAQECAgICAgQDAgICAgUEBAMEBgUGBgYFBgYGBwkIBgcJBwYGCAsICQoKCgoKBggLDAsKDAkKCgr/2wBDAQICAgICAgUDAwUKBwYHCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgr/wAARCAAQACADASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwD1iiiiv8rz/FMKKKKAP//Z', 'base64');

// Decoded sound alone does not prove which container came out.
function expectAudioContainer(bytes: Buffer, extension: string) {
  const ascii = bytes.subarray(0, 4).toString('latin1');
  const matches = {
    mp3: ascii.startsWith('ID3') || (bytes[0] === 0xFF && (bytes[1]! & 0xE6) === 0xE2),
    aac: bytes[0] === 0xFF && (bytes[1]! & 0xF6) === 0xF0,
    ogg: ascii === 'OggS',
    wav: ascii === 'RIFF',
    flac: ascii === 'fLaC',
  }[extension];
  expect(matches, `not a ${extension} file: ${bytes.subarray(0, 12).toString('hex')}`).toBe(true);
}

async function selectRadio(page: Page, group: string, option: string) {
  await page.getByRole('radiogroup', { name: group }).getByRole('radio', { name: option, exact: true }).click();
}

async function selectOption(page: Page, group: string, option: string) {
  const combo = page.getByRole('combobox', { name: group });
  await combo.click();
  const listId = await combo.getAttribute('aria-controls');
  await page.locator(`#${listId}`).getByRole('option', { name: option, exact: true }).click();
}

async function downloadResult(page: Page, testInfo: TestInfo, name: string, timeout?: number): Promise<Buffer> {
  const downloadButton = page.locator('[data-test="download-one"]');
  const alert = page.locator('[data-test="run-alert"]');
  try {
    await expect(downloadButton.or(alert.filter({ hasText: /\S/ })).first()).toBeVisible(timeout === undefined ? undefined : { timeout });
    if (!(await downloadButton.isVisible().catch(() => false)) || (await alert.innerText().catch(() => '')).trim()) {
      throw new Error(`run alert: ${(await alert.innerText().catch(() => '')).trim() || '(empty)'}`);
    }
  }
  catch (error) {
    const alertText = await alert.innerText().catch(() => 'unavailable');
    throw new Error(
      `Tool route ${page.url()} did not produce ${name}. Run alert: ${alertText || '(empty)'}. Page: ${(await page.locator('.app-root').innerText().catch(() => 'unavailable')).slice(0, 1_500)}`,
      { cause: error },
    );
  }
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    downloadButton.click(),
  ]);
  const path = testInfo.outputPath(name);
  await download.saveAs(path);
  return readFile(path);
}

async function uploadFiles(page: Page, selector: string, files: { name: string; mimeType: string; buffer: Buffer } | { name: string; mimeType: string; buffer: Buffer }[]) {
  await expect(page.locator('.app-root')).toBeVisible();
  const fileInput = page.locator(selector);
  await expect(fileInput).toHaveCount(1);
  await fileInput.setInputFiles(files);
}

async function openAndUpload(page: Page, route: string, file: { name: string; mimeType: string; buffer: Buffer }) {
  const browserErrors: string[] = [];
  const onPageError = (error: Error) => browserErrors.push(`pageerror: ${error.message}`);
  const onConsole = (message: ConsoleMessage) => {
    if (message.type() === 'error') {
      browserErrors.push(`console: ${message.text()}`);
    }
  };
  const onRequestFailed = (request: Request) => {
    browserErrors.push(`request: ${request.url()} (${request.failure()?.errorText ?? 'failed'})`);
  };
  page.on('pageerror', onPageError);
  page.on('console', onConsole);
  page.on('requestfailed', onRequestFailed);
  // A route that stays blank is waiting on something: keep what never finished.
  const pending = new Set<Request>();
  const onRequest = (request: Request) => pending.add(request);
  const onRequestDone = (request: Request) => pending.delete(request);
  page.on('request', onRequest);
  page.on('requestfinished', onRequestDone);
  page.on('requestfailed', onRequestDone);
  let navigatedSinceUpload = false;
  const onNavigated = () => {
    navigatedSinceUpload = true;
  };
  page.on('framenavigated', onNavigated);
  try {
    await page.goto(route);
    const fileInput = page.locator('[data-test="file-input"]');
    try {
      await expect(page.locator('.app-root')).toBeVisible();
      await expect(fileInput).toHaveCount(1);
    }
    catch (error) {
      const body = await page.locator('body').innerText().catch(() => 'unavailable');
      const diagnostics = browserErrors.length ? browserErrors.slice(-12).join('\n') : 'none';
      const state = await page.evaluate(async () => ({
        readyState: document.readyState,
        controller: navigator.serviceWorker?.controller?.state ?? 'none',
        workers: (await navigator.serviceWorker?.getRegistrations())?.map(r => [r.installing?.state, r.waiting?.state, r.active?.state]),
        resources: performance.getEntriesByType('resource').length,
      })).catch(e => String(e));
      const unfinished = [...pending].slice(0, 20).map(r => `${r.url()} (${r.serviceWorker() ? 'worker' : 'page'})`).join('\n') || 'none';
      throw new Error(
        `Tool route ${route} did not mount its file input. URL: ${page.url()}. App mounted: ${await page.locator('.app-root').count() === 1}. Page text: ${body.slice(0, 2_000)}. Browser errors: ${diagnostics}. State: ${JSON.stringify(state)}. Unfinished requests: ${unfinished}`,
        { cause: error },
      );
    }
    for (let attempt = 0; attempt < 3; attempt += 1) {
      navigatedSinceUpload = false;
      await fileInput.setInputFiles(file);
      try {
        await expect(page.locator('[data-test="run"]')).toBeEnabled({ timeout: attempt === 0 ? 10_000 : 30_000 });
        return;
      }
      catch (error) {
        if (!navigatedSinceUpload || attempt === 2) {
          throw error;
        }
        // A late service-worker claim or chunk reload can replace the document and drop the uploaded file.
        await expect(page.locator('.app-root')).toBeVisible();
      }
    }
  }
  finally {
    page.off('framenavigated', onNavigated);
    page.off('pageerror', onPageError);
    page.off('console', onConsole);
    page.off('requestfailed', onRequestFailed);
    page.off('request', onRequest);
    page.off('requestfinished', onRequestDone);
    page.off('requestfailed', onRequestDone);
  }
}

async function mergeTextFiles(page: Page, separator: string, testInfo: TestInfo): Promise<string> {
  await page.goto('/text-files-merge');
  await uploadFiles(page, '[data-test="file-input"]', [
    routeInput('lane-a-first.txt', 'Lane A alpha', 'text/plain'),
    routeInput('lane-a-second.txt', 'Lane A beta\n', 'text/plain'),
  ]);
  await selectRadio(page, 'Between files', separator);
  await expect(page.locator('[data-test="run"]')).toBeEnabled();
  await page.locator('[data-test="run"]').click();
  return (await downloadResult(page, testInfo, `lane-a-merged-${separator}.txt`)).toString('utf8');
}

async function pdfFixture(pages: { title: string; body: string }[]): Promise<Buffer> {
  const pdf = await PDFDocument.create();
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  for (const { title, body } of pages) {
    const page = pdf.addPage([595, 842]);
    page.drawText(title, { x: 50, y: 780, size: 28, font: bold });
    page.drawText(body, { x: 50, y: 740, size: 12, font: regular });
  }
  return Buffer.from(await pdf.save());
}

async function posterImageFixture(page: Page, width = 32, height = 16): Promise<Buffer> {
  const dataUrl = await page.evaluate(({ imageWidth, imageHeight }) => {
    const canvas = document.createElement('canvas');
    canvas.width = imageWidth;
    canvas.height = imageHeight;
    const context = canvas.getContext('2d')!;
    context.fillStyle = '#ff0000';
    context.fillRect(0, 0, imageWidth / 2, imageHeight / 2);
    context.fillStyle = '#00ff00';
    context.fillRect(imageWidth / 2, 0, imageWidth / 2, imageHeight / 2);
    context.fillStyle = '#0000ff';
    context.fillRect(0, imageHeight / 2, imageWidth / 2, imageHeight / 2);
    context.fillStyle = '#ffffff';
    context.fillRect(imageWidth / 2, imageHeight / 2, imageWidth / 2, imageHeight / 2);
    return canvas.toDataURL('image/png');
  }, { imageWidth: width, imageHeight: height });
  return Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64');
}

async function solidPngFixture(page: Page, colour: string, width = 32, height = 16): Promise<Buffer> {
  const dataUrl = await page.evaluate(({ imageWidth, imageHeight, fill }) => {
    const canvas = document.createElement('canvas');
    canvas.width = imageWidth;
    canvas.height = imageHeight;
    const context = canvas.getContext('2d')!;
    context.fillStyle = fill;
    context.fillRect(0, 0, imageWidth, imageHeight);
    return canvas.toDataURL('image/png');
  }, { imageWidth: width, imageHeight: height, fill: colour });
  return Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64');
}

async function transparentPngFixture(page: Page, colour: string, width = 32, height = 16): Promise<Buffer> {
  const dataUrl = await page.evaluate(({ imageWidth, imageHeight, fill }) => {
    const canvas = document.createElement('canvas');
    canvas.width = imageWidth;
    canvas.height = imageHeight;
    const context = canvas.getContext('2d')!;
    context.clearRect(0, 0, imageWidth, imageHeight);
    context.fillStyle = fill;
    context.fillRect(imageWidth / 4, imageHeight / 4, imageWidth / 2, imageHeight / 2);
    return canvas.toDataURL('image/png');
  }, { imageWidth: width, imageHeight: height, fill: colour });
  return Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64');
}

async function metadataJpegFixture(page: Page): Promise<{ bytes: Buffer; originalDataUrl: string }> {
  const originalDataUrl = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 16;
    canvas.height = 8;
    const context = canvas.getContext('2d')!;
    context.fillStyle = '#ff0000';
    context.fillRect(0, 0, 8, 4);
    context.fillStyle = '#00ff00';
    context.fillRect(8, 0, 8, 4);
    context.fillStyle = '#0000ff';
    context.fillRect(0, 4, 8, 4);
    context.fillStyle = '#ffffff';
    context.fillRect(8, 4, 8, 4);
    return canvas.toDataURL('image/jpeg', 1);
  });
  const jpeg = Buffer.from(originalDataUrl.slice(originalDataUrl.indexOf(',') + 1), 'base64');
  const exif = piexif.load(jpeg.toString('latin1'));
  exif.GPS[1] = 'N';
  exif.GPS[2] = [[37, 1], [48, 1], [0, 1]];
  exif.GPS[3] = 'W';
  exif.GPS[4] = [[122, 1], [24, 1], [0, 1]];
  return { bytes: Buffer.from(piexif.insert(piexif.dump(exif), jpeg.toString('latin1')), 'latin1'), originalDataUrl };
}

async function imagePagesPdf(
  page: Page,
  testInfo: TestInfo,
  outputName: string,
  options: { pageFormat?: keyof typeof PageSizes; padding?: number; pixelsPerSquare?: number; squareQuantity?: number; sizePerSquare?: number; unit?: 'Points' | 'Millimetres' | 'Inches' } = {},
): Promise<Buffer> {
  await openAndUpload(page, '/image-to-pdf-pages', {
    name: 'lane-a-poster.png',
    mimeType: 'image/png',
    buffer: await posterImageFixture(page),
  });
  if (options.pageFormat) {
    await selectOption(page, 'Paper size', options.pageFormat);
  }
  if (options.unit) {
    await selectRadio(page, 'Unit', options.unit);
  }
  for (const [key, label] of [
    ['padding', 'Margin around each page'],
    ['pixelsPerSquare', 'Pixels in the image'],
    ['squareQuantity', 'Number of squares'],
    ['sizePerSquare', 'Printed size of one square'],
  ] as const) {
    const value = options[key];
    if (value !== undefined) {
      await page.getByRole('spinbutton', { name: label }).fill(String(value));
    }
  }
  await page.locator('[data-test="run"]').click();
  return downloadResult(page, testInfo, outputName);
}

async function convertDjvu(page: Page, testInfo: TestInfo, output: 'PDF' | 'PNG images', dpi: 'Small file' | 'Normal' | 'Sharp, big file', filename: string): Promise<Buffer> {
  await openAndUpload(page, '/djvu-converter', {
    name: 'lane-a-scan.djvu',
    mimeType: 'image/vnd.djvu',
    buffer: Buffer.from(BOY_JB2_DJVU),
  });
  await selectRadio(page, 'Output', output);
  await selectRadio(page, 'Quality of the pages', dpi);
  await page.locator('[data-test="run"]').click();
  return downloadResult(page, testInfo, filename);
}

async function convertPandoc(
  page: Page,
  testInfo: TestInfo,
  inputName: string,
  content: string | Buffer,
  output: string,
  filename: string,
  settings: { from?: string; standalone?: boolean; noWrap?: boolean } = {},
): Promise<Buffer> {
  const mimeType = inputName.toLowerCase().endsWith('.html') ? 'text/html' : 'text/markdown';
  const input = typeof content === 'string'
    ? routeInput(inputName, content, mimeType)
    : { name: inputName, mimeType: 'application/octet-stream', buffer: content };
  await openAndUpload(page, '/pandoc-converter', input);
  if (settings.from) {
    await selectOption(page, 'Convert from', settings.from);
  }
  await selectOption(page, 'Convert to', output);
  if (settings.standalone === false) {
    await page.getByRole('checkbox', { name: 'Make a complete document' }).uncheck();
  }
  if (settings.noWrap === false) {
    await page.getByRole('checkbox', { name: 'Keep each paragraph on one line' }).uncheck();
  }
  await page.locator('[data-test="run"]').click();
  return downloadResult(page, testInfo, filename);
}

function pptxFixture(): Buffer {
  const ns = {
    a: 'http://schemas.openxmlformats.org/drawingml/2006/main',
    p: 'http://schemas.openxmlformats.org/presentationml/2006/main',
    r: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
  };
  return Buffer.from(zipSync({
    'ppt/presentation.xml': strToU8(`<p:presentation xmlns:p="${ns.p}" xmlns:r="${ns.r}"><p:sldIdLst><p:sldId id="256" r:id="rId1"/></p:sldIdLst></p:presentation>`),
    'ppt/_rels/presentation.xml.rels': strToU8('<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide1.xml"/></Relationships>'),
    'ppt/slides/slide1.xml': strToU8(`<p:sld xmlns:a="${ns.a}" xmlns:p="${ns.p}"><p:cSld><p:spTree><p:sp><p:nvSpPr><p:nvPr><p:ph type="title"/></p:nvPr></p:nvSpPr><p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:r><a:t>Lane A slide title</a:t></a:r></a:p></p:txBody></p:sp><p:sp><p:nvSpPr><p:nvPr/></p:nvSpPr><p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:r><a:t>Lane A slide body</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld></p:sld>`),
  }));
}

function sineWav(durationSeconds = 2, frequencyHz = 440, amplitude = 16_000): Buffer {
  const sampleRate = 22_050;
  const sampleCount = Math.floor(sampleRate * durationSeconds);
  const wav = Buffer.alloc(44 + sampleCount * 2);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(wav.length - 8, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(sampleRate, 24);
  wav.writeUInt32LE(sampleRate * 2, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(sampleCount * 2, 40);
  for (let sample = 0; sample < sampleCount; sample += 1) {
    wav.writeInt16LE(Math.round(Math.sin((2 * Math.PI * frequencyHz * sample) / sampleRate) * amplitude), 44 + sample * 2);
  }
  return wav;
}

function stereoWav(durationSeconds = 2): Buffer {
  const sampleRate = 22_050;
  const sampleCount = Math.floor(sampleRate * durationSeconds);
  const wav = Buffer.alloc(44 + sampleCount * 4);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(wav.length - 8, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(2, 22);
  wav.writeUInt32LE(sampleRate, 24);
  wav.writeUInt32LE(sampleRate * 4, 28);
  wav.writeUInt16LE(4, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(sampleCount * 4, 40);
  for (let sample = 0; sample < sampleCount; sample += 1) {
    const time = sample / sampleRate;
    wav.writeInt16LE(Math.round(Math.sin(2 * Math.PI * 441 * time) * 19_661), 44 + sample * 4);
    wav.writeInt16LE(Math.round(Math.sin(2 * Math.PI * 882 * time) * 9_830), 46 + sample * 4);
  }
  return wav;
}

function sequenceWav(frequenciesHz: number[]): Buffer {
  const sampleRate = 22_050;
  const samplesPerSection = sampleRate / 2;
  const sampleCount = samplesPerSection * frequenciesHz.length;
  const wav = Buffer.alloc(44 + sampleCount * 2);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(wav.length - 8, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(sampleRate, 24);
  wav.writeUInt32LE(sampleRate * 2, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(sampleCount * 2, 40);
  for (let section = 0; section < frequenciesHz.length; section += 1) {
    for (let sample = 0; sample < samplesPerSection; sample += 1) {
      const value = Math.sin((2 * Math.PI * frequenciesHz[section]! * sample) / sampleRate) * 12_000;
      const index = section * samplesPerSection + sample;
      wav.writeInt16LE(Math.round(value), 44 + index * 2);
    }
  }
  return wav;
}

function noisySineWav(durationSeconds = 2): Buffer {
  const sampleRate = 22_050;
  const sampleCount = Math.floor(sampleRate * durationSeconds);
  const wav = Buffer.alloc(44 + sampleCount * 2);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(wav.length - 8, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(sampleRate, 24);
  wav.writeUInt32LE(sampleRate * 2, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(sampleCount * 2, 40);
  let state = 0x1a2b3c4d;
  for (let sample = 0; sample < sampleCount; sample += 1) {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    const noise = ((state >>> 0) / 0x1_0000_0000 * 2 - 1) * 4_000;
    const signal = Math.sin((2 * Math.PI * 440 * sample) / sampleRate) * 12_000;
    wav.writeInt16LE(Math.round(signal + noise), 44 + sample * 2);
  }
  return wav;
}

async function decodedAudio(
  page: Page,
  bytes: Buffer,
  frequenciesHz: number[] = [],
): Promise<{ duration: number; frequency: number; rms: number; amplitudes: number[] }> {
  return page.evaluate(async ({ values, frequencies }) => {
    const context = new AudioContext();
    const decoded = await context.decodeAudioData(new Uint8Array(values).buffer);
    const samples = decoded.getChannelData(0);
    let crossings = 0;
    let squares = 0;
    for (let index = 0; index < samples.length; index += 1) {
      squares += samples[index]! * samples[index]!;
      if (index > 0 && samples[index - 1]! <= 0 && samples[index]! > 0) {
        crossings += 1;
      }
    }
    const sampleCount = Math.min(decoded.sampleRate, samples.length);
    const amplitudes = frequencies.map((frequency) => {
      let real = 0;
      let imaginary = 0;
      for (let index = 0; index < sampleCount; index += 1) {
        const phase = (2 * Math.PI * frequency * index) / decoded.sampleRate;
        real += samples[index]! * Math.cos(phase);
        imaginary += samples[index]! * Math.sin(phase);
      }
      return (2 * Math.hypot(real, imaginary)) / sampleCount;
    });
    const result = { duration: decoded.duration, frequency: crossings / decoded.duration, rms: Math.sqrt(squares / samples.length), amplitudes };
    await context.close();
    return result;
  }, { values: [...bytes], frequencies: frequenciesHz });
}

async function audioChannelSignals(page: Page, bytes: Buffer, frequenciesHz: number[]): Promise<{
  channelCount: number;
  duration: number;
  amplitudes: number[][];
  channelDifference: number | null;
}> {
  return page.evaluate(async ({ values, frequencies }) => {
    const context = new AudioContext();
    const decoded = await context.decodeAudioData(new Uint8Array(values).buffer);
    const channelData = Array.from({ length: decoded.numberOfChannels }, (_, channel) => decoded.getChannelData(channel));
    const sampleCount = Math.min(decoded.sampleRate, ...channelData.map((samples) => samples.length));
    const amplitudes = channelData.map((samples) => frequencies.map((frequency) => {
      let real = 0;
      let imaginary = 0;
      for (let index = 0; index < sampleCount; index += 1) {
        const phase = (2 * Math.PI * frequency * index) / decoded.sampleRate;
        real += samples[index]! * Math.cos(phase);
        imaginary += samples[index]! * Math.sin(phase);
      }
      return (2 * Math.hypot(real, imaginary)) / sampleCount;
    }));
    const channelDifference = channelData.length < 2
      ? null
      : Math.sqrt(channelData[0]!.slice(0, sampleCount).reduce((sum, sample, index) => sum + (sample - channelData[1]![index]!) ** 2, 0) / sampleCount);
    const result = { channelCount: decoded.numberOfChannels, duration: decoded.duration, amplitudes, channelDifference };
    await context.close();
    return result;
  }, { values: [...bytes], frequencies: frequenciesHz });
}

async function audioSectionFrequencies(page: Page, bytes: Buffer, sectionCount: number): Promise<{ duration: number; frequencies: number[] }> {
  return page.evaluate(async ({ values, sections }) => {
    const context = new AudioContext();
    const decoded = await context.decodeAudioData(new Uint8Array(values).buffer);
    const samples = decoded.getChannelData(0);
    const sectionSeconds = decoded.duration / sections;
    const windowSeconds = sectionSeconds * 0.6;
    const frequencies = Array.from({ length: sections }, (_, section) => {
      const start = Math.floor((section * sectionSeconds + sectionSeconds * 0.2) * decoded.sampleRate);
      const count = Math.floor(windowSeconds * decoded.sampleRate);
      let crossings = 0;
      for (let index = start + 1; index < start + count; index += 1) {
        if (samples[index - 1]! <= 0 && samples[index]! > 0) {
          crossings += 1;
        }
      }
      return crossings / (count / decoded.sampleRate);
    });
    const result = { duration: decoded.duration, frequencies };
    await context.close();
    return result;
  }, { values: [...bytes], sections: sectionCount });
}

async function audioWindowRms(page: Page, bytes: Buffer, windows: { start: number; end: number }[]): Promise<number[]> {
  return page.evaluate(async ({ values, ranges }) => {
    const context = new AudioContext();
    const decoded = await context.decodeAudioData(new Uint8Array(values).buffer);
    const samples = decoded.getChannelData(0);
    const rms = ranges.map(({ start, end }) => {
      const first = Math.floor(start * decoded.sampleRate);
      const last = Math.min(samples.length, Math.floor(end * decoded.sampleRate));
      let squares = 0;
      for (let index = first; index < last; index += 1) {
        squares += samples[index]! * samples[index]!;
      }
      return Math.sqrt(squares / (last - first));
    });
    await context.close();
    return rms;
  }, { values: [...bytes], ranges: windows });
}

async function audioToneAndNoise(page: Page, bytes: Buffer, frequencyHz: number): Promise<{
  duration: number;
  toneRms: number;
  noiseRms: number;
  snrDb: number;
}> {
  return page.evaluate(async ({ values, frequency }) => {
    const context = new AudioContext();
    const decoded = await context.decodeAudioData(new Uint8Array(values).buffer);
    const samples = decoded.getChannelData(0);
    let real = 0;
    let imaginary = 0;
    for (let index = 0; index < samples.length; index += 1) {
      const phase = (2 * Math.PI * frequency * index) / decoded.sampleRate;
      real += samples[index]! * Math.cos(phase);
      imaginary += samples[index]! * Math.sin(phase);
    }
    const cosineAmplitude = (2 * real) / samples.length;
    const sineAmplitude = (2 * imaginary) / samples.length;
    let noiseSquares = 0;
    for (let index = 0; index < samples.length; index += 1) {
      const phase = (2 * Math.PI * frequency * index) / decoded.sampleRate;
      const fittedTone = cosineAmplitude * Math.cos(phase) + sineAmplitude * Math.sin(phase);
      noiseSquares += (samples[index]! - fittedTone) ** 2;
    }
    const toneRms = Math.hypot(cosineAmplitude, sineAmplitude) / Math.sqrt(2);
    const noiseRms = Math.sqrt(noiseSquares / samples.length);
    const result = { duration: decoded.duration, toneRms, noiseRms, snrDb: 20 * Math.log10(toneRms / noiseRms) };
    await context.close();
    return result;
  }, { values: [...bytes], frequency: frequencyHz });
}

async function recordedVideoFixture(page: Page, width = 32, height = 32, backgroundColors: [string, string] = ['#e5523f', '#185abc'], pattern = false, ticksPerColor = 1): Promise<{ mimeType: string; bytes: Buffer }> {
  const result = await page.evaluate(async ({ width, height, colors, patterned, hold }) => {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d')!;
    const stream = canvas.captureStream(10);
    const mp4Type = 'video/mp4;codecs=avc1.42E01E';
    const webmType = MediaRecorder.isTypeSupported('video/webm;codecs=vp8') ? 'video/webm;codecs=vp8' : 'video/webm';
    const mimeType = MediaRecorder.isTypeSupported(mp4Type) ? mp4Type : webmType;
    const recorder = new MediaRecorder(stream, { mimeType });
    const chunks: Blob[] = [];
    recorder.addEventListener('dataavailable', (event) => {
      if (event.data.size > 0) {
        chunks.push(event.data);
      }
    });
    let frame = 0;
    const drawFrame = () => {
      const phase = Math.floor(frame++ / hold) % 2;
      if (patterned) {
        for (let y = 0; y < height; y += 8) {
          for (let x = 0; x < width; x += 8) {
            context.fillStyle = (x / 8 + y / 8) % 2 ? colors[phase]! : colors[1 - phase]!;
            context.fillRect(x, y, 8, 8);
          }
        }
      }
      else {
        context.fillStyle = colors[phase]!;
        context.fillRect(0, 0, width, height);
      }
      context.fillStyle = '#00ff00';
      context.fillRect(0, 0, width / 4, height / 2);
    };
    drawFrame();
    const timer = window.setInterval(drawFrame, 100);
    const stopped = new Promise<void>((resolve) => recorder.addEventListener('stop', () => resolve(), { once: true }));
    recorder.start();
    await new Promise((resolve) => window.setTimeout(resolve, 2_000));
    recorder.stop();
    await stopped;
    window.clearInterval(timer);
    stream.getTracks().forEach((track) => track.stop());
    const bytes = new Uint8Array(await new Blob(chunks, { type: recorder.mimeType }).arrayBuffer());
    return { mimeType: recorder.mimeType, bytes: Array.from(bytes) };
  }, { width, height, colors: backgroundColors, patterned: pattern, hold: ticksPerColor });
  return { mimeType: result.mimeType, bytes: Buffer.from(result.bytes) };
}

async function recordedJitterVideoFixture(page: Page): Promise<{ mimeType: string; bytes: Buffer }> {
  const result = await page.evaluate(async () => {
    const width = 320;
    const height = 180;
    const shifts = [0, 6, 0, -6];
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d')!;
    const stream = canvas.captureStream(10);
    const mp4Type = 'video/mp4;codecs=avc1.42E01E';
    const webmType = MediaRecorder.isTypeSupported('video/webm;codecs=vp8') ? 'video/webm;codecs=vp8' : 'video/webm';
    const mimeType = MediaRecorder.isTypeSupported(mp4Type) ? mp4Type : webmType;
    const recorder = new MediaRecorder(stream, { mimeType });
    const chunks: Blob[] = [];
    recorder.addEventListener('dataavailable', (event) => {
      if (event.data.size > 0) {
        chunks.push(event.data);
      }
    });
    let frame = 0;
    const drawFrame = () => {
      const shift = shifts[frame++ % shifts.length]!;
      context.fillStyle = '#808080';
      context.fillRect(0, 0, width, height);
      context.save();
      context.translate(shift, 0);
      // Irregular grays: a repeating pattern matches itself at several offsets and misleads any motion search.
      let seed = 1;
      for (let y = 0; y < height; y += 8) {
        for (let x = 0; x < width; x += 8) {
          seed = (seed * 48271) % 2147483647;
          const level = 32 + (seed % 192);
          context.fillStyle = `rgb(${level}, ${level}, ${level})`;
          context.fillRect(x, y, 8, 8);
        }
      }
      context.fillStyle = '#ff0000';
      context.fillRect(140, 70, 24, 24);
      context.restore();
    };
    drawFrame();
    const timer = window.setInterval(drawFrame, 100);
    const stopped = new Promise<void>((resolve) => recorder.addEventListener('stop', () => resolve(), { once: true }));
    recorder.start();
    await new Promise((resolve) => window.setTimeout(resolve, 2_100));
    recorder.stop();
    await stopped;
    window.clearInterval(timer);
    stream.getTracks().forEach((track) => track.stop());
    const bytes = new Uint8Array(await new Blob(chunks, { type: recorder.mimeType }).arrayBuffer());
    return { mimeType: recorder.mimeType, bytes: Array.from(bytes) };
  });
  return { mimeType: result.mimeType, bytes: Buffer.from(result.bytes) };
}

async function decodedVideo(page: Page, bytes: Buffer): Promise<{ width: number; height: number; duration: number; corners: number[][] }> {
  return page.evaluate(async (source) => {
    const video = document.createElement('video');
    video.muted = true;
    video.preload = 'auto';
    const metadata = new Promise<void>((resolve, reject) => {
      video.addEventListener('loadedmetadata', () => resolve(), { once: true });
      video.addEventListener('error', () => reject(new Error('The browser could not read the converted video')), { once: true });
    });
    video.src = source;
    await metadata;
    await new Promise<void>((resolve) => {
      video.addEventListener('seeked', () => resolve(), { once: true });
      video.currentTime = Math.min(0.2, video.duration / 2);
    });
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const context = canvas.getContext('2d')!;
    let frame: ImageBitmap | undefined;
    for (let attempt = 0; attempt < 40 && !frame; attempt += 1) {
      if (video.readyState >= 2) {
        try {
          frame = await createImageBitmap(video);
        }
        catch (_) {
          // The decoder can still be handing over the frame right after `seeked`.
        }
      }
      if (!frame) {
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
    }
    if (!frame) {
      throw new Error('The browser did not decode a video frame in time');
    }
    context.drawImage(frame, 0, 0);
    frame.close();
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
    const points = [[5, 5], [canvas.width - 5, 5], [5, canvas.height - 5], [canvas.width - 5, canvas.height - 5]];
    const corners = points.map(([x, y]) => {
      const start = (y * canvas.width + x) * 4;
      return Array.from(pixels.slice(start, start + 4));
    });
    return { width: video.videoWidth, height: video.videoHeight, duration: video.duration, corners };
  }, `data:video/mp4;base64,${bytes.toString('base64')}`);
}

async function decodedVideoCornerFrames(page: Page, bytes: Buffer, seconds: number[]): Promise<{
  width: number;
  height: number;
  duration: number;
  frames: number[][][];
}> {
  return page.evaluate(async ({ source, sampleTimes }) => {
    const video = document.createElement('video');
    video.muted = true;
    video.preload = 'auto';
    const metadata = new Promise<void>((resolve, reject) => {
      video.addEventListener('loadedmetadata', () => resolve(), { once: true });
      video.addEventListener('error', () => reject(new Error('The browser could not read the converted video')), { once: true });
    });
    video.src = source;
    await metadata;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const context = canvas.getContext('2d')!;
    const points = [[5, 5], [canvas.width - 5, canvas.height - 5]];
    const frames: number[][][] = [];
    for (const requestedTime of sampleTimes) {
      const time = Math.min(requestedTime, Math.max(0, video.duration - 0.05));
      const seeked = new Promise<void>((resolve) => video.addEventListener('seeked', () => resolve(), { once: true }));
      video.currentTime = time;
      await seeked;
      // Drawing the element right after `seeked` can paint nothing yet; a bitmap holds the decoded frame.
      let frame: ImageBitmap | undefined;
      for (let attempt = 0; attempt < 40 && !frame; attempt += 1) {
        if (video.readyState >= 2) {
          try {
            frame = await createImageBitmap(video);
          }
          catch (_) {
            // The decoder can still be handing over the frame right after `seeked`.
          }
        }
        if (!frame) {
          await new Promise((resolve) => setTimeout(resolve, 100));
        }
      }
      if (!frame) {
        throw new Error('The browser did not decode a video frame in time');
      }
      context.drawImage(frame, 0, 0);
      frame.close();
      const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
      frames.push(points.map(([x, y]) => {
        const start = (y * canvas.width + x) * 4;
        return Array.from(pixels.slice(start, start + 4));
      }));
    }
    return { width: video.videoWidth, height: video.videoHeight, duration: video.duration, frames };
  }, { source: `data:video/mp4;base64,${bytes.toString('base64')}`, sampleTimes: seconds });
}

async function mediaTrackCounts(page: Page, bytes: Buffer): Promise<{ audio: number; video: number }> {
  return page.evaluate(async (source) => {
    const video = document.createElement('video');
    video.preload = 'auto';
    video.muted = true;
    const metadata = new Promise<void>((resolve, reject) => {
      video.addEventListener('loadedmetadata', () => resolve(), { once: true });
      video.addEventListener('error', () => reject(new Error('The browser could not read the converted video')), { once: true });
    });
    video.src = source;
    await metadata;
    const stream = (video as HTMLVideoElement & { captureStream: () => MediaStream }).captureStream();
    await video.play();
    await new Promise<void>((resolve) => video.requestVideoFrameCallback(() => resolve()));
    const counts = { audio: stream.getAudioTracks().length, video: stream.getVideoTracks().length };
    video.pause();
    stream.getTracks().forEach((track) => track.stop());
    return counts;
  }, `data:video/mp4;base64,${bytes.toString('base64')}`);
}

async function decodedVideoPointSamples(page: Page, bytes: Buffer, seconds: number[], points: [number, number][]): Promise<{
  width: number;
  height: number;
  duration: number;
  samples: number[][][];
}> {
  return page.evaluate(async ({ source, sampleTimes, locations }) => {
    const video = document.createElement('video');
    video.muted = true;
    video.preload = 'auto';
    const metadata = new Promise<void>((resolve, reject) => {
      video.addEventListener('loadedmetadata', () => resolve(), { once: true });
      video.addEventListener('error', () => reject(new Error('The browser could not read the converted video')), { once: true });
    });
    video.src = source;
    await metadata;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const context = canvas.getContext('2d')!;
    const samples: number[][][] = [];
    for (const requestedTime of sampleTimes) {
      const time = Math.min(requestedTime, Math.max(0, video.duration - 0.05));
      const seeked = new Promise<void>((resolve) => video.addEventListener('seeked', () => resolve(), { once: true }));
      video.currentTime = time;
      await seeked;
      let frame: ImageBitmap | undefined;
      for (let attempt = 0; attempt < 40 && !frame; attempt += 1) {
        if (video.readyState >= 2) {
          try {
            frame = await createImageBitmap(video);
          }
          catch (_) {
            // The decoder can still be handing over the frame right after `seeked`.
          }
        }
        if (!frame) {
          await new Promise((resolve) => setTimeout(resolve, 100));
        }
      }
      if (!frame) {
        throw new Error('The browser did not decode a video frame in time');
      }
      context.drawImage(frame, 0, 0);
      frame.close();
      const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
      samples.push(locations.map(([x, y]) => {
        const start = (y * canvas.width + x) * 4;
        return Array.from(pixels.slice(start, start + 4));
      }));
    }
    return { width: video.videoWidth, height: video.videoHeight, duration: video.duration, samples };
  }, { source: `data:video/mp4;base64,${bytes.toString('base64')}`, sampleTimes: seconds, locations: points });
}

async function decodedVideoRedCentroids(page: Page, bytes: Buffer, seconds: number[], mimeType = 'video/mp4'): Promise<{
  width: number;
  height: number;
  duration: number;
  centroids: [number, number][];
}> {
  return page.evaluate(async ({ source, sampleTimes }) => {
    const video = document.createElement('video');
    video.muted = true;
    video.preload = 'auto';
    const metadata = new Promise<void>((resolve, reject) => {
      video.addEventListener('loadedmetadata', () => resolve(), { once: true });
      video.addEventListener('error', () => reject(new Error('The browser could not read the converted video')), { once: true });
    });
    video.src = source;
    await metadata;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const context = canvas.getContext('2d')!;
    const centroids: [number, number][] = [];
    for (const requestedTime of sampleTimes) {
      const time = Math.min(requestedTime, Math.max(0, video.duration - 0.05));
      const seeked = new Promise<void>((resolve) => video.addEventListener('seeked', () => resolve(), { once: true }));
      video.currentTime = time;
      await seeked;
      let frame: ImageBitmap | undefined;
      for (let attempt = 0; attempt < 40 && !frame; attempt += 1) {
        if (video.readyState >= 2) {
          try {
            frame = await createImageBitmap(video);
          }
          catch (_) {
            // The decoder can still be handing over the frame right after `seeked`.
          }
        }
        if (!frame) {
          await new Promise((resolve) => setTimeout(resolve, 100));
        }
      }
      if (!frame) {
        throw new Error('The browser did not decode a video frame in time');
      }
      context.drawImage(frame, 0, 0);
      frame.close();
      const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
      let xTotal = 0;
      let yTotal = 0;
      let count = 0;
      for (let y = 24; y < canvas.height - 24; y += 1) {
        for (let x = 24; x < canvas.width - 24; x += 1) {
          const start = (y * canvas.width + x) * 4;
          if (pixels[start]! > 140 && pixels[start]! > pixels[start + 1]! * 1.5 && pixels[start]! > pixels[start + 2]! * 1.5) {
            xTotal += x;
            yTotal += y;
            count += 1;
          }
        }
      }
      if (count === 0) {
        throw new Error('The known red marker was not found in the video frame');
      }
      centroids.push([xTotal / count, yTotal / count]);
    }
    return { width: video.videoWidth, height: video.videoHeight, duration: video.duration, centroids };
  }, { source: `data:${mimeType.split(';')[0]};base64,${bytes.toString('base64')}`, sampleTimes: seconds });
}

function rgbaDistance(first: number[], second: number[]): number {
  return Math.max(...first.slice(0, 3).map((channel, index) => Math.abs(channel - second[index]!)));
}

async function recordedMp4Fixture(page: Page, testInfo: TestInfo, audio = sineWav(), width = 64, height = 32, backgroundColors?: [string, string], pattern = false, ticksPerColor = 1): Promise<Buffer> {
  const video = await recordedVideoFixture(page, width, height, backgroundColors, pattern, ticksPerColor);
  const extension = video.mimeType.startsWith('video/mp4') ? 'mp4' : 'webm';
  await page.goto('/video-add-audio');
  await uploadFiles(page, '[data-test="file-input"]', { name: `lane-a-trim-source.${extension}`, mimeType: video.mimeType, buffer: video.bytes });
  await uploadFiles(page, '[data-kind="secondFile"] input[type="file"]', { name: 'lane-a-trim-tone.wav', mimeType: 'audio/wav', buffer: audio });
  await expect(page.locator('[data-test="run"]')).toBeEnabled();
  await page.locator('[data-test="run"]').click();
  return downloadResult(page, testInfo, 'lane-a-trim-source-with-audio.mp4');
}

function epubFile(bytes: Buffer, path: string): string {
  const file = unzipSync(new Uint8Array(bytes))[path];
  return file ? strFromU8(file) : '';
}

async function pdfPages(bytes: Buffer): Promise<{ size: [number, number]; text: string; operatorCount: number }[]> {
  const document = await getDocument({ data: new Uint8Array(bytes) }).promise;
  try {
    const pages: { size: [number, number]; text: string; operatorCount: number }[] = [];
    for (let number = 1; number <= document.numPages; number += 1) {
      const page = await document.getPage(number);
      const text = await page.getTextContent();
      const operators = await page.getOperatorList();
      pages.push({
        size: [page.view[2]! - page.view[0]!, page.view[3]! - page.view[1]!],
        text: text.items.map((item) => ('str' in item ? item.str : '')).join(' '),
        operatorCount: operators.fnArray.length,
      });
    }
    return pages;
  }
  finally {
    await document.destroy();
  }
}

async function pdfImageSamples(bytes: Buffer, points: [number, number][]): Promise<number[][]> {
  const document = await getDocument({ data: new Uint8Array(bytes), isOffscreenCanvasSupported: false }).promise;
  try {
    const page = await document.getPage(1);
    const operators = await page.getOperatorList();
    type PdfImage = { width: number; height: number; data?: ArrayLike<number> | null };
    type PdfObjectStore = { get: (id: string, callback: (image: PdfImage) => void) => void };
    const pageObjects = page as unknown as {
      objs: PdfObjectStore;
      commonObjs: PdfObjectStore;
    };
    for (let index = 0; index < operators.fnArray.length; index += 1) {
      if (operators.fnArray[index] !== OPS.paintImageXObject) {
        continue;
      }
      const id = operators.argsArray[index]?.[0];
      if (typeof id !== 'string') {
        continue;
      }
      const store = id.startsWith('g_') ? pageObjects.commonObjs : pageObjects.objs;
      const image = await new Promise<PdfImage>((resolve) => store.get(id, resolve));
      if (!image.data || image.width <= 0 || image.height <= 0) {
        continue;
      }
      const channels = image.data.length / (image.width * image.height);
      if (channels !== 3 && channels !== 4) {
        continue;
      }
      const samples = points.map(([x, y]) => {
        const offset = (y * image.width + x) * channels;
        if (x < 0 || y < 0 || x >= image.width || y >= image.height || offset + channels > image.data!.length) {
          return [];
        }
        return [image.data![offset]!, image.data![offset + 1]!, image.data![offset + 2]!, channels === 4 ? image.data![offset + 3]! : 255];
      });
      if (samples.every((sample) => sample.length === 4)) {
        return samples;
      }
    }
    return points.map(() => []);
  }
  finally {
    await document.destroy();
  }
}

async function pdfImagePlacement(bytes: Buffer, pageNumber = 1): Promise<[number, number, number, number] | undefined> {
  const document = await getDocument({ data: new Uint8Array(bytes) }).promise;
  try {
    const page = await document.getPage(pageNumber);
    const operators = await page.getOperatorList();
    type Matrix = [number, number, number, number, number, number];
    const stack: Matrix[] = [];
    let matrix: Matrix = [1, 0, 0, 1, 0, 0];
    for (let index = 0; index < operators.fnArray.length; index += 1) {
      const operator = operators.fnArray[index];
      if (operator === OPS.save) {
        stack.push([...matrix]);
      }
      else if (operator === OPS.restore) {
        matrix = stack.pop() ?? [1, 0, 0, 1, 0, 0];
      }
      else if (operator === OPS.transform) {
        const [a, b, c, d, e, f] = operators.argsArray[index] as Matrix;
        const [currentA, currentB, currentC, currentD, currentE, currentF] = matrix;
        matrix = [
          currentA * a! + currentC * b!,
          currentB * a! + currentD * b!,
          currentA * c! + currentC * d!,
          currentB * c! + currentD * d!,
          currentA * e! + currentC * f! + currentE,
          currentB * e! + currentD * f! + currentF,
        ];
      }
      else if (operator === OPS.paintImageXObject) {
        const [a, b, c, d, left, bottom] = matrix;
        return [left, bottom, Math.hypot(a, b), Math.hypot(c, d)];
      }
    }
    return undefined;
  }
  finally {
    await document.destroy();
  }
}

async function expectAnnouncedError(page: Page, message: string, timeout?: number) {
  await expect(page.locator('[data-test="run-alert"]')).toContainText(message, timeout === undefined ? undefined : { timeout });
}

async function pngSamples(page: Page, bytes: Buffer, points: [number, number][]): Promise<number[][]> {
  return page.evaluate(async ({ dataUrl, samples }) => {
    const image = new Image();
    image.src = dataUrl;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const context = canvas.getContext('2d')!;
    context.drawImage(image, 0, 0);
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
    return samples.map(([x, y]) => {
      const start = (y * canvas.width + x) * 4;
      return Array.from(pixels.slice(start, start + 4));
    });
  }, { dataUrl: `data:image/png;base64,${bytes.toString('base64')}`, samples: points });
}

async function decodedRaster(page: Page, dataUrl: string): Promise<{ width: number; height: number; pixels: number[] }> {
  return page.evaluate(async (source) => {
    const image = new Image();
    image.src = source;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const context = canvas.getContext('2d')!;
    context.drawImage(image, 0, 0);
    return { width: image.width, height: image.height, pixels: Array.from(context.getImageData(0, 0, image.width, image.height).data) };
  }, dataUrl);
}

function pngDimensions(bytes: Buffer): [number, number] {
  return [bytes.readUInt32BE(16), bytes.readUInt32BE(20)];
}

interface LaneAGifFrame {
  delay: number;
  dims: { left: number; top: number; width: number; height: number };
  patch: Uint8ClampedArray;
}

function decodedGif(bytes: Buffer): { width: number; height: number; frames: LaneAGifFrame[] } {
  const data = new Uint8Array(bytes);
  const parsed = parseGIF(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer);
  return { width: parsed.lsd.width, height: parsed.lsd.height, frames: decompressFrames(parsed, true) as LaneAGifFrame[] };
}

function decodedGifCenterPixels(bytes: Buffer): { width: number; height: number; delays: number[]; pixels: number[][] } {
  const gif = decodedGif(bytes);
  const x = Math.floor(gif.width / 2);
  const y = Math.floor(gif.height / 2);
  let current = [0, 0, 0, 0];
  const pixels = gif.frames.map((frame) => {
    if (x >= frame.dims.left && x < frame.dims.left + frame.dims.width && y >= frame.dims.top && y < frame.dims.top + frame.dims.height) {
      const offset = ((y - frame.dims.top) * frame.dims.width + x - frame.dims.left) * 4;
      const pixel = Array.from(frame.patch.slice(offset, offset + 4));
      if (pixel[3] !== 0) {
        current = pixel;
      }
    }
    return [...current];
  });
  return { width: gif.width, height: gif.height, delays: gif.frames.map((frame) => frame.delay), pixels };
}

// GIF encoders in ffmpeg dither colours to a fixed palette (for example 128 grey splits into blue/yellow tones), so
// whole-frame averages are compared when the exact RGB value is not representable in that palette.
function decodedGifFrameMean(bytes: Buffer, frameIndex: number): number[] {
  const frame = decodedGif(bytes).frames[frameIndex]!;
  let red = 0;
  let green = 0;
  let blue = 0;
  let count = 0;
  for (let offset = 0; offset < frame.patch.length; offset += 4) {
    if (frame.patch[offset + 3] === 0) {
      continue;
    }
    red += frame.patch[offset]!;
    green += frame.patch[offset + 1]!;
    blue += frame.patch[offset + 2]!;
    count += 1;
  }
  return [red / count, green / count, blue / count];
}

interface LaneAWebpFrame {
  width: number;
  height: number;
  duration: number;
  x: number;
  y: number;
  data: Buffer;
}

function decodedAnimatedWebp(bytes: Buffer): { width: number; height: number; loop: number; frames: LaneAWebpFrame[] } {
  if (bytes.toString('ascii', 0, 4) !== 'RIFF' || bytes.toString('ascii', 8, 12) !== 'WEBP') {
    throw new Error('The output is not a WebP file');
  }
  let width = 0;
  let height = 0;
  let loop = -1;
  const frames: LaneAWebpFrame[] = [];
  for (let offset = 12; offset + 8 <= bytes.length;) {
    const type = bytes.toString('ascii', offset, offset + 4);
    const size = bytes.readUInt32LE(offset + 4);
    const start = offset + 8;
    const end = start + size;
    if (end > bytes.length) {
      break;
    }
    if (type === 'VP8X' && size >= 10) {
      width = bytes.readUIntLE(start + 4, 3) + 1;
      height = bytes.readUIntLE(start + 7, 3) + 1;
    }
    else if (type === 'ANIM' && size >= 6) {
      loop = bytes.readUInt16LE(start + 4);
    }
    else if (type === 'ANMF' && size >= 16) {
      frames.push({
        x: bytes.readUIntLE(start, 3) * 2,
        y: bytes.readUIntLE(start + 3, 3) * 2,
        width: bytes.readUIntLE(start + 6, 3) + 1,
        height: bytes.readUIntLE(start + 9, 3) + 1,
        duration: bytes.readUIntLE(start + 12, 3),
        data: bytes.subarray(start + 16, end),
      });
    }
    offset = end + size % 2;
  }
  return { width, height, loop, frames };
}

function stillWebpDataUrl(frame: LaneAWebpFrame): string {
  const contents = Buffer.concat([Buffer.from('WEBP'), frame.data]);
  const file = Buffer.alloc(contents.length + 8);
  file.write('RIFF', 0);
  file.writeUInt32LE(contents.length, 4);
  contents.copy(file, 8);
  return `data:image/webp;base64,${file.toString('base64')}`;
}

interface LaneAMp4Box {
  type: string;
  payload: number;
  end: number;
}

function mp4Children(bytes: Buffer, start: number, end: number): LaneAMp4Box[] {
  const boxes: LaneAMp4Box[] = [];
  for (let offset = start; offset + 8 <= end;) {
    const shortSize = bytes.readUInt32BE(offset);
    const type = bytes.toString('ascii', offset + 4, offset + 8);
    const header = shortSize === 1 ? 16 : 8;
    const size = shortSize === 1
      ? bytes.readUInt32BE(offset + 8) * 0x1_0000_0000 + bytes.readUInt32BE(offset + 12)
      : shortSize === 0 ? end - offset : shortSize;
    if (size < header || offset + size > end) {
      break;
    }
    boxes.push({ type, payload: offset + header, end: offset + size });
    offset += size;
  }
  return boxes;
}

function videoTrackTiming(bytes: Buffer): { frames: number; fps: number; duration: number } {
  const movie = mp4Children(bytes, 0, bytes.length).find((box) => box.type === 'moov');
  if (!movie) {
    throw new Error('The MP4 has no movie box');
  }
  for (const track of mp4Children(bytes, movie.payload, movie.end).filter((box) => box.type === 'trak')) {
    const media = mp4Children(bytes, track.payload, track.end).find((box) => box.type === 'mdia');
    if (!media) {
      continue;
    }
    const mediaChildren = mp4Children(bytes, media.payload, media.end);
    const handler = mediaChildren.find((box) => box.type === 'hdlr');
    if (!handler || bytes.toString('ascii', handler.payload + 8, handler.payload + 12) !== 'vide') {
      continue;
    }
    const header = mediaChildren.find((box) => box.type === 'mdhd');
    const information = mediaChildren.find((box) => box.type === 'minf');
    const table = information
      ? mp4Children(bytes, information.payload, information.end).find((box) => box.type === 'stbl')
      : undefined;
    if (!header || !table) {
      continue;
    }
    const version = bytes[header.payload]!;
    const timescaleOffset = header.payload + (version === 1 ? 20 : 12);
    const timescale = bytes.readUInt32BE(timescaleOffset);
    const stts = mp4Children(bytes, table.payload, table.end).find((box) => box.type === 'stts');
    if (!stts || timescale === 0) {
      continue;
    }
    const entryCount = bytes.readUInt32BE(stts.payload + 4);
    let frames = 0;
    let ticks = 0;
    for (let entry = 0; entry < entryCount; entry += 1) {
      const offset = stts.payload + 8 + entry * 8;
      const count = bytes.readUInt32BE(offset);
      const delta = bytes.readUInt32BE(offset + 4);
      frames += count;
      ticks += count * delta;
    }
    const duration = ticks / timescale;
    return { frames, fps: frames / duration, duration };
  }
  throw new Error('The MP4 has no timed video track');
}

function mp4SubtitleLanguages(bytes: Buffer): string[] {
  const movie = mp4Children(bytes, 0, bytes.length).find((box) => box.type === 'moov');
  if (!movie) {
    throw new Error('The MP4 has no movie box');
  }
  const languages: string[] = [];
  for (const track of mp4Children(bytes, movie.payload, movie.end).filter((box) => box.type === 'trak')) {
    const media = mp4Children(bytes, track.payload, track.end).find((box) => box.type === 'mdia');
    if (!media) {
      continue;
    }
    const children = mp4Children(bytes, media.payload, media.end);
    const handler = children.find((box) => box.type === 'hdlr');
    const header = children.find((box) => box.type === 'mdhd');
    const handlerType = handler ? bytes.toString('ascii', handler.payload + 8, handler.payload + 12) : '';
    if (!header || !['text', 'sbtl', 'subt'].includes(handlerType)) {
      continue;
    }
    const languageOffset = header.payload + (bytes[header.payload] === 1 ? 32 : 20);
    const packed = bytes.readUInt16BE(languageOffset);
    languages.push(String.fromCharCode(((packed >> 10) & 0x1f) + 0x60, ((packed >> 5) & 0x1f) + 0x60, (packed & 0x1f) + 0x60));
  }
  return languages;
}

function id3Frames(bytes: Buffer): Map<string, Buffer> {
  const frames = new Map<string, Buffer>();
  if (bytes.toString('ascii', 0, 3) !== 'ID3' || bytes.length < 10) {
    return frames;
  }
  const tagSize = ((bytes[6]! & 0x7f) << 21) | ((bytes[7]! & 0x7f) << 14) | ((bytes[8]! & 0x7f) << 7) | (bytes[9]! & 0x7f);
  const end = Math.min(bytes.length, 10 + tagSize);
  for (let offset = 10; offset + 10 <= end;) {
    const id = bytes.toString('ascii', offset, offset + 4);
    const size = bytes.readUInt32BE(offset + 4);
    if (!/^[A-Z0-9]{4}$/.test(id) || size <= 0 || offset + 10 + size > end) {
      break;
    }
    frames.set(id, bytes.subarray(offset + 10, offset + 10 + size));
    offset += 10 + size;
  }
  return frames;
}

function id3Text(bytes: Buffer, id: string): string {
  const frame = id3Frames(bytes).get(id);
  if (!frame || frame.length < 2) {
    return '';
  }
  const encoding = frame[0] === 1 ? 'utf16le' : 'latin1';
  return frame.subarray(1).toString(encoding).split('\0')[0] ?? '';
}

test.describe('Lane A native file tools: real browser content contracts', () => {
  test('text-files-merge parses the exact output for every separator option', async ({ page }, testInfo) => {
    const expected: Record<string, string> = {
      'New line': 'Lane A alpha\nLane A beta\n',
      'Blank line': 'Lane A alpha\n\nLane A beta\n',
      'File name': '=== lane-a-first.txt ===\nLane A alpha\n\n=== lane-a-second.txt ===\nLane A beta\n',
      Nothing: 'Lane A alphaLane A beta\n',
    };

    for (const separator of Object.keys(expected)) {
      expect(await mergeTextFiles(page, separator, testInfo)).toBe(expected[separator]);
    }
  });

  test('text-files-merge explains an unsupported input type and does not enable conversion', async ({ page }) => {
    await page.goto('/text-files-merge');
    await uploadFiles(page, '[data-test="file-input"]', routeInput('lane-a-invalid.png', 'not an image', 'image/png'));
    await expect(page.getByText('"lane-a-invalid.png" is not an accepted type here and was skipped.')).toBeVisible();
    await expect(page.locator('[data-test="run"]')).toBeDisabled();
  });

  test('vcf-to-csv parses both known contact rows and preserves the UTF-8 BOM', async ({ page }, testInfo) => {
    const vcf = [
      'BEGIN:VCARD',
      'VERSION:3.0',
      'FN:Lane A Contact',
      'N:Contact;Lane A;;;',
      'TEL;TYPE=CELL:+1 555 0100',
      'EMAIL:lane-a@example.test',
      'ORG:Lane A Lab',
      'END:VCARD',
      'BEGIN:VCARD',
      'VERSION:3.0',
      'FN:Second Contact',
      'TEL:555-0101',
      'END:VCARD',
    ].join('\r\n');
    await openAndUpload(page, '/vcf-to-csv', routeInput('lane-a-contacts.vcf', vcf, 'text/vcard'));
    await page.locator('[data-test="run"]').click();
    const bytes = await downloadResult(page, testInfo, 'lane-a-contacts.csv');
    expect(Array.from(bytes.subarray(0, 3))).toEqual([0xef, 0xbb, 0xbf]);
    expect(bytes.subarray(3).toString('utf8')).toBe([
      'Full Name,Last Name,First Name,Phone,Email,Organization',
      '"Lane A Contact","Contact","Lane A","+1 555 0100","lane-a@example.test","Lane A Lab"',
      '"Second Contact","","","555-0101","",""',
    ].join('\n'));
  });

  test('vcf-to-csv explains a VCF with no contact', async ({ page }) => {
    await openAndUpload(page, '/vcf-to-csv', routeInput('lane-a-empty.vcf', 'Lane A has no card', 'text/vcard'));
    await page.locator('[data-test="run"]').click();
    await expectAnnouncedError(page, 'this file has no contact in vCard format.');
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });

  test('docx-to-markdown parses the expected document content in both output formats', async ({ page }, testInfo) => {
    const document = await Packer.toBlob(await markdownDocx('# Lane A title\n\nLane A paragraph.'));
    const buffer = Buffer.from(await document.arrayBuffer());
    await openAndUpload(page, '/docx-to-markdown', {
      name: 'lane-a-document.docx',
      mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      buffer,
    });

    await selectRadio(page, 'Output', 'Markdown');
    await page.locator('[data-test="run"]').click();
    const markdown = (await downloadResult(page, testInfo, 'lane-a-document.md')).toString('utf8');
    expect(markdown).toMatch(/^# Lane A title\s*$/m);
    expect(markdown).toContain('Lane A paragraph.');

    await page.goto('/docx-to-markdown');
    await uploadFiles(page, '[data-test="file-input"]', {
      name: 'lane-a-document.docx',
      mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      buffer,
    });
    await selectRadio(page, 'Output', 'HTML');
    await expect(page.locator('[data-test="run"]')).toBeEnabled();
    await page.locator('[data-test="run"]').click();
    const html = (await downloadResult(page, testInfo, 'lane-a-document.html')).toString('utf8');
    expect(html).toContain('<h1>Lane A title</h1>');
    expect(html).toContain('<p>Lane A paragraph.</p>');
  });

  test('docx-to-markdown explains an invalid DOCX', async ({ page }) => {
    await openAndUpload(page, '/docx-to-markdown', routeInput(
      'lane-a-broken.docx',
      'not a Word package',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    ));
    await page.locator('[data-test="run"]').click();
    await expectAnnouncedError(page, 'Virki could not read this Word file. It may be damaged, protected with a password or an old .doc file.');
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });

  const encodings = [
    { value: 'auto', label: 'Automatic', text: 'Café', bytes: Buffer.from('Café', 'utf8') },
    { value: 'utf-8', label: 'UTF-8', text: 'Café', bytes: Buffer.from('Café', 'utf8') },
    { value: 'windows-1252', label: 'Windows-1252 (Western Europe)', text: 'Café', bytes: Buffer.from([0x43, 0x61, 0x66, 0xe9]) },
    { value: 'windows-1250', label: 'Windows-1250 (Central Europe)', text: 'Café', bytes: Buffer.from([0x43, 0x61, 0x66, 0xe9]) },
    { value: 'windows-1251', label: 'Windows-1251 (Cyrillic)', text: 'Привет', bytes: Buffer.from([0xcf, 0xf0, 0xe8, 0xe2, 0xe5, 0xf2]) },
    { value: 'windows-1256', label: 'Windows-1256 (Arabic)', text: 'سلام', bytes: Buffer.from([0xd3, 0xe1, 0xc7, 0xe3]) },
    { value: 'iso-8859-2', label: 'ISO-8859-2', text: 'Ä', bytes: Buffer.from([0xc4]) },
    { value: 'gb18030', label: 'GB18030 (Chinese)', text: '中', bytes: Buffer.from([0xd6, 0xd0]) },
    { value: 'big5', label: 'Big5 (Chinese)', text: '中', bytes: Buffer.from([0xa4, 0xa4]) },
    { value: 'shift_jis', label: 'Shift JIS (Japanese)', text: 'あ', bytes: Buffer.from([0x82, 0xa0]) },
    { value: 'euc-kr', label: 'EUC-KR (Korean)', text: '가', bytes: Buffer.from([0xb0, 0xa1]) },
  ] as const;

  const subtitleFormats = [
    { value: 'srt', label: 'SRT', extension: 'srt' },
    { value: 'vtt', label: 'WebVTT', extension: 'vtt' },
    { value: 'ass', label: 'ASS', extension: 'ass' },
  ] as const;

  for (const encoding of encodings) {
    for (const format of subtitleFormats) {
      test(`convert-subtitles parses ${encoding.value} input as ${format.value}`, async ({ page }, testInfo) => {
        const prefix = Buffer.from('1\n00:00:01,000 --> 00:00:02,000\n', 'ascii');
        const suffix = Buffer.from('\n', 'ascii');
        const content = Buffer.concat([prefix, encoding.bytes, suffix]);
        await openAndUpload(page, '/convert-subtitles', {
          name: 'lane-a-cues.srt',
          mimeType: 'text/plain',
          buffer: content,
        });
        await selectRadio(page, 'Convert to', format.label);
        await selectOption(page, 'Text encoding', encoding.label);
        await page.locator('[data-test="run"]').click();

        const output = (await downloadResult(page, testInfo, `lane-a-${encoding.value}.${format.extension}`)).toString('utf8');
        const expectedCue = format.value === 'srt'
          ? `1\n00:00:01,000 --> 00:00:02,000\n${encoding.text}\n`
          : format.value === 'vtt'
            ? `WEBVTT\n\n00:00:01.000 --> 00:00:02.000\n${encoding.text}\n`
            : `Dialogue: 0,0:00:01.00,0:00:02.00,Default,,0,0,0,,${encoding.text}`;
        expect(format.value === 'ass' ? output.includes(expectedCue) : output === expectedCue).toBe(true);
      });
    }
  }

  test('convert-subtitles shows a clear error for malformed subtitle content', async ({ page }) => {
    await openAndUpload(page, '/convert-subtitles', routeInput('lane-a-broken.srt', 'Lane A has no cue timing', 'text/plain'));
    await page.locator('[data-test="run"]').click();
    await expectAnnouncedError(page, 'Virki found no subtitle lines in this file.');
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });

  for (const input of [
    { name: 'lane-a-book.md', mimeType: 'text/markdown', content: '# Lane A Markdown title\n\nLane A Markdown body.', expected: 'Lane A Markdown body.' },
    { name: 'lane-a-book.txt', mimeType: 'text/plain', content: 'Lane A plain-text body.', expected: 'Lane A plain-text body.' },
    { name: 'lane-a-book.html', mimeType: 'text/html', content: '<!doctype html><html><body><h1>Lane A HTML title</h1><p>Lane A HTML body.</p></body></html>', expected: 'Lane A HTML body.' },
  ]) {
    test(`to-epub parses the known ${input.mimeType} document content`, async ({ page }, testInfo) => {
      await openAndUpload(page, '/to-epub', routeInput(input.name, input.content, input.mimeType));
      await page.locator('[data-test="run"]').click();
      const bytes = await downloadResult(page, testInfo, `${input.name}.epub`);
      expect(epubFile(bytes, 'mimetype')).toBe('application/epub+zip');
      expect(epubFile(bytes, 'OEBPS/chapter1.xhtml')).toContain(input.expected);
    });
  }

  test('to-epub converts a Word document and keeps its heading and paragraph', async ({ page }, testInfo) => {
    const docx = await Packer.toBlob(await markdownDocx('# Lane A Word title\n\nLane A Word body.'));
    await openAndUpload(page, '/to-epub', {
      name: 'lane-a-word.docx',
      mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      buffer: Buffer.from(await docx.arrayBuffer()),
    });
    await page.locator('[data-test="run"]').click();
    const bytes = await downloadResult(page, testInfo, 'lane-a-word.epub');
    const chapter = epubFile(bytes, 'OEBPS/chapter1.xhtml');
    expect(chapter).toContain('<h1>Lane A Word title</h1>');
    expect(chapter).toContain('Lane A Word body.');
  });

  test('to-epub announces an empty document and offers no output', async ({ page }) => {
    await openAndUpload(page, '/to-epub', routeInput('lane-a-empty.md', '', 'text/markdown'));
    await page.locator('[data-test="run"]').click();
    await expectAnnouncedError(page, 'this document has no text to put in the book.');
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });

  test('to-markdown parses the known PDF and PowerPoint slide content', async ({ page }, testInfo) => {
    const pdf = await pdfFixture([{ title: 'Lane A PDF title', body: 'Lane A PDF body.' }]);
    await openAndUpload(page, '/to-markdown', {
      name: 'lane-a-document.pdf',
      mimeType: 'application/pdf',
      buffer: pdf,
    });
    await page.locator('[data-test="run"]').click();
    const markdown = (await downloadResult(page, testInfo, 'lane-a-pdf.md')).toString('utf8');
    expect(markdown).toBe('Lane A PDF title Lane A PDF body.\n');

    await openAndUpload(page, '/to-markdown', {
      name: 'lane-a-slides.pptx',
      mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      buffer: pptxFixture(),
    });
    await page.locator('[data-test="run"]').click();
    const slide = (await downloadResult(page, testInfo, 'lane-a-slides.md')).toString('utf8');
    expect(slide).toContain('# Lane A slide title');
    expect(slide).toContain('Lane A slide body');
  });

  test('to-markdown announces malformed PDFs and PowerPoint files', async ({ page }) => {
    for (const input of [
      {
        file: routeInput('lane-a-broken.pdf', 'not a PDF', 'application/pdf'),
        error: 'Virki could not read this PDF. It may be damaged or incomplete.',
      },
      {
        file: routeInput('lane-a-broken.pptx', 'not a PowerPoint package', 'application/vnd.openxmlformats-officedocument.presentationml.presentation'),
        error: 'Virki could not read this file as a PowerPoint presentation.',
      },
    ]) {
      await openAndUpload(page, '/to-markdown', input.file);
      await page.locator('[data-test="run"]').click();
      await expectAnnouncedError(page, input.error);
      await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
    }
  });

  test('pdf-to-epub parses one ordered chapter for each known PDF page', async ({ page }, testInfo) => {
    const pdf = await pdfFixture([
      { title: 'Lane A first page', body: 'Lane A first body.' },
      { title: 'Lane A second page', body: 'Lane A second body.' },
    ]);
    await openAndUpload(page, '/pdf-to-epub', { name: 'lane-a-pages.pdf', mimeType: 'application/pdf', buffer: pdf });
    await page.locator('[data-test="run"]').click();
    const bytes = await downloadResult(page, testInfo, 'lane-a-pages.epub');
    const packageFile = epubFile(bytes, 'OEBPS/content.opf');
    const first = epubFile(bytes, 'OEBPS/chapter1.xhtml');
    const second = epubFile(bytes, 'OEBPS/chapter2.xhtml');
    expect(packageFile).toContain('<itemref idref="chapter2"/>');
    expect(first).toContain('Lane A first page');
    expect(first).toContain('Lane A first body.');
    expect(second).toContain('Lane A second page');
    expect(second).toContain('Lane A second body.');
  });

  test('pdf-to-epub announces a PDF without selectable text and offers no output', async ({ page }) => {
    const pdf = await PDFDocument.create();
    pdf.addPage([595, 842]);
    await openAndUpload(page, '/pdf-to-epub', {
      name: 'lane-a-no-text.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from(await pdf.save()),
    });
    await page.locator('[data-test="run"]').click();
    await expectAnnouncedError(page, 'this PDF has no text to put in the book.');
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });

  test('djvu-converter parses PDF and PNG page content at every DPI', async ({ page }, testInfo) => {
    const sizes: [number, number][] = [];
    for (const dpi of [
      { value: 100, label: 'Small file' as const },
      { value: 150, label: 'Normal' as const },
      { value: 300, label: 'Sharp, big file' as const },
    ]) {
      const png = await convertDjvu(page, testInfo, 'PNG images', dpi.label, `lane-a-djvu-${dpi.value}.png`);
      const dimensions = pngDimensions(png);
      const raster = await decodedRaster(page, `data:image/png;base64,${png.toString('base64')}`);
      expect([raster.width, raster.height]).toEqual(dimensions);
      let darkPixels = 0;
      for (let index = 0; index < raster.pixels.length; index += 4) {
        if (raster.pixels[index]! < 128) {
          darkPixels += 1;
        }
      }
      expect(darkPixels).toBeGreaterThan(50);

      const pdf = await convertDjvu(page, testInfo, 'PDF', dpi.label, `lane-a-djvu-${dpi.value}.pdf`);
      const parsed = await pdfPages(pdf);
      expect(parsed).toHaveLength(1);
      expect(parsed[0]!.operatorCount).toBeGreaterThan(0);
      expect(parsed[0]!.size[0] * dpi.value / 72).toBeCloseTo(dimensions[0], 0);
      expect(parsed[0]!.size[1] * dpi.value / 72).toBeCloseTo(dimensions[1], 0);
      const points: [number, number][] = [[0, 0], [Math.floor(dimensions[0] / 2), Math.floor(dimensions[1] / 2)], [dimensions[0] - 1, dimensions[1] - 1]];
      expect(await pdfImageSamples(pdf, points)).toEqual(await pngSamples(page, png, points));
      sizes.push(dimensions);
    }
    expect(sizes[1]![0]).toBeGreaterThan(sizes[0]![0]);
    expect(sizes[2]![0]).toBeGreaterThan(sizes[1]![0]);
  });

  test('djvu-converter explains a file that is not DjVu and offers no output', async ({ page }) => {
    await openAndUpload(page, '/djvu-converter', routeInput('lane-a-broken.djvu', 'not a DjVu document', 'image/vnd.djvu'));
    await page.locator('[data-test="run"]').click();
    await expectAnnouncedError(page, 'Virki could not read this DjVu file.');
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });

  test('pandoc-converter parses every output format and both document options', async ({ page }, testInfo) => {
    test.setTimeout(180_000);
    const marker = 'Lane A unique marker';
    const outputs = [
      { id: 'markdown', label: 'Markdown', binary: false },
      { id: 'gfm', label: 'GitHub Markdown', binary: false },
      { id: 'html', label: 'HTML', binary: false },
      { id: 'docx', label: 'Word (DOCX)', binary: true },
      { id: 'odt', label: 'OpenDocument text (ODT)', binary: true },
      { id: 'epub3', label: 'EPUB e-book', binary: true },
      { id: 'latex', label: 'LaTeX', binary: false },
      { id: 'typst', label: 'Typst', binary: false },
      { id: 'rst', label: 'reStructuredText', binary: false },
      { id: 'org', label: 'Org mode', binary: false },
      { id: 'asciidoc', label: 'AsciiDoc', binary: false },
      { id: 'mediawiki', label: 'MediaWiki', binary: false },
      { id: 'rtf', label: 'Rich Text (RTF)', binary: false },
      { id: 'plain', label: 'Plain text', binary: false },
      { id: 'ipynb', label: 'Jupyter notebook', binary: false },
      { id: 'json', label: 'Pandoc JSON', binary: false },
    ] as const;
    const source = `<h1>${marker}</h1>\n<p>A short paragraph keeps its content.</p>`;
    const sourceName = 'lane-a-source.html';
    const textOf = (bytes: Buffer, binary: boolean) => binary
      ? Object.values(unzipSync(new Uint8Array(bytes))).map((content) => strFromU8(content)).join('\n')
      : bytes.toString('utf8');

    const generated = new Map<string, Buffer>();
    for (const output of outputs) {
      const bytes = await convertPandoc(page, testInfo, sourceName, source, output.label, `lane-a-pandoc-${output.id}.out`);
      generated.set(output.id, bytes);
      expect(bytes.length).toBeGreaterThan(0);
      // Pandoc JSON holds one entry per word and space.
      const text = textOf(bytes, output.binary);
      expect(output.id === 'json' ? text.replaceAll('"},{"t":"Space"},{"t":"Str","c":"', ' ') : text).toContain(marker);
    }

    const fullHtml = await convertPandoc(page, testInfo, sourceName, source, 'HTML', 'lane-a-pandoc-full.html');
    const fragmentHtml = await convertPandoc(page, testInfo, sourceName, source, 'HTML', 'lane-a-pandoc-fragment.html', { standalone: false });
    expect(fullHtml.toString('utf8')).toContain('<!DOCTYPE html>');
    expect(fullHtml.toString('utf8')).toContain(marker);
    expect(fragmentHtml.toString('utf8')).not.toContain('<!DOCTYPE html>');
    expect(fragmentHtml.toString('utf8')).toContain(marker);

    const longParagraph = `**${marker}** ${Array.from({ length: 18 }, (_, index) => `word${index}`).join(' ')}`;
    const unwrapped = await convertPandoc(page, testInfo, 'lane-a-long.md', longParagraph, 'Plain text', 'lane-a-pandoc-unwrapped.txt');
    const wrapped = await convertPandoc(page, testInfo, 'lane-a-long.md', longParagraph, 'Plain text', 'lane-a-pandoc-wrapped.txt', { noWrap: false });
    expect(unwrapped.toString('utf8').trim().split(/\r?\n/)).toHaveLength(1);
    expect(wrapped.toString('utf8').trim().split(/\r?\n/).length).toBeGreaterThan(1);

    for (const from of ['Markdown', 'GitHub Markdown']) {
      // Markdown source: pandoc's plain writer drops raw HTML tags and what they hold.
      const bytes = await convertPandoc(page, testInfo, 'lane-a-source.md', `# ${marker}`, 'Plain text', `lane-a-pandoc-from-${from}.txt`, { from });
      expect(bytes.toString('utf8')).toContain(marker);
    }

    const paragraph = 'A short paragraph keeps its content.';
    const textualSources: { from: string; name: string; content: string; table?: boolean; structure?: string }[] = [
      { from: 'Markdown', name: 'lane-a-from.md', content: `# ${marker}\n\n${paragraph}` },
      { from: 'GitHub Markdown', name: 'lane-a-from-gfm.md', content: `# ${marker}\n\n${paragraph}` },
      { from: 'CommonMark', name: 'lane-a-from-commonmark.md', content: `# ${marker}\n\n${paragraph}` },
      { from: 'HTML', name: 'lane-a-from.html', content: `<h1>${marker}</h1>\n<p>${paragraph}</p>` },
      { from: 'LaTeX', name: 'lane-a-from.tex', content: `\\section{${marker}}\n\n${paragraph}\n` },
      { from: 'reStructuredText', name: 'lane-a-from.rst', content: `${marker}\n${'='.repeat(marker.length)}\n\n${paragraph}\n` },
      { from: 'Org mode', name: 'lane-a-from.org', content: `* ${marker}\n\n${paragraph}\n` },
      { from: 'Textile', name: 'lane-a-from.textile', content: `h1. ${marker}\n\n${paragraph}\n` },
      { from: 'MediaWiki', name: 'lane-a-from.wiki', content: `= ${marker} =\n\n${paragraph}\n` },
      { from: 'Typst', name: 'lane-a-from.typ', content: `= ${marker}\n\n${paragraph}\n` },
      { from: 'CSV table', name: 'lane-a-from.csv', content: `Lane A column,Lane A other\n${marker},Lane A cell\n`, table: true, structure: '<table' },
      { from: 'TSV table', name: 'lane-a-from.tsv', content: `Lane A column\tLane A other\n${marker}\tLane A cell\n`, table: true, structure: '<table' },
      {
        from: 'DocBook',
        name: 'lane-a-from.dbk',
        content: `<?xml version="1.0" encoding="UTF-8"?><article><title>${marker}</title><para>${paragraph}</para></article>`,
      },
      {
        from: 'OPML',
        name: 'lane-a-from.opml',
        content: `<?xml version="1.0" encoding="UTF-8"?><opml version="2.0"><head><title>Lane A outline</title></head><body><outline text="${marker}"><outline text="${paragraph}"/></outline></body></opml>`,
        structure: '<h2',
      },
      {
        from: 'FictionBook (FB2)',
        name: 'lane-a-from.fb2',
        content: `<?xml version="1.0" encoding="utf-8"?><FictionBook xmlns="http://www.gribuser.ru/xml/fictionbook/2.0"><body><section><title><p>${marker}</p></title><p>${paragraph}</p></section></body></FictionBook>`,
        structure: '<h2',
      },
    ];
    for (const input of textualSources) {
      const html = (await convertPandoc(page, testInfo, input.name, input.content, 'HTML', `lane-a-pandoc-from-${input.name}.html`, { from: input.from })).toString('utf8');
      expect(html, input.from).toContain(marker);
      expect(html, input.from).toContain(input.table ? 'Lane A cell' : paragraph);
      expect(html, input.from).toContain(input.structure ?? '<h1');
    }

    const generatedSources = [
      { id: 'docx', from: 'Word (DOCX)', name: 'lane-a-from.docx' },
      { id: 'odt', from: 'OpenDocument text (ODT)', name: 'lane-a-from.odt' },
      { id: 'epub3', from: 'EPUB e-book', name: 'lane-a-from.epub' },
      { id: 'rtf', from: 'Rich Text (RTF)', name: 'lane-a-from.rtf' },
      { id: 'ipynb', from: 'Jupyter notebook', name: 'lane-a-from.ipynb' },
      { id: 'json', from: 'Pandoc JSON', name: 'lane-a-from.json' },
    ];
    for (const input of generatedSources) {
      const bytes = generated.get(input.id);
      expect(bytes, input.id).toBeDefined();
      const html = (await convertPandoc(page, testInfo, input.name, bytes!, 'HTML', `lane-a-pandoc-from-${input.id}.html`, { from: input.from })).toString('utf8');
      expect(html, input.from).toContain(marker);
      expect(html, input.from).toContain(paragraph);
      expect(html, input.from).toContain('<h1');
    }
  });

  test('pandoc-converter explains a file that does not match the chosen source format', async ({ page }) => {
    test.setTimeout(180_000);
    await openAndUpload(page, '/pandoc-converter', routeInput('lane-a-broken.docx', 'not a Word document', 'application/octet-stream'));
    await selectOption(page, 'Convert from', 'Word (DOCX)');
    await selectOption(page, 'Convert to', 'Plain text');
    await page.locator('[data-test="run"]').click();
    await expectAnnouncedError(page, 'Pandoc could not convert this file with the formats you chose.', 120_000);
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });

  test('video-rotate parses every angle and video-flip mirrors the marked corner', async ({ page }, testInfo) => {
    test.setTimeout(120_000);
    const input = await recordedVideoFixture(page, 64, 32);
    const extension = input.mimeType.startsWith('video/mp4') ? 'mp4' : 'webm';
    for (const rotation of [
      { value: '90', label: '90°', width: 32, height: 64, corner: 1 },
      { value: '180', label: '180°', width: 64, height: 32, corner: 3 },
      { value: '270', label: '270°', width: 32, height: 64, corner: 2 },
    ] as const) {
      await openAndUpload(page, '/video-rotate', { name: `lane-a-rotate.${extension}`, mimeType: input.mimeType, buffer: input.bytes });
      await selectRadio(page, 'Turn clockwise', rotation.label);
      await page.locator('[data-test="run"]').click();
      const bytes = await downloadResult(page, testInfo, `lane-a-rotated-${rotation.value}.mp4`);
      const video = await decodedVideo(page, bytes);
      expect([video.width, video.height]).toEqual([rotation.width, rotation.height]);
      expect(Math.abs(video.duration - 2.1)).toBeLessThan(0.35);
      const [red, green, blue] = video.corners[rotation.corner]!;
      expect(green!).toBeGreaterThan(red! + 60);
      expect(green!).toBeGreaterThan(blue! + 60);
    }
    for (const flip of [
      { label: 'Horizontal', corner: 1 },
      { label: 'Vertical', corner: 2 },
    ] as const) {
      await openAndUpload(page, '/video-flip', { name: `lane-a-flip.${extension}`, mimeType: input.mimeType, buffer: input.bytes });
      await selectRadio(page, 'Direction', flip.label);
      await page.locator('[data-test="run"]').click();
      const bytes = await downloadResult(page, testInfo, `lane-a-flipped-${flip.label.toLowerCase()}.mp4`);
      const video = await decodedVideo(page, bytes);
      expect([video.width, video.height]).toEqual([64, 32]);
      const [red, green, blue] = video.corners[flip.corner]!;
      expect(green!).toBeGreaterThan(red! + 60);
      expect(green!).toBeGreaterThan(blue! + 60);
    }

    await page.goto('/video-crop');
    await uploadFiles(page, '[data-test="file-input"]', { name: `lane-a-crop.${extension}`, mimeType: input.mimeType, buffer: input.bytes });
    await expect(page.locator('[data-test="run"]')).toBeEnabled();
    await page.locator('[data-test="run"]').click();
    const cropped = await decodedVideo(page, await downloadResult(page, testInfo, 'lane-a-cropped-video.mp4'));
    expect([cropped.width, cropped.height]).toEqual([50, 26]);
    expect(Math.abs(cropped.duration - 2.1)).toBeLessThan(0.35);
  });

  test('video-trim parses the whole video and selected ranges, and explains an invalid range', async ({ page }, testInfo) => {
    test.setTimeout(120_000);
    const input = await recordedMp4Fixture(page, testInfo);
    const original = await decodedVideo(page, input);
    for (const range of [
      { label: 'whole', value: '0 -', duration: original.duration },
      { label: 'first-second', value: '0 - 1', duration: 1 },
      { label: 'middle-second', value: '0.5 - 1.5', duration: 1 },
    ]) {
      await openAndUpload(page, '/video-trim', { name: 'lane-a-trim-source.mp4', mimeType: 'video/mp4', buffer: input });
      await page.getByRole('textbox', { name: 'Part (start - end)' }).fill(range.value);
      await page.locator('[data-test="run"]').click();
      const bytes = await downloadResult(page, testInfo, `lane-a-trim-${range.label}.mp4`);
      const output = await decodedVideo(page, bytes);
      expect([output.width, output.height]).toEqual([64, 32]);
      expect(Math.abs(output.duration - range.duration)).toBeLessThan(0.25);
    }
    await openAndUpload(page, '/video-trim', { name: 'lane-a-trim-source.mp4', mimeType: 'video/mp4', buffer: input });
    await page.getByRole('textbox', { name: 'Part (start - end)' }).fill('2 - 1');
    await page.locator('[data-test="run"]').click();
    await expectAnnouncedError(page, 'the part you typed is not a time range.');
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });

  test('video-speed parses minimum, default and maximum playback speed', async ({ page }, testInfo) => {
    test.setTimeout(120_000);
    const input = await recordedMp4Fixture(page, testInfo);
    const original = await decodedVideo(page, input);
    for (const speed of [0.25, 2, 4]) {
      await openAndUpload(page, '/video-speed', { name: 'lane-a-speed-source.mp4', mimeType: 'video/mp4', buffer: input });
      await page.getByRole('spinbutton', { name: 'Speed' }).fill(String(speed));
      await page.locator('[data-test="run"]').click();
      const bytes = await downloadResult(page, testInfo, `lane-a-speed-${speed}x.mp4`);
      const output = await decodedVideo(page, bytes);
      expect([output.width, output.height]).toEqual([64, 32]);
      expect(Math.abs(output.duration - original.duration / speed)).toBeLessThan(0.4);
    }
  });

  test('change-fps parses minimum, default and maximum frame rates with preserved duration and audio', async ({ page }, testInfo) => {
    test.setTimeout(240_000);
    const input = await recordedMp4Fixture(page, testInfo);
    const original = await decodedVideo(page, input);
    const originalAudio = await decodedAudio(page, input, [440]);
    for (const fps of [1, 30, 120]) {
      await openAndUpload(page, '/change-fps', { name: 'lane-a-change-fps-source.mp4', mimeType: 'video/mp4', buffer: input });
      if (fps !== 30) {
        await page.getByRole('spinbutton', { name: 'Frames per second' }).fill(String(fps));
      }
      await page.locator('[data-test="run"]').click();
      const bytes = await downloadResult(page, testInfo, `lane-a-change-fps-${fps}.mp4`);
      const timing = videoTrackTiming(bytes);
      expect(Math.abs(timing.fps - fps)).toBeLessThan(0.5);
      expect(Math.abs(timing.duration - original.duration)).toBeLessThan(0.35);
      const video = await decodedVideo(page, bytes);
      expect([video.width, video.height]).toEqual([original.width, original.height]);
      const frames = await decodedVideoCornerFrames(page, bytes, [0.06, 0.16]);
      expect(frames.frames.every((sample) => sample[0]![1]! > sample[0]![0]! + 70)).toBe(true);
      const audio = await decodedAudio(page, bytes, [440]);
      expect(Math.abs(audio.duration - originalAudio.duration)).toBeLessThan(0.25);
      expect(Math.abs(audio.frequency - 440)).toBeLessThan(15);
    }
  });

  test('change-fps explains an unreadable video and offers no output', async ({ page }) => {
    await openAndUpload(page, '/change-fps', routeInput('lane-a-broken-fps.mp4', 'not a video stream', 'video/mp4'));
    await page.locator('[data-test="run"]').click();
    const alert = page.locator('[data-test="run-alert"]');
    await expect(alert).toBeVisible();
    await expect(alert).toHaveText(/\S/);
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });

  test('video-color parses the minimum, default and maximum for every adjustment', async ({ page }, testInfo) => {
    test.setTimeout(300_000);
    const input = await recordedMp4Fixture(page, testInfo);
    const baseline = await decodedVideoCornerFrames(page, input, [0.06]);
    const baselineCorners = baseline.frames[0]!;
    const baselineBackground = baselineCorners[1]!;
    const rgbSpread = (pixel: number[]) => Math.max(...pixel.slice(0, 3)) - Math.min(...pixel.slice(0, 3));
    const luma = (pixel: number[]) => 0.2126 * pixel[0]! + 0.7152 * pixel[1]! + 0.0722 * pixel[2]!;
    const adjustments = [
      { label: 'Brightness', edge: 'minimum', expected: 'dark' },
      { label: 'Brightness', edge: 'default', expected: 'same' },
      { label: 'Brightness', edge: 'maximum', expected: 'bright' },
      { label: 'Contrast', edge: 'minimum', expected: 'gray' },
      { label: 'Contrast', edge: 'default', expected: 'same' },
      { label: 'Contrast', edge: 'maximum', expected: 'strong' },
      { label: 'Colour strength', edge: 'minimum', expected: 'gray' },
      { label: 'Colour strength', edge: 'default', expected: 'same' },
      { label: 'Colour strength', edge: 'maximum', expected: 'vivid' },
      { label: 'Gamma', edge: 'minimum', expected: 'darker' },
      { label: 'Gamma', edge: 'default', expected: 'same' },
      { label: 'Gamma', edge: 'maximum', expected: 'brighter' },
    ] as const;

    for (const adjustment of adjustments) {
      await openAndUpload(page, '/video-color', { name: 'lane-a-color-source.mp4', mimeType: 'video/mp4', buffer: input });
      if (adjustment.edge !== 'default') {
        await page.getByRole('slider', { name: adjustment.label }).press(adjustment.edge === 'minimum' ? 'Home' : 'End');
      }
      await page.locator('[data-test="run"]').click();
      const bytes = await downloadResult(page, testInfo, `lane-a-video-color-${adjustment.label.toLowerCase()}-${adjustment.edge}.mp4`);
      const output = await decodedVideoCornerFrames(page, bytes, [0.06]);
      expect([output.width, output.height]).toEqual([baseline.width, baseline.height]);
      const corners = output.frames[0]!;
      const background = corners[1]!;

      if (adjustment.expected === 'same') {
        for (let corner = 0; corner < baselineCorners.length; corner += 1) {
          expect(rgbaDistance(corners[corner]!, baselineCorners[corner]!)).toBeLessThan(35);
        }
      }
      else if (adjustment.expected === 'dark') {
        const darkening = corners.map((pixel, index) => luma(baselineCorners[index]!) - luma(pixel));
        expect(darkening.every((difference) => difference >= -2)).toBe(true);
        expect(Math.max(...darkening)).toBeGreaterThan(60);
      }
      else if (adjustment.expected === 'bright') {
        // A corner that is already bright clips, so it cannot gain as much as a dark one.
        const gains = corners.map((pixel, index) => luma(pixel) - luma(baselineCorners[index]!));
        expect(gains.every((gain) => gain > 30), JSON.stringify({ corners, baselineCorners })).toBe(true);
        expect(Math.max(...gains)).toBeGreaterThan(100);
      }
      else if (adjustment.expected === 'gray') {
        if (adjustment.label === 'Contrast') {
          // FFmpeg's eq contrast flattens brightness only (BT.601) and keeps the colour, so clipped RGB lands near mid gray.
          const levels = corners.map((pixel) => 0.299 * pixel[0]! + 0.587 * pixel[1]! + 0.114 * pixel[2]!);
          expect(levels.every((level) => level > 115 && level < 145), JSON.stringify({ corners, baselineCorners })).toBe(true);
          expect(Math.max(...levels) - Math.min(...levels)).toBeLessThan(15);
        }
        else {
          expect(corners.every((pixel) => rgbSpread(pixel) < 20)).toBe(true);
        }
      }
      else if (adjustment.expected === 'strong') {
        const baselineDifference = Math.abs(luma(baselineCorners[0]!) - luma(baselineBackground));
        const outputDifference = Math.abs(luma(corners[0]!) - luma(background));
        expect(outputDifference).toBeGreaterThan(baselineDifference + 20);
      }
      else if (adjustment.expected === 'vivid') {
        expect(rgbSpread(background)).toBeGreaterThan(rgbSpread(baselineBackground) + 15);
      }
      else if (adjustment.expected === 'darker') {
        expect(luma(background)).toBeLessThan(luma(baselineBackground) - 40);
      }
      else {
        expect(luma(background)).toBeGreaterThan(luma(baselineBackground) + 40);
      }
    }
  });

  test('video-color explains an unreadable video and offers no output', async ({ page }) => {
    await openAndUpload(page, '/video-color', routeInput('lane-a-broken-color.mp4', 'not a video stream', 'video/mp4'));
    await page.locator('[data-test="run"]').click();
    const alert = page.locator('[data-test="run-alert"]');
    await expect(alert).toBeVisible();
    await expect(alert).toHaveText(/\S/);
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });

  test('blur-pad parses every target shape, keeps the sharp marker and responds to blur strength', async ({ page }, testInfo) => {
    test.setTimeout(300_000);
    const input = await recordedMp4Fixture(page, testInfo, sineWav(), 64, 32, ['#ff0000', '#0000ff'], true);
    const sourceMarker = (await decodedVideoPointSamples(page, input, [0.06], [[5, 5]])).samples[0]![0]!;
    const targets = [
      { label: '16:9 (wide)', height: 36, padding: 2 },
      { label: '9:16 (vertical, for stories and reels)', height: 114, padding: 41 },
      { label: '1:1 (square)', height: 64, padding: 16 },
      { label: '4:3', height: 48, padding: 8 },
      { label: '3:4 (vertical)', height: 86, padding: 27 },
    ] as const;
    for (const target of targets) {
      await openAndUpload(page, '/blur-pad', { name: 'lane-a-blur-pad-source.mp4', mimeType: 'video/mp4', buffer: input });
      await selectOption(page, 'Shape to reach', target.label);
      await page.locator('[data-test="run"]').click();
      const bytes = await downloadResult(page, testInfo, `lane-a-blur-pad-${target.height}.mp4`);
      const video = await decodedVideo(page, bytes);
      expect([video.width, video.height]).toEqual([64, target.height]);
      const pixels = (await decodedVideoPointSamples(page, bytes, [0.06], [[32, 0], [5, target.padding + 5]])).samples[0]!;
      expect(Math.max(...pixels[0]!.slice(0, 3))).toBeGreaterThan(40);
      expect(rgbaDistance(pixels[1]!, sourceMarker)).toBeLessThan(40);
    }

    const blurPoints: [number, number][] = [];
    for (const y of [4, 10, 16, 22]) {
      for (let x = 4; x < 64; x += 4) {
        blurPoints.push([x, y]);
      }
    }
    const spreads: number[] = [];
    for (const blur of [2, 20, 50]) {
      await openAndUpload(page, '/blur-pad', { name: 'lane-a-blur-strength-source.mp4', mimeType: 'video/mp4', buffer: input });
      await selectOption(page, 'Shape to reach', '9:16 (vertical, for stories and reels)');
      if (blur !== 20) {
        await page.getByRole('spinbutton', { name: 'Blur strength' }).fill(String(blur));
      }
      await page.locator('[data-test="run"]').click();
      const bytes = await downloadResult(page, testInfo, `lane-a-blur-strength-${blur}.mp4`);
      const pixels = (await decodedVideoPointSamples(page, bytes, [0.06], blurPoints)).samples[0]!;
      const lightness = pixels.map((pixel) => 0.2126 * pixel[0]! + 0.7152 * pixel[1]! + 0.0722 * pixel[2]!);
      spreads.push(Math.max(...lightness) - Math.min(...lightness));
    }
    expect(spreads[0]!).toBeGreaterThan(spreads[1]!);
    expect(spreads[1]!).toBeGreaterThan(spreads[2]!);
  });

  test('blur-pad explains an unreadable video and offers no output', async ({ page }) => {
    await openAndUpload(page, '/blur-pad', routeInput('lane-a-broken-blur-pad.mp4', 'not a video stream', 'video/mp4'));
    await page.locator('[data-test="run"]').click();
    const alert = page.locator('[data-test="run-alert"]');
    await expect(alert).toBeVisible();
    await expect(alert).toHaveText(/\S/);
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });

  test('aspect-pad parses every target shape and preserves the marked frame over black bars', async ({ page }, testInfo) => {
    test.setTimeout(240_000);
    const input = await recordedMp4Fixture(page, testInfo);
    const sourceMarker = (await decodedVideoPointSamples(page, input, [0.06], [[5, 5]])).samples[0]![0]!;
    for (const target of [
      { label: '16:9 (wide)', height: 36, padding: 2 },
      { label: '9:16 (vertical, for stories and reels)', height: 114, padding: 41 },
      { label: '1:1 (square)', height: 64, padding: 16 },
      { label: '4:3', height: 48, padding: 8 },
      { label: '3:4 (vertical)', height: 86, padding: 27 },
    ]) {
      await openAndUpload(page, '/aspect-pad', { name: 'lane-a-aspect-source.mp4', mimeType: 'video/mp4', buffer: input });
      await selectOption(page, 'Shape to reach', target.label);
      await page.locator('[data-test="run"]').click();
      const bytes = await downloadResult(page, testInfo, `lane-a-aspect-pad-${target.height}.mp4`);
      const video = await decodedVideo(page, bytes);
      expect([video.width, video.height]).toEqual([64, target.height]);
      const points: [number, number][] = [
        [32, 0],
        [32, target.height - 1],
        [5, target.padding + 5],
      ];
      const pixels = (await decodedVideoPointSamples(page, bytes, [0.06], points)).samples[0]!;
      expect(Math.max(...pixels[0]!.slice(0, 3))).toBeLessThan(25);
      expect(Math.max(...pixels[1]!.slice(0, 3))).toBeLessThan(25);
      expect(rgbaDistance(pixels[2]!, sourceMarker)).toBeLessThan(40);
    }
  });

  test('aspect-pad explains an unreadable video and offers no output', async ({ page }) => {
    await openAndUpload(page, '/aspect-pad', routeInput('lane-a-broken-aspect.mp4', 'not a video stream', 'video/mp4'));
    await page.locator('[data-test="run"]').click();
    const alert = page.locator('[data-test="run-alert"]');
    await expect(alert).toBeVisible();
    await expect(alert).toHaveText(/\S/);
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });

  test('aspect-pad applies the selected bar colour in the parsed frame', async ({ page }, testInfo) => {
    const input = await recordedMp4Fixture(page, testInfo);
    await openAndUpload(page, '/aspect-pad', { name: 'lane-a-color-bars-source.mp4', mimeType: 'video/mp4', buffer: input });
    await selectOption(page, 'Shape to reach', '9:16 (vertical, for stories and reels)');
    await page.getByRole('button', { name: 'Colour of the bars' }).click();
    const hexField = page.locator('.n-color-picker-panel input').last();
    await expect(hexField).toBeVisible();
    await hexField.fill('#ff00ff');
    await hexField.press('Enter');
    await page.locator('[data-test="run"]').click();
    const bytes = await downloadResult(page, testInfo, 'lane-a-aspect-pad-magenta.mp4');
    const pixels = (await decodedVideoPointSamples(page, bytes, [0.06], [[32, 0], [32, 113], [5, 46]])).samples[0]!;
    expect(pixels[0]![0]).toBeGreaterThan(220);
    expect(pixels[0]![1]).toBeLessThan(40);
    expect(pixels[0]![2]).toBeGreaterThan(220);
    expect(rgbaDistance(pixels[0]!, pixels[1]!)).toBeLessThan(10);
    expect(pixels[2]![1]).toBeGreaterThan(pixels[2]![0]! + 70);
  });

  test('video-loudnorm parses minimum, default and maximum loudness targets without changing video', async ({ page }, testInfo) => {
    test.setTimeout(180_000);
    const input = await recordedMp4Fixture(page, testInfo);
    const originalVideo = await decodedVideo(page, input);
    const originalAudio = await decodedAudio(page, input, [440]);
    const originalFrames = await decodedVideoCornerFrames(page, input, [0.06, 0.16]);
    const results = new Map<number, { audio: Awaited<ReturnType<typeof decodedAudio>>; video: Awaited<ReturnType<typeof decodedVideo>> }>();
    for (const target of [-30, -16, -5]) {
      await openAndUpload(page, '/video-loudnorm', { name: 'lane-a-loudness-source.mp4', mimeType: 'video/mp4', buffer: input });
      if (target !== -16) {
        const targetInput = page.getByRole('spinbutton', { name: 'Target loudness' });
        await targetInput.fill(String(target));
        await expect(targetInput).toHaveValue(String(target));
        await expect(targetInput).toHaveAttribute('aria-valuenow', String(target));
      }
      await page.locator('[data-test="run"]').click();
      const bytes = await downloadResult(page, testInfo, `lane-a-video-loudnorm-${target}.mp4`);
      const video = await decodedVideo(page, bytes);
      expect([video.width, video.height]).toEqual([originalVideo.width, originalVideo.height]);
      expect(Math.abs(video.duration - originalVideo.duration)).toBeLessThan(0.05);
      const frames = await decodedVideoCornerFrames(page, bytes, [0.06, 0.16]);
      for (let sample = 0; sample < frames.frames.length; sample += 1) {
        for (let corner = 0; corner < 2; corner += 1) {
          expect(rgbaDistance(frames.frames[sample]![corner]!, originalFrames.frames[sample]![corner]!)).toBeLessThan(5);
        }
      }
      const audio = await decodedAudio(page, bytes, [440]);
      expect(Math.abs(audio.duration - originalAudio.duration)).toBeLessThan(0.15);
      expect(Math.abs(audio.frequency - 440)).toBeLessThan(15);
      results.set(target, { audio, video });
    }
    expect(results.get(-30)!.audio.rms).toBeLessThan(results.get(-16)!.audio.rms);
    expect(results.get(-16)!.audio.rms).toBeLessThan(results.get(-5)!.audio.rms);
    const rmsDb = (target: number) => 20 * Math.log10(results.get(target)!.audio.rms);
    expect(Math.abs((rmsDb(-16) - rmsDb(-30)) - 14)).toBeLessThan(5);
    expect(Math.abs((rmsDb(-5) - rmsDb(-16)) - 11)).toBeLessThan(5);
  });

  test('video-loudnorm explains an unreadable or silent video and offers no output', async ({ page }) => {
    const silent = await recordedVideoFixture(page);
    const extension = silent.mimeType.startsWith('video/mp4') ? 'mp4' : 'webm';
    await openAndUpload(page, '/video-loudnorm', { name: `lane-a-silent-video.${extension}`, mimeType: silent.mimeType, buffer: silent.bytes });
    await page.locator('[data-test="run"]').click();
    await expectAnnouncedError(page, 'the file has no sound to work on.');
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);

    await openAndUpload(page, '/video-loudnorm', routeInput('lane-a-broken-loudnorm.mp4', 'not a video stream', 'video/mp4'));
    await page.locator('[data-test="run"]').click();
    const alert = page.locator('[data-test="run-alert"]');
    await expect(alert).toBeVisible();
    await expect(alert).toHaveText(/\S/);
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });

  for (const route of ['/extract-audio', '/stabilize-video', '/video-speed', '/video-rotate', '/video-resize', '/video-flip']) {
    test(`${route.slice(1)} explains an unreadable video and offers no output`, async ({ page }) => {
      await openAndUpload(page, route, routeInput('lane-a-broken-video.mp4', 'not a video stream', 'video/mp4'));
      await page.locator('[data-test="run"]').click();
      const alert = page.locator('[data-test="run-alert"]');
      await expect(alert).toBeVisible();
      await expect(alert).toHaveText(/\S/);
      await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
    });
  }

  test('video-resize parses every preset and custom aspect-ratio setting', async ({ page }, testInfo) => {
    test.setTimeout(180_000);
    const input = await recordedMp4Fixture(page, testInfo);
    for (const preset of [
      { label: '240p', width: 240 },
      { label: '360p', width: 360 },
      { label: '480p', width: 480 },
      { label: '720p', width: 720 },
      { label: '1080p', width: 1080 },
    ]) {
      await openAndUpload(page, '/video-resize', { name: 'lane-a-resize-source.mp4', mimeType: 'video/mp4', buffer: input });
      await selectOption(page, 'Preset (width)', preset.label);
      await page.locator('[data-test="run"]').click();
      const bytes = await downloadResult(page, testInfo, `lane-a-resize-${preset.width}.mp4`);
      const video = await decodedVideo(page, bytes);
      expect([video.width, video.height]).toEqual([preset.width, preset.width / 2]);
    }

    await openAndUpload(page, '/video-resize', { name: 'lane-a-resize-source.mp4', mimeType: 'video/mp4', buffer: input });
    await selectRadio(page, 'How to choose the size', 'Custom');
    await page.getByRole('spinbutton', { name: 'Width' }).fill('80');
    await page.getByRole('spinbutton', { name: 'Height' }).fill('60');
    await page.locator('[data-test="run"]').click();
    const proportional = await decodedVideo(page, await downloadResult(page, testInfo, 'lane-a-resize-custom-proportional.mp4'));
    expect([proportional.width, proportional.height]).toEqual([80, 40]);

    await openAndUpload(page, '/video-resize', { name: 'lane-a-resize-source.mp4', mimeType: 'video/mp4', buffer: input });
    await selectRadio(page, 'How to choose the size', 'Custom');
    await page.getByRole('spinbutton', { name: 'Width' }).fill('80');
    await page.getByRole('spinbutton', { name: 'Height' }).fill('60');
    await page.getByRole('checkbox', { name: 'Keep the proportion' }).uncheck();
    await page.locator('[data-test="run"]').click();
    const exact = await decodedVideo(page, await downloadResult(page, testInfo, 'lane-a-resize-custom-exact.mp4'));
    expect([exact.width, exact.height]).toEqual([80, 60]);
  });

  test('video-to-gif parses every quality, frame timing, marker pixels and a selected range', async ({ page }, testInfo) => {
    test.setTimeout(300_000);
    const input = await recordedMp4Fixture(page, testInfo);
    const qualities = [
      { label: 'Low', width: 240, fps: 5 },
      { label: 'Medium', width: 320, fps: 10 },
      { label: 'High', width: 480, fps: 15 },
      { label: 'Ultra', width: 640, fps: 15 },
    ] as const;
    for (const quality of qualities) {
      await openAndUpload(page, '/video-to-gif', { name: 'lane-a-video-to-gif-source.mp4', mimeType: 'video/mp4', buffer: input });
      await selectOption(page, 'Quality', quality.label);
      await page.locator('[data-test="run"]').click();
      const gif = decodedGif(await downloadResult(page, testInfo, `lane-a-video-to-gif-${quality.label.toLowerCase()}.gif`));
      expect([gif.width, gif.height]).toEqual([quality.width, quality.width / 2]);
      const duration = gif.frames.reduce((total, frame) => total + frame.delay, 0) / 1000;
      expect(Math.abs(gif.frames.length / duration - quality.fps)).toBeLessThan(1.5);
      const marker = gif.frames[0]!;
      const markerOffset = ((5 - marker.dims.top) * marker.dims.width + (5 - marker.dims.left)) * 4;
      const markerPixel = Array.from(marker.patch.slice(markerOffset, markerOffset + 4));
      expect(markerPixel[1]).toBeGreaterThan(markerPixel[0]! + 70);
      expect(markerPixel[1]).toBeGreaterThan(markerPixel[2]! + 70);
    }

    await openAndUpload(page, '/video-to-gif', { name: 'lane-a-video-to-gif-range-source.mp4', mimeType: 'video/mp4', buffer: input });
    await page.getByRole('textbox', { name: 'Part (start - end)' }).fill('0.5 - 1.5');
    await page.locator('[data-test="run"]').click();
    const ranged = decodedGif(await downloadResult(page, testInfo, 'lane-a-video-to-gif-range.gif'));
    expect([ranged.width, ranged.height]).toEqual([320, 160]);
    const rangedDuration = ranged.frames.reduce((total, frame) => total + frame.delay, 0) / 1000;
    expect(Math.abs(rangedDuration - 1)).toBeLessThan(0.25);
    expect(ranged.frames.length).toBeGreaterThanOrEqual(8);
    expect(ranged.frames.length).toBeLessThanOrEqual(12);
  });

  test('video-to-gif explains invalid video content and an invalid range', async ({ page }) => {
    await openAndUpload(page, '/video-to-gif', routeInput('lane-a-broken-gif.mp4', 'not a video stream', 'video/mp4'));
    await page.locator('[data-test="run"]').click();
    const alert = page.locator('[data-test="run-alert"]');
    await expect(alert).toBeVisible();
    await expect(alert).toHaveText(/\S/);
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);

    const input = await recordedVideoFixture(page);
    const extension = input.mimeType.startsWith('video/mp4') ? 'mp4' : 'webm';
    await openAndUpload(page, '/video-to-gif', { name: `lane-a-range-source.${extension}`, mimeType: input.mimeType, buffer: input.bytes });
    await page.getByRole('textbox', { name: 'Part (start - end)' }).fill('1.5 - 0.5');
    await page.locator('[data-test="run"]').click();
    await expectAnnouncedError(page, 'the part you typed is not a time range.');
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });

  test('video-to-webp parses FPS, width, quality, loop state and the marked animated frame', async ({ page }, testInfo) => {
    test.setTimeout(360_000);
    const input = await recordedMp4Fixture(page, testInfo);
    // At 1 fps a picture that flips every tick looks still; this one changes once a second.
    const slowInput = await recordedMp4Fixture(page, testInfo, sineWav(), 64, 32, undefined, false, 10);
    const makeWebp = async (name: string, settings: { fps?: number; width?: number; quality?: number; loop?: boolean }) => {
      const fps = settings.fps ?? 12;
      const width = settings.width ?? 480;
      await openAndUpload(page, '/video-to-webp', { name: 'lane-a-video-to-webp-source.mp4', mimeType: 'video/mp4', buffer: settings.fps === 1 ? slowInput : input });
      if (settings.fps !== undefined) {
        await page.getByRole('spinbutton', { name: 'Frames per second' }).fill(String(fps));
      }
      if (settings.width !== undefined) {
        await page.getByRole('spinbutton', { name: 'Width (pixels)' }).fill(String(width));
      }
      if (settings.quality !== undefined) {
        await page.getByRole('spinbutton', { name: 'Quality' }).fill(String(settings.quality));
      }
      if (settings.loop === false) {
        await page.getByRole('checkbox', { name: 'Repeat forever' }).uncheck();
      }
      await page.locator('[data-test="run"]').click();
      const bytes = await downloadResult(page, testInfo, `${name}.webp`);
      const webp = decodedAnimatedWebp(bytes);
      expect([webp.width, webp.height], `${name}: ${bytes.length} bytes, first chunk ${bytes.toString('ascii', 12, 16)}`).toEqual([width, width / 2]);
      expect(webp.frames.length).toBeGreaterThan(0);
      expect(webp.loop).toBe(settings.loop === false ? 1 : 0);
      const duration = webp.frames.reduce((total, frame) => total + frame.duration, 0);
      // The encoder joins identical frames, so each one lasts a whole number of frame intervals.
      expect(duration).toBeGreaterThan(0);
      for (const { duration: frameDuration } of webp.frames) {
        const intervals = frameDuration * fps / 1000;
        expect(Math.round(intervals)).toBeGreaterThanOrEqual(1);
        expect(Math.abs(intervals - Math.round(intervals))).toBeLessThan(0.05);
      }
      const frame = webp.frames[0]!;
      expect([frame.x, frame.y]).toEqual([0, 0]);
      const raster = await decodedRaster(page, stillWebpDataUrl(frame));
      expect([raster.width, raster.height]).toEqual([frame.width, frame.height]);
      const markerOffset = 4 * (raster.width + 1);
      expect(raster.pixels[markerOffset + 1]).toBeGreaterThan(raster.pixels[markerOffset]! + 50);
      expect(raster.pixels[markerOffset + 1]).toBeGreaterThan(raster.pixels[markerOffset + 2]! + 50);
      return bytes;
    };

    await makeWebp('lane-a-video-to-webp-default', {});
    await makeWebp('lane-a-video-to-webp-fps-min', { fps: 1 });
    await makeWebp('lane-a-video-to-webp-fps-max', { fps: 30 });
    await makeWebp('lane-a-video-to-webp-width-min', { width: 16 });
    await makeWebp('lane-a-video-to-webp-width-max', { width: 1920 });
    await makeWebp('lane-a-video-to-webp-quality-min', { quality: 1 });
    await makeWebp('lane-a-video-to-webp-quality-max', { quality: 100 });
    await makeWebp('lane-a-video-to-webp-once', { loop: false });
  });

  test('video-to-webp explains an unreadable video and offers no output', async ({ page }) => {
    await openAndUpload(page, '/video-to-webp', routeInput('lane-a-broken-webp.mp4', 'not a video stream', 'video/mp4'));
    await page.locator('[data-test="run"]').click();
    const alert = page.locator('[data-test="run-alert"]');
    await expect(alert).toBeVisible();
    await expect(alert).toHaveText(/\S/);
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });

  test('images-to-gif parses picture order and every FPS and per-picture delay boundary', async ({ page }, testInfo) => {
    test.setTimeout(300_000);
    const pictures = [
      { name: 'lane-a-red.png', color: '#ff0000', expected: [255, 0, 0] },
      { name: 'lane-a-green.png', color: '#00ff00', expected: [0, 255, 0] },
      { name: 'lane-a-blue.png', color: '#0000ff', expected: [0, 0, 255] },
    ];
    const files: { name: string; mimeType: string; buffer: Buffer }[] = [];
    for (const picture of pictures) {
      files.push({ name: picture.name, mimeType: 'image/png', buffer: await solidPngFixture(page, picture.color) });
    }
    const render = async (name: string, mode: 'Per second' | 'Per picture', value?: number) => {
      await page.goto('/images-to-gif');
      await uploadFiles(page, '[data-test="file-input"]', files);
      await selectRadio(page, 'Set the timing as', mode);
      if (value !== undefined) {
        await page.getByRole('spinbutton', { name: 'Value' }).fill(String(value));
      }
      await page.locator('[data-test="run"]').click();
      const result = decodedGifCenterPixels(await downloadResult(page, testInfo, `${name}.gif`));
      expect([result.width, result.height]).toEqual([32, 16]);
      expect(result.pixels.length).toBeGreaterThanOrEqual(3);
      for (let frame = 0; frame < 3; frame += 1) {
        expect(rgbaDistance(result.pixels[frame]!, pictures[frame]!.expected)).toBeLessThan(20);
      }
      return result;
    };

    for (const rate of [1, 10, 60]) {
      const result = await render(`lane-a-images-to-gif-fps-${rate}`, 'Per second', rate === 10 ? undefined : rate);
      const expectedDelay = Math.round(1000 / rate / 10) * 10;
      for (const delay of result.delays.slice(0, 3)) {
        expect(Math.abs(delay - expectedDelay)).toBeLessThanOrEqual(20);
      }
    }
    const defaultDelay = await render('lane-a-images-to-gif-delay-default', 'Per picture');
    for (const delay of defaultDelay.delays.slice(0, 3)) {
      expect(delay).toBe(50);
    }
    for (const delay of [50, 500, 10000]) {
      const result = await render(`lane-a-images-to-gif-delay-${delay}`, 'Per picture', delay);
      for (const frameDelay of result.delays.slice(0, 3)) {
        expect(frameDelay).toBe(delay);
      }
    }
  });

  test('images-to-gif keeps every picture when a later picture has a different size', async ({ page }, testInfo) => {
    test.setTimeout(300_000);
    const pictures = [
      { name: 'lane-a-mixed-red.png', color: '#ff0000', expected: [255, 0, 0], width: 32, height: 16 },
      { name: 'lane-a-mixed-green.png', color: '#00ff00', expected: [0, 255, 0], width: 64, height: 32 },
      { name: 'lane-a-mixed-blue.png', color: '#0000ff', expected: [0, 0, 255], width: 48, height: 24 },
    ];
    const files: { name: string; mimeType: string; buffer: Buffer }[] = [];
    for (const picture of pictures) {
      files.push({ name: picture.name, mimeType: 'image/png', buffer: await solidPngFixture(page, picture.color, picture.width, picture.height) });
    }
    await page.goto('/images-to-gif');
    await uploadFiles(page, '[data-test="file-input"]', files);
    await selectRadio(page, 'Set the timing as', 'Per picture');
    await page.getByRole('spinbutton', { name: 'Value' }).fill('200');
    await page.locator('[data-test="run"]').click();
    const result = decodedGifCenterPixels(await downloadResult(page, testInfo, 'lane-a-images-to-gif-mixed-sizes.gif'));
    expect([result.width, result.height]).toEqual([32, 16]);
    expect(result.pixels.length).toBeGreaterThanOrEqual(3);
    for (let frame = 0; frame < 3; frame += 1) {
      expect(rgbaDistance(result.pixels[frame]!, pictures[frame]!.expected)).toBeLessThan(20);
      expect(Math.abs(result.delays[frame]! - 200)).toBeLessThanOrEqual(20);
    }
  });

  test('images-to-gif keeps every picture when same-size JPEGs decode to different pixel formats', async ({ page }, testInfo) => {
    test.setTimeout(300_000);
    await page.goto('/images-to-gif');
    await uploadFiles(page, '[data-test="file-input"]', [
      { name: 'lane-a-grey.jpg', mimeType: 'image/jpeg', buffer: GRAY_JPEG },
      { name: 'lane-a-colour.jpg', mimeType: 'image/jpeg', buffer: COLOR_JPEG },
    ]);
    await selectRadio(page, 'Set the timing as', 'Per picture');
    await page.getByRole('spinbutton', { name: 'Value' }).fill('200');
    await page.locator('[data-test="run"]').click();
    const bytes = await downloadResult(page, testInfo, 'lane-a-images-to-gif-pixel-formats.gif');
    const result = decodedGifCenterPixels(bytes);
    expect([result.width, result.height]).toEqual([32, 16]);
    expect(result.pixels.length).toBeGreaterThanOrEqual(2);
    expect(rgbaDistance(decodedGifFrameMean(bytes, 0), [128, 128, 128])).toBeLessThan(5);
    expect(rgbaDistance(decodedGifFrameMean(bytes, 1), [0, 255, 0])).toBeLessThan(20);
    for (const delay of result.delays.slice(0, 2)) {
      expect(Math.abs(delay - 200)).toBeLessThanOrEqual(20);
    }
  });

  test('images-to-gif flattens transparent pictures onto black and keeps both frames', async ({ page }, testInfo) => {
    test.setTimeout(300_000);
    await page.goto('/images-to-gif');
    await uploadFiles(page, '[data-test="file-input"]', [
      { name: 'lane-a-opaque.png', mimeType: 'image/png', buffer: await solidPngFixture(page, '#ff0000') },
      { name: 'lane-a-transparent.png', mimeType: 'image/png', buffer: await transparentPngFixture(page, '#00ff00') },
    ]);
    await selectRadio(page, 'Set the timing as', 'Per picture');
    await page.getByRole('spinbutton', { name: 'Value' }).fill('200');
    await page.locator('[data-test="run"]').click();
    const bytes = await downloadResult(page, testInfo, 'lane-a-images-to-gif-transparent.gif');
    const result = decodedGifCenterPixels(bytes);
    expect([result.width, result.height]).toEqual([32, 16]);
    expect(result.pixels.length).toBeGreaterThanOrEqual(2);
    expect(rgbaDistance(result.pixels[0]!, [255, 0, 0])).toBeLessThan(20);
    expect(rgbaDistance(result.pixels[1]!, [0, 255, 0])).toBeLessThan(20);
    const frames = composedGifFrames(bytes);
    for (const [x, y] of [[1, 1], [frames.width - 2, 1], [1, frames.height - 2], [frames.width - 2, frames.height - 2]]) {
      expect(rgbaDistance(gifPixel(frames.frames[1]!, frames.width, x!, y!), [0, 0, 0])).toBeLessThan(5);
    }
  });

  test('images-to-gif applies EXIF orientation and pads other pictures with black', async ({ page }, testInfo) => {
    test.setTimeout(300_000);
    const exif = piexif.load(COLOR_JPEG.toString('latin1'));
    exif['0th'][piexif.ImageIFD.Orientation] = 6;
    const rotated = Buffer.from(piexif.insert(piexif.dump(exif), COLOR_JPEG.toString('latin1')), 'latin1');
    await page.goto('/images-to-gif');
    await uploadFiles(page, '[data-test="file-input"]', [
      { name: 'lane-a-rotated.jpg', mimeType: 'image/jpeg', buffer: rotated },
      { name: 'lane-a-second.png', mimeType: 'image/png', buffer: await solidPngFixture(page, '#0000ff', 32, 16) },
    ]);
    await selectRadio(page, 'Set the timing as', 'Per picture');
    await page.getByRole('spinbutton', { name: 'Value' }).fill('200');
    await page.locator('[data-test="run"]').click();
    const bytes = await downloadResult(page, testInfo, 'lane-a-images-to-gif-exif-orientation.gif');
    const result = decodedGifCenterPixels(bytes);
    expect([result.width, result.height]).toEqual([16, 32]);
    expect(result.pixels.length).toBeGreaterThanOrEqual(2);
    expect(rgbaDistance(result.pixels[0]!, [0, 255, 0])).toBeLessThan(20);
    expect(rgbaDistance(result.pixels[1]!, [0, 0, 255])).toBeLessThan(20);
    const firstFrame = decodedGif(bytes).frames[0]!;
    const corner = gifPixel(firstFrame.patch, firstFrame.dims.width, 1 - firstFrame.dims.left, 1 - firstFrame.dims.top);
    expect(rgbaDistance(corner, [0, 255, 0])).toBeLessThan(20);
    const frames = composedGifFrames(bytes);
    for (const [x, y] of [[1, 1], [frames.width - 2, 1], [1, frames.height - 2], [frames.width - 2, frames.height - 2]]) {
      expect(rgbaDistance(gifPixel(frames.frames[1]!, frames.width, x!, y!), [0, 0, 0])).toBeLessThan(5);
    }
  });

  test('images-to-gif explains unreadable picture content and offers no output', async ({ page }) => {
    await page.goto('/images-to-gif');
    await uploadFiles(page, '[data-test="file-input"]', [
      routeInput('lane-a-broken-image.png', 'not a PNG image', 'image/png'),
      { name: 'lane-a-valid.png', mimeType: 'image/png', buffer: await solidPngFixture(page, '#ff0000') },
    ]);
    await page.locator('[data-test="run"]').click();
    const alert = page.locator('[data-test="run-alert"]');
    await expect(alert).toBeVisible();
    await expect(alert).toHaveText(/\S/);
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });

  test('gif-speed parses the minimum, default and maximum animation rate and frame colours', async ({ page }, testInfo) => {
    test.setTimeout(240_000);
    const pictures = [
      { name: 'lane-a-speed-red.png', color: '#ff0000', expected: [255, 0, 0] },
      { name: 'lane-a-speed-green.png', color: '#00ff00', expected: [0, 255, 0] },
      { name: 'lane-a-speed-blue.png', color: '#0000ff', expected: [0, 0, 255] },
    ];
    const files: { name: string; mimeType: string; buffer: Buffer }[] = [];
    for (const picture of pictures) {
      files.push({ name: picture.name, mimeType: 'image/png', buffer: await solidPngFixture(page, picture.color) });
    }
    await page.goto('/images-to-gif');
    await uploadFiles(page, '[data-test="file-input"]', files);
    await selectRadio(page, 'Set the timing as', 'Per picture');
    await page.getByRole('spinbutton', { name: 'Value' }).fill('500');
    await page.locator('[data-test="run"]').click();
    const sourceBytes = await downloadResult(page, testInfo, 'lane-a-gif-speed-source.gif');
    const source = decodedGifCenterPixels(sourceBytes);
    const sourceDuration = source.delays.reduce((total, delay) => total + delay, 0);

    for (const speed of [0.25, 2, 4]) {
      await openAndUpload(page, '/gif-speed', { name: 'lane-a-speed-source.gif', mimeType: 'image/gif', buffer: sourceBytes });
      if (speed !== 2) {
        await page.getByRole('spinbutton', { name: 'Speed' }).fill(String(speed));
      }
      await page.locator('[data-test="run"]').click();
      const output = decodedGifCenterPixels(await downloadResult(page, testInfo, `lane-a-gif-speed-${speed}.gif`));
      expect([output.width, output.height]).toEqual([source.width, source.height]);
      expect(output.pixels.length).toBe(source.pixels.length);
      for (let frame = 0; frame < source.pixels.length; frame += 1) {
        expect(rgbaDistance(output.pixels[frame]!, source.pixels[frame]!)).toBeLessThan(20);
      }
      const duration = output.delays.reduce((total, delay) => total + delay, 0);
      expect(Math.abs(duration - sourceDuration / speed)).toBeLessThanOrEqual(40);
    }
  });

  test('gif-speed explains unreadable GIF content and offers no output', async ({ page }) => {
    await openAndUpload(page, '/gif-speed', routeInput('lane-a-broken-speed.gif', 'not a GIF animation', 'image/gif'));
    await page.locator('[data-test="run"]').click();
    const alert = page.locator('[data-test="run-alert"]');
    await expect(alert).toBeVisible();
    await expect(alert).toHaveText(/\S/);
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });

  test('gif-tools parses resize, crop, trim and reverse operations on known frames', async ({ page }, testInfo) => {
    test.setTimeout(300_000);
    const pictures = [
      { name: 'lane-a-tools-red.png', color: '#ff0000', expected: [255, 0, 0] },
      { name: 'lane-a-tools-green.png', color: '#00ff00', expected: [0, 255, 0] },
      { name: 'lane-a-tools-blue.png', color: '#0000ff', expected: [0, 0, 255] },
    ];
    const sourcePictures: { name: string; mimeType: string; buffer: Buffer }[] = [];
    for (const picture of pictures) {
      sourcePictures.push({ name: picture.name, mimeType: 'image/png', buffer: await solidPngFixture(page, picture.color) });
    }
    await page.goto('/images-to-gif');
    await uploadFiles(page, '[data-test="file-input"]', sourcePictures);
    await selectRadio(page, 'Set the timing as', 'Per picture');
    await page.getByRole('spinbutton', { name: 'Value' }).fill('500');
    await page.locator('[data-test="run"]').click();
    const sourceBytes = await downloadResult(page, testInfo, 'lane-a-gif-tools-source.gif');
    const source = decodedGifCenterPixels(sourceBytes);

    await openAndUpload(page, '/gif-tools', { name: 'lane-a-gif-tools-source.gif', mimeType: 'image/gif', buffer: sourceBytes });
    await selectOption(page, 'What to do', 'Resize');
    await page.locator('[data-test="run"]').click();
    const resized = decodedGifCenterPixels(await downloadResult(page, testInfo, 'lane-a-gif-tools-resize.gif'));
    expect([resized.width, resized.height]).toEqual([320, 160]);
    expect(resized.pixels.slice(0, 3).map((pixel) => pixel.slice(0, 3))).toEqual(source.pixels.slice(0, 3).map((pixel) => pixel.slice(0, 3)));

    await openAndUpload(page, '/gif-tools', { name: 'lane-a-gif-tools-source.gif', mimeType: 'image/gif', buffer: sourceBytes });
    await selectOption(page, 'What to do', 'Resize');
    await page.getByRole('spinbutton', { name: 'New width (for Resize)' }).fill('16');
    await page.locator('[data-test="run"]').click();
    const minimumWidth = decodedGifCenterPixels(await downloadResult(page, testInfo, 'lane-a-gif-tools-resize-min.gif'));
    expect([minimumWidth.width, minimumWidth.height]).toEqual([16, 8]);
    expect(rgbaDistance(minimumWidth.pixels[0]!, pictures[0]!.expected)).toBeLessThan(20);

    await openAndUpload(page, '/gif-tools', { name: 'lane-a-gif-tools-source.gif', mimeType: 'image/gif', buffer: sourceBytes });
    await selectOption(page, 'What to do', 'Crop');
    await page.getByRole('spinbutton', { name: 'Crop: distance from the left (for Crop)' }).fill('4');
    await page.getByRole('spinbutton', { name: 'Crop: distance from the top (for Crop)' }).fill('2');
    await page.getByRole('spinbutton', { name: 'Crop: width (for Crop)' }).fill('20');
    await page.getByRole('spinbutton', { name: 'Crop: height (for Crop)' }).fill('10');
    await page.locator('[data-test="run"]').click();
    const cropped = decodedGifCenterPixels(await downloadResult(page, testInfo, 'lane-a-gif-tools-crop.gif'));
    expect([cropped.width, cropped.height]).toEqual([20, 10]);
    expect(rgbaDistance(cropped.pixels[0]!, pictures[0]!.expected)).toBeLessThan(20);

    await openAndUpload(page, '/gif-tools', { name: 'lane-a-gif-tools-source.gif', mimeType: 'image/gif', buffer: sourceBytes });
    await selectOption(page, 'What to do', 'Cut a part');
    await page.getByRole('spinbutton', { name: 'Start second (for Cut a part)' }).fill('0.5');
    await page.getByRole('spinbutton', { name: 'End second (for Cut a part)' }).fill('1.5');
    await page.locator('[data-test="run"]').click();
    const trimmed = decodedGifCenterPixels(await downloadResult(page, testInfo, 'lane-a-gif-tools-trim.gif'));
    const trimmedDuration = trimmed.delays.reduce((total, delay) => total + delay, 0);
    expect(Math.abs(trimmedDuration - 1000)).toBeLessThanOrEqual(30);
    expect(trimmed.pixels[0]![1]).toBeGreaterThan(trimmed.pixels[0]![0]! + 70);

    await openAndUpload(page, '/gif-tools', { name: 'lane-a-gif-tools-source.gif', mimeType: 'image/gif', buffer: sourceBytes });
    await selectOption(page, 'What to do', 'Play backwards');
    await page.locator('[data-test="run"]').click();
    const reversed = decodedGifCenterPixels(await downloadResult(page, testInfo, 'lane-a-gif-tools-reverse.gif'));
    expect(reversed.pixels.slice(0, source.pixels.length).map((pixel) => pixel.slice(0, 3))).toEqual([...source.pixels].reverse().map((pixel) => pixel.slice(0, 3)));
  });

  test('gif-tools applies the smallest and largest value of every number', async ({ page }, testInfo) => {
    test.setTimeout(420_000);
    // Quarters: red top left, green top right, blue bottom left, white bottom right.
    const quarters = await posterImageFixture(page);
    await page.goto('/images-to-gif');
    await uploadFiles(page, '[data-test="file-input"]', [
      { name: 'lane-a-quarters.png', mimeType: 'image/png', buffer: quarters },
      { name: 'lane-a-black.png', mimeType: 'image/png', buffer: await solidPngFixture(page, '#000000') },
    ]);
    await selectRadio(page, 'Set the timing as', 'Per picture');
    await page.getByRole('spinbutton', { name: 'Value' }).fill('500');
    await page.locator('[data-test="run"]').click();
    const sourceBytes = await downloadResult(page, testInfo, 'lane-a-gif-limits-source.gif');
    // The GIF maker lists the last picture twice, so the length is read from the file, not from the two delays.
    const length = (delays: number[]) => delays.reduce((total, delay) => total + delay, 0);
    const sourceLength = length(decodedGifCenterPixels(sourceBytes).delays);
    const upload = { name: 'lane-a-gif-limits-source.gif', mimeType: 'image/gif', buffer: sourceBytes };

    const edit = async (name: string, operation: string, values: Record<string, string>) => {
      await openAndUpload(page, '/gif-tools', upload);
      await selectOption(page, 'What to do', operation);
      for (const [label, value] of Object.entries(values)) {
        await page.getByRole('spinbutton', { name: label }).fill(value);
      }
      await page.locator('[data-test="run"]').click();
      return decodedGifCenterPixels(await downloadResult(page, testInfo, `lane-a-gif-limits-${name}.gif`));
    };

    for (const { width, size } of [{ width: '1', size: [1, 1] }, { width: '4000', size: [4000, 2000] }]) {
      const resized = await edit(`width-${width}`, 'Resize', { 'New width (for Resize)': width });
      expect([resized.width, resized.height]).toEqual(size);
    }

    const crop = (x: string, y: string, width: string, height: string) => ({
      'Crop: distance from the left (for Crop)': x,
      'Crop: distance from the top (for Crop)': y,
      'Crop: width (for Crop)': width,
      'Crop: height (for Crop)': height,
    });
    // A distance past the picture stops at its far edge.
    for (const { name, values, size, colour } of [
      { name: 'one-pixel', values: crop('0', '0', '1', '1'), size: [1, 1], colour: [255, 0, 0] },
      { name: 'far-right', values: crop('8000', '0', '8', '4'), size: [8, 4], colour: [0, 255, 0] },
      { name: 'far-bottom', values: crop('0', '8000', '8', '4'), size: [8, 4], colour: [0, 0, 255] },
      { name: 'far-corner', values: crop('8000', '8000', '8', '4'), size: [8, 4], colour: [255, 255, 255] },
    ]) {
      const cropped = await edit(name, 'Crop', values);
      expect([cropped.width, cropped.height]).toEqual(size);
      expect(rgbaDistance(cropped.pixels[0]!, colour)).toBeLessThan(20);
    }

    const whole = await edit('end-max', 'Cut a part', { 'Start second (for Cut a part)': '0', 'End second (for Cut a part)': '3600' });
    expect(Math.abs(length(whole.delays) - sourceLength), JSON.stringify({ got: whole.delays, sourceLength })).toBeLessThanOrEqual(30);

    for (const [operation, values] of [
      ['Crop', crop('0', '0', '8000', '8000')],
      ['Cut a part', { 'Start second (for Cut a part)': '3600' }],
    ] as const) {
      await openAndUpload(page, '/gif-tools', upload);
      await selectOption(page, 'What to do', operation);
      for (const [label, value] of Object.entries(values)) {
        await page.getByRole('spinbutton', { name: label }).fill(value);
      }
      await page.locator('[data-test="run"]').click();
      const alert = page.locator('[data-test="run-alert"]');
      await expect(alert).toBeVisible();
      await expect(alert).toHaveText(/\S/);
      await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
    }
  });

  test('video-crop cuts the area chosen with the keyboard', async ({ page }, testInfo) => {
    test.setTimeout(180_000);
    const input = await recordedVideoFixture(page, 64, 32);
    const name = `lane-a-crop-box.${input.mimeType.startsWith('video/mp4') ? 'mp4' : 'webm'}`;
    // Starting area: 10% to 90%. Eight big steps make it 40% wide and high; then it goes to a corner.
    for (const { corner, moves, green } of [
      { corner: 'top-left', moves: [['Control+ArrowLeft', 2], ['Control+ArrowUp', 2]], green: true },
      { corner: 'bottom-right', moves: [['Control+ArrowRight', 10], ['Control+ArrowDown', 10]], green: false },
    ] as const) {
      await page.goto('/video-crop');
      await uploadFiles(page, '[data-test="file-input"]', { name, mimeType: input.mimeType, buffer: input.bytes });
      await expect(page.locator('[data-test="run"]')).toBeEnabled();
      const box = page.locator('[data-test="crop"]');
      for (const [key, times] of [['Control+Shift+ArrowLeft', 8], ['Control+Shift+ArrowUp', 8], ...moves] as const) {
        for (let press = 0; press < times; press += 1) {
          await box.press(key);
        }
      }
      const start = corner === 'top-left' ? 0 : 0.6;
      expect(JSON.parse((await box.getAttribute('data-rect'))!)).toEqual({ x: start, y: start, w: 0.4, h: 0.4 });
      await page.locator('[data-test="run"]').click();
      const video = await decodedVideo(page, await downloadResult(page, testInfo, `lane-a-crop-${corner}.mp4`));
      expect([video.width, video.height]).toEqual([26, 12]);
      const [red, middle, blue] = video.corners[0]!;
      expect(middle! > red! + 60 && middle! > blue! + 60).toBe(green);
    }
  });

  test('video-crop explains a file that is not a video, and one with only sound', async ({ page }) => {
    await page.goto('/video-crop');
    await uploadFiles(page, '[data-test="file-input"]', routeInput('lane-a-broken-crop.mp4', 'not a video stream', 'video/mp4'));
    await expectAnnouncedError(page, 'the browser could not open this video.');
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);

    await page.goto('/video-crop');
    await uploadFiles(page, '[data-test="file-input"]', { name: 'lane-a-sound-only.mp4', mimeType: 'video/mp4', buffer: sineWav() });
    await expect(page.locator('[data-test="run"]')).toBeEnabled();
    await page.locator('[data-test="run"]').click();
    await expectAnnouncedError(page, 'This file has no picture to crop.');
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });

  test('gif-tools explains unreadable GIF content and offers no output', async ({ page }) => {
    await openAndUpload(page, '/gif-tools', routeInput('lane-a-broken-tools.gif', 'not a GIF animation', 'image/gif'));
    await page.locator('[data-test="run"]').click();
    const alert = page.locator('[data-test="run-alert"]');
    await expect(alert).toBeVisible();
    await expect(alert).toHaveText(/\S/);
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });

  test('gif-webp-converter parses every quality, lossless and size setting in both directions', async ({ page }, testInfo) => {
    test.setTimeout(360_000);
    const pictures = [
      { name: 'lane-a-webp-red.png', color: '#ff0000', expected: [255, 0, 0] },
      { name: 'lane-a-webp-green.png', color: '#00ff00', expected: [0, 255, 0] },
      { name: 'lane-a-webp-blue.png', color: '#0000ff', expected: [0, 0, 255] },
    ];
    const files: { name: string; mimeType: string; buffer: Buffer }[] = [];
    for (const picture of pictures) {
      files.push({ name: picture.name, mimeType: 'image/png', buffer: await solidPngFixture(page, picture.color, 320, 160) });
    }
    await page.goto('/images-to-gif');
    await uploadFiles(page, '[data-test="file-input"]', files);
    await selectRadio(page, 'Set the timing as', 'Per picture');
    await page.getByRole('spinbutton', { name: 'Value' }).fill('250');
    await page.locator('[data-test="run"]').click();
    const sourceBytes = await downloadResult(page, testInfo, 'lane-a-gif-webp-source.gif');
    const source = decodedGifCenterPixels(sourceBytes);

    const convert = async (name: string, settings: { quality?: 'min' | 'max'; lossless?: boolean; size?: 'min' | 'max' }) => {
      await openAndUpload(page, '/gif-webp-converter', { name: 'lane-a-gif-webp.gif', mimeType: 'image/gif', buffer: sourceBytes });
      if (settings.quality) {
        await page.getByRole('slider', { name: 'Quality' }).press(settings.quality === 'min' ? 'Home' : 'End');
      }
      if (settings.lossless) {
        await page.getByRole('checkbox', { name: 'Lossless' }).check();
      }
      if (settings.size) {
        const size = page.getByRole('slider', { name: 'Size (%)' });
        await size.press(settings.size === 'min' ? 'Home' : 'End');
        await expect(size).toHaveAttribute('aria-valuenow', settings.size === 'min' ? '10' : '100');
      }
      await page.locator('[data-test="run"]').click();
      const bytes = await downloadResult(page, testInfo, `${name}.webp`);
      const webp = decodedAnimatedWebp(bytes);
      expect([webp.width, webp.height]).toEqual([settings.size === 'min' ? 32 : 320, settings.size === 'min' ? 16 : 160]);
      expect(webp.frames.length).toBeGreaterThanOrEqual(3);
      const raster = await decodedRaster(page, stillWebpDataUrl(webp.frames[0]!));
      const pixelOffset = 4 * (Math.floor(raster.height / 2) * raster.width + Math.floor(raster.width / 2));
      expect(raster.pixels[pixelOffset]!).toBeGreaterThan(raster.pixels[pixelOffset + 1]! + 50);
      expect(raster.pixels[pixelOffset]!).toBeGreaterThan(raster.pixels[pixelOffset + 2]! + 50);
      if (settings.lossless) {
        expect(Array.from(raster.pixels.slice(pixelOffset, pixelOffset + 3))).toEqual(source.pixels[0]!.slice(0, 3));
      }
      return bytes;
    };

    const defaultWebp = await convert('lane-a-gif-webp-default', {});
    const qualityMin = await convert('lane-a-gif-webp-quality-min', { quality: 'min' });
    const qualityMax = await convert('lane-a-gif-webp-quality-max', { quality: 'max' });
    const lossless = await convert('lane-a-gif-webp-lossless', { lossless: true });
    await convert('lane-a-gif-webp-size-min', { size: 'min' });
    expect(qualityMin.length).toBeLessThan(defaultWebp.length);
    expect(qualityMin.length).toBeLessThan(qualityMax.length);
    expect(lossless.length).not.toBe(qualityMax.length);

    await openAndUpload(page, '/gif-webp-converter', { name: 'lane-a-animated.webp', mimeType: 'image/webp', buffer: defaultWebp });
    await page.locator('[data-test="run"]').click();
    const convertedGif = decodedGifCenterPixels(await downloadResult(page, testInfo, 'lane-a-webp-to-gif.gif'));
    expect([convertedGif.width, convertedGif.height]).toEqual([source.width, source.height]);
    for (let frame = 0; frame < 3; frame += 1) {
      expect(rgbaDistance(convertedGif.pixels[frame]!, source.pixels[frame]!)).toBeLessThan(25);
    }
    expect(Math.abs(convertedGif.delays.reduce((total, delay) => total + delay, 0) - source.delays.reduce((total, delay) => total + delay, 0))).toBeLessThan(100);
  });

  test('gif-webp-converter explains unreadable content and offers no output', async ({ page }) => {
    await openAndUpload(page, '/gif-webp-converter', routeInput('lane-a-broken-gif-webp.gif', 'not a GIF or WebP file', 'image/gif'));
    await page.locator('[data-test="run"]').click();
    const alert = page.locator('[data-test="run-alert"]');
    await expect(alert).toBeVisible();
    await expect(alert).toHaveText(/\S/);
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });

  test('images-to-video parses timing, resolution, frame rate, fades and marked frame colours', async ({ page }, testInfo) => {
    test.setTimeout(360_000);
    const images = [
      { name: 'lane-a-slide-red.png', mimeType: 'image/png', buffer: await solidPngFixture(page, '#ff0000', 320, 180) },
      { name: 'lane-a-slide-blue.png', mimeType: 'image/png', buffer: await solidPngFixture(page, '#0000ff', 320, 180) },
    ];
    const scenarios = [
      { name: 'default', seconds: 2, fps: 30, resolution: 'HD (1280 x 720)', width: 1280, height: 720, fade: false },
      { name: 'minimum-time', seconds: 0.5, fps: 10, resolution: 'Full HD (1920 x 1080)', width: 1920, height: 1080, fade: false },
      { name: 'maximum-time', seconds: 10, fps: 10, resolution: 'Square (1080 x 1080)', width: 1080, height: 1080, fade: true },
      { name: 'maximum-fps', seconds: 0.5, fps: 60, resolution: 'HD (1280 x 720)', width: 1280, height: 720, fade: false },
    ] as const;
    for (const scenario of scenarios) {
      await page.goto('/images-to-video');
      await uploadFiles(page, '[data-test="file-input"]', images);
      if (scenario.name !== 'default') {
        await page.getByRole('spinbutton', { name: 'Seconds per picture' }).fill(String(scenario.seconds));
        await page.getByRole('spinbutton', { name: 'Frames per second' }).fill(String(scenario.fps));
        await selectOption(page, 'Size of the video', scenario.resolution);
        if (scenario.fade) {
          await page.getByRole('checkbox', { name: 'Fade in and out between pictures' }).check();
        }
      }
      await page.locator('[data-test="run"]').click();
      const bytes = await downloadResult(page, testInfo, `lane-a-images-to-video-${scenario.name}.mp4`);
      const timing = videoTrackTiming(bytes);
      expect(timing.frames).toBeGreaterThan(0);
      expect(Math.abs(timing.fps - scenario.fps)).toBeLessThan(0.5);
      expect(Math.abs(timing.duration - scenario.seconds * 2)).toBeLessThan(0.5);
      const video = await decodedVideo(page, bytes);
      expect([video.width, video.height]).toEqual([scenario.width, scenario.height]);
      expect(await mediaTrackCounts(page, bytes)).toEqual({ audio: 0, video: 1 });
      const points: [number, number][] = [[Math.floor(scenario.width / 2), Math.floor(scenario.height / 2)]];
      const sampleTimes = scenario.fade ? [0.75, 9.75, 10.25, 10.75] : [Math.min(0.25, scenario.seconds / 2), scenario.seconds + Math.min(0.25, scenario.seconds / 2)];
      const pixels = (await decodedVideoPointSamples(page, bytes, sampleTimes, points)).samples.map((sample) => sample[0]!);
      if (scenario.fade) {
        const total = (pixel: number[]) => pixel[0]! + pixel[1]! + pixel[2]!;
        expect(pixels[0]![0]).toBeGreaterThan(pixels[0]![2]! + 180);
        expect(total(pixels[1]!)).toBeLessThan(total(pixels[0]!));
        expect(total(pixels[2]!)).toBeLessThan(total(pixels[3]!));
        expect(pixels[3]![2]).toBeGreaterThan(pixels[3]![0]! + 180);
      }
      else {
        expect(pixels[0]![0]).toBeGreaterThan(pixels[0]![2]! + 180);
        expect(pixels[1]![2]).toBeGreaterThan(pixels[1]![0]! + 180);
      }
    }
  });

  test('images-to-video explains unreadable picture content and offers no output', async ({ page }) => {
    await page.goto('/images-to-video');
    await uploadFiles(page, '[data-test="file-input"]', [
      routeInput('lane-a-broken-slide.png', 'not a PNG image', 'image/png'),
      routeInput('lane-a-broken-slide-two.png', 'still not a PNG image', 'image/png'),
    ]);
    await page.locator('[data-test="run"]').click();
    const alert = page.locator('[data-test="run-alert"]');
    await expect(alert).toBeVisible();
    await expect(alert).toHaveText(/\S/);
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });

  test('merge-video parses both clips in upload order with each known audio signal', async ({ page }, testInfo) => {
    test.setTimeout(240_000);
    const first = await recordedMp4Fixture(page, testInfo, sineWav(2, 440, 12_000), 64, 32, ['#ff1000', '#d01000']);
    const second = await recordedMp4Fixture(page, testInfo, sineWav(2, 880, 12_000), 64, 32, ['#0010ff', '#0000d0']);
    const firstVideo = await decodedVideo(page, first);
    const firstPixels = (await decodedVideoPointSamples(page, first, [0.06], [[32, 16]])).samples[0]![0]!;
    const secondPixels = (await decodedVideoPointSamples(page, second, [0.06], [[32, 16]])).samples[0]![0]!;

    await page.goto('/merge-video');
    await uploadFiles(page, '[data-test="file-input"]', [
      { name: 'lane-a-first-clip.mp4', mimeType: 'video/mp4', buffer: first },
      { name: 'lane-a-second-clip.mp4', mimeType: 'video/mp4', buffer: second },
    ]);
    await expect(page.locator('[data-test="run"]')).toBeEnabled();
    await page.locator('[data-test="run"]').click();
    const bytes = await downloadResult(page, testInfo, 'lane-a-merged-video.mp4');
    const merged = await decodedVideo(page, bytes);
    expect([merged.width, merged.height]).toEqual([64, 32]);
    expect(Math.abs(merged.duration - firstVideo.duration * 2)).toBeLessThan(0.5);
    expect(await mediaTrackCounts(page, bytes)).toEqual({ audio: 1, video: 1 });
    const pixels = (await decodedVideoPointSamples(page, bytes, [0.06, firstVideo.duration + 0.06], [[32, 16]])).samples;
    expect(rgbaDistance(pixels[0]![0]!, firstPixels)).toBeLessThan(40);
    expect(rgbaDistance(pixels[1]![0]!, secondPixels)).toBeLessThan(40);
    const audio = await audioSectionFrequencies(page, bytes, 2);
    expect(Math.abs(audio.frequencies[0]! - 440)).toBeLessThan(20);
    expect(Math.abs(audio.frequencies[1]! - 880)).toBeLessThan(20);
  });

  test('merge-video explains unreadable clips and offers no output', async ({ page }, testInfo) => {
    const valid = await recordedMp4Fixture(page, testInfo);
    await page.goto('/merge-video');
    await uploadFiles(page, '[data-test="file-input"]', [
      { name: 'lane-a-valid-clip.mp4', mimeType: 'video/mp4', buffer: valid },
      routeInput('lane-a-broken-clip.mp4', 'not a video stream', 'video/mp4'),
    ]);
    await page.locator('[data-test="run"]').click();
    const alert = page.locator('[data-test="run-alert"]');
    await expect(alert).toBeVisible();
    await expect(alert).toHaveText(/\S/);
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });

  test('embed-subtitles writes the selected language and extract-subtitles parses every text format', async ({ page }, testInfo) => {
    test.setTimeout(300_000);
    const input = await recordedMp4Fixture(page, testInfo);
    const originalVideo = await decodedVideo(page, input);
    const originalFrames = await decodedVideoCornerFrames(page, input, [0.06, 0.16]);
    const subtitle = routeInput('lane-a-cue.srt', '1\n00:00:01,000 --> 00:00:02,000\nLane A embedded cue\n', 'application/x-subrip');

    await openAndUpload(page, '/embed-subtitles', { name: 'lane-a-embed-source.mp4', mimeType: 'video/mp4', buffer: input });
    await uploadFiles(page, '[data-kind="secondFile"] input[type="file"]', subtitle);
    await page.locator('[data-test="run"]').click();
    const embedded = await downloadResult(page, testInfo, 'lane-a-embedded-subtitle-track.mp4');
    expect(mp4SubtitleLanguages(embedded)).toEqual(['eng']);
    const embeddedVideo = await decodedVideo(page, embedded);
    expect([embeddedVideo.width, embeddedVideo.height]).toEqual([originalVideo.width, originalVideo.height]);
    expect(Math.abs(embeddedVideo.duration - originalVideo.duration)).toBeLessThan(0.05);
    const embeddedFrames = await decodedVideoCornerFrames(page, embedded, [0.06, 0.16]);
    for (let sample = 0; sample < originalFrames.frames.length; sample += 1) {
      for (let corner = 0; corner < 2; corner += 1) {
        expect(rgbaDistance(embeddedFrames.frames[sample]![corner]!, originalFrames.frames[sample]![corner]!)).toBeLessThan(5);
      }
    }

    for (const format of [
      { label: 'SRT', extension: 'srt', timing: '00:00:01,000 --> 00:00:02,000' },
      { label: 'WebVTT', extension: 'vtt', timing: '00:01.000 --> 00:02.000' },
      { label: 'ASS', extension: 'ass', timing: '0:00:01.00,0:00:02.00' },
    ]) {
      await openAndUpload(page, '/extract-subtitles', { name: 'lane-a-embedded.mp4', mimeType: 'video/mp4', buffer: embedded });
      await selectRadio(page, 'Format', format.label);
      await page.locator('[data-test="run"]').click();
      const output = (await downloadResult(page, testInfo, `lane-a-extracted-${format.extension}.${format.extension}`)).toString('utf8');
      expect(output).toContain(format.timing);
      expect(output).toContain('Lane A embedded cue');
      if (format.extension === 'vtt') {
        expect(output).toMatch(/^WEBVTT/);
      }
      if (format.extension === 'ass') {
        expect(output).toContain('Dialogue:');
      }
    }

    await openAndUpload(page, '/embed-subtitles', { name: 'lane-a-language-source.mp4', mimeType: 'video/mp4', buffer: input });
    await uploadFiles(page, '[data-kind="secondFile"] input[type="file"]', subtitle);
    await page.getByRole('textbox', { name: 'Language code' }).fill('por');
    await page.locator('[data-test="run"]').click();
    expect(mp4SubtitleLanguages(await downloadResult(page, testInfo, 'lane-a-embedded-portuguese.mp4'))).toEqual(['por']);
  });

  test('extract-subtitles picks the first or the second of two tracks', async ({ page }, testInfo) => {
    test.setTimeout(240_000);
    let video = await recordedMp4Fixture(page, testInfo);
    // embed-subtitles puts the new track before the ones already there.
    for (const [cue, language] of [['Lane A older cue', 'eng'], ['Lane A newer cue', 'por']] as const) {
      await openAndUpload(page, '/embed-subtitles', { name: `lane-a-two-tracks-${language}.mp4`, mimeType: 'video/mp4', buffer: video });
      await uploadFiles(page, '[data-kind="secondFile"] input[type="file"]', routeInput('lane-a-cue.srt', `1\n00:00:01,000 --> 00:00:02,000\n${cue}\n`, 'application/x-subrip'));
      await page.getByRole('textbox', { name: 'Language code' }).fill(language);
      await page.locator('[data-test="run"]').click();
      video = await downloadResult(page, testInfo, `lane-a-two-tracks-${language}-result.mp4`);
    }
    expect(mp4SubtitleLanguages(video)).toEqual(['por', 'eng']);

    for (const { track, cue, other } of [
      { track: '1', cue: 'Lane A newer cue', other: 'Lane A older cue' },
      { track: '2', cue: 'Lane A older cue', other: 'Lane A newer cue' },
    ]) {
      await openAndUpload(page, '/extract-subtitles', { name: 'lane-a-two-tracks.mp4', mimeType: 'video/mp4', buffer: video });
      await page.getByRole('spinbutton', { name: 'Subtitle track' }).fill(track);
      await page.locator('[data-test="run"]').click();
      const output = (await downloadResult(page, testInfo, `lane-a-track-${track}.srt`)).toString('utf8');
      expect(output).toContain('00:00:01,000 --> 00:00:02,000');
      expect(output).toContain(cue);
      expect(output).not.toContain(other);
    }
  });

  test('extract-subtitles explains an unreadable video and offers no output', async ({ page }) => {
    await openAndUpload(page, '/extract-subtitles', routeInput('lane-a-broken-extract.mp4', 'not a video stream', 'video/mp4'));
    await page.locator('[data-test="run"]').click();
    const alert = page.locator('[data-test="run-alert"]');
    await expect(alert).toBeVisible();
    await expect(alert).toHaveText(/\S/);
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });

  test('embed-subtitles and extract-subtitles explain missing files and tracks', async ({ page }, testInfo) => {
    const input = await recordedMp4Fixture(page, testInfo);
    await openAndUpload(page, '/embed-subtitles', { name: 'lane-a-missing-subtitle.mp4', mimeType: 'video/mp4', buffer: input });
    await page.locator('[data-test="run"]').click();
    await expectAnnouncedError(page, 'the subtitle file was not chosen or is empty.');
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);

    await openAndUpload(page, '/embed-subtitles', { name: 'lane-a-bad-language.mp4', mimeType: 'video/mp4', buffer: input });
    await uploadFiles(page, '[data-kind="secondFile"] input[type="file"]', routeInput('lane-a-cue.srt', '1\n00:00:01,000 --> 00:00:02,000\nLane A cue\n', 'application/x-subrip'));
    await page.getByRole('textbox', { name: 'Language code' }).fill('en');
    await page.locator('[data-test="run"]').click();
    await expectAnnouncedError(page, 'the language code is not three letters.');
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);

    await openAndUpload(page, '/extract-subtitles', { name: 'lane-a-without-subtitles.mp4', mimeType: 'video/mp4', buffer: input });
    await page.locator('[data-test="run"]').click();
    await expectAnnouncedError(page, 'this video has no subtitle track inside it.');
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);

    await openAndUpload(page, '/embed-subtitles', { name: 'lane-a-one-track-source.mp4', mimeType: 'video/mp4', buffer: input });
    await uploadFiles(page, '[data-kind="secondFile"] input[type="file"]', routeInput('lane-a-cue.srt', '1\n00:00:01,000 --> 00:00:02,000\nLane A cue\n', 'application/x-subrip'));
    await page.locator('[data-test="run"]').click();
    const oneTrack = await downloadResult(page, testInfo, 'lane-a-one-subtitle-track.mp4');

    await openAndUpload(page, '/extract-subtitles', { name: 'lane-a-track-range.mp4', mimeType: 'video/mp4', buffer: oneTrack });
    await page.getByRole('spinbutton', { name: 'Subtitle track' }).fill('99');
    await page.locator('[data-test="run"]').click();
    await expectAnnouncedError(page, 'the video does not have that many subtitle tracks.');
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);

    await openAndUpload(page, '/embed-subtitles', routeInput('lane-a-broken-embed.mp4', 'not a video stream', 'video/mp4'));
    await uploadFiles(page, '[data-kind="secondFile"] input[type="file"]', routeInput('lane-a-cue.srt', '1\n00:00:01,000 --> 00:00:02,000\nLane A cue\n', 'application/x-subrip'));
    await page.locator('[data-test="run"]').click();
    const alert = page.locator('[data-test="run-alert"]');
    await expect(alert).toBeVisible();
    await expect(alert).toHaveText(/\S/);
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });

  test('burn-subtitles parses the caption pixels at minimum, default and maximum text sizes', async ({ page }, testInfo) => {
    test.setTimeout(300_000);
    const input = await recordedMp4Fixture(page, testInfo, sineWav(), 320, 180);
    const points: [number, number][] = [[5, 5]];
    for (let y = 112; y <= 176; y += 4) {
      for (let x = 12; x <= 308; x += 4) {
        points.push([x, y]);
      }
    }
    const baseline = (await decodedVideoPointSamples(page, input, [1], points)).samples[0]!;
    const changedPixels: number[] = [];
    for (const fontSize of [8, 24, 72]) {
      await openAndUpload(page, '/burn-subtitles', { name: 'lane-a-burn-source.mp4', mimeType: 'video/mp4', buffer: input });
      await uploadFiles(page, '[data-kind="secondFile"] input[type="file"]', routeInput('lane-a-burn-caption.srt', '1\n00:00:00,000 --> 00:00:02,000\nLANE A\n', 'application/x-subrip'));
      if (fontSize !== 24) {
        await page.getByRole('spinbutton', { name: 'Text size' }).fill(String(fontSize));
      }
      await page.locator('[data-test="run"]').click();
      const bytes = await downloadResult(page, testInfo, `lane-a-burn-subtitles-${fontSize}.mp4`);
      const video = await decodedVideo(page, bytes);
      expect([video.width, video.height]).toEqual([320, 180]);
      const pixels = (await decodedVideoPointSamples(page, bytes, [1], points)).samples[0]!;
      expect(pixels[0]![1]).toBeGreaterThan(pixels[0]![0]! + 70);
      const changed = pixels.slice(1).reduce((count, pixel, index) => count + Number(rgbaDistance(pixel, baseline[index + 1]!) > 80), 0);
      expect(changed).toBeGreaterThan(0);
      changedPixels.push(changed);
    }
    expect(changedPixels[0]!).toBeLessThan(changedPixels[1]!);
    expect(changedPixels[1]).toBeLessThan(changedPixels[2]!);
  });

  test('burn-subtitles explains a missing subtitle file and unreadable video', async ({ page }, testInfo) => {
    const input = await recordedMp4Fixture(page, testInfo);
    await openAndUpload(page, '/burn-subtitles', { name: 'lane-a-burn-no-subtitle.mp4', mimeType: 'video/mp4', buffer: input });
    await page.locator('[data-test="run"]').click();
    await expectAnnouncedError(page, 'the subtitle file was not chosen or is empty.');
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);

    await openAndUpload(page, '/burn-subtitles', routeInput('lane-a-broken-burn.mp4', 'not a video stream', 'video/mp4'));
    await uploadFiles(page, '[data-kind="secondFile"] input[type="file"]', routeInput('lane-a-burn-caption.srt', '1\n00:00:00,000 --> 00:00:02,000\nLANE A\n', 'application/x-subrip'));
    await page.locator('[data-test="run"]').click();
    const alert = page.locator('[data-test="run-alert"]');
    await expect(alert).toBeVisible();
    await expect(alert).toHaveText(/\S/);
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });

  test('video-metadata removes container encoder tags and preserves parsed video and audio streams', async ({ page }, testInfo) => {
    const input = await recordedMp4Fixture(page, testInfo);
    const original = await decodedVideo(page, input);
    const originalFrames = await decodedVideoCornerFrames(page, input, [0.06, 0.16]);
    const originalAudio = await decodedAudio(page, input, [440]);
    expect(input.includes(Buffer.from('Lavf'))).toBe(true);

    await openAndUpload(page, '/video-metadata', { name: 'lane-a-metadata-source.mp4', mimeType: 'video/mp4', buffer: input });
    await page.locator('[data-test="run"]').click();
    const bytes = await downloadResult(page, testInfo, 'lane-a-clean-video-metadata.mp4');
    expect(bytes.includes(Buffer.from('Lavf'))).toBe(false);
    const output = await decodedVideo(page, bytes);
    expect([output.width, output.height]).toEqual([original.width, original.height]);
    expect(Math.abs(output.duration - original.duration)).toBeLessThan(0.05);
    const frames = await decodedVideoCornerFrames(page, bytes, [0.06, 0.16]);
    for (let sample = 0; sample < frames.frames.length; sample += 1) {
      for (let corner = 0; corner < 2; corner += 1) {
        expect(rgbaDistance(frames.frames[sample]![corner]!, originalFrames.frames[sample]![corner]!)).toBeLessThan(5);
      }
    }
    expect(await mediaTrackCounts(page, bytes)).toEqual({ audio: 1, video: 1 });
    const audio = await decodedAudio(page, bytes, [440]);
    expect(Math.abs(audio.duration - originalAudio.duration)).toBeLessThan(0.05);
    expect(Math.abs(audio.frequency - 440)).toBeLessThan(15);
  });

  test('video-metadata explains an unreadable video and offers no output', async ({ page }) => {
    await openAndUpload(page, '/video-metadata', routeInput('lane-a-broken-metadata.mp4', 'not a video stream', 'video/mp4'));
    await page.locator('[data-test="run"]').click();
    const alert = page.locator('[data-test="run-alert"]');
    await expect(alert).toBeVisible();
    await expect(alert).toHaveText(/\S/);
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });

  test('watermark-video parses text and image pixels for every position and visual bound', async ({ page }, testInfo) => {
    test.setTimeout(900_000);
    const input = await recordedMp4Fixture(page, testInfo, sineWav(), 320, 180);
    const logoDataUrl = await page.evaluate(() => {
      const canvas = document.createElement('canvas');
      canvas.width = 16;
      canvas.height = 16;
      const context = canvas.getContext('2d')!;
      context.fillStyle = '#ff00ff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      return canvas.toDataURL('image/png');
    });
    const logo = Buffer.from(logoDataUrl.slice(logoDataUrl.indexOf(',') + 1), 'base64');
    const outsidePoint: [number, number] = [310, 170];
    const sourceOutside = (await decodedVideoPointSamples(page, input, [0.06], [outsidePoint])).samples[0]![0]!;
    const positions = [
      { id: 'tl', label: 'Top left', text: [20, 20, 180, 78], image: [56, 56] },
      { id: 'tc', label: 'Top centre', text: [70, 20, 250, 78], image: [160, 56] },
      { id: 'tr', label: 'Top right', text: [140, 20, 300, 78], image: [264, 56] },
      { id: 'l', label: 'Middle left', text: [20, 62, 180, 122], image: [56, 90] },
      { id: 'c', label: 'Centre', text: [70, 62, 250, 122], image: [160, 90] },
      { id: 'r', label: 'Middle right', text: [140, 62, 300, 122], image: [264, 90] },
      { id: 'bl', label: 'Bottom left', text: [20, 100, 180, 164], image: [56, 124] },
      { id: 'bc', label: 'Bottom centre', text: [70, 100, 250, 164], image: [160, 124] },
      { id: 'br', label: 'Bottom right', text: [140, 100, 300, 164], image: [264, 124] },
    ] as const;
    const pointsIn = (bounds: readonly [number, number, number, number], step = 2): [number, number][] => {
      const points: [number, number][] = [];
      for (let y = bounds[1]; y <= bounds[3]; y += step) {
        for (let x = bounds[0]; x <= bounds[2]; x += step) {
          points.push([x, y]);
        }
      }
      return points;
    };
    const render = async (
      mode: 'Text' | 'Image',
      position: string,
      opacity: number,
      fontSize: number,
      imageWidth: number,
      points: [number, number][],
      name: string,
    ) => {
      await openAndUpload(page, '/watermark-video', { name: 'lane-a-watermark-source.mp4', mimeType: 'video/mp4', buffer: input });
      await selectRadio(page, 'Mark with', mode);
      await selectOption(page, 'Place', position);
      await page.getByRole('spinbutton', { name: 'Strength of the mark' }).fill(String(opacity));
      if (mode === 'Text') {
        await page.getByRole('textbox', { name: 'Text' }).fill('LANE A');
      }
      else {
        await uploadFiles(page, '[data-kind="secondFile"] input[type="file"]', { name: 'lane-a-logo.png', mimeType: 'image/png', buffer: logo });
      }
      await page.locator('.vk-adv-head').click();
      if (mode === 'Text') {
        await page.getByRole('spinbutton', { name: 'Text size' }).fill(String(fontSize));
        await page.getByRole('button', { name: 'Text colour' }).click();
        const hexField = page.locator('.n-color-picker-panel input').last();
        await hexField.fill('#ff00ff');
        await hexField.press('Enter');
      }
      else {
        await page.getByRole('spinbutton', { name: 'Logo width (% of the video)' }).fill(String(imageWidth));
      }
      await page.locator('[data-test="run"]').click();
      const bytes = await downloadResult(page, testInfo, `lane-a-watermark-${name}.mp4`);
      const output = await decodedVideoPointSamples(page, bytes, [0.06], points);
      expect([output.width, output.height]).toEqual([320, 180]);
      return output.samples[0]!;
    };
    const isMagenta = (pixel: number[]) => pixel[0]! > pixel[1]! + 45 && pixel[2]! > pixel[1]! + 45;
    const magentaSignal = (pixel: number[], baseline: number[]) => pixel[0]! + pixel[2]! - 2 * pixel[1]! - baseline[0]! - baseline[2]! + 2 * baseline[1]!;

    for (const position of positions) {
      const points = [...pointsIn(position.text), outsidePoint];
      const pixels = await render('Text', position.label, 100, 36, 20, points, `text-${position.id}`);
      expect(pixels.slice(0, -1).some(isMagenta)).toBe(true);
      expect(rgbaDistance(pixels[pixels.length - 1]!, sourceOutside)).toBeLessThan(40);
    }

    const textSizePoints = pointsIn([0, 0, 319, 179]);
    const textCounts: number[] = [];
    for (const fontSize of [8, 36, 120]) {
      const pixels = await render('Text', 'Top left', 100, fontSize, 20, textSizePoints, `text-size-${fontSize}`);
      textCounts.push(pixels.filter(isMagenta).length);
    }
    expect(textCounts[0]!).toBeLessThan(textCounts[1]!);
    expect(textCounts[1]!).toBeLessThan(textCounts[2]!);

    const textOpacityPoints = pointsIn([20, 20, 180, 78]);
    const textBaseline = (await decodedVideoPointSamples(page, input, [0.06], textOpacityPoints)).samples[0]!;
    const textOpacitySignals: number[] = [];
    for (const opacity of [5, 50, 100]) {
      const pixels = await render('Text', 'Top left', opacity, 36, 20, textOpacityPoints, `text-opacity-${opacity}`);
      textOpacitySignals.push(pixels.reduce((sum, pixel, index) => sum + Math.max(0, magentaSignal(pixel, textBaseline[index]!)), 0));
    }
    expect(textOpacitySignals[0]!).toBeLessThan(textOpacitySignals[1]!);
    expect(textOpacitySignals[1]!).toBeLessThan(textOpacitySignals[2]!);

    for (const position of positions) {
      const point: [number, number] = [position.image[0], position.image[1]];
      const pixels = await render('Image', position.label, 100, 36, 20, [point, outsidePoint], `image-${position.id}`);
      expect(isMagenta(pixels[0]!)).toBe(true);
      expect(rgbaDistance(pixels[1]!, sourceOutside)).toBeLessThan(40);
    }

    const imageOpacityPoint: [number, number] = [264, 56];
    const imageOpacityBaseline = (await decodedVideoPointSamples(page, input, [0.06], [imageOpacityPoint])).samples[0]![0]!;
    const imageOpacitySignals: number[] = [];
    for (const opacity of [5, 50, 100]) {
      const pixels = await render('Image', 'Top right', opacity, 36, 20, [imageOpacityPoint], `image-opacity-${opacity}`);
      imageOpacitySignals.push(magentaSignal(pixels[0]!, imageOpacityBaseline));
    }
    expect(imageOpacitySignals[0]!).toBeLessThan(imageOpacitySignals[1]!);
    expect(imageOpacitySignals[1]!).toBeLessThan(imageOpacitySignals[2]!);

    const imageWidthPoints: [number, number][] = [[250, 32], [100, 32], [288, 32]];
    const imageWidthBaseline = (await decodedVideoPointSamples(page, input, [0.06], imageWidthPoints)).samples[0]!;
    const imageWidthPixels: number[][] = [];
    for (const imageWidth of [5, 20, 80]) {
      const pixels = await render('Image', 'Top right', 100, 36, imageWidth, imageWidthPoints, `image-width-${imageWidth}`);
      imageWidthPixels.push(...pixels);
    }
    expect(rgbaDistance(imageWidthPixels[0]!, imageWidthBaseline[0]!)).toBeLessThan(40);
    expect(isMagenta(imageWidthPixels[2]!)).toBe(true);
    expect(isMagenta(imageWidthPixels[3]!)).toBe(true);
    expect(isMagenta(imageWidthPixels[7]!)).toBe(true);
  });

  test('stabilize-video reduces the measured marker movement at every strength', async ({ page }, testInfo) => {
    test.setTimeout(300_000);
    const input = await recordedJitterVideoFixture(page);
    const sampleTimes = Array.from({ length: 10 }, (_, frame) => 0.05 + frame * 0.1);
    const original = await decodedVideoRedCentroids(page, input.bytes, sampleTimes, input.mimeType);
    const averageMovement = (centroids: [number, number][]) => centroids.slice(1).reduce((sum, point, index) => {
      const previous = centroids[index]!;
      return sum + Math.hypot(point[0] - previous[0], point[1] - previous[1]);
    }, 0) / (centroids.length - 1);
    const originalMovement = averageMovement(original.centroids);
    expect([original.width, original.height]).toEqual([320, 180]);
    expect(originalMovement).toBeGreaterThan(3);

    for (const [label, strength] of [
      ['Light', 'light'], ['Medium', 'medium'], ['Strong', 'strong'],
    ] as const) {
      const extension = input.mimeType.startsWith('video/mp4') ? 'mp4' : 'webm';
      await openAndUpload(page, '/stabilize-video', {
        name: `lane-a-shaky-source.${extension}`,
        mimeType: input.mimeType,
        buffer: input.bytes,
      });
      await selectRadio(page, 'Strength', label);
      await page.locator('[data-test="run"]').click();
      const bytes = await downloadResult(page, testInfo, `lane-a-stabilized-${strength}.mp4`);
      const output = await decodedVideoRedCentroids(page, bytes, sampleTimes);
      expect([output.width, output.height]).toEqual([320, 180]);
      expect(Math.abs(output.duration - original.duration)).toBeLessThan(0.4);
      expect(output.centroids.every(([x, y]) => x > 120 && x < 190 && y > 60 && y < 110), JSON.stringify({ strength, got: output.centroids, want: original.centroids })).toBe(true);
      expect(averageMovement(output.centroids)).toBeLessThan(originalMovement * 0.8);
    }
  });

  test('video-compress parses every width and the minimum, default and maximum CRF', async ({ page }, testInfo) => {
    test.setTimeout(300_000);
    const input = await recordedMp4Fixture(page, testInfo);
    const original = await decodedVideo(page, input);
    const originalAudio = await decodedAudio(page, input, [440]);
    const widthOutputs = new Map<number, Buffer>();
    for (const width of [240, 360, 480, 720, 1080]) {
      await openAndUpload(page, '/video-compress', { name: 'lane-a-compress-source.mp4', mimeType: 'video/mp4', buffer: input });
      await selectOption(page, 'Video width', `${width}p`);
      await page.locator('[data-test="run"]').click();
      const bytes = await downloadResult(page, testInfo, `lane-a-video-compress-${width}.mp4`);
      widthOutputs.set(width, bytes);
      const video = await decodedVideo(page, bytes);
      expect([video.width, video.height]).toEqual([width, width / 2]);
      expect(Math.abs(video.duration - original.duration)).toBeLessThan(0.4);
      const [red, green] = video.corners[0]!;
      expect(green!).toBeGreaterThan(red! + 70);
      const audio = await decodedAudio(page, bytes, [440]);
      expect(Math.abs(audio.duration - originalAudio.duration)).toBeLessThan(0.4);
      expect(Math.abs(audio.frequency - 440)).toBeLessThan(15);
    }

    const qualityOutputs = new Map<number, Buffer>([[23, widthOutputs.get(480)!]]);
    for (const crf of [0, 51]) {
      await openAndUpload(page, '/video-compress', { name: 'lane-a-compress-quality-source.mp4', mimeType: 'video/mp4', buffer: input });
      await page.getByRole('spinbutton', { name: 'Quality (CRF)' }).fill(String(crf));
      await page.locator('[data-test="run"]').click();
      const bytes = await downloadResult(page, testInfo, `lane-a-video-compress-crf-${crf}.mp4`);
      qualityOutputs.set(crf, bytes);
      const video = await decodedVideo(page, bytes);
      expect([video.width, video.height]).toEqual([480, 240]);
      expect(video.corners[0]![1]).toBeGreaterThan(video.corners[0]![0]! + 70);
    }
    const sourcePixels = original.corners;
    const losslessPixels = (await decodedVideo(page, qualityOutputs.get(0)!)).corners;
    const lossyPixels = (await decodedVideo(page, qualityOutputs.get(51)!)).corners;
    const totalDistance = (pixels: number[][]) => pixels.reduce((total, pixel, index) => total + rgbaDistance(pixel, sourcePixels[index]!), 0);
    expect(totalDistance(losslessPixels)).toBeLessThanOrEqual(totalDistance(lossyPixels));
    expect(qualityOutputs.get(0)!.length).toBeGreaterThan(qualityOutputs.get(51)!.length);
  });

  test('video-compress explains an unreadable video and offers no output', async ({ page }) => {
    await openAndUpload(page, '/video-compress', routeInput('lane-a-broken-compress.mp4', 'not a video stream', 'video/mp4'));
    await page.locator('[data-test="run"]').click();
    const alert = page.locator('[data-test="run-alert"]');
    await expect(alert).toBeVisible();
    await expect(alert).toHaveText(/\S/);
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });

  test('video-loop parses repeated video frames and audio for the minimum, default and changed count', async ({ page }, testInfo) => {
    test.setTimeout(180_000);
    // Each colour lasts 500 ms: where ffmpeg joins a repeat can differ by some tens of ms from duration / loops,
    // so the samples sit in the middle of a colour and never next to a change.
    const input = await recordedMp4Fixture(page, testInfo, sineWav(), 64, 32, undefined, false, 5);
    const originalVideo = await decodedVideo(page, input);
    const originalTiming = videoTrackTiming(input);
    const originalAudio = await decodedAudio(page, input, [440]);
    const sampleTimes = [0.25, 0.75, 1.25, 1.75];
    const originalFrames = await decodedVideoCornerFrames(page, input, sampleTimes);
    expect(originalFrames.frames[0]![0]![1]).toBeGreaterThan(originalFrames.frames[0]![0]![0]! + 50);
    expect(rgbaDistance(originalFrames.frames[0]![1]!, originalFrames.frames[1]![1]!)).toBeGreaterThan(40);

    for (const loops of [1, 2, 3]) {
      await openAndUpload(page, '/video-loop', { name: 'lane-a-loop-source.mp4', mimeType: 'video/mp4', buffer: input });
      if (loops !== 2) {
        await page.getByRole('spinbutton').fill(String(loops));
      }
      await page.locator('[data-test="run"]').click();
      const bytes = await downloadResult(page, testInfo, `lane-a-video-loop-${loops}.mp4`);
      const video = await decodedVideo(page, bytes);
      expect([video.width, video.height]).toEqual([originalVideo.width, originalVideo.height]);
      expect(Math.abs(video.duration - originalVideo.duration * loops)).toBeLessThan(0.45);

      // Each repeat starts one whole file later (the sound can outlast the picture).
      const times = Array.from({ length: loops }, (_, repeat) => sampleTimes.map((time) => (repeat * video.duration) / loops + time)).flat();
      const frames = await decodedVideoCornerFrames(page, bytes, times);
      for (let repeat = 0; repeat < loops; repeat += 1) {
        for (let sample = 0; sample < sampleTimes.length; sample += 1) {
          for (let corner = 0; corner < 2; corner += 1) {
            expect(rgbaDistance(frames.frames[repeat * sampleTimes.length + sample]![corner]!, originalFrames.frames[sample]![corner]!), JSON.stringify({ loops, repeat, sample, corner, outputS: video.duration, inputS: originalVideo.duration, trackS: originalTiming.duration, got: frames.frames, want: originalFrames.frames })).toBeLessThan(40);
          }
        }
      }

      const audio = await decodedAudio(page, bytes, [440]);
      expect(Math.abs(audio.duration - originalAudio.duration * loops)).toBeLessThan(0.45);
      expect(Math.abs(audio.frequency - 440)).toBeLessThan(15);
      expect(Math.abs(audio.rms - originalAudio.rms) / originalAudio.rms).toBeLessThan(0.2);
    }
  });

  test('video-loop explains an unreadable video and offers no output', async ({ page }) => {
    await openAndUpload(page, '/video-loop', routeInput('lane-a-broken-video.mp4', 'not a video stream', 'video/mp4'));
    await page.locator('[data-test="run"]').click();
    const alert = page.locator('[data-test="run-alert"]');
    await expect(alert).toBeVisible();
    await expect(alert).toHaveText(/\S/);
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });

  test('mute-video parses unchanged frames and removes the source audio track', async ({ page }, testInfo) => {
    const input = await recordedMp4Fixture(page, testInfo);
    const original = await decodedVideo(page, input);
    const originalTiming = videoTrackTiming(input);
    const originalFrames = await decodedVideoCornerFrames(page, input, [0.06, 0.16, 0.26]);
    expect(await mediaTrackCounts(page, input)).toEqual({ audio: 1, video: 1 });

    await openAndUpload(page, '/mute-video', { name: 'lane-a-mute-source.mp4', mimeType: 'video/mp4', buffer: input });
    await page.locator('[data-test="run"]').click();
    const bytes = await downloadResult(page, testInfo, 'lane-a-muted-video.mp4');
    const output = await decodedVideo(page, bytes);
    expect([output.width, output.height]).toEqual([original.width, original.height]);
    expect(Math.abs(videoTrackTiming(bytes).duration - originalTiming.duration)).toBeLessThan(0.05);
    const outputFrames = await decodedVideoCornerFrames(page, bytes, [0.06, 0.16, 0.26]);
    for (let sample = 0; sample < originalFrames.frames.length; sample += 1) {
      for (let corner = 0; corner < 2; corner += 1) {
        expect(rgbaDistance(outputFrames.frames[sample]![corner]!, originalFrames.frames[sample]![corner]!)).toBeLessThan(5);
      }
    }
    expect(await mediaTrackCounts(page, bytes)).toEqual({ audio: 0, video: 1 });
  });

  test('mute-video explains an unreadable video and offers no output', async ({ page }) => {
    await openAndUpload(page, '/mute-video', routeInput('lane-a-broken-mute.mp4', 'not a video stream', 'video/mp4'));
    await page.locator('[data-test="run"]').click();
    const alert = page.locator('[data-test="run-alert"]');
    await expect(alert).toBeVisible();
    await expect(alert).toHaveText(/\S/);
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });

  test('reverse-video reverses marked frame order and each known audio section', async ({ page }, testInfo) => {
    test.setTimeout(180_000);
    const expectedAudio = [440, 550, 660, 770];
    const input = await recordedMp4Fixture(page, testInfo, sequenceWav(expectedAudio));
    const original = await decodedVideo(page, input);
    const originalTiming = videoTrackTiming(input);
    const candidates = [0.06, 0.16, 0.26, 0.36, 0.46];
    const inputFrames = await decodedVideoCornerFrames(page, input, [...candidates, ...candidates.map((time) => originalTiming.duration - time)]);
    const selected = candidates.findIndex((_, index) => rgbaDistance(inputFrames.frames[index]![1]!, inputFrames.frames[candidates.length + index]![1]!) > 40);
    expect(selected).toBeGreaterThanOrEqual(0);

    await openAndUpload(page, '/reverse-video', { name: 'lane-a-reverse-source.mp4', mimeType: 'video/mp4', buffer: input });
    await page.locator('[data-test="run"]').click();
    const bytes = await downloadResult(page, testInfo, 'lane-a-reversed-video.mp4');
    const reversed = await decodedVideo(page, bytes);
    expect([reversed.width, reversed.height]).toEqual([original.width, original.height]);
    expect(Math.abs(reversed.duration - original.duration)).toBeLessThan(0.3);
    const selectedTime = candidates[selected]!;
    const outputTiming = videoTrackTiming(bytes);
    const outputFrames = await decodedVideoCornerFrames(page, bytes, [selectedTime, outputTiming.duration - selectedTime]);
    expect(rgbaDistance(outputFrames.frames[0]![1]!, inputFrames.frames[candidates.length + selected]![1]!)).toBeLessThan(40);
    expect(rgbaDistance(outputFrames.frames[1]![1]!, inputFrames.frames[selected]![1]!)).toBeLessThan(40);

    const audio = await audioSectionFrequencies(page, bytes, expectedAudio.length);
    for (let section = 0; section < expectedAudio.length; section += 1) {
      expect(Math.abs(audio.frequencies[section]! - expectedAudio[expectedAudio.length - section - 1]!)).toBeLessThan(25);
    }
  });

  test('reverse-video explains an unreadable video and offers no output', async ({ page }) => {
    await openAndUpload(page, '/reverse-video', routeInput('lane-a-broken-reverse.mp4', 'not a video stream', 'video/mp4'));
    await page.locator('[data-test="run"]').click();
    const alert = page.locator('[data-test="run-alert"]');
    await expect(alert).toBeVisible();
    await expect(alert).toHaveText(/\S/);
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });

  const postscriptDpis = [
    { label: 'Small file', value: 100 },
    { label: 'Normal', value: 150 },
    { label: 'Sharp, big file', value: 300 },
  ] as const;
  const postscriptOutputs = [
    { label: 'PDF', value: 'pdf' },
    { label: 'PNG images', value: 'png' },
  ] as const;
  for (const output of postscriptOutputs) {
    for (const dpi of postscriptDpis) {
      test(`postscript-converter parses its ${output.value} output at ${dpi.value} DPI`, async ({ page }, testInfo) => {
        const eps = '%!PS-Adobe-3.0 EPSF-3.0\n%%BoundingBox: 0 0 72 36\n%%EndComments\n1 0 0 setrgbcolor 0 0 72 36 rectfill\n/Helvetica findfont 6 scalefont setfont\n2 15 moveto (Lane A PostScript marker) show\nshowpage\n';
        await openAndUpload(page, '/postscript-converter', routeInput('lane-a-marker.eps', eps, 'application/eps'));
        await selectRadio(page, 'Output', output.label);
        await selectRadio(page, 'Quality of the images', dpi.label);
        await page.locator('[data-test="run"]').click();
        const bytes = await downloadResult(page, testInfo, `lane-a-postscript-${output.value}-${dpi.value}.${output.value}`);
        let dimensions: number[];
        let marker: boolean;
        if (output.value === 'pdf') {
          const parsed = await pdfPages(bytes);
          dimensions = parsed[0]!.size;
          marker = parsed[0]!.text.includes('Lane A PostScript marker');
        }
        else {
          dimensions = [bytes.readUInt32BE(16), bytes.readUInt32BE(20)];
          const samples = await pngSamples(page, bytes, [[0, 0], [Math.floor(dimensions[0]! / 2), Math.floor(dimensions[1]! / 2)]]);
          marker = samples.every(([red, green, blue, alpha]) => red === 255 && green === 0 && blue === 0 && alpha === 255);
        }
        expect({ dimensions, marker }).toEqual({ dimensions: output.value === 'pdf' ? [72, 36] : [dpi.value, dpi.value / 2], marker: true });
      });
    }
  }

  test('postscript-converter announces a damaged PostScript file and offers no output', async ({ page }) => {
    await openAndUpload(page, '/postscript-converter', routeInput('lane-a-broken.ps', 'not PostScript', 'application/postscript'));
    await selectRadio(page, 'Output', 'PDF');
    await page.locator('[data-test="run"]').click();
    await expectAnnouncedError(page, 'Virki could not read this PostScript file.');
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });

  for (const pageFormat of Object.keys(PageSizes) as (keyof typeof PageSizes)[]) {
    test(`image-to-pdf-pages parses the marked image on ${pageFormat} paper`, async ({ page }, testInfo) => {
      const bytes = await imagePagesPdf(page, testInfo, `lane-a-image-pages-${pageFormat}.pdf`, { pageFormat });
      const parsed = await pdfPages(bytes);
      const expected = PageSizes[pageFormat];
      expect(parsed).toHaveLength(1);
      expect(parsed[0]!.size[0]).toBeCloseTo(expected[0], 1);
      expect(parsed[0]!.size[1]).toBeCloseTo(expected[1], 1);
      expect(await pdfImageSamples(bytes, [[4, 4], [28, 4], [4, 12], [28, 12]])).toEqual([
        [255, 0, 0, 255], [0, 255, 0, 255], [0, 0, 255, 255], [255, 255, 255, 255],
      ]);
    });
  }

  for (const unit of [
    { label: 'Points', padding: 14.17 },
    { label: 'Millimetres', padding: 5 * 72 / 25.4 },
    { label: 'Inches', padding: 14.4 },
  ] as const) {
    test(`image-to-pdf-pages converts the A4 page and margin in ${unit.label}`, async ({ page }, testInfo) => {
      const bytes = await imagePagesPdf(page, testInfo, `lane-a-image-pages-unit-${unit.label.toLowerCase()}.pdf`, { unit: unit.label });
      const parsed = await pdfPages(bytes);
      const placement = await pdfImagePlacement(bytes);
      const [width, height] = PageSizes.A4;
      expect(parsed).toHaveLength(1);
      expect(parsed[0]!.size[0]).toBeCloseTo(width, 1);
      expect(parsed[0]!.size[1]).toBeCloseTo(height, 1);
      expect(placement).toBeDefined();
      expect(placement![0]).toBeCloseTo(unit.padding, 1);
      expect(placement![1]).toBeCloseTo(unit.padding, 1);
      expect(placement![2]).toBeCloseTo(width - 2 * unit.padding, 1);
      expect(placement![3]).toBeCloseTo(height - 2 * unit.padding, 1);
      expect(await pdfImageSamples(bytes, [[4, 4], [28, 4], [4, 12], [28, 12]])).toEqual([
        [255, 0, 0, 255], [0, 255, 0, 255], [0, 0, 255, 255], [255, 255, 255, 255],
      ]);
    });
  }

  for (const padding of [
    { label: 'minimum', value: 0, points: 0 },
    { label: 'default', value: 5, points: 5 * 72 / 25.4 },
    { label: 'custom', value: 20, points: 20 * 72 / 25.4 },
  ]) {
    test(`image-to-pdf-pages places the image inside the ${padding.label} page margin`, async ({ page }, testInfo) => {
      const bytes = await imagePagesPdf(page, testInfo, `lane-a-image-pages-padding-${padding.label}.pdf`, { padding: padding.value });
      const parsed = await pdfPages(bytes);
      const placement = await pdfImagePlacement(bytes);
      const [width, height] = PageSizes.A4;
      expect(parsed).toHaveLength(1);
      expect(placement).toBeDefined();
      expect(placement![0]).toBeCloseTo(padding.points, 1);
      expect(placement![1]).toBeCloseTo(padding.points, 1);
      expect(placement![2]).toBeCloseTo(width - 2 * padding.points, 1);
      expect(placement![3]).toBeCloseTo(height - 2 * padding.points, 1);
    });
  }

  for (const scale of [
    { label: 'minimum pixels and squares', options: { pixelsPerSquare: 1, squareQuantity: 1 }, pages: 8 },
    { label: 'custom pixel count', options: { pixelsPerSquare: 50 }, pages: 2 },
    { label: 'custom square count', options: { squareQuantity: 1000 }, pages: 3 },
    { label: 'custom printed square size', options: { sizePerSquare: 1000 }, pages: 2 },
  ]) {
    test(`image-to-pdf-pages parses ${scale.label} as ${scale.pages} marked page${scale.pages === 1 ? '' : 's'}`, async ({ page }, testInfo) => {
      const bytes = await imagePagesPdf(page, testInfo, `lane-a-image-pages-scale-${scale.pages}.pdf`, scale.options);
      const parsed = await pdfPages(bytes);
      const [width, height] = PageSizes.A4;
      expect(parsed).toHaveLength(scale.pages);
      expect(parsed.every((item) => Math.abs(item.size[0] - width) < 0.1 && Math.abs(item.size[1] - height) < 0.1)).toBe(true);
      expect(await pdfImageSamples(bytes, [[4, 4]])).toEqual([[255, 0, 0, 255]]);
    });
  }

  for (const badScale of [
    { label: 'too few pixels for a page', key: 'Pixels in the image', value: 1 },
    { label: 'zero printed size per square', key: 'Printed size of one square', value: 0 },
  ]) {
    test(`image-to-pdf-pages explains ${badScale.label}`, async ({ page }) => {
      await openAndUpload(page, '/image-to-pdf-pages', {
        name: 'lane-a-poster.png',
        mimeType: 'image/png',
        buffer: await posterImageFixture(page),
      });
      await page.getByRole('spinbutton', { name: badScale.key }).fill(String(badScale.value));
      await page.locator('[data-test="run"]').click();
      await expectAnnouncedError(page, 'with these numbers there is no piece of the image left to put on a page.');
      await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
    });
  }

  test('image-to-pdf-pages explains an image the browser cannot open', async ({ page }) => {
    await openAndUpload(page, '/image-to-pdf-pages', routeInput('lane-a-broken.png', 'not an image', 'image/png'));
    await page.locator('[data-test="run"]').click();
    await expectAnnouncedError(page, 'the browser could not open this image.');
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });

  test('edit-image-metadata parses all EXIF fields and preserves GPS and decoded pixels by default', async ({ page }, testInfo) => {
    const fixture = await metadataJpegFixture(page);
    await openAndUpload(page, '/edit-image-metadata', { name: 'lane-a-photo.jpg', mimeType: 'image/jpeg', buffer: fixture.bytes });
    await page.getByRole('textbox', { name: 'Author' }).fill('Zoë Example');
    await page.getByRole('textbox', { name: 'Description' }).fill('Lane A marked picture');
    await page.getByRole('textbox', { name: 'Copyright' }).fill('© 2026 Example');
    await page.getByRole('textbox', { name: 'Date taken' }).fill('2026-12-24 09:15');
    await page.locator('[data-test="run"]').click();
    const bytes = await downloadResult(page, testInfo, 'lane-a-photo-edited.jpg');
    const exif = piexif.load(bytes.toString('latin1'));
    const encodeExifText = (value: string) => unescape(encodeURIComponent(value));
    expect(exif['0th'][piexif.ImageIFD.Artist]).toBe(encodeExifText('Zoë Example'));
    expect(exif['0th'][piexif.ImageIFD.ImageDescription]).toBe(encodeExifText('Lane A marked picture'));
    expect(exif['0th'][piexif.ImageIFD.Copyright]).toBe(encodeExifText('© 2026 Example'));
    expect(exif['0th'][piexif.ImageIFD.DateTime]).toBe('2026:12:24 09:15:00');
    expect(exif.Exif[piexif.ExifIFD.DateTimeOriginal]).toBe('2026:12:24 09:15:00');
    expect(exif.Exif[piexif.ExifIFD.DateTimeDigitized]).toBe('2026:12:24 09:15:00');
    expect(Object.keys(exif.GPS).length).toBeGreaterThan(0);
    expect([bytes[0], bytes[1]]).toEqual([0xFF, 0xD8]);
    expect(await decodedRaster(page, `data:image/jpeg;base64,${bytes.toString('base64')}`)).toEqual(await decodedRaster(page, fixture.originalDataUrl));
  });

  test('edit-image-metadata removes GPS only when the option is selected and keeps decoded pixels', async ({ page }, testInfo) => {
    const fixture = await metadataJpegFixture(page);
    await openAndUpload(page, '/edit-image-metadata', { name: 'lane-a-photo.jpg', mimeType: 'image/jpeg', buffer: fixture.bytes });
    await page.getByRole('checkbox', { name: 'Remove the place where the photo was taken' }).check();
    await page.locator('[data-test="run"]').click();
    const bytes = await downloadResult(page, testInfo, 'lane-a-photo-no-gps.jpg');
    expect(Object.keys(piexif.load(bytes.toString('latin1')).GPS)).toHaveLength(0);
    expect(await decodedRaster(page, `data:image/jpeg;base64,${bytes.toString('base64')}`)).toEqual(await decodedRaster(page, fixture.originalDataUrl));
  });

  test('edit-image-metadata explains an invalid date and offers no output', async ({ page }) => {
    const fixture = await metadataJpegFixture(page);
    await openAndUpload(page, '/edit-image-metadata', { name: 'lane-a-photo.jpg', mimeType: 'image/jpeg', buffer: fixture.bytes });
    await page.getByRole('textbox', { name: 'Date taken' }).fill('2026-13-24');
    await page.locator('[data-test="run"]').click();
    await expectAnnouncedError(page, 'the date was not understood.');
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });

  test('edit-image-metadata explains a file that is not a JPEG and offers no output', async ({ page }) => {
    await openAndUpload(page, '/edit-image-metadata', routeInput('lane-a-not-jpeg.jpg', 'not a JPEG', 'image/jpeg'));
    await page.locator('[data-test="run"]').click();
    await expectAnnouncedError(page, 'this file is not a JPEG photo.');
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });

  for (const pageSize of [
    { value: 'fit', label: 'Same size as the drawing', size: [150, 75] },
    { value: 'a4', label: 'A4 sheet', size: [595.28, 841.89] },
  ] as const) {
    test(`svg-to-pdf parses the marker and ${pageSize.value} page dimensions`, async ({ page }, testInfo) => {
      const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="100"><rect x="10" y="10" width="80" height="40" fill="#ff0000"/><text x="15" y="70">Lane A SVG marker</text></svg>';
      await openAndUpload(page, '/svg-to-pdf', routeInput('lane-a-drawing.svg', svg, 'image/svg+xml'));
      await selectRadio(page, 'Page', pageSize.label);
      await page.locator('[data-test="run"]').click();
      const parsed = await pdfPages(await downloadResult(page, testInfo, `lane-a-svg-${pageSize.value}.pdf`));
      expect(parsed).toHaveLength(1);
      expect(parsed[0]!.size[0]).toBeCloseTo(pageSize.size[0], 0);
      expect(parsed[0]!.size[1]).toBeCloseTo(pageSize.size[1], 0);
      expect(parsed[0]!.text).toContain('Lane A SVG marker');
    });
  }

  test('svg-to-pdf announces a malformed SVG and offers no output', async ({ page }) => {
    await openAndUpload(page, '/svg-to-pdf', routeInput('lane-a-broken.svg', '<svg><', 'image/svg+xml'));
    await page.locator('[data-test="run"]').click();
    await expectAnnouncedError(page, 'Virki could not read this SVG. It may be damaged, empty or have no size.');
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });

  for (const output of [
    { value: 'png', label: 'PNG image' },
    { value: 'pdf', label: 'PDF' },
  ] as const) {
    test(`html-render parses the known marker in ${output.value} output and blocks remote loads`, async ({ page }, testInfo) => {
      const remoteRequests: string[] = [];
      page.on('request', (request) => {
        if (request.url().includes('lane-a-remote')) {
          remoteRequests.push(request.url());
        }
      });
      const html = '<!doctype html><html><body><div style="width:40px;height:30px;background:#0a141e"></div><img src="https://example.invalid/lane-a-remote.png" style="display:block;width:0;height:0" width="0" height="0"></body></html>';
      await openAndUpload(page, '/html-render', routeInput('lane-a-render.html', html, 'text/html'));
      await selectRadio(page, 'Output', output.label);
      await page.locator('[data-test="run"]').click();
      const bytes = await downloadResult(page, testInfo, `lane-a-render.${output.value}`);
      let dimensions: number[];
      let marker: boolean;
      let count: number;
      if (output.value === 'png') {
        dimensions = [bytes.readUInt32BE(16), bytes.readUInt32BE(20)];
        const samples = await pngSamples(page, bytes, [[60, 60]]);
        marker = samples[0]!.every((value, index) => value === [10, 20, 30, 255][index]);
        count = 1;
      }
      else {
        const pages = await pdfPages(bytes);
        dimensions = pages[0]!.size;
        const samples = await pdfImageSamples(bytes, [[60, 60]]);
        marker = samples[0]!.every((value, index) => value === [10, 20, 30, 255][index]);
        count = pages.length;
      }
      expect({ dimensions, marker, count, remoteRequests }).toEqual({
        dimensions: output.value === 'png' ? [1588, 156] : [595.28, 841.89],
        marker: true,
        count: 1,
        remoteRequests: [],
      });
    });
  }

  test('html-render explains an unsupported input type and does not enable conversion', async ({ page }) => {
    await page.goto('/html-render');
    await uploadFiles(page, '[data-test="file-input"]', routeInput('lane-a-invalid.txt', '<p>Lane A content</p>', 'text/plain'));
    await expect(page.getByText('"lane-a-invalid.txt" is not an accepted type here and was skipped.')).toBeVisible();
    await expect(page.locator('[data-test="run"]')).toBeDisabled();
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });

  for (const format of [
    { label: 'MP3', extension: 'mp3' },
    { label: 'AAC', extension: 'aac' },
    { label: 'WAV', extension: 'wav' },
  ] as const) {
    test(`audio-trim parses its selected ${format.label} window`, async ({ page }, testInfo) => {
      await openAndUpload(page, '/audio-trim', {
        name: 'lane-a-tone.wav',
        mimeType: 'audio/wav',
        buffer: sineWav(),
      });
      await page.getByRole('textbox', { name: 'Start of the part' }).fill('00:00:00.5');
      await page.getByRole('textbox', { name: 'End of the part' }).fill('00:00:01.5');
      await selectRadio(page, 'Output format', format.label);
      await page.locator('[data-test="run"]').click();
      const output = await downloadResult(page, testInfo, `lane-a-trimmed.${format.extension}`);
      const audio = await decodedAudio(page, output);
      const tones = await audioChannelSignals(page, output, [440, 500]);
      expect(Math.abs(audio.duration - 1)).toBeLessThan(0.12);
      expect(tones.amplitudes[0]![0]!).toBeGreaterThan(0.2);
      expect(tones.amplitudes[0]![0]!).toBeGreaterThan(tones.amplitudes[0]![1]! * 2);
      expect(audio.rms).toBeGreaterThan(0.15);
    });
  }

  test('audio-trim explains an end time before its start', async ({ page }) => {
    await openAndUpload(page, '/audio-trim', { name: 'lane-a-tone.wav', mimeType: 'audio/wav', buffer: sineWav() });
    await page.getByRole('textbox', { name: 'Start of the part' }).fill('00:00:01.5');
    await page.getByRole('textbox', { name: 'End of the part' }).fill('00:00:00.5');
    await page.locator('[data-test="run"]').click();
    await expectAnnouncedError(page, 'the start or the end is not a valid time, or the end does not come after the start.');
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });

  const channelModes = [
    { label: 'Stereo to mono', value: 'stereo-to-mono', input: 'stereo', channels: 1, amplitudes: [[0.3, 0.15]] },
    { label: 'Mono to stereo', value: 'mono-to-stereo', input: 'mono', channels: 2, amplitudes: [[0.345], [0.345]] },
    { label: 'Swap left and right', value: 'swap', input: 'stereo', channels: 2, amplitudes: [[0, 0.3], [0.6, 0]] },
    { label: 'Keep only the left side', value: 'keep-left', input: 'stereo', channels: 1, amplitudes: [[0.6, 0]] },
    { label: 'Keep only the right side', value: 'keep-right', input: 'stereo', channels: 1, amplitudes: [[0, 0.3]] },
  ] as const;

  for (const mode of channelModes) {
    test(`audio-channels parses the signal after ${mode.value}`, async ({ page }, testInfo) => {
      const input = mode.input === 'stereo'
        ? { name: 'lane-a-stereo.wav', mimeType: 'audio/wav', buffer: stereoWav() }
        : { name: 'lane-a-mono.wav', mimeType: 'audio/wav', buffer: sineWav() };
      await openAndUpload(page, '/audio-channels', input);
      await selectOption(page, 'What to do', mode.label);
      await page.locator('[data-test="run"]').click();
      const output = await downloadResult(page, testInfo, `lane-a-${mode.value}.wav`);
      const audio = await audioChannelSignals(page, output, mode.input === 'mono' ? [440] : [441, 882]);
      expect(audio.channelCount).toBe(mode.channels);
      expect(Math.abs(audio.duration - 2)).toBeLessThan(0.08);
      for (let channel = 0; channel < mode.amplitudes.length; channel += 1) {
        for (let tone = 0; tone < mode.amplitudes[channel]!.length; tone += 1) {
          expect(Math.abs(audio.amplitudes[channel]![tone]! - mode.amplitudes[channel]![tone]!)).toBeLessThan(0.04);
        }
      }
      if (mode.value === 'mono-to-stereo') {
        expect(audio.channelDifference).not.toBeNull();
        expect(audio.channelDifference!).toBeLessThan(0.001);
      }
    });
  }

  test('audio-channels explains that swapping requires a stereo input', async ({ page }) => {
    await openAndUpload(page, '/audio-channels', { name: 'lane-a-mono.wav', mimeType: 'audio/wav', buffer: sineWav() });
    await selectOption(page, 'What to do', 'Swap left and right');
    await page.locator('[data-test="run"]').click();
    await expectAnnouncedError(page, 'this file has only one channel, and this option needs two.');
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });

  test('audio-channels explains unreadable audio content', async ({ page }) => {
    await openAndUpload(page, '/audio-channels', { name: 'lane-a-damaged.wav', mimeType: 'audio/wav', buffer: Buffer.from('not an audio stream') });
    await page.locator('[data-test="run"]').click();
    await expectAnnouncedError(page, 'the file has no sound to work on');
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });

  for (const format of [
    { label: 'MP3', extension: 'mp3' },
    { label: 'AAC', extension: 'aac' },
    { label: 'OGG', extension: 'ogg' },
    { label: 'WAV', extension: 'wav' },
    { label: 'FLAC', extension: 'flac' },
  ] as const) {
    test(`audio-converter parses its ${format.label} output`, async ({ page }, testInfo) => {
      await openAndUpload(page, '/audio-converter', { name: 'lane-a-tone.wav', mimeType: 'audio/wav', buffer: sineWav() });
      await selectOption(page, 'Output format', format.label);
      await page.locator('[data-test="run"]').click();
      const output = await downloadResult(page, testInfo, `lane-a-converted.${format.extension}`);
      expectAudioContainer(output, format.extension);
      const audio = await decodedAudio(page, output);
      expect(Math.abs(audio.duration - 2)).toBeLessThan(0.12);
      expect(audio.frequency).toBeGreaterThan(420);
      expect(audio.frequency).toBeLessThan(460);
      expect(audio.rms).toBeGreaterThan(0.15);
    });
  }

  test('audio-converter explains unreadable audio content', async ({ page }) => {
    await openAndUpload(page, '/audio-converter', { name: 'lane-a-damaged.wav', mimeType: 'audio/wav', buffer: Buffer.from('not an audio stream') });
    await page.locator('[data-test="run"]').click();
    await expectAnnouncedError(page, 'could not read this file as video or audio');
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });

  for (const setting of [
    { unit: 'Decibels (dB)', value: -30, multiplier: 10 ** (-30 / 20), label: 'decibels at minimum' },
    { unit: 'Decibels (dB)', value: 3, multiplier: 10 ** (3 / 20), label: 'default decibels' },
    { unit: 'Decibels (dB)', value: 30, multiplier: 10 ** (30 / 20), label: 'decibels at maximum' },
    { unit: 'Percent (%)', value: 0, multiplier: 0, label: 'percent at minimum' },
    { unit: 'Percent (%)', value: 150, multiplier: 1.5, label: 'default percent' },
    { unit: 'Percent (%)', value: 400, multiplier: 4, label: 'percent at maximum' },
  ]) {
    test(`volume-adjust parses the ${setting.label} signal level`, async ({ page }, testInfo) => {
      await openAndUpload(page, '/volume-adjust', {
        name: 'lane-a-quiet-tone.wav',
        mimeType: 'audio/wav',
        buffer: sineWav(2, 440, 1_000),
      });
      await selectRadio(page, 'Unit', setting.unit);
      await page.getByRole('spinbutton', { name: 'Change by' }).fill(String(setting.value));
      await page.locator('[data-test="run"]').click();
      const output = await downloadResult(page, testInfo, `lane-a-volume-${setting.value}.wav`);
      const audio = await decodedAudio(page, output);
      const expectedRms = (1_000 / 32_768 / Math.sqrt(2)) * setting.multiplier;
      expect(Math.abs(audio.rms - expectedRms)).toBeLessThan(0.002);
      if (setting.multiplier > 0) {
        expect(audio.frequency).toBeGreaterThan(420);
        expect(audio.frequency).toBeLessThan(460);
      }
    });
  }

  test('volume-adjust explains unreadable audio content', async ({ page }) => {
    await openAndUpload(page, '/volume-adjust', { name: 'lane-a-damaged.wav', mimeType: 'audio/wav', buffer: Buffer.from('not an audio stream') });
    await page.locator('[data-test="run"]').click();
    await expectAnnouncedError(page, 'the file has no sound to work on');
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });

  for (const speed of [
    { value: 0.1, label: 'minimum' },
    { value: 2, label: 'default' },
    { value: 4, label: 'changed' },
  ]) {
    for (const format of [
      { label: 'MP3', extension: 'mp3' },
      { label: 'AAC', extension: 'aac' },
      { label: 'WAV', extension: 'wav' },
    ] as const) {
      test(`audio-speed parses its ${format.label} output at ${speed.label} speed`, async ({ page }, testInfo) => {
        await openAndUpload(page, '/audio-speed', { name: 'lane-a-tone.wav', mimeType: 'audio/wav', buffer: sineWav() });
        await page.getByRole('spinbutton', { name: 'New speed' }).fill(String(speed.value));
        await selectRadio(page, 'Output format', format.label);
        await page.locator('[data-test="run"]').click();
        const output = await downloadResult(page, testInfo, `lane-a-speed-${speed.value}.${format.extension}`);
        const audio = await decodedAudio(page, output, [440, 500]);
        expect(Math.abs(audio.duration - 2 / speed.value)).toBeLessThan(speed.value === 0.1 ? 0.25 : 0.16);
        expect(audio.amplitudes[0]!).toBeGreaterThan(0.2);
        expect(audio.amplitudes[0]!).toBeGreaterThan(audio.amplitudes[1]! * 2);
        expect(audio.rms).toBeGreaterThan(0.15);
      });
    }
  }

  test('audio-speed explains unreadable audio content', async ({ page }) => {
    await openAndUpload(page, '/audio-speed', { name: 'lane-a-damaged.wav', mimeType: 'audio/wav', buffer: Buffer.from('not an audio stream') });
    await page.locator('[data-test="run"]').click();
    await expectAnnouncedError(page, 'could not read this file as video or audio');
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });

  test('reverse-audio reverses the order of four known signal sections', async ({ page }, testInfo) => {
    await openAndUpload(page, '/reverse-audio', {
      name: 'lane-a-sequence.wav',
      mimeType: 'audio/wav',
      buffer: sequenceWav([220, 440, 660, 880]),
    });
    await page.locator('[data-test="run"]').click();
    const output = await downloadResult(page, testInfo, 'lane-a-reversed.wav');
    const audio = await audioSectionFrequencies(page, output, 4);
    expect(Math.abs(audio.duration - 2)).toBeLessThan(0.08);
    expect(audio.frequencies).toHaveLength(4);
    for (const [index, expected] of [880, 660, 440, 220].entries()) {
      expect(audio.frequencies[index]).toBeGreaterThan(expected - 25);
      expect(audio.frequencies[index]).toBeLessThan(expected + 25);
    }
  });

  test('reverse-audio explains unreadable audio content', async ({ page }) => {
    await openAndUpload(page, '/reverse-audio', { name: 'lane-a-damaged.wav', mimeType: 'audio/wav', buffer: Buffer.from('not an audio stream') });
    await page.locator('[data-test="run"]').click();
    await expectAnnouncedError(page, 'the file has no sound to work on');
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });

  for (const loops of [1, 2, 3]) {
    test(`audio-loop parses all four signal sections across ${loops} plays`, async ({ page }, testInfo) => {
      await openAndUpload(page, '/audio-loop', {
        name: 'lane-a-sequence.wav',
        mimeType: 'audio/wav',
        buffer: sequenceWav([220, 440, 660, 880]),
      });
      await page.getByRole('spinbutton', { name: 'How many times the audio plays' }).fill(String(loops));
      await page.locator('[data-test="run"]').click();
      const output = await downloadResult(page, testInfo, `lane-a-loop-${loops}.wav`);
      const audio = await audioSectionFrequencies(page, output, 4 * loops);
      expect(Math.abs(audio.duration - 2 * loops)).toBeLessThan(0.08);
      for (const [index, actual] of audio.frequencies.entries()) {
        const expected = [220, 440, 660, 880][index % 4]!;
        expect(actual).toBeGreaterThan(expected - 25);
        expect(actual).toBeLessThan(expected + 25);
      }
    });
  }

  test('audio-loop explains unreadable audio content', async ({ page }) => {
    await openAndUpload(page, '/audio-loop', { name: 'lane-a-damaged.wav', mimeType: 'audio/wav', buffer: Buffer.from('not an audio stream') });
    await page.locator('[data-test="run"]').click();
    await expectAnnouncedError(page, 'could not read this file as video or audio');
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });

  for (const format of [
    { label: 'MP3', extension: 'mp3' },
    { label: 'AAC', extension: 'aac' },
    { label: 'WAV', extension: 'wav' },
  ] as const) {
    test(`merge-audio preserves both input signals in ${format.label} output`, async ({ page }, testInfo) => {
      await page.goto('/merge-audio');
      await uploadFiles(page, '[data-test="file-input"]', [
        { name: 'lane-a-first.wav', mimeType: 'audio/wav', buffer: sequenceWav([440, 440]) },
        { name: 'lane-a-second.wav', mimeType: 'audio/wav', buffer: sequenceWav([880, 880]) },
      ]);
      await selectRadio(page, 'Output format', format.label);
      await expect(page.locator('[data-test="run"]')).toBeEnabled();
      await page.locator('[data-test="run"]').click();
      const output = await downloadResult(page, testInfo, `lane-a-merged.${format.extension}`);
      expectAudioContainer(output, format.extension);
      const audio = await audioSectionFrequencies(page, output, 2);
      expect(Math.abs(audio.duration - 2)).toBeLessThan(0.16);
      expect(audio.frequencies[0]).toBeGreaterThan(415);
      expect(audio.frequencies[0]).toBeLessThan(465);
      expect(audio.frequencies[1]).toBeGreaterThan(855);
      expect(audio.frequencies[1]).toBeLessThan(905);
    });
  }

  test('merge-audio explains unreadable input audio', async ({ page }) => {
    await page.goto('/merge-audio');
    await uploadFiles(page, '[data-test="file-input"]', [
      { name: 'lane-a-damaged.wav', mimeType: 'audio/wav', buffer: Buffer.from('not an audio stream') },
      { name: 'lane-a-second.wav', mimeType: 'audio/wav', buffer: sequenceWav([880, 880]) },
    ]);
    await page.locator('[data-test="run"]').click();
    await expectAnnouncedError(page, 'could not read this file as video or audio');
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });

  for (const fade of [
    { seconds: 0.5, label: 'short' },
    { seconds: 1, label: 'default' },
    { seconds: 30, label: 'maximum' },
  ]) {
    test(`fade-audio parses start, middle, and end levels with ${fade.label} fades`, async ({ page }, testInfo) => {
      await openAndUpload(page, '/fade-audio', { name: 'lane-a-tone.wav', mimeType: 'audio/wav', buffer: sineWav() });
      await page.getByRole('spinbutton', { name: 'Fade in (seconds)' }).fill(String(fade.seconds));
      await page.getByRole('spinbutton', { name: 'Fade out (seconds)' }).fill(String(fade.seconds));
      await page.locator('[data-test="run"]').click();
      const output = await downloadResult(page, testInfo, `lane-a-faded-${fade.seconds}.wav`);
      const [start, middle, end] = await audioWindowRms(page, output, [
        { start: 0.1, end: 0.3 },
        { start: 0.8, end: 1.2 },
        { start: 1.7, end: 1.9 },
      ]);
      expect(middle).toBeGreaterThan(0.05);
      expect(start).toBeLessThan(middle! * 0.65);
      expect(end).toBeLessThan(middle! * 0.65);
    });
  }

  test('fade-audio explains when both fade durations are zero', async ({ page }) => {
    await openAndUpload(page, '/fade-audio', { name: 'lane-a-tone.wav', mimeType: 'audio/wav', buffer: sineWav() });
    await page.getByRole('spinbutton', { name: 'Fade in (seconds)' }).fill('0');
    await page.getByRole('spinbutton', { name: 'Fade out (seconds)' }).fill('0');
    await page.locator('[data-test="run"]').click();
    await expectAnnouncedError(page, 'there is no fade to add.');
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });

  test('fade-audio explains unreadable audio content', async ({ page }) => {
    await openAndUpload(page, '/fade-audio', { name: 'lane-a-damaged.wav', mimeType: 'audio/wav', buffer: Buffer.from('not an audio stream') });
    await page.locator('[data-test="run"]').click();
    await expectAnnouncedError(page, 'the file has no sound to work on');
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });

  for (const format of [
    { label: 'M4R (iPhone)', files: ['lane-a-sequence.m4r'] },
    { label: 'MP3', files: ['lane-a-sequence.mp3'] },
    { label: 'Both', files: ['lane-a-sequence.m4r', 'lane-a-sequence.mp3'] },
  ] as const) {
    test(`ringtone-maker parses the selected segment, fade, and ${format.label} output`, async ({ page }, testInfo) => {
      await openAndUpload(page, '/ringtone-maker', {
        name: 'lane-a-sequence.wav',
        mimeType: 'audio/wav',
        buffer: sequenceWav([220, 440, 660, 880]),
      });
      await page.getByRole('spinbutton', { name: 'Start at (seconds)' }).fill('0.5');
      await page.getByRole('spinbutton', { name: 'Length (seconds)' }).fill('1');
      await selectRadio(page, 'Format', format.label);
      await page.locator('[data-test="run"]').click();
      const downloaded = await downloadResult(page, testInfo, 'lane-a-ringtone-download');
      const files = format.label === 'Both'
        ? unzipSync(new Uint8Array(downloaded))
        : { [format.files[0]!]: new Uint8Array(downloaded) };
      expect(Object.keys(files).sort()).toEqual([...format.files].sort());
      for (const name of format.files) {
        const bytes = Buffer.from(files[name]!);
        const audio = await audioSectionFrequencies(page, bytes, 2);
        expect(Math.abs(audio.duration - 1)).toBeLessThan(0.14);
        expect(audio.frequencies[0]).toBeGreaterThan(415);
        expect(audio.frequencies[0]).toBeLessThan(465);
        expect(audio.frequencies[1]).toBeGreaterThan(635);
        expect(audio.frequencies[1]).toBeLessThan(685);
        const [start, middle, end] = await audioWindowRms(page, bytes, [
          { start: 0.1, end: 0.2 },
          { start: 0.45, end: 0.55 },
          { start: 0.8, end: 0.9 },
        ]);
        expect(middle).toBeGreaterThan(0.05);
        expect(start).toBeLessThan(middle! * 0.65);
        expect(end).toBeLessThan(middle! * 0.65);
      }
    });
  }

  test('ringtone-maker keeps the selected segment at full level when fades are off', async ({ page }, testInfo) => {
    await openAndUpload(page, '/ringtone-maker', {
      name: 'lane-a-sequence.wav',
      mimeType: 'audio/wav',
      buffer: sequenceWav([220, 440, 660, 880]),
    });
    await page.getByRole('spinbutton', { name: 'Start at (seconds)' }).fill('0.5');
    await page.getByRole('spinbutton', { name: 'Length (seconds)' }).fill('1');
    await page.getByRole('checkbox', { name: 'Soften the start and the end' }).uncheck();
    await page.locator('[data-test="run"]').click();
    const output = await downloadResult(page, testInfo, 'lane-a-ringtone-no-fade.m4r');
    const [start, middle, end] = await audioWindowRms(page, output, [
      { start: 0.1, end: 0.2 },
      { start: 0.45, end: 0.55 },
      { start: 0.8, end: 0.9 },
    ]);
    expect(start).toBeGreaterThan(middle! * 0.8);
    expect(end).toBeGreaterThan(middle! * 0.8);
  });

  test('ringtone-maker explains a start after the end of the audio', async ({ page }) => {
    await openAndUpload(page, '/ringtone-maker', { name: 'lane-a-tone.wav', mimeType: 'audio/wav', buffer: sineWav() });
    await page.getByRole('spinbutton', { name: 'Start at (seconds)' }).fill('3');
    await page.locator('[data-test="run"]').click();
    await expectAnnouncedError(page, 'the start you typed is after the end of the audio.');
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });

  test('ringtone-maker explains unreadable audio content', async ({ page }) => {
    await openAndUpload(page, '/ringtone-maker', { name: 'lane-a-damaged.wav', mimeType: 'audio/wav', buffer: Buffer.from('not an audio stream') });
    await page.locator('[data-test="run"]').click();
    await expectAnnouncedError(page, 'the file has no sound to work on');
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });

  for (const shift of [
    { semitones: -12, expectedHz: 220, label: 'minimum' },
    { semitones: 3, expectedHz: 440 * 2 ** (3 / 12), label: 'default' },
    { semitones: 12, expectedHz: 880, label: 'maximum' },
  ]) {
    test(`pitch-shift parses the ${shift.label} semitone pitch and preserves duration`, async ({ page }, testInfo) => {
      await openAndUpload(page, '/pitch-shift', { name: 'lane-a-tone.wav', mimeType: 'audio/wav', buffer: sineWav() });
      await page.getByRole('spinbutton', { name: 'Semitones' }).fill(String(shift.semitones));
      await page.locator('[data-test="run"]').click();
      const output = await downloadResult(page, testInfo, `lane-a-pitch-${shift.semitones}.wav`);
      const audio = await decodedAudio(page, output);
      expect(Math.abs(audio.duration - 2)).toBeLessThan(0.16);
      expect(Math.abs(audio.frequency - shift.expectedHz)).toBeLessThan(20);
      expect(audio.rms).toBeGreaterThan(0.1);
    });
  }

  test('pitch-shift explains when zero semitones would not change the signal', async ({ page }) => {
    await openAndUpload(page, '/pitch-shift', { name: 'lane-a-tone.wav', mimeType: 'audio/wav', buffer: sineWav() });
    await page.getByRole('spinbutton', { name: 'Semitones' }).fill('0');
    await page.locator('[data-test="run"]').click();
    await expectAnnouncedError(page, 'with 0 semitones the sound would stay the same.');
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });

  test('pitch-shift explains unreadable audio content', async ({ page }) => {
    await openAndUpload(page, '/pitch-shift', { name: 'lane-a-damaged.wav', mimeType: 'audio/wav', buffer: Buffer.from('not an audio stream') });
    await page.locator('[data-test="run"]').click();
    await expectAnnouncedError(page, 'the file has no sound to work on');
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });

  for (const target of [
    { value: -30, label: 'minimum' },
    { value: -16, label: 'default' },
    { value: -5, label: 'maximum' },
  ]) {
    test(`normalize-audio parses the ${target.label} loudness target`, async ({ page }, testInfo) => {
      await openAndUpload(page, '/normalize-audio', {
        name: 'lane-a-quiet-tone.wav',
        mimeType: 'audio/wav',
        buffer: sineWav(2, 440, 1_000),
      });
      const targetInput = page.getByRole('spinbutton', { name: 'Target loudness' });
      await targetInput.fill(String(target.value));
      await expect(targetInput).toHaveValue(String(target.value));
      await expect(targetInput).toHaveAttribute('aria-valuenow', String(target.value));
      await page.locator('[data-test="run"]').click();
      const output = await downloadResult(page, testInfo, `lane-a-normalized-${target.value}.wav`);
      const audio = await decodedAudio(page, output);
      const loudness = 20 * Math.log10(audio.rms);
      expect(Math.abs(audio.duration - 2)).toBeLessThan(0.16);
      expect(Math.abs(loudness - target.value)).toBeLessThan(2.5);
    });
  }

  test('normalize-audio explains unreadable audio content', async ({ page }) => {
    await openAndUpload(page, '/normalize-audio', { name: 'lane-a-damaged.wav', mimeType: 'audio/wav', buffer: Buffer.from('not an audio stream') });
    await page.locator('[data-test="run"]').click();
    await expectAnnouncedError(page, 'the file has no sound to work on');
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });

  for (const mode of [
    { label: 'Every few seconds', name: 'time' },
    { label: 'Equal parts', name: 'parts' },
  ] as const) {
    test(`split-audio parses every segment in ${mode.name} mode`, async ({ page }, testInfo) => {
      await openAndUpload(page, '/split-audio', {
        name: 'lane-a-sequence.wav',
        mimeType: 'audio/wav',
        buffer: sequenceWav([220, 440, 660, 880]),
      });
      await selectRadio(page, 'How to split', mode.label);
      if (mode.name === 'time') {
        await page.getByRole('spinbutton', { name: 'Length of each part (seconds)' }).fill('1');
      }
      else {
        await page.getByRole('spinbutton', { name: 'Number of parts' }).fill('2');
      }
      await page.locator('[data-test="run"]').click();
      const downloaded = await downloadResult(page, testInfo, `lane-a-split-${mode.name}.zip`);
      const parts = unzipSync(new Uint8Array(downloaded));
      const names = Object.keys(parts).sort();
      expect(names).toEqual(['lane-a-sequence_part-1.wav', 'lane-a-sequence_part-2.wav']);
      const expectedSections = [[220, 440], [660, 880]];
      for (const [index, name] of names.entries()) {
        const audio = await audioSectionFrequencies(page, Buffer.from(parts[name]!), 2);
        expect(Math.abs(audio.duration - 1)).toBeLessThan(0.08);
        for (const [section, expected] of expectedSections[index]!.entries()) {
          expect(audio.frequencies[section]).toBeGreaterThan(expected - 25);
          expect(audio.frequencies[section]).toBeLessThan(expected + 25);
        }
      }
    });
  }

  test('split-audio explains when the default segment would leave one part', async ({ page }) => {
    await openAndUpload(page, '/split-audio', {
      name: 'lane-a-sequence.wav',
      mimeType: 'audio/wav',
      buffer: sequenceWav([220, 440, 660, 880]),
    });
    await page.locator('[data-test="run"]').click();
    await expectAnnouncedError(page, 'the audio is shorter than one part, so there is nothing to split.');
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });

  test('split-audio explains unreadable audio content', async ({ page }) => {
    await openAndUpload(page, '/split-audio', { name: 'lane-a-damaged.wav', mimeType: 'audio/wav', buffer: Buffer.from('not an audio stream') });
    await page.locator('[data-test="run"]').click();
    await expectAnnouncedError(page, 'the file has no sound to work on');
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });

  for (const size of [
    { width: 256, height: 64, label: 'minimum' },
    { width: 1024, height: 256, label: 'default' },
    { width: 3840, height: 1080, label: 'maximum' },
  ]) {
    test(`waveform-image parses its ${size.label} PNG dimensions`, async ({ page }, testInfo) => {
      await openAndUpload(page, '/waveform-image', { name: 'lane-a-silence-and-tone.wav', mimeType: 'audio/wav', buffer: sequenceWav([0, 440, 0, 440]) });
      await page.getByRole('spinbutton', { name: 'Width (pixels)' }).fill(String(size.width));
      await page.getByRole('spinbutton', { name: 'Height (pixels)' }).fill(String(size.height));
      await page.locator('[data-test="run"]').click();
      const output = await downloadResult(page, testInfo, `lane-a-waveform-${size.width}x${size.height}.png`);
      expect(pngDimensions(output)).toEqual([size.width, size.height]);
    });
  }

  test('waveform-image places its default color in the known signal intervals', async ({ page }, testInfo) => {
    await openAndUpload(page, '/waveform-image', {
      name: 'lane-a-silence-and-tone.wav',
      mimeType: 'audio/wav',
      buffer: sequenceWav([0, 440, 0, 440]),
    });
    await page.getByRole('spinbutton', { name: 'Width (pixels)' }).fill('256');
    await page.getByRole('spinbutton', { name: 'Height (pixels)' }).fill('64');
    await page.locator('[data-test="run"]').click();
    const output = await downloadResult(page, testInfo, 'lane-a-waveform-signal.png');
    const points: [number, number][] = [];
    for (const [first, last] of [[0, 64], [192, 256]]) {
      for (let x = first; x < last; x += 1) {
        for (let y = 0; y < 64; y += 1) {
          points.push([x, y]);
        }
      }
    }
    const samples = await pngSamples(page, output, points);
    const matchesDefaultColor = (pixel: number[]) => Math.abs(pixel[0]! - 79) < 8 && Math.abs(pixel[1]! - 70) < 8 && Math.abs(pixel[2]! - 229) < 8;
    const silentFirstQuarter = samples.slice(0, 64 * 64);
    const activeLastQuarter = samples.slice(64 * 64);
    expect(silentFirstQuarter.filter(matchesDefaultColor)).toHaveLength(0);
    expect(activeLastQuarter.filter(matchesDefaultColor).length).toBeGreaterThan(0);
  });

  test('waveform-image explains unreadable audio content', async ({ page }) => {
    await openAndUpload(page, '/waveform-image', { name: 'lane-a-damaged.wav', mimeType: 'audio/wav', buffer: Buffer.from('not an audio stream') });
    await page.locator('[data-test="run"]').click();
    await expectAnnouncedError(page, 'the file has no sound to work on');
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });

  test('audio-metadata writes readable tags and cover, then strips them without changing the audio', async ({ page }, testInfo) => {
    await openAndUpload(page, '/audio-converter', { name: 'lane-a-tone.wav', mimeType: 'audio/wav', buffer: sineWav() });
    await selectOption(page, 'Output format', 'MP3');
    await page.locator('[data-test="run"]').click();
    const input = await downloadResult(page, testInfo, 'lane-a-metadata-input.mp3');
    const coverDataUrl = await page.evaluate(() => {
      const canvas = document.createElement('canvas');
      canvas.width = 4;
      canvas.height = 4;
      const context = canvas.getContext('2d')!;
      context.fillStyle = '#36a269';
      context.fillRect(0, 0, 4, 4);
      return canvas.toDataURL('image/png');
    });
    const cover = Buffer.from(coverDataUrl.slice(coverDataUrl.indexOf(',') + 1), 'base64');

    await openAndUpload(page, '/audio-metadata', { name: 'lane-a-track.mp3', mimeType: 'audio/mpeg', buffer: input });
    await page.getByRole('textbox', { name: 'Title' }).fill('Lane A title');
    await page.getByRole('textbox', { name: 'Artist' }).fill('Lane A artist');
    await page.getByRole('textbox', { name: 'Album' }).fill('Lane A album');
    await page.getByRole('textbox', { name: 'Year' }).fill('2026');
    await uploadFiles(page, '[data-kind="secondFile"] input[type="file"]', {
      name: 'lane-a-cover.png',
      mimeType: 'image/png',
      buffer: cover,
    });
    await page.locator('[data-test="run"]').click();
    const tagged = await downloadResult(page, testInfo, 'lane-a-tagged.mp3');
    const taggedFrames = id3Frames(tagged);
    expect(id3Text(tagged, 'TIT2')).toBe('Lane A title');
    expect(id3Text(tagged, 'TPE1')).toBe('Lane A artist');
    expect(id3Text(tagged, 'TALB')).toBe('Lane A album');
    expect(id3Text(tagged, 'TYER') || id3Text(tagged, 'TDRC')).toBe('2026');
    expect(taggedFrames.has('APIC')).toBe(true);
    const taggedAudio = await decodedAudio(page, tagged);

    await openAndUpload(page, '/audio-metadata', { name: 'lane-a-tagged.mp3', mimeType: 'audio/mpeg', buffer: tagged });
    await page.getByRole('checkbox', { name: 'Erase all existing tags and the cover first' }).check();
    await page.locator('[data-test="run"]').click();
    const stripped = await downloadResult(page, testInfo, 'lane-a-stripped.mp3');
    const strippedFrames = id3Frames(stripped);
    expect(id3Text(stripped, 'TIT2')).toBe('');
    expect(id3Text(stripped, 'TPE1')).toBe('');
    expect(id3Text(stripped, 'TALB')).toBe('');
    expect(strippedFrames.has('APIC')).toBe(false);
    const strippedAudio = await decodedAudio(page, stripped);
    expect(Math.abs(strippedAudio.duration - taggedAudio.duration)).toBeLessThan(0.08);
    expect(Math.abs(strippedAudio.frequency - taggedAudio.frequency)).toBeLessThan(5);
    expect(Math.abs(strippedAudio.rms - taggedAudio.rms)).toBeLessThan(0.01);
  });

  test('audio-metadata explains unreadable audio content', async ({ page }) => {
    await openAndUpload(page, '/audio-metadata', { name: 'lane-a-damaged.wav', mimeType: 'audio/wav', buffer: Buffer.from('not an audio stream') });
    await page.locator('[data-test="run"]').click();
    await expectAnnouncedError(page, 'the file has no sound to work on');
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });

  for (const minSilence of [0.1, 0.5, 5]) {
    test(`silence-removal keeps signal order with a ${minSilence}s threshold`, async ({ page }, testInfo) => {
      await openAndUpload(page, '/silence-removal', {
        name: 'lane-a-gapped-tone.wav',
        mimeType: 'audio/wav',
        buffer: sequenceWav([440, 0, 0, 660]),
      });
      await page.getByRole('spinbutton', { name: 'Shortest silence to cut (seconds)' }).fill(String(minSilence));
      await page.locator('[data-test="run"]').click();
      const output = await downloadResult(page, testInfo, `lane-a-silence-${minSilence}.wav`);
      const expectedDuration = minSilence < 1 ? 1 : 2;
      const metrics = await decodedAudio(page, output);
      const windows = expectedDuration === 1
        ? [{ start: 0.1, end: 0.4 }, { start: 0.6, end: 0.9 }]
        : [{ start: 0.1, end: 0.4 }, { start: 0.75, end: 1.25 }, { start: 1.6, end: 1.9 }];
      const audio = await audioWindowRms(page, output, windows);
      expect(Math.abs(metrics.duration - expectedDuration)).toBeLessThan(0.15);
      if (expectedDuration === 1) {
        const sections = await audioSectionFrequencies(page, output, 2);
        expect(sections.frequencies[0]).toBeGreaterThan(415);
        expect(sections.frequencies[0]).toBeLessThan(465);
        expect(sections.frequencies[1]).toBeGreaterThan(635);
        expect(sections.frequencies[1]).toBeLessThan(685);
        expect(audio[1]).toBeGreaterThan(0.1);
      }
      else {
        expect(audio[1]).toBeLessThan(audio[0]! * 0.2);
        expect(audio[2]).toBeGreaterThan(0.1);
      }
    });
  }

  test('silence-removal explains unreadable audio content', async ({ page }) => {
    await openAndUpload(page, '/silence-removal', { name: 'lane-a-damaged.wav', mimeType: 'audio/wav', buffer: Buffer.from('not an audio stream') });
    await page.locator('[data-test="run"]').click();
    await expectAnnouncedError(page, 'the file has no sound to work on');
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });

  for (const strength of [
    { label: 'Light', improvementDb: 1 },
    { label: 'Medium', improvementDb: 3 },
    { label: 'Strong', improvementDb: 6 },
  ]) {
    test(`noise-reduction preserves the tone and improves SNR at ${strength.label.toLowerCase()} strength`, async ({ page }, testInfo) => {
      const input = noisySineWav();
      await openAndUpload(page, '/noise-reduction', { name: 'lane-a-noisy-tone.wav', mimeType: 'audio/wav', buffer: input });
      const original = await audioToneAndNoise(page, input, 440);
      await selectRadio(page, 'Strength', strength.label);
      await page.locator('[data-test="run"]').click();
      const output = await downloadResult(page, testInfo, `lane-a-denoised-${strength.label.toLowerCase()}.wav`);
      const reduced = await audioToneAndNoise(page, output, 440);
      expect(Math.abs(reduced.duration - 2)).toBeLessThan(0.12);
      expect(reduced.toneRms).toBeGreaterThan(original.toneRms * 0.65);
      expect(reduced.noiseRms).toBeLessThan(original.noiseRms * 0.95);
      expect(reduced.snrDb).toBeGreaterThan(original.snrDb + strength.improvementDb);
    });
  }

  test('noise-reduction explains unreadable audio content', async ({ page }) => {
    await openAndUpload(page, '/noise-reduction', { name: 'lane-a-damaged.wav', mimeType: 'audio/wav', buffer: Buffer.from('not an audio stream') });
    await page.locator('[data-test="run"]').click();
    await expectAnnouncedError(page, 'the file has no sound to work on');
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });

  test('extract-audio parses every format from video with a known signal', async ({ page }, testInfo) => {
    const video = await recordedVideoFixture(page);
    const videoExtension = video.mimeType.startsWith('video/mp4') ? 'mp4' : 'webm';
    await page.goto('/video-add-audio');
    await uploadFiles(page, '[data-test="file-input"]', {
      name: `lane-a-video.${videoExtension}`,
      mimeType: video.mimeType,
      buffer: video.bytes,
    });
    await uploadFiles(page, '[data-kind="secondFile"] input[type="file"]', {
      name: 'lane-a-tone.wav',
      mimeType: 'audio/wav',
      buffer: sineWav(),
    });
    await expect(page.locator('[data-test="run"]')).toBeEnabled();
    await page.locator('[data-test="run"]').click();
    const videoWithAudio = await downloadResult(page, testInfo, 'lane-a-video-with-audio.mp4');
    const originalAudio = await decodedAudio(page, videoWithAudio, [440, 500]);

    for (const format of [
      { label: 'AAC', extension: 'aac' },
      { label: 'MP3', extension: 'mp3' },
      { label: 'WAV', extension: 'wav' },
    ] as const) {
      await openAndUpload(page, '/extract-audio', {
        name: 'lane-a-video-with-audio.mp4',
        mimeType: 'video/mp4',
        buffer: videoWithAudio,
      });
      await selectRadio(page, 'Output format', format.label);
      await page.locator('[data-test="run"]').click();
      const output = await downloadResult(page, testInfo, `lane-a-extracted.${format.extension}`);
      expectAudioContainer(output, format.extension);
      const audio = await decodedAudio(page, output, [440, 500]);
      expect(Math.abs(audio.duration - originalAudio.duration)).toBeLessThan(format.extension === 'mp3' ? 0.3 : 0.15);
      expect(audio.amplitudes[0]!).toBeGreaterThan(0.2);
      expect(audio.amplitudes[0]!).toBeGreaterThan(audio.amplitudes[1]! * 2);
      expect(audio.rms).toBeGreaterThan(0.15);
    }
  });
});

// Option values the audio cases above do not reach.
test.describe('Lane A native audio tools: remaining option values', () => {
  test('fade-audio fades only the side whose length is above zero', async ({ page }, testInfo) => {
    for (const side of ['Fade in (seconds)', 'Fade out (seconds)'] as const) {
      await openAndUpload(page, '/fade-audio', { name: 'lane-a-tone.wav', mimeType: 'audio/wav', buffer: sineWav() });
      await page.getByRole('spinbutton', { name: 'Fade in (seconds)' }).fill(side.startsWith('Fade in') ? '1' : '0');
      await page.getByRole('spinbutton', { name: 'Fade out (seconds)' }).fill(side.startsWith('Fade out') ? '1' : '0');
      await page.locator('[data-test="run"]').click();
      const output = await downloadResult(page, testInfo, `lane-a-one-side-${side.startsWith('Fade in') ? 'in' : 'out'}.wav`);
      const [start, middle, end] = await audioWindowRms(page, output, [{ start: 0.1, end: 0.3 }, { start: 0.8, end: 1.2 }, { start: 1.7, end: 1.9 }]);
      const [faded, full] = side.startsWith('Fade in') ? [start!, end!] : [end!, start!];
      expect(faded).toBeLessThan(middle! * 0.65);
      expect(full).toBeGreaterThan(middle! * 0.9);
    }
  });

  for (const threshold of [
    { value: -80, seconds: 2 },
    { value: -20, seconds: 1 },
  ]) {
    test(`silence-removal treats a quiet passage by the ${threshold.value} dB threshold`, async ({ page }, testInfo) => {
      // Half a second loud, one second at -40 dB, half a second loud.
      const data = Buffer.concat([sineWav(0.5, 440), sineWav(1, 880, 328), sineWav(0.5, 660)].map((wav) => wav.subarray(44)));
      const wav = Buffer.concat([sineWav(0.5).subarray(0, 44), data]);
      wav.writeUInt32LE(wav.length - 8, 4);
      wav.writeUInt32LE(data.length, 40);
      await openAndUpload(page, '/silence-removal', { name: 'lane-a-quiet-gap.wav', mimeType: 'audio/wav', buffer: wav });
      await page.getByRole('spinbutton', { name: 'What counts as silence' }).fill(String(threshold.value));
      await page.locator('[data-test="run"]').click();
      const output = await downloadResult(page, testInfo, `lane-a-threshold-${threshold.value}.wav`);
      expect(Math.abs((await decodedAudio(page, output)).duration - threshold.seconds)).toBeLessThan(0.15);
    });
  }

  for (const parts of [4, 100]) {
    test(`split-audio cuts ${parts} equal parts`, async ({ page }, testInfo) => {
      await openAndUpload(page, '/split-audio', { name: 'lane-a-sequence.wav', mimeType: 'audio/wav', buffer: sineWav(20, 880) });
      await selectRadio(page, 'How to split', 'Equal parts');
      await page.getByRole('spinbutton', { name: 'Number of parts' }).fill(String(parts));
      await page.locator('[data-test="run"]').click();
      const zip = unzipSync(new Uint8Array(await downloadResult(page, testInfo, `lane-a-split-${parts}.zip`)));
      const names = Object.keys(zip).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
      expect(names).toHaveLength(parts);
      for (const name of [names[0]!, names[parts - 1]!]) {
        expect(Math.abs((await decodedAudio(page, Buffer.from(zip[name]!))).duration - 20 / parts)).toBeLessThan(0.02);
      }
      const last = await decodedAudio(page, Buffer.from(zip[names[parts - 1]!]!));
      expect(last.frequency).toBeGreaterThan(820);
      expect(last.frequency).toBeLessThan(940);
    });
  }

  test('split-audio explains that the longest part length leaves one part', async ({ page }) => {
    await openAndUpload(page, '/split-audio', { name: 'lane-a-tone.wav', mimeType: 'audio/wav', buffer: sineWav() });
    await page.getByRole('spinbutton', { name: 'Length of each part (seconds)' }).fill('3600');
    await page.locator('[data-test="run"]').click();
    await expectAnnouncedError(page, 'the audio is shorter than one part, so there is nothing to split.');
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });

  test('waveform-image draws in a chosen colour', async ({ page }, testInfo) => {
    await openAndUpload(page, '/waveform-image', { name: 'lane-a-tone.wav', mimeType: 'audio/wav', buffer: sineWav() });
    await page.getByRole('spinbutton', { name: 'Width (pixels)' }).fill('256');
    await page.getByRole('spinbutton', { name: 'Height (pixels)' }).fill('64');
    await page.getByRole('button', { name: 'Colour' }).click();
    const field = page.locator('.n-color-picker-panel:visible input').last();
    await field.fill('#ff0000');
    await field.press('Enter');
    await page.mouse.click(5, 5);
    await page.locator('[data-test="run"]').click();
    const output = await downloadResult(page, testInfo, 'lane-a-waveform-red.png');
    const column = await pngSamples(page, output, Array.from({ length: 64 }, (_, y): [number, number] => [128, y]));
    expect(column.filter((pixel) => pixel[0]! > 230 && pixel[1]! < 30 && pixel[2]! < 30).length).toBeGreaterThan(0);
  });
});

test.describe('Lane A: add audio to video, and watermark errors', () => {
  async function addAudio(page: Page, testInfo: TestInfo, video: Buffer, audio: Buffer, name: string, set: () => Promise<void> = async () => {}): Promise<Buffer> {
    await openAndUpload(page, '/video-add-audio', { name: 'lane-a-add-audio.mp4', mimeType: 'video/mp4', buffer: video });
    await uploadFiles(page, '[data-kind="secondFile"] input[type="file"]', { name: 'lane-a-new-tone.wav', mimeType: 'audio/wav', buffer: audio });
    await set();
    await page.locator('[data-test="run"]').click();
    return downloadResult(page, testInfo, `${name}.mp4`);
  }

  test('video-add-audio replaces or mixes the sound and keeps the picture', async ({ page }, testInfo) => {
    test.setTimeout(300_000);
    const video = await recordedMp4Fixture(page, testInfo, sineWav(2, 440, 8_000));
    const tone = sineWav(2, 880, 8_000);
    const replaced = await addAudio(page, testInfo, video, tone, 'lane-a-replaced');
    const replacedAudio = await decodedAudio(page, replaced, [440, 880]);
    expect(replacedAudio.amplitudes[1]!).toBeGreaterThan(replacedAudio.amplitudes[0]! * 5);
    const picture = await decodedVideo(page, replaced);
    expect([picture.width, picture.height]).toEqual([64, 32]);
    expect(Math.abs(picture.duration - 2.1)).toBeLessThan(0.35);

    const mixed = await addAudio(page, testInfo, video, tone, 'lane-a-mixed', () => selectRadio(page, 'What to do with the sound', 'Mix'));
    const mixedAudio = await decodedAudio(page, mixed, [440, 880]);
    expect(Math.min(...mixedAudio.amplitudes)).toBeGreaterThan(Math.max(...mixedAudio.amplitudes) / 3);
  });

  test('video-add-audio applies the minimum, default and maximum volume', async ({ page }, testInfo) => {
    test.setTimeout(300_000);
    const video = await recordedMp4Fixture(page, testInfo);
    const levels: number[] = [];
    for (const volume of [0, 100, 200]) {
      const output = await addAudio(page, testInfo, video, sineWav(2, 880, 8_000), `lane-a-volume-${volume}`, () => page.getByRole('spinbutton', { name: 'Audio volume' }).fill(String(volume)));
      levels.push((await decodedAudio(page, output)).rms);
    }
    expect(levels[0]!).toBeLessThan(0.005);
    expect(levels[2]! / levels[1]!).toBeGreaterThan(1.7);
    expect(levels[2]! / levels[1]!).toBeLessThan(2.3);
  });

  test('video-add-audio repeats a short track, or keeps the whole video with silence after it', async ({ page }, testInfo) => {
    test.setTimeout(300_000);
    const video = await recordedMp4Fixture(page, testInfo);
    const short = sineWav(0.5, 880);
    for (const loop of [true, false]) {
      const output = await addAudio(page, testInfo, video, short, `lane-a-loop-${loop}`, async () => {
        if (!loop) {
          await page.getByRole('checkbox', { name: 'Repeat the audio until the video ends' }).uncheck();
        }
      });
      expect(Math.abs((await decodedVideo(page, output)).duration - 2.1)).toBeLessThan(0.35);
      const [start, later] = await audioWindowRms(page, output, [{ start: 0.1, end: 0.4 }, { start: 1.3, end: 1.8 }]);
      expect(start!).toBeGreaterThan(0.1);
      if (loop) {
        expect(later!).toBeGreaterThan(0.1);
      }
      else {
        expect(later!).toBeLessThan(0.01);
      }
    }
  });

  test('video-add-audio places the sound at each timing choice', async ({ page }, testInfo) => {
    test.setTimeout(300_000);
    const video = await recordedMp4Fixture(page, testInfo);
    for (const timing of [
      { label: 'From a moment on', start: '00:00:01', end: undefined, early: false, late: true },
      { label: 'Until a moment', start: undefined, end: '00:00:01', early: true, late: false },
      { label: 'Between two moments', start: '00:00:01', end: '00:00:02', early: false, late: true },
    ]) {
      const output = await addAudio(page, testInfo, video, sineWav(2, 880), `lane-a-timing-${timing.label.split(' ')[0]}`, async () => {
        await selectOption(page, 'When the audio plays', timing.label);
        if (timing.start) {
          await page.getByRole('textbox', { name: 'Starts at' }).fill(timing.start);
        }
        if (timing.end) {
          await page.getByRole('textbox', { name: 'Ends at' }).fill(timing.end);
        }
      });
      const [early, late] = await audioWindowRms(page, output, [{ start: 0.2, end: 0.8 }, { start: 1.2, end: 1.8 }]);
      expect(early! > 0.1, `${timing.label}: first second ${early}`).toBe(timing.early);
      expect(late! > 0.1, `${timing.label}: second second ${late}`).toBe(timing.late);
    }
  });

  test('video-add-audio explains a missing audio file, wrong times and an unreadable video', async ({ page }, testInfo) => {
    const video = await recordedMp4Fixture(page, testInfo);
    await openAndUpload(page, '/video-add-audio', { name: 'lane-a-no-audio.mp4', mimeType: 'video/mp4', buffer: video });
    await page.locator('[data-test="run"]').click();
    await expectAnnouncedError(page, 'no audio file was chosen.');

    await openAndUpload(page, '/video-add-audio', { name: 'lane-a-bad-times.mp4', mimeType: 'video/mp4', buffer: video });
    await uploadFiles(page, '[data-kind="secondFile"] input[type="file"]', { name: 'lane-a-new-tone.wav', mimeType: 'audio/wav', buffer: sineWav() });
    await selectOption(page, 'When the audio plays', 'From a moment on');
    await page.getByRole('textbox', { name: 'Starts at' }).fill('soon');
    await page.locator('[data-test="run"]').click();
    await expectAnnouncedError(page, 'the audio times are not right.');

    await openAndUpload(page, '/video-add-audio', routeInput('lane-a-broken-add.mp4', 'not a video stream', 'video/mp4'));
    await uploadFiles(page, '[data-kind="secondFile"] input[type="file"]', { name: 'lane-a-new-tone.wav', mimeType: 'audio/wav', buffer: sineWav() });
    await page.locator('[data-test="run"]').click();
    await expect(page.locator('[data-test="run-alert"]')).toHaveText(/\S/);
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });

  test('watermark-video explains a missing text, a missing logo and an unreadable video', async ({ page }, testInfo) => {
    const video = await recordedMp4Fixture(page, testInfo);
    await openAndUpload(page, '/watermark-video', { name: 'lane-a-watermark-empty.mp4', mimeType: 'video/mp4', buffer: video });
    await page.locator('[data-test="run"]').click();
    await expectAnnouncedError(page, 'no text was typed for the watermark.');

    await openAndUpload(page, '/watermark-video', { name: 'lane-a-watermark-no-logo.mp4', mimeType: 'video/mp4', buffer: video });
    await selectRadio(page, 'Mark with', 'Image');
    await page.locator('[data-test="run"]').click();
    await expectAnnouncedError(page, 'no logo picture was chosen.');

    await openAndUpload(page, '/watermark-video', routeInput('lane-a-broken-watermark.mp4', 'not a video stream', 'video/mp4'));
    await page.getByRole('textbox', { name: 'Text', exact: true }).fill('Lane A');
    await page.locator('[data-test="run"]').click();
    await expect(page.locator('[data-test="run-alert"]')).toHaveText(/\S/);
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });
});

test.describe('Lane A auto-subtitles and GIF background contracts', () => {
  const languages = [
    { id: 'auto', option: 'Detect automatically', fixture: 'lane-a-speech.wav', mimeType: 'audio/wav', expected: 'hello world' },
    { id: 'pt', option: 'Portuguese', fixture: 'lane-a-speech-pt.mp3', mimeType: 'audio/mpeg', expected: 'ola mundo' },
    { id: 'en', option: 'English', fixture: 'lane-a-speech.wav', mimeType: 'audio/wav', expected: 'hello world' },
    { id: 'es', option: 'Spanish', fixture: 'lane-a-speech-es.mp3', mimeType: 'audio/mpeg', expected: 'hola mundo' },
    { id: 'fr', option: 'French', fixture: 'lane-a-speech-fr.mp3', mimeType: 'audio/mpeg', expected: 'bonjour a tous' },
    { id: 'de', option: 'German', fixture: 'lane-a-speech-de.mp3', mimeType: 'audio/mpeg', expected: 'hallo welt' },
    { id: 'it', option: 'Italian', fixture: 'lane-a-speech-it.mp3', mimeType: 'audio/mpeg', expected: 'ciao mondo' },
  ] as const;
  const models = [
    { id: 'tiny', option: 'Fast' },
    { id: 'base', option: 'More accurate' },
  ] as const;
  const formats = [
    { id: 'srt', option: 'SRT' },
    { id: 'vtt', option: 'VTT' },
  ] as const;

  for (const model of models) {
    for (const format of formats) {
      test(`auto-subtitles parses ${format.id.toUpperCase()} cues with the ${model.id} model for every language choice`, async ({ page }, testInfo) => {
        test.setTimeout(1_200_000);
        for (const [index, language] of languages.entries()) {
          const buffer = await readFile(new URL(`./auto-subtitles/fixtures/${language.fixture}`, import.meta.url));
          if (index === 0) {
            await openAndUpload(page, '/auto-subtitles', { name: language.fixture, mimeType: language.mimeType, buffer });
          }
          else {
            await page.locator('[data-test="remove"]').click();
            await expect(page.locator('.vk-file')).toHaveCount(0);
            await uploadFiles(page, '[data-test="file-input"]', { name: language.fixture, mimeType: language.mimeType, buffer });
          }
          await selectRadio(page, 'Subtitle format', format.option);
          await selectRadio(page, 'Speed and accuracy', model.option);
          await selectOption(page, 'Spoken language', language.option);
          await expect(page.locator('[data-test="run"]')).toBeEnabled();
          await page.locator('[data-test="run"]').click();
          const bytes = await downloadResult(page, testInfo, `lane-a-subtitles-${model.id}-${format.id}-${language.id}.${format.id}`, 600_000);
          const cues = format.id === 'srt' ? parseSrtCues(bytes) : parseVttCues(bytes);
          expectTimedSubtitles(cues, language.expected);
        }
      });
    }
  }

  test('auto-subtitles explains invalid audio, a recording without speech and a blocked model download', async ({ page }) => {
    test.setTimeout(900_000);
    await openAndUpload(page, '/auto-subtitles', routeInput('lane-a-broken-speech.mp3', 'not an audio recording', 'audio/mpeg'));
    await page.locator('[data-test="run"]').click();
    await expectAnnouncedError(page, 'Virki could not read the sound of this file. It may have no audio track, or use a format the browser cannot play.', 120_000);
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);

    // Before any model file is stored in the browser cache, so the blocked download cannot be served from it.
    await page.route('**/Xenova/whisper-tiny/**', (route) => route.abort());
    const speech = await readFile(new URL('./auto-subtitles/fixtures/lane-a-speech.wav', import.meta.url));
    await openAndUpload(page, '/auto-subtitles', { name: 'lane-a-speech.wav', mimeType: 'audio/wav', buffer: speech });
    await page.locator('[data-test="run"]').click();
    await expectAnnouncedError(page, 'the speech model could not be downloaded.', 300_000);
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
    await page.unroute('**/Xenova/whisper-tiny/**');

    await openAndUpload(page, '/auto-subtitles', { name: 'lane-a-silence.wav', mimeType: 'audio/wav', buffer: sineWav(2, 440, 0) });
    await page.locator('[data-test="run"]').click();
    await expectAnnouncedError(page, 'no speech was found in this file.', 600_000);
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });

  test('remove-gif-background clears every frame, keeps the subject and tint order, and preserves timing', async ({ page }, testInfo) => {
    test.setTimeout(1_500_000);
    await page.goto('/images-to-gif');
    const pictures = [
      { name: 'lane-a-tint-red.png', tint: '#ff4040' },
      { name: 'lane-a-tint-green.png', tint: '#40ff40' },
      { name: 'lane-a-tint-blue.png', tint: '#4040ff' },
    ];
    const files: { name: string; mimeType: string; buffer: Buffer }[] = [];
    for (const picture of pictures) {
      files.push({ name: picture.name, mimeType: 'image/png', buffer: await laneAPortrait(page, { tint: picture.tint }) });
    }
    await uploadFiles(page, '[data-test="file-input"]', files);
    await selectRadio(page, 'Set the timing as', 'Per picture');
    await page.getByRole('spinbutton', { name: 'Value' }).fill('500');
    await page.locator('[data-test="run"]').click();
    const sourceBytes = await downloadResult(page, testInfo, 'lane-a-gif-bg-source.gif', 300_000);
    const source = composedGifFrames(sourceBytes);
    expect([source.width, source.height]).toEqual([384, 384]);
    expect(source.frames.length).toBeGreaterThanOrEqual(3);
    expect(source.frames.length).toBeLessThanOrEqual(4);

    await openAndUpload(page, '/remove-gif-background', { name: 'lane-a-gif-bg-source.gif', mimeType: 'image/gif', buffer: sourceBytes });
    await page.locator('[data-test="run"]').click();
    const outputBytes = await downloadResult(page, testInfo, 'lane-a-gif-bg-output.gif', 1_200_000);
    const output = composedGifFrames(outputBytes);
    expect([output.width, output.height]).toEqual([source.width, source.height]);
    expect(output.frames).toHaveLength(source.frames.length);

    const sourceTotal = source.delays.reduce((total, delay) => total + delay, 0);
    const outputTotal = output.delays.reduce((total, delay) => total + delay, 0);
    expect(Math.abs(outputTotal - sourceTotal)).toBeLessThanOrEqual(Math.max(100, Math.round(sourceTotal * 0.1)));
    const meanDelay = source.delays.reduce((total, delay) => total + (delay > 0 ? delay : 100), 0) / source.delays.length;
    for (const delay of output.delays) {
      expect(Math.abs(delay - meanDelay)).toBeLessThanOrEqual(60);
    }

    const backgroundPoints: [number, number][] = [[2, 2], [381, 2], [2, 381], [381, 381], [10, 190], [374, 190]];
    const subjectPoints: [number, number][] = [[192, 190], [180, 215], [204, 215]];
    const totalPixels = 384 * 384;
    for (let frame = 0; frame < output.frames.length; frame += 1) {
      const pixels = output.frames[frame]!;
      for (const [x, y] of backgroundPoints) {
        expect(gifPixel(pixels, output.width, x, y)[3], `frame ${frame} corner (${x},${y})`).toBe(0);
      }
      let opaque = 0;
      for (let offset = 3; offset < pixels.length; offset += 4) {
        if (pixels[offset] === 255) {
          opaque += 1;
        }
      }
      expect(opaque, `frame ${frame} opaque pixels`).toBeGreaterThan(totalPixels * 0.15);
      expect(opaque, `frame ${frame} opaque pixels`).toBeLessThan(totalPixels * 0.7);
      for (const [x, y] of subjectPoints) {
        const before = gifPixel(source.frames[frame]!, source.width, x, y);
        const after = gifPixel(pixels, output.width, x, y);
        expect(after[3], `frame ${frame} subject (${x},${y})`).toBe(255);
        expect(rgbaDistance(after, before), `frame ${frame} subject colour (${x},${y})`).toBeLessThan(60);
      }
    }
    for (let frame = 1; frame < 3; frame += 1) {
      const beforePrevious = gifPixel(source.frames[frame - 1]!, source.width, 192, 190);
      const beforeCurrent = gifPixel(source.frames[frame]!, source.width, 192, 190);
      const afterPrevious = gifPixel(output.frames[frame - 1]!, output.width, 192, 190);
      const afterCurrent = gifPixel(output.frames[frame]!, output.width, 192, 190);
      expect(rgbaDistance(beforePrevious, beforeCurrent)).toBeGreaterThan(30);
      expect(rgbaDistance(afterPrevious, afterCurrent)).toBeGreaterThan(30);
    }
  });

  test('remove-gif-background explains unreadable content, more than 120 frames and a failed model', async ({ page }, testInfo) => {
    test.setTimeout(600_000);
    await openAndUpload(page, '/remove-gif-background', routeInput('lane-a-broken-background.gif', 'not a GIF animation', 'image/gif'));
    await page.locator('[data-test="run"]').click();
    await expectAnnouncedError(page, 'could not read this file as video or audio', 180_000);
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);

    await page.goto('/images-to-gif');
    const tiny = await solidPngFixture(page, '#ff0000', 2, 2);
    const many = Array.from({ length: 121 }, (_, index) => ({
      name: `lane-a-many-${String(index).padStart(3, '0')}.png`,
      mimeType: 'image/png',
      buffer: tiny,
    }));
    await uploadFiles(page, '[data-test="file-input"]', many);
    await page.locator('[data-test="run"]').click();
    const manyGif = await downloadResult(page, testInfo, 'lane-a-many-frames.gif', 300_000);
    expect(decodedGif(manyGif).frames.length).toBeGreaterThan(120);
    await openAndUpload(page, '/remove-gif-background', { name: 'lane-a-many-frames.gif', mimeType: 'image/gif', buffer: manyGif });
    await page.locator('[data-test="run"]').click();
    await expectAnnouncedError(page, 'this GIF has more than 120 frames.', 180_000);
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);

    await page.goto('/images-to-gif');
    await uploadFiles(page, '[data-test="file-input"]', [
      { name: 'lane-a-fail-a.png', mimeType: 'image/png', buffer: await solidPngFixture(page, '#ff0000') },
      { name: 'lane-a-fail-b.png', mimeType: 'image/png', buffer: await solidPngFixture(page, '#00ff00') },
    ]);
    await selectRadio(page, 'Set the timing as', 'Per picture');
    await page.getByRole('spinbutton', { name: 'Value' }).fill('500');
    await page.locator('[data-test="run"]').click();
    const smallGif = await downloadResult(page, testInfo, 'lane-a-model-fail.gif', 300_000);
    await page.route('**/briaai/RMBG-1.4/**', (route) => route.abort());
    await openAndUpload(page, '/remove-gif-background', { name: 'lane-a-model-fail.gif', mimeType: 'image/gif', buffer: smallGif });
    await page.locator('[data-test="run"]').click();
    await expectAnnouncedError(page, 'something went wrong while removing the background.', 300_000);
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });
});

function subtitleSeconds(clock: string, separator: ',' | '.'): number {
  expect(clock).toMatch(separator === ',' ? /^\d{2}:\d{2}:\d{2},\d{3}$/ : /^\d{2}:\d{2}:\d{2}\.\d{3}$/);
  const [hours, minutes, rest] = clock.split(':');
  const [seconds, milliseconds] = rest!.split(separator);
  return Number(hours) * 3600 + Number(minutes) * 60 + Number(seconds) + Number(milliseconds) / 1000;
}

function parseSrtCues(bytes: Buffer): { start: number; end: number; text: string }[] {
  expect(Array.from(bytes.subarray(0, 3))).toEqual([0xef, 0xbb, 0xbf]);
  const text = bytes.subarray(3).toString('utf8');
  expect(text).toContain('\r\n');
  return text.replace(/\r\n$/, '').split('\r\n\r\n').map((block, index) => {
    const lines = block.split('\r\n');
    expect(lines[0]).toBe(String(index + 1));
    const times = lines[1]!.split(' --> ');
    expect(times).toHaveLength(2);
    return {
      start: subtitleSeconds(times[0]!, ','),
      end: subtitleSeconds(times[1]!, ','),
      text: lines.slice(2).join(' '),
    };
  });
}

function parseVttCues(bytes: Buffer): { start: number; end: number; text: string }[] {
  expect(Array.from(bytes.subarray(0, 3))).not.toEqual([0xef, 0xbb, 0xbf]);
  const text = bytes.toString('utf8');
  expect(text.startsWith('WEBVTT\n\n')).toBe(true);
  return text.slice('WEBVTT\n\n'.length).replace(/\n$/, '').split('\n\n').map((block) => {
    const lines = block.split('\n');
    const times = lines[0]!.split(' --> ');
    expect(times).toHaveLength(2);
    return {
      start: subtitleSeconds(times[0]!, '.'),
      end: subtitleSeconds(times[1]!, '.'),
      text: lines.slice(1).join(' '),
    };
  });
}

function normalizeSpeech(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

function expectTimedSubtitles(cues: { start: number; end: number; text: string }[], expected: string) {
  expect(cues.length).toBeGreaterThan(0);
  let previousEnd = 0;
  for (const cue of cues) {
    expect(cue.start).toBeGreaterThanOrEqual(0);
    expect(cue.end).toBeGreaterThan(cue.start);
    expect(cue.start).toBeGreaterThanOrEqual(previousEnd - 0.001);
    expect(cue.end).toBeLessThan(30);
    expect(cue.text.trim()).not.toBe('');
    previousEnd = cue.end;
  }
  expect(normalizeSpeech(cues.map((cue) => cue.text).join(' '))).toContain(expected);
}

function gifPixel(pixels: Uint8ClampedArray, width: number, x: number, y: number): number[] {
  const offset = (y * width + x) * 4;
  return Array.from(pixels.slice(offset, offset + 4));
}

function composedGifFrames(bytes: Buffer): { width: number; height: number; delays: number[]; frames: Uint8ClampedArray[] } {
  const gif = decodedGif(bytes);
  let canvas = new Uint8ClampedArray(gif.width * gif.height * 4);
  let before: Uint8ClampedArray | undefined;
  let previous: (LaneAGifFrame & { disposalType?: number }) | undefined;
  const frames: Uint8ClampedArray[] = [];
  const delays: number[] = [];
  for (const frame of gif.frames as (LaneAGifFrame & { disposalType?: number })[]) {
    if (previous?.disposalType === 2) {
      const { left, top, width, height } = previous.dims;
      for (let y = Math.max(0, top); y < Math.min(gif.height, top + height); y += 1) {
        canvas.fill(0, (y * gif.width + Math.max(0, left)) * 4, (y * gif.width + Math.min(gif.width, left + width)) * 4);
      }
    }
    else if (previous?.disposalType === 3 && before) {
      canvas = new Uint8ClampedArray(before);
    }
    if (frame.disposalType === 3) {
      before = new Uint8ClampedArray(canvas);
    }
    const { left, top, width, height } = frame.dims;
    for (let row = 0; row < height; row += 1) {
      for (let column = 0; column < width; column += 1) {
        const x = left + column;
        const y = top + row;
        if (x < 0 || y < 0 || x >= gif.width || y >= gif.height) {
          continue;
        }
        const source = (row * width + column) * 4;
        if (frame.patch[source + 3] === 0) {
          continue;
        }
        const target = (y * gif.width + x) * 4;
        canvas.set(frame.patch.subarray(source, source + 4), target);
      }
    }
    frames.push(new Uint8ClampedArray(canvas));
    delays.push(frame.delay);
    previous = frame;
  }
  return { width: gif.width, height: gif.height, delays, frames };
}
