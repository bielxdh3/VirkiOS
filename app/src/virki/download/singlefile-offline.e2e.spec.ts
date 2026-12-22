import { Buffer } from 'node:buffer';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { unzipSync, strFromU8 } from 'fflate';
import { expect, test } from '@playwright/test';

function samplePdf(): Buffer {
  const text = 'Offline single-file conversion sample';
  const stream = `BT /F1 18 Tf 72 720 Td (${text}) Tj ET\n`;
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    `<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}endstream`,
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  for (const [index, object] of objects.entries()) {
    offsets.push(Buffer.byteLength(pdf));
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  }
  const xref = Buffer.byteLength(pdf);
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.slice(1).map((offset) => `${String(offset).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(pdf, 'ascii');
}

const crcTable = new Uint32Array(256).map((_, index) => {
  let value = index;
  for (let bit = 0; bit < 8; bit++) {
    value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  }
  return value >>> 0;
});

function crc32(bytes: Buffer): number {
  let value = 0xffffffff;
  for (const byte of bytes) {
    value = crcTable[(value ^ byte) & 0xff] ^ (value >>> 8);
  }
  return (value ^ 0xffffffff) >>> 0;
}

function pngChunk(name: string, data: Buffer): Buffer {
  const type = Buffer.from(name, 'ascii');
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const checksum = Buffer.alloc(4);
  checksum.writeUInt32BE(crc32(Buffer.concat([type, data])));
  return Buffer.concat([length, type, data, checksum]);
}

async function noisyPng(): Promise<Buffer> {
  const { deflateSync } = await import('node:zlib');
  const width = 1280;
  const height = 720;
  const rowBytes = width * 4 + 1;
  const raw = Buffer.alloc(rowBytes * height);
  for (let y = 0; y < height; y++) {
    const row = y * rowBytes;
    raw[row] = 0;
    for (let x = 0; x < width; x++) {
      let value = (x + y * width + 1) | 0;
      value ^= value << 13;
      value ^= value >>> 17;
      value ^= value << 5;
      const pixel = row + 1 + x * 4;
      raw[pixel] = value & 0xff;
      raw[pixel + 1] = (value >>> 8) & 0xff;
      raw[pixel + 2] = (value >>> 16) & 0xff;
      raw[pixel + 3] = 255;
    }
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = 6;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', header),
    pngChunk('IDAT', deflateSync(raw)),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function sampleWav(): Buffer {
  const sampleRate = 8000;
  const samples = sampleRate / 2;
  const dataBytes = samples * 2;
  const wav = Buffer.alloc(44 + dataBytes);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(36 + dataBytes, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(sampleRate, 24);
  wav.writeUInt32LE(sampleRate * 2, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(dataBytes, 40);
  for (let sample = 0; sample < samples; sample++) {
    const value = Math.round(Math.sin((2 * Math.PI * 440 * sample) / sampleRate) * 8000);
    wav.writeInt16LE(value, 44 + sample * 2);
  }
  return wav;
}

interface StandaloneStartupError {
  message: string;
  source: string;
  line: number;
  column: number;
}

interface WorkerStartupEvent {
  type: 'error' | 'messageerror';
  message: string;
  source: string;
  line: number;
  column: number;
  error?: string;
  data?: string;
}

interface WorkerStart {
  url: string;
  type: WorkerOptions['type'];
}

type WindowWithStandaloneErrors = Window & {
  __virkiStandaloneErrors?: StandaloneStartupError[];
  __virkiWorkerEvents?: WorkerStartupEvent[];
  __virkiWorkerStarts?: WorkerStart[];
  __virkiCopiedDetails?: string;
};

test('single-file downloads work offline and the dialog fits desktop and mobile', async ({ page, context }, testInfo) => {
  test.setTimeout(10 * 60 * 1000);
  await page.setViewportSize({ width: 1280, height: 800 });
  const uploadPage = await context.newPage();
  await uploadPage.setViewportSize({ width: 1280, height: 800 });

  async function captureUploadControls(route: string, label: string) {
    await uploadPage.goto(route);
    await expect(uploadPage.locator('[data-clipboard-drop-zone]')).toBeVisible();
    await expect(uploadPage.locator('[data-clipboard-drop-zone] button').first()).toBeVisible();
    await uploadPage.screenshot({ path: testInfo.outputPath(`upload-controls-${label}-desktop-1280.png`), fullPage: true });
    await uploadPage.setViewportSize({ width: 375, height: 812 });
    await uploadPage.screenshot({ path: testInfo.outputPath(`upload-controls-${label}-mobile-375.png`), fullPage: true });
    await uploadPage.setViewportSize({ width: 1280, height: 800 });
  }

  await captureUploadControls('/pdf-to-epub', 'dropzone');
  await captureUploadControls('/crop-image', 'c-file-upload');
  await uploadPage.close();

  async function saveStandalone(route: string, screenshots = false): Promise<string> {
    await page.goto(route);
    const launch = page.locator('[data-test="download-button"]');
    await expect(launch).toBeVisible();
    await launch.click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    const fileButton = dialog.locator('[data-test="file-button"]');
    await expect(fileButton).toBeEnabled();
    if (screenshots) {
      await page.screenshot({ path: testInfo.outputPath('dialog-desktop-1280.png'), fullPage: true });
      await page.setViewportSize({ width: 375, height: 812 });
      await page.screenshot({ path: testInfo.outputPath('dialog-mobile-375.png'), fullPage: true });
      await page.setViewportSize({ width: 1280, height: 800 });
    }
    const [download] = await Promise.all([page.waitForEvent('download', { timeout: 2 * 60_000 }), fileButton.click()]);
    const savedPath = testInfo.outputPath(`${route.split('/').filter(Boolean).pop()}-standalone.html`);
    await download.saveAs(savedPath);
    await expect(dialog).toBeVisible();
    return savedPath;
  }

  const epubHtml = await saveStandalone('/pdf-to-epub', true);
  const markdownHtml = await saveStandalone('/pdf-to-markdown');
  const ageHtml = await saveStandalone('/age-crypto');
  const imageHtml = await saveStandalone('/image-compress');
  const audioHtml = await saveStandalone('/audio-converter');

  await context.setOffline(true);
  const externalRequests: string[] = [];
  async function openOffline(htmlPath: string) {
    const offline = await context.newPage();
    await offline.addInitScript(() => {
      const OriginalWorker = window.Worker;
      window.Worker = class extends OriginalWorker {
        constructor(scriptURL: string | URL, options?: WorkerOptions) {
          super(scriptURL, options);
          const target = window as WindowWithStandaloneErrors;
          target.__virkiWorkerStarts ??= [];
          target.__virkiWorkerStarts.push({ url: String(scriptURL), type: options?.type ?? 'classic' });
          for (const type of ['error', 'messageerror'] as const) {
            this.addEventListener(type, (event) => {
              const detail = event as ErrorEvent & MessageEvent;
              target.__virkiWorkerEvents ??= [];
              target.__virkiWorkerEvents.push({
                type,
                message: typeof detail.message === 'string' ? detail.message : '',
                source: typeof detail.filename === 'string' ? detail.filename : '',
                line: Number.isFinite(detail.lineno) ? detail.lineno : 0,
                column: Number.isFinite(detail.colno) ? detail.colno : 0,
                error: detail.error && typeof detail.error.message === 'string' ? `${detail.error.name}: ${detail.error.message}` : undefined,
                data: typeof detail.data === 'string' ? detail.data : undefined,
              });
            });
          }
        }
      };
      window.addEventListener('error', (event) => {
        const target = window as WindowWithStandaloneErrors;
        target.__virkiStandaloneErrors ??= [];
        target.__virkiStandaloneErrors.push({
          message: event.message,
          source: event.filename,
          line: event.lineno,
          column: event.colno,
        });
      });
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: { writeText: async (text: string) => { (window as WindowWithStandaloneErrors).__virkiCopiedDetails = text; } },
      });
    });
    offline.on('request', (request) => {
      if (/^https?:/i.test(request.url())) {
        externalRequests.push(request.url());
      }
    });
    await offline.goto(pathToFileURL(htmlPath).href);
    return offline;
  }
  async function openOfflineFileTool(htmlPath: string) {
    const offline = await openOffline(htmlPath);
    try {
      await expect(offline.locator('[data-test="file-input"]')).toBeAttached();
    }
    catch (error) {
      const startupErrors = await offline.evaluate(() => (window as WindowWithStandaloneErrors).__virkiStandaloneErrors ?? []);
      if (!startupErrors.length) {
        throw error;
      }
      throw new Error(`Standalone page failed to start: ${JSON.stringify(startupErrors)}`);
    }
    return offline;
  }
  async function runFileTool(offline: Awaited<ReturnType<typeof openOffline>>, file: { name: string; mimeType: string; buffer: Buffer }, label: string, timeout = 120_000) {
    await offline.locator('[data-test="file-input"]').setInputFiles(file);
    await expect(offline.locator('[data-test="run"]')).toBeEnabled();
    await offline.locator('[data-test="run"]').click();
    try {
      await expect(offline.locator('[data-test="download-one"]')).toBeVisible({ timeout });
    }
    catch (error) {
      const copyDetails = offline.locator('[data-test="copy-details"]');
      let technicalDetails = '';
      if (await copyDetails.isVisible()) {
        await copyDetails.click();
        const details = await offline.evaluate(() => (window as WindowWithStandaloneErrors).__virkiCopiedDetails);
        if (details) {
          technicalDetails = `\nTechnical details: ${details.slice(0, 2000)}`;
        }
      }
      const workerEvents = await offline.evaluate(() => (window as WindowWithStandaloneErrors).__virkiWorkerEvents ?? []);
      if (workerEvents.length) {
        technicalDetails += `\nWorker events: ${JSON.stringify(workerEvents).slice(0, 2000)}`;
      }
      const workerStarts = await offline.evaluate(() => (window as WindowWithStandaloneErrors).__virkiWorkerStarts ?? []);
      if (workerStarts.length) {
        technicalDetails += `\nWorker starts: ${JSON.stringify(workerStarts).slice(0, 2000)}`;
      }
      throw new Error(`${error instanceof Error ? error.message : String(error)}${technicalDetails}`);
    }
    const [download] = await Promise.all([
      offline.waitForEvent('download', { timeout }),
      offline.locator('[data-test="download-one"]').click(),
    ]);
    const path = testInfo.outputPath(label);
    await download.saveAs(path);
    await offline.close();
    return path;
  }

  const pdf = { name: 'offline-sample.pdf', mimeType: 'application/pdf', buffer: samplePdf() };
  const epubPage = await openOfflineFileTool(epubHtml);
  const epubPath = await runFileTool(epubPage, pdf, 'offline-sample.epub');
  expect(epubPage.isClosed()).toBe(true);
  const epubFiles = unzipSync(await readFile(epubPath));
  expect(strFromU8(epubFiles['OEBPS/chapter1.xhtml'])).toContain('Offline single-file conversion sample');

  const markdownPage = await openOfflineFileTool(markdownHtml);
  const markdownPath = await runFileTool(markdownPage, pdf, 'offline-sample.md');
  expect(await readFile(markdownPath, 'utf8')).toContain('Offline single-file conversion sample');

  await test.step('Age Crypto runs offline', async () => {
    const agePage = await openOffline(ageHtml);
    await agePage.waitForFunction(
      () => typeof (window as Window & { generateX25519Identity?: () => unknown }).generateX25519Identity === 'function',
      null,
      { timeout: 60_000 },
    );
    await agePage.getByRole('button').filter({ hasText: /generate keys|gerar chaves/i }).click();
    const keyFields = agePage.locator('[data-test-id="area-content"]:visible');
    await expect(keyFields.nth(1)).toContainText(/age1/);
    const recipient = (await keyFields.nth(1).textContent())?.trim() ?? '';
    await agePage.locator('.n-tabs-tab[data-name="encrypt"]').click();
    const encryptFields = agePage.locator('textarea:visible');
    await encryptFields.nth(0).fill(recipient);
    await encryptFields.nth(1).fill('Virki single-file runs age/WASM offline.');
    await agePage.getByRole('button').filter({ hasText: /encrypt|criptografar/i }).click();
    await expect(agePage.locator('[data-test-id="area-content"]:visible').last()).toContainText('-----BEGIN AGE ENCRYPTED FILE-----');
    await agePage.close();
    expect(agePage.isClosed()).toBe(true);
  }, { timeout: 2 * 60_000 });

  await test.step('Image compression runs offline', async () => {
    const imagePage = await openOfflineFileTool(imageHtml);
    const imagePath = await runFileTool(imagePage, { name: 'offline-noise.png', mimeType: 'image/png', buffer: await noisyPng() }, 'offline-compressed.png');
    expect((await readFile(imagePath)).length).toBeGreaterThan(0);
  }, { timeout: 3 * 60_000 });

  await test.step('Audio conversion runs offline', async () => {
    const audioPage = await openOfflineFileTool(audioHtml);
    const audioPath = await runFileTool(audioPage, { name: 'offline-tone.wav', mimeType: 'audio/wav', buffer: sampleWav() }, 'offline-converted.mp3', 2 * 60_000);
    expect((await readFile(audioPath)).length).toBeGreaterThan(0);
  }, { timeout: 3 * 60_000 });
  expect(externalRequests).toEqual([]);
});

for (const { language, locale, sizeLabel, missingReason, title } of [
  { language: 'pt', locale: 'pt-BR', sizeLabel: /Tamanho aprox\.: \d+,\d [KM]B\./, missingReason: 'não vai junto no download', title: /^\s*Baixar / },
  { language: 'en', locale: 'en-GB', sizeLabel: /Approx\. size: \d+\.\d [KM]B\./, missingReason: 'is not part of the download', title: /^\s*Download / },
]) {
  test(`download dialog follows the ${language} language`, async ({ browser, baseURL }, testInfo) => {
    const context = await browser.newContext({ baseURL, locale, serviceWorkers: 'block' });
    const page = await context.newPage();

    async function capture(name: string) {
      await page.goto('/pdf-to-epub');
      await page.locator('[data-test="download-button"]').click();
      const dialog = page.getByRole('dialog');
      await expect(dialog.locator('[data-test="option-offline"]')).toContainText(sizeLabel);
      await expect(page.locator('[data-test="download-button"]')).toHaveText(title);
      for (const [width, height] of [[1280, 800], [375, 812]]) {
        await page.setViewportSize({ width, height });
        // The dialog text must keep a readable column, on a phone too.
        const textBox = await dialog.locator('[data-test="option-offline"] .option-text').boundingBox();
        expect(textBox?.width).toBeGreaterThan(200);
        await page.screenshot({ path: testInfo.outputPath(`${name}-${language}-${width}.png`), fullPage: true });
      }
      return dialog;
    }

    await capture('dialog');
    // The real build decides which tools miss a file, so the reason is shown from an edited manifest.
    await page.route('**/virki-download.json', async (route) => {
      const response = await route.fetch();
      const manifest = await response.json();
      Object.assign(manifest.tools['/pdf-to-epub'], { packable: false, reason: { type: 'missingAsset', asset: 'pandoc.wasm' } });
      await route.fulfill({ response, json: manifest });
    });
    const dialog = await capture('dialog-missing-asset');
    await expect(dialog.locator('[data-test="file-reason"]')).toContainText(missingReason);
    await context.close();
  });
}
