import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { promisify } from 'node:util';
import { deflateSync } from 'node:zlib';
import { chromium, expect } from '@playwright/test';
import { unzipSync } from 'fflate';
import forge from 'node-forge';
import { PDFDocument, PDFHexString, PDFName, PDFString, StandardFonts, rgb } from 'pdf-lib';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';

const baseUrl = (process.env.LANE_B_BASE_URL || 'http://127.0.0.1:8473').replace(/\/$/, '');
const timeout = 120_000;
const execFileAsync = promisify(execFile);

async function createPdf({
  markers = ['FIRST PAGE', 'SECOND PAGE', 'THIRD PAGE'],
  pageSizes = markers.map(() => [300, 400]),
  markerX = 12,
  blankPages = [],
  nonBlankBorderPages = [],
  metadata = {
    title: 'BentoPDF fixture title',
    author: 'BentoPDF fixture author',
    subject: 'BentoPDF fixture subject',
    keywords: ['fixture', 'operations'],
    creator: 'VirkiOS hosted browser test',
    producer: 'VirkiOS synthetic fixture',
  },
  attachments = [],
  form = false,
} = {}) {
  const document = await PDFDocument.create();
  const font = await document.embedFont(StandardFonts.Helvetica);

  markers.forEach((marker, index) => {
    const [width, height] = pageSizes[index];
    const page = document.addPage([width, height]);
    if (!blankPages.includes(index)) {
      if (nonBlankBorderPages.includes(index)) {
        page.drawRectangle({
          x: 12,
          y: 12,
          width: width - 24,
          height: height - 24,
          borderColor: rgb(0, 0, 0),
          borderWidth: 4,
        });
      }
      page.drawText(marker, {
        x: markerX,
        y: Math.max(16, height / 2),
        size: 10,
        font,
      });
    }
  });

  document.setTitle(metadata.title);
  document.setAuthor(metadata.author);
  document.setSubject(metadata.subject);
  document.setKeywords(metadata.keywords);
  document.setCreator(metadata.creator);
  document.setProducer(metadata.producer);
  document.setCreationDate(new Date('2024-01-02T03:04:05.000Z'));
  document.setModificationDate(new Date('2024-02-03T04:05:06.000Z'));

  for (const attachment of attachments) {
    await document.attach(attachment.bytes, attachment.name, {
      mimeType: attachment.mimeType || 'text/plain',
      description: attachment.description || 'Synthetic hosted test attachment',
    });
  }

  if (form) {
    const textField = document.getForm().createTextField('FixtureField');
    textField.setText('VISIBLE FORM VALUE');
    textField.addToPage(document.getPages()[0], {
      x: 24,
      y: 24,
      width: 180,
      height: 28,
      font,
    });
    document.getForm().updateFieldAppearances(font);
  }

  return Buffer.from(await document.save());
}

const pngCrcTable = Array.from({ length: 256 }, (_, index) => {
  let value = index;
  for (let bit = 0; bit < 8; bit += 1) value = (value & 1) ? (0xedb88320 ^ (value >>> 1)) : (value >>> 1);
  return value >>> 0;
});

function pngCrc(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) crc = pngCrcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const name = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(pngCrc(Buffer.concat([name, data])));
  return Buffer.concat([length, name, data, crc]);
}

function createQuadrantPng(size = 64) {
  const raw = Buffer.alloc((size * 3 + 1) * size);
  const colors = [[255, 0, 0], [0, 255, 0], [0, 0, 255], [255, 255, 255]];
  for (let y = 0; y < size; y += 1) {
    const row = y * (size * 3 + 1);
    raw[row] = 0;
    for (let x = 0; x < size; x += 1) {
      const color = colors[(y < size / 2 ? 0 : 2) + (x < size / 2 ? 0 : 1)];
      const offset = row + 1 + x * 3;
      raw[offset] = color[0];
      raw[offset + 1] = color[1];
      raw[offset + 2] = color[2];
    }
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header[8] = 8;
  header[9] = 2;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', header),
    pngChunk('IDAT', deflateSync(raw)),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

async function createCatalogFixture({
  markers = ['LANE B PAGE ONE', 'LANE B PAGE TWO'],
  tableRows = [['alpha', '1'], ['beta', '2']],
  title = 'LANE B FIXTURE',
  includeImage = true,
} = {}) {
  const document = await PDFDocument.create();
  const font = await document.embedFont(StandardFonts.Helvetica);
  const image = includeImage ? await document.embedPng(createQuadrantPng()) : null;
  markers.forEach((marker, index) => {
    const page = document.addPage([300, 400]);
    page.drawText(marker, { x: 12, y: 370, size: 11, font, color: rgb(0, 0, 0) });
    if (index === 0) {
      tableRows.forEach((row, rowIndex) => row.forEach((cell, columnIndex) => {
        page.drawText(String(cell), {
          x: 12 + columnIndex * 80,
          y: 340 - rowIndex * 16,
          size: 10,
          font,
          color: rgb(0, 0, 0),
        });
      }));
      if (image) page.drawImage(image, { x: 220, y: 20, width: 64, height: 64 });
    }
  });
  document.setTitle(title);
  document.setAuthor('VirkiOS hosted browser test');
  document.setSubject('LANE B catalog fixture');
  document.setKeywords(['lane-b', 'fixture']);
  document.setCreator('VirkiOS hosted browser test');
  document.setProducer('VirkiOS synthetic fixture');
  return Buffer.from(await document.save({ useObjectStreams: false }));
}

function assertRegionPixel(raster, { xStart, xEnd, yStart, yEnd }, expected, tolerance, label, minimumMatches = 1) {
  let matches = 0;
  let closest = null;
  let closestDistance = Infinity;
  for (let y = yStart; y < yEnd; y += 1) {
    for (let x = xStart; x < xEnd; x += 1) {
      const offset = (y * raster.width + x) * 3;
      const pixel = [raster.pixels[offset], raster.pixels[offset + 1], raster.pixels[offset + 2]];
      const distance = Math.max(...pixel.map((channel, index) => Math.abs(channel - expected[index])));
      if (distance < closestDistance) {
        closestDistance = distance;
        closest = pixel;
      }
      if (distance <= tolerance) matches += 1;
    }
  }
  assert.ok(
    matches >= minimumMatches,
    `${label} should contain at least ${minimumMatches} pixel(s) near RGB ${expected.join(',')} (tolerance ${tolerance}); got ${matches}, closest ${closest?.join(',')}`,
  );
  return matches;
}

async function createDeskewScanPdf(page) {
  const pixels = await page.evaluate(async () => {
    const canvas = document.createElement('canvas');
    canvas.width = 1224;
    canvas.height = 1584;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas 2D is unavailable while creating the deskew fixture.');
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = '#000000';
    context.font = 'bold 36px Arial';
    context.translate(180, 260);
    context.rotate((3 * Math.PI) / 180);
    for (let line = 0; line < 6; line += 1) {
      context.fillText(`LANE B DESKEW BASELINE ${line + 1}`, 0, line * 210);
    }
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!blob) throw new Error('Chromium could not encode the deskew fixture PNG.');
    return [...new Uint8Array(await blob.arrayBuffer())];
  });
  const document = await PDFDocument.create();
  const pdfPage = document.addPage([612, 792]);
  const scan = await document.embedPng(Buffer.from(pixels));
  pdfPage.drawImage(scan, { x: 0, y: 0, width: 612, height: 792 });
  return Buffer.from(await document.save({ useObjectStreams: false }));
}

function createPsdFixture(width, height) {
  const header = Buffer.alloc(26);
  header.write('8BPS', 0, 'ascii');
  header.writeUInt16BE(1, 4);
  header.writeUInt16BE(3, 12);
  header.writeUInt32BE(height, 14);
  header.writeUInt32BE(width, 18);
  header.writeUInt16BE(8, 22);
  header.writeUInt16BE(3, 24);

  const sections = Buffer.alloc(12);
  const channels = [Buffer.alloc(width * height), Buffer.alloc(width * height), Buffer.alloc(width * height)];
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const top = y < height / 2;
      const left = x < width / 2;
      const color = top ? (left ? [255, 0, 0] : [0, 255, 0]) : (left ? [0, 0, 255] : [255, 255, 255]);
      const pixel = y * width + x;
      for (let channel = 0; channel < 3; channel += 1) channels[channel][pixel] = color[channel];
    }
  }

  return Buffer.concat([header, sections, Buffer.from([0, 0]), ...channels]);
}

function createDigitalSigningCertificate() {
  const keyPair = forge.pki.rsa.generateKeyPair(2048);
  const certificate = forge.pki.createCertificate();
  certificate.publicKey = keyPair.publicKey;
  certificate.serialNumber = '01';
  certificate.validity.notBefore = new Date(Date.now() - 60_000);
  certificate.validity.notAfter = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000);
  certificate.setSubject([
    { name: 'commonName', value: 'LANE B TEST SIGNER' },
    { name: 'organizationName', value: 'VirkiOS Lane B' },
  ]);
  certificate.setIssuer(certificate.subject.attributes);
  certificate.setExtensions([
    { name: 'basicConstraints', cA: false },
    { name: 'keyUsage', digitalSignature: true, nonRepudiation: true },
  ]);
  certificate.sign(keyPair.privateKey, forge.md.sha256.create());
  const pem = Buffer.from(
    forge.pki.certificateToPem(certificate) + forge.pki.privateKeyToPem(keyPair.privateKey),
  );
  const password = 'lane-b-certificate-password';
  const pfxAsn1 = forge.pkcs12.toPkcs12Asn1(keyPair.privateKey, certificate, password, { algorithm: '3des' });
  const pfx = Buffer.from(forge.asn1.toDer(pfxAsn1).getBytes(), 'binary');
  return { pem, pfx, password };
}

async function createFormFillerPdf() {
  const document = await PDFDocument.create();
  const page = document.addPage([300, 400]);
  const font = await document.embedFont(StandardFonts.Helvetica);
  page.drawText('FORM FILLER SOURCE', { x: 12, y: 350, size: 12, font });
  const form = document.getForm();
  const textField = form.createTextField('FixtureField');
  textField.setText('VISIBLE FORM VALUE');
  textField.addToPage(page, { x: 24, y: 260, width: 180, height: 28, font });
  const checkBox = form.createCheckBox('Accepted');
  checkBox.addToPage(page, { x: 24, y: 210, width: 20, height: 20 });
  checkBox.check();
  form.updateFieldAppearances(font);
  return Buffer.from(await document.save({ useObjectStreams: false }));
}

async function createImagePdf(pngBytes, jpegBytes) {
  const document = await PDFDocument.create();
  const page = document.addPage([300, 200]);
  const font = await document.embedFont(StandardFonts.Helvetica);
  const png = await document.embedPng(pngBytes);
  const jpeg = await document.embedJpg(jpegBytes);
  page.drawText('EXTRACT IMAGE SOURCE', { x: 12, y: 170, size: 10, font });
  page.drawImage(png, { x: 30, y: 40, width: 48, height: 48 });
  page.drawImage(jpeg, { x: 120, y: 40, width: 48, height: 48 });
  return Buffer.from(await document.save());
}

async function createOcrPdf(page, text) {
  const scan = await page.evaluate(async (marker) => {
    const canvas = document.createElement('canvas');
    canvas.width = 1200;
    canvas.height = 200;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas 2D is unavailable while creating the OCR fixture.');
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = '#000000';
    context.font = 'bold 76px Arial';
    context.textBaseline = 'middle';
    context.fillText(marker, 40, 100);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!blob) throw new Error('Chromium could not encode the OCR fixture image.');
    return [...new Uint8Array(await blob.arrayBuffer())];
  }, text);
  const document = await PDFDocument.create();
  const pdfPage = document.addPage([720, 180]);
  const image = await document.embedPng(Buffer.from(scan));
  pdfPage.drawImage(image, { x: 30, y: 30, width: 660, height: 110 });
  return Buffer.from(await document.save());
}

async function createOcrPagesPdf(page, texts) {
  const scans = await page.evaluate(async (markers) => {
    const results = [];
    for (const marker of markers) {
      const canvas = document.createElement('canvas');
      canvas.width = 1200;
      canvas.height = 200;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Canvas 2D is unavailable while creating the OCR fixture.');
      context.fillStyle = '#ffffff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.fillStyle = '#000000';
      context.font = 'bold 76px Arial';
      context.textBaseline = 'middle';
      context.fillText(marker, 40, 100);
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
      if (!blob) throw new Error('Chromium could not encode the OCR fixture image.');
      results.push([...new Uint8Array(await blob.arrayBuffer())]);
    }
    return results;
  }, texts);
  const document = await PDFDocument.create();
  for (const scan of scans) {
    const pdfPage = document.addPage([720, 180]);
    const image = await document.embedPng(Buffer.from(scan));
    pdfPage.drawImage(image, { x: 30, y: 30, width: 660, height: 110 });
  }
  return Buffer.from(await document.save());
}

async function createPageLabeledPdf(markers, prefix) {
  const bytes = await createPdf({ markers });
  const document = await PDFDocument.load(bytes);
  document.catalog.set(PDFName.of('PageLabels'), document.context.obj({
    Nums: [0, { P: PDFHexString.fromText(prefix), S: PDFName.of('D'), St: 1 }],
  }));
  return Buffer.from(await document.save());
}

async function createRasterImage(page, mimeType, colors, size = 8) {
  const encodedImage = await page.evaluate(async ({ mimeType, colors, size }) => {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas 2D is unavailable while creating the embedded image.');
    const half = size / 2;
    const regions = [
      [0, 0, half, half],
      [half, 0, half, half],
      [0, half, half, half],
      [half, half, half, half],
    ];
    for (let index = 0; index < regions.length; index += 1) {
      const [x, y, width, height] = regions[index];
      context.fillStyle = colors[index];
      context.fillRect(x, y, width, height);
    }
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, mimeType, 0.95));
    if (!blob) throw new Error(`Chromium cannot encode ${mimeType}`);
    return {
      mimeType: blob.type,
      bytes: [...new Uint8Array(await blob.arrayBuffer())],
    };
  }, { mimeType, colors, size });
  assert.equal(encodedImage.mimeType, mimeType, `the fixture encoder should produce ${mimeType}`);
  const bytes = new Uint8Array(encodedImage.bytes);
  if (mimeType === 'image/jpeg') {
    assert.deepEqual([...bytes.subarray(0, 2)], [0xff, 0xd8], 'the synthetic JPEG should have a valid start marker');
    assert.deepEqual([...bytes.subarray(-2)], [0xff, 0xd9], 'the synthetic JPEG should have a valid end marker');
  }
  return bytes;
}

async function createSignatureImage(page) {
  const bytes = await page.evaluate(async () => {
    const canvas = document.createElement('canvas');
    canvas.width = 192;
    canvas.height = 64;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas 2D is unavailable while creating the signature fixture.');
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.strokeStyle = '#111111';
    context.lineWidth = 5;
    context.lineCap = 'round';
    context.lineJoin = 'round';
    context.beginPath();
    context.moveTo(12, 46);
    context.bezierCurveTo(21, 15, 30, 18, 35, 42);
    context.bezierCurveTo(42, 52, 49, 20, 58, 27);
    context.bezierCurveTo(67, 33, 65, 48, 74, 44);
    context.bezierCurveTo(85, 40, 87, 21, 94, 25);
    context.bezierCurveTo(102, 30, 101, 47, 109, 42);
    context.bezierCurveTo(120, 34, 126, 16, 132, 22);
    context.lineTo(145, 41);
    context.bezierCurveTo(153, 49, 160, 26, 177, 24);
    context.stroke();
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!blob) throw new Error('Chromium could not encode the signature fixture PNG.');
    return [...new Uint8Array(await blob.arrayBuffer())];
  });
  return Buffer.from(bytes);
}

async function withPage(route, action) {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ acceptDownloads: true, serviceWorkers: 'block' });
  await context.addInitScript(() => {
    window.localStorage.setItem('locale', 'en');
    window.__laneBUnhandledRejections = [];
    window.addEventListener('unhandledrejection', (event) => {
      const reason = event.reason;
      if (reason && typeof reason === 'object') {
        window.__laneBUnhandledRejections.push({
          name: typeof reason.name === 'string' ? reason.name : '',
          message: typeof reason.message === 'string' ? reason.message : '',
          code: reason.code ?? reason.reason?.code ?? null,
          reason: reason.reason ?? null,
        });
      } else {
        window.__laneBUnhandledRejections.push({ message: String(reason) });
      }
    });
    window.__laneBWorkerErrors = [];
    window.__laneBWorkerRpc = [];
    window.__laneBPointers = [];
    window.__laneBGeometry = {};
    window.__laneBExtract = [];
    window.__laneBCalls = [];
    window.__laneBLastStep = null;
    window.__laneBStepHistory = [];
    window.__laneBWorkers = [];
    window.__laneBDoc = null;
    window.__laneBPointerMoves = 0;
    const summarizeTarget = (node) => {
      if (!(node instanceof Element)) return String(node?.nodeName ?? node);
      const className = String(node.getAttribute('class') ?? '').trim().split(/\s+/).filter(Boolean).slice(0, 2).join('.');
      const attrs = ['data-page-index', 'data-document-id', 'data-epdf-i', 'data-viewer-surface', 'data-no-interaction']
        .map((name) => (node.hasAttribute(name) ? `${name}="${node.getAttribute(name)}"` : null))
        .filter(Boolean)
        .join(',');
      return `${node.tagName.toLowerCase()}${className ? `.${className}` : ''}${attrs ? `[${attrs}]` : ''}`;
    };
    const summarizeRect = (node) => {
      try {
        const box = node.getBoundingClientRect();
        return {
          x: Math.round(box.x),
          y: Math.round(box.y),
          width: Math.round(box.width),
          height: Math.round(box.height),
        };
      } catch {
        return null;
      }
    };
    const summarizeScroll = (node) => {
      const containers = [];
      let current = node?.parentElement ?? null;
      while (current) {
        const scrollTop = Math.round(current.scrollTop ?? 0);
        const scrollLeft = Math.round(current.scrollLeft ?? 0);
        if (scrollTop !== 0 || scrollLeft !== 0 || current.scrollHeight > current.clientHeight) {
          containers.push({
            node: summarizeTarget(current),
            scrollTop,
            scrollLeft,
            clientHeight: current.clientHeight,
            scrollHeight: current.scrollHeight,
          });
        }
        if (current.shadowRoot?.host) current = current.shadowRoot.host;
        else current = current.parentElement;
      }
      return {
        windowX: Math.round(window.scrollX),
        windowY: Math.round(window.scrollY),
        containers: containers.slice(0, 6),
      };
    };
    window.__laneBElementAt = (x, y) => {
      let current = document.elementFromPoint(x, y);
      const trail = [];
      while (current) {
        trail.push(summarizeTarget(current));
        if (!current.shadowRoot) break;
        const inner = current.shadowRoot.elementFromPoint(x, y);
        if (!inner || inner === current) break;
        current = inner;
      }
      return trail.join(' >> ');
    };
    let pointerMovesSinceDown = 0;
    const recordPointer = (event) => {
      const path = typeof event.composedPath === 'function' ? event.composedPath() : [];
      const pageNode = path.find((node) => node instanceof Element && node.hasAttribute('data-page-index'));
      const surfaceNode = path.find((node) => node instanceof Element && node.hasAttribute('data-viewer-surface'));
      if (event.type === 'pointerdown') pointerMovesSinceDown = 0;
      if (event.type === 'pointermove') {
        if (pointerMovesSinceDown >= 2) return;
        pointerMovesSinceDown += 1;
      }
      if (window.__laneBPointers.length >= 160) window.__laneBPointers.shift();
      window.__laneBPointers.push({
        type: event.type,
        x: Math.round(event.clientX),
        y: Math.round(event.clientY),
        button: event.button,
        pointerType: event.pointerType,
        hasPageNode: Boolean(pageNode),
        pageIndex: pageNode?.getAttribute('data-page-index') ?? null,
        documentId: pageNode?.getAttribute('data-document-id') ?? null,
        target: summarizeTarget(path[0] ?? event.target),
        path: path.slice(0, 7).map(summarizeTarget).join(' > '),
        elementAt: window.__laneBElementAt(event.clientX, event.clientY),
        pageRect: pageNode ? summarizeRect(pageNode) : null,
        surfaceRect: surfaceNode ? summarizeRect(surfaceNode) : null,
        scroll: summarizeScroll(pageNode ?? surfaceNode),
      });
    };
    for (const type of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'click', 'dblclick']) {
      window.addEventListener(type, recordPointer, true);
    }
    if (typeof window.Worker === 'function') {
      const trackedWorkerMethods = /^(getPageGeometry|getPageTextRuns|getPageTextRects|getPageGlyphs|searchBatch|searchInPage|extractText|getTextSlices|createPageAnnotation|updatePageAnnotation|removePageAnnotation|getPageAnnotations|getAnnotationsBatch|saveAsCopy|export)/;
      window.__laneBProbe = (method, args) => new Promise((resolve) => {
        const worker = window.__laneBWorkers[window.__laneBWorkers.length - 1];
        if (!worker) {
          resolve({ status: 'no-worker' });
          return;
        }
        const id = `probe-${Date.now()}-${Math.random().toString(36).slice(2)}`;
        let settled = false;
        const onMessage = (event) => {
          const message = event.data;
          if (!message || message.id !== id) return;
          if (message.type === 'progress') return;
          settled = true;
          worker.removeEventListener('message', onMessage);
          resolve(message.type === 'result'
            ? { status: 'resolved', data: message.data }
            : { status: message.type, error: message.error ?? message.reason ?? message.data ?? null });
        };
        worker.addEventListener('message', onMessage);
        setTimeout(() => {
          if (settled) return;
          worker.removeEventListener('message', onMessage);
          resolve({ status: 'timeout', method });
        }, 2_000);
        try {
          worker.postMessage({ id, type: 'execute', method, args });
        } catch (error) {
          resolve({ status: 'post-error', error: error instanceof Error ? error.message : String(error) });
        }
      });
      const NativeWorker = window.Worker;
      window.Worker = new Proxy(NativeWorker, {
        construct(Target, args) {
          const worker = new Target(...args);
          window.__laneBWorkers.push(worker);
          const pendingRpc = new Map();
          const nativePostMessage = worker.postMessage.bind(worker);
          worker.postMessage = (message, ...rest) => {
            if (message && message.type === 'execute' && typeof message.method === 'string' && trackedWorkerMethods.test(message.method)) {
              if (message.args?.[0]) window.__laneBDoc = message.args[0];
              const entry = { id: message.id, method: message.method, status: 'pending' };
              if (message.method === 'searchBatch' || message.method === 'searchInPage') {
                entry.query = message.args?.[2];
                entry.flags = message.args?.[3];
                entry.pages = Array.isArray(message.args?.[1]) ? message.args[1].map((page) => page?.index) : undefined;
              } else if (message.method === 'getPageGeometry') {
                entry.pageIndex = message.args?.[1]?.index;
              } else if (message.method === 'createPageAnnotation' || message.method === 'updatePageAnnotation') {
                entry.pageIndex = message.args?.[1]?.index;
                entry.annotationType = message.args?.[2]?.type;
                entry.annotationIntent = message.args?.[2]?.intent ?? null;
              } else if (message.method === 'getTextSlices') {
                entry.slices = message.args?.[1] ?? null;
              }
              if (window.__laneBWorkerRpc.length >= 120) window.__laneBWorkerRpc.shift();
              window.__laneBWorkerRpc.push(entry);
              pendingRpc.set(message.id, entry);
            }
            nativePostMessage(message, ...rest);
          };
          worker.addEventListener('message', (event) => {
            const message = event.data;
            if (!message || typeof message !== 'object') return;
            const entry = pendingRpc.get(message.id);
            if (!entry) return;
            if (message.type === 'progress') {
              entry.progress = (entry.progress ?? 0) + 1;
              return;
            }
            if (message.type === 'result') {
              entry.status = 'resolved';
              const data = message.data;
              if (entry.method === 'getPageGeometry') {
                const runs = Array.isArray(data?.runs) ? data.runs : [];
                entry.runCount = runs.length;
                entry.glyphCount = runs.reduce((sum, run) => sum + (run?.glyphs?.length ?? 0), 0);
                window.__laneBGeometry[entry.pageIndex] = {
                  runCount: entry.runCount,
                  glyphCount: entry.glyphCount,
                  runs: runs.map((run) => {
                    const glyphs = Array.isArray(run?.glyphs) ? run.glyphs : [];
                    return {
                      rect: run?.rect ?? null,
                      charStart: run?.charStart ?? null,
                      fontSize: run?.fontSize ?? null,
                      glyphCount: glyphs.length,
                      flags: {
                        normal: glyphs.filter((glyph) => glyph?.flags === 0).length,
                        space: glyphs.filter((glyph) => glyph?.flags === 1).length,
                        empty: glyphs.filter((glyph) => glyph?.flags === 2).length,
                      },
                      glyphs: glyphs.slice(0, glyphs.length <= 20 ? 20 : 5),
                      lastGlyph: glyphs.at(-1) ?? null,
                    };
                  }),
                };
              } else if (entry.method === 'extractText') {
                entry.resultLength = typeof data === 'string' ? data.length : null;
                entry.resultText = typeof data === 'string' ? data.slice(0, 1000) : data;
                window.__laneBExtract.push({ status: 'resolved', length: entry.resultLength, text: entry.resultText });
              } else if (entry.method === 'getPageTextRuns') {
                const runs = Array.isArray(data?.runs) ? data.runs : [];
                entry.textRuns = runs.map((run) => ({
                  text: typeof run?.text === 'string' ? run.text.slice(0, 300) : run?.text ?? null,
                  rect: run?.rect ?? null,
                  font: run?.font?.name ?? run?.font?.family ?? run?.font ?? null,
                  fontSize: run?.fontSize ?? null,
                }));
              } else if (entry.method === 'getTextSlices') {
                entry.sliceTexts = Array.isArray(data) ? data.map((text) => (typeof text === 'string' ? text.slice(0, 300) : text)) : data;
              } else if (entry.method === 'searchBatch' || entry.method === 'searchInPage') {
                entry.resultPages = data && typeof data === 'object'
                  ? Object.fromEntries(Object.entries(data).map(([page, results]) => [page, Array.isArray(results) ? results.length : results]))
                  : data;
              }
              pendingRpc.delete(message.id);
            } else if (message.type === 'error') {
              entry.status = 'rejected';
              entry.error = message.error ?? message.data ?? null;
              pendingRpc.delete(message.id);
            }
          });
          worker.addEventListener('error', (event) => {
            window.__laneBWorkerErrors.push({
              message: event.message,
              filename: event.filename,
              lineno: event.lineno,
              colno: event.colno,
            });
          });
          worker.addEventListener('messageerror', () => {
            window.__laneBWorkerErrors.push({ message: 'messageerror' });
          });
          return worker;
        },
      });
    }
  });
  const page = await context.newPage();
  const pageErrors = [];
  const consoleErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') {
      consoleErrors.push(message.text());
      if (consoleErrors.length > 40) consoleErrors.shift();
    }
  });

  try {
    const response = await page.goto(`${baseUrl}${route}`, {
      waitUntil: 'domcontentloaded',
      timeout,
    });
    assert.equal(response?.status(), 200, `${route} should load successfully`);
    let result;
    try {
      result = await action(page);
    } catch (error) {
      let lastStep = null;
      try {
        if (!page.isClosed()) {
          lastStep = await Promise.race([
            page.evaluate(() => window.__laneBLastStep ?? null).catch(() => null),
            new Promise((resolve) => setTimeout(() => resolve(null), 1_500)),
          ]);
        }
      } catch {
        lastStep = null;
      }
      let diagnostics = null;
      try {
        if (!page.isClosed()) {
          diagnostics = await Promise.race([
            page.evaluate(async () => {
              const safe = (fn) => {
                try {
                  return fn();
                } catch (error) {
                  return { error: error instanceof Error ? error.message : String(error) };
                }
              };
              const host = document.querySelector('#embed-pdf-container embedpdf-container');
              const allNodes = [];
              const visit = (root) => {
                if (!root || typeof root.querySelectorAll !== 'function') return;
                for (const node of root.querySelectorAll('*')) {
                  allNodes.push(node);
                  if (node.shadowRoot) visit(node.shadowRoot);
                }
              };
              if (host) {
                allNodes.push(host);
                visit(host.shadowRoot ?? host);
              }
              const shadowInputs = allNodes
                .filter((node) => ['INPUT', 'TEXTAREA', 'SELECT'].includes(node.tagName))
                .slice(0, 20)
                .map((node) => ({
                  tag: node.tagName.toLowerCase(),
                  placeholder: node.getAttribute('placeholder'),
                  type: node.getAttribute('type'),
                  value: node.value,
                  checked: node.type === 'checkbox' || node.type === 'radio' ? node.checked : null,
                }));
              const shadowResultsTexts = allNodes
                .filter((node) => node.children.length === 0 && typeof node.textContent === 'string' && /results found|^Page \d+$/i.test(node.textContent.trim()))
                .map((node) => node.textContent.trim())
                .slice(0, 30);
              const contentEditables = allNodes
                .filter((node) => node.hasAttribute?.('contenteditable'))
                .slice(0, 10)
                .map((node) => {
                  const rect = safe(() => {
                    const box = node.getBoundingClientRect();
                    return { x: Math.round(box.x), y: Math.round(box.y), width: Math.round(box.width), height: Math.round(box.height) };
                  });
                  return {
                    text: (node.textContent ?? '').slice(0, 80),
                    rect,
                  };
                });
              let registrySummary = null;
              try {
                const registry = host ? await host.registry : null;
                if (registry) {
                  const annotationPlugin = safe(() => registry.getPlugin('annotation'));
                  const selectionPlugin = safe(() => registry.getPlugin('selection'));
                  const searchPlugin = safe(() => registry.getPlugin('search'));
                  const interactionPlugin = safe(() => registry.getPlugin('interaction-manager'));
                  const annotationService = safe(() => annotationPlugin.provides());
                  const selectionService = safe(() => selectionPlugin.provides());
                  const searchService = safe(() => searchPlugin.provides());
                  const interactionService = safe(() => interactionPlugin.provides());
                  const core = safe(() => annotationPlugin.getCoreState().core) ?? null;
                  const activeDocumentId = core?.activeDocumentId ?? null;
                  const documentIds = core ? Object.keys(core.documents ?? {}) : [];
                  const documentId = activeDocumentId ?? documentIds[0] ?? null;
                  const annotationScope = documentId ? safe(() => annotationService.forDocument(documentId)) : null;
                  const selectionScope = documentId ? safe(() => selectionService.forDocument(documentId)) : null;
                  const searchScope = documentId ? safe(() => searchService.forDocument(documentId)) : null;
                  const interactionScope = documentId ? safe(() => interactionService.forDocument(documentId)) : null;
                  const annotationState = annotationScope ? safe(() => annotationScope.getState()) : null;
                  const selectionState = selectionScope ? safe(() => selectionScope.getState()) : null;
                  const searchState = searchScope ? safe(() => searchScope.getState()) : null;
                  const selectedAnnotation = annotationScope ? safe(() => annotationScope.getSelectedAnnotation()) : null;
                  const formattedSelection = selectionScope ? safe(() => selectionScope.getFormattedSelection()) : null;
                  const geometrySummary = {};
                  if (selectionState && typeof selectionState === 'object' && selectionState.geometry && typeof selectionState.geometry === 'object') {
                    for (const [page, geometry] of Object.entries(selectionState.geometry)) {
                      geometrySummary[page] = geometry && typeof geometry === 'object'
                        ? {
                          runs: Array.isArray(geometry.runs) ? geometry.runs.length : null,
                          glyphs: Array.isArray(geometry.runs)
                            ? geometry.runs.reduce((sum, run) => sum + (run?.glyphs?.length ?? 0), 0)
                            : null,
                        }
                        : geometry;
                    }
                  }
                  registrySummary = {
                    activeDocumentId,
                    documentIds,
                    activeMode: interactionScope ? safe(() => interactionScope.getActiveMode()) : null,
                    annotationTool: annotationScope ? safe(() => annotationScope.getActiveTool()?.id ?? null) : null,
                    annotationState: annotationState && typeof annotationState === 'object'
                      ? {
                        activeToolId: annotationState.activeToolId ?? null,
                        selectedUids: annotationState.selectedUids ?? null,
                        annotations: annotationState.byUid && typeof annotationState.byUid === 'object'
                          ? Object.entries(annotationState.byUid).map(([uid, item]) => ({
                            uid,
                            type: item?.object?.type ?? null,
                            intent: item?.object?.intent ?? null,
                            contents: item?.object?.contents ?? null,
                            pageIndex: item?.object?.pageIndex ?? null,
                            commitState: item?.commitState ?? null,
                          }))
                          : null,
                      }
                      : annotationState,
                    selectedAnnotation: selectedAnnotation?.object
                      ? {
                        id: selectedAnnotation.object.id,
                        type: selectedAnnotation.object.type,
                        intent: selectedAnnotation.object.intent ?? null,
                        contents: selectedAnnotation.object.contents ?? null,
                      }
                      : selectedAnnotation,
                    selectionState: selectionState && typeof selectionState === 'object'
                      ? {
                        geometry: geometrySummary,
                        rects: selectionState.rects ?? null,
                        slices: selectionState.slices ?? null,
                        selection: selectionState.selection ?? null,
                        active: selectionState.active ?? null,
                        selecting: selectionState.selecting ?? null,
                      }
                      : selectionState,
                    formattedSelection: Array.isArray(formattedSelection) ? formattedSelection.length : formattedSelection,
                    toolModes: safe(() => {
                      const tools = annotationPlugin.state?.tools;
                      if (!Array.isArray(tools)) return null;
                      return tools.map((tool) => {
                        const mode = tool.interaction?.mode ?? tool.id;
                        return {
                          id: tool.id,
                          mode,
                          textSelection: Boolean(tool.interaction?.textSelection),
                          enabledForMode: safe(() => selectionService.isEnabledForMode(mode, documentId)),
                        };
                      });
                    }),
                    pageHandlersPresent: documentId
                      ? safe(() => Boolean(interactionService.getHandlersForScope({ type: 'page', documentId, pageIndex: 0 })))
                      : null,
                    searchState: searchState && typeof searchState === 'object'
                      ? {
                        active: searchState.active ?? null,
                        query: searchState.query ?? null,
                        loading: searchState.loading ?? null,
                        total: searchState.total ?? null,
                        flags: searchState.flags ?? null,
                        activeResultIndex: searchState.activeResultIndex ?? null,
                        resultCount: Array.isArray(searchState.results) ? searchState.results.length : null,
                        resultPages: Array.isArray(searchState.results) ? searchState.results.map((result) => result?.pageIndex ?? null) : null,
                      }
                      : searchState,
                  };
                }
              } catch (error) {
                registrySummary = { error: error instanceof Error ? error.message : String(error) };
              }
              let probes = null;
              try {
                const doc = window.__laneBDoc;
                if (doc && window.__laneBProbe) {
                  const geometryPages = Object.keys(window.__laneBGeometry ?? {}).map(Number).sort((a, b) => a - b);
                  const pages = geometryPages.length ? geometryPages : [0];
                  const pageObjects = pages.map((index) => doc.pages?.[index] ?? { index });
                  const extract = await window.__laneBProbe('extractText', [doc, pages]);
                  const runs = {};
                  for (const index of pages.slice(0, 2)) {
                    const result = await window.__laneBProbe('getPageTextRuns', [doc, pageObjects[index] ?? { index }]);
                    runs[index] = result.status === 'resolved' && Array.isArray(result.data?.runs)
                      ? {
                        status: 'resolved',
                        count: result.data.runs.length,
                        firstTexts: result.data.runs.slice(0, 4).map((run) => typeof run?.text === 'string' ? run.text.slice(0, 120) : run?.text ?? null),
                      }
                      : { status: result.status, error: result.error ?? null };
                  }
                  const search = await window.__laneBProbe('searchBatch', [doc, pageObjects, 'SEARCH', 0]);
                  probes = {
                    extract: extract.status === 'resolved'
                      ? {
                        status: 'resolved',
                        length: typeof extract.data === 'string' ? extract.data.length : null,
                        text: typeof extract.data === 'string' ? extract.data.slice(0, 300) : extract.data ?? null,
                      }
                      : { status: extract.status, error: extract.error ?? null },
                    runs,
                    search: search.status === 'resolved' && search.data && typeof search.data === 'object'
                      ? {
                        status: 'resolved',
                        resultPages: Object.fromEntries(Object.entries(search.data).map(([page, results]) => [page, Array.isArray(results) ? results.length : results])),
                      }
                      : { status: search.status, error: search.error ?? null },
                  };
                }
              } catch (probeError) {
                probes = { error: probeError instanceof Error ? probeError.message : String(probeError) };
              }
              return {
                lastStep: window.__laneBLastStep ?? null,
                stepHistory: (window.__laneBStepHistory ?? []).slice(-25),
                unhandledRejections: (window.__laneBUnhandledRejections ?? []).slice(-5),
                workerErrors: (window.__laneBWorkerErrors ?? []).slice(-5),
                workerRpc: (window.__laneBWorkerRpc ?? []).slice(-20).map((entry) => ({
                  method: entry.method,
                  status: entry.status,
                  query: entry.query,
                  flags: entry.flags,
                  pages: entry.pages,
                  annotationType: entry.annotationType,
                  resultPages: entry.resultPages,
                  resultLength: entry.resultLength,
                  error: entry.error,
                })),
                pointers: (window.__laneBPointers ?? []).slice(-20).map((entry) => ({
                  type: entry.type,
                  x: entry.x,
                  y: entry.y,
                  target: entry.target,
                  path: entry.path,
                  pageIndex: entry.pageIndex,
                  elementAt: entry.elementAt,
                  scroll: entry.scroll
                    ? { windowY: entry.scroll.windowY, containers: (entry.scroll.containers ?? []).slice(0, 2) }
                    : null,
                })),
                geometry: Object.fromEntries(
                  Object.entries(window.__laneBGeometry ?? {}).map(([page, entry]) => [page, {
                    runCount: entry.runCount,
                    glyphCount: entry.glyphCount,
                  }]),
                ),
                extracted: (window.__laneBExtract ?? []).slice(-2).map((entry) => ({
                  status: entry.status,
                  length: entry.length,
                  text: typeof entry.text === 'string' ? entry.text.slice(0, 200) : entry.text,
                })),
                calls: (window.__laneBCalls ?? []).slice(-8),
                probes,
                searchInputValue: shadowInputs.find((input) => input.placeholder === 'Search')?.value ?? null,
                shadowInputs,
                shadowResultsTexts,
                contentEditables,
                annotationLayerNodes: allNodes.filter((node) => node.hasAttribute?.('data-no-interaction')).length,
                registrySummary,
              };
            }),
            new Promise((resolve) => setTimeout(() => resolve({ error: 'diagnostic evaluation exceeded 12s' }), 12_000)),
          ]);
        }
      } catch (diagnosticError) {
        diagnostics = { error: diagnosticError instanceof Error ? diagnosticError.message : String(diagnosticError) };
      }
      const message = error instanceof Error ? error.message : String(error);
      throw new Error(
        `${message}${lastStep ? `\nLast step: ${lastStep}` : ''}\nFailure details: ${JSON.stringify({
          consoleErrors: consoleErrors.slice(-15),
          pageErrors: pageErrors.slice(-10),
          diagnostics,
        })}`,
        { cause: error },
      );
    }
    assert.deepEqual(pageErrors, [], `${route} should finish without uncaught browser errors`);
    return result;
  } finally {
    try {
      await context.close();
    } finally {
      await browser.close();
    }
  }
}

async function inspectPageForFailure(page, inspect, timeoutMs = 5_000) {
  const frames = page.frames().map((frame) => ({ name: frame.name(), url: frame.url() }));
  const inspection = await new Promise((resolve) => {
    const timer = setTimeout(() => resolve({ error: `page evaluation exceeded ${timeoutMs}ms` }), timeoutMs);
    page.evaluate(inspect).then(
      (state) => {
        clearTimeout(timer);
        resolve({ state });
      },
      (error) => {
        clearTimeout(timer);
        resolve({ error: error instanceof Error ? error.message : String(error) });
      },
    );
  });
  return {
    isClosed: page.isClosed(),
    url: page.url(),
    frames,
    inspection,
  };
}

async function inspectFrameForFailure(frame, inspect, timeoutMs = 5_000) {
  const inspection = await new Promise((resolve) => {
    const timer = setTimeout(() => resolve({ error: `frame evaluation exceeded ${timeoutMs}ms` }), timeoutMs);
    frame.evaluate(inspect).then(
      (state) => {
        clearTimeout(timer);
        resolve({ state });
      },
      (error) => {
        clearTimeout(timer);
        resolve({ error: error instanceof Error ? error.message : String(error) });
      },
    );
  });
  return {
    name: frame.name(),
    url: frame.url(),
    inspection,
  };
}

async function pauseRenderer(page, timeoutMs = 15_000) {
  const wait = (ms) => new Promise((resolve) => setTimeout(() => resolve(null), ms));
  let client;
  try {
    client = await Promise.race([
      page.context().newCDPSession(page),
      wait(timeoutMs).then(() => null),
    ]);
    if (!client) return { error: `CDP session creation exceeded ${timeoutMs}ms` };
    const send = (method, params) => Promise.race([
      client.send(method, params).then((value) => ({ value }), (error) => ({ error: String(error) })),
      wait(timeoutMs).then(() => ({ error: `${method} exceeded ${timeoutMs}ms` })),
    ]);
    const enabled = await send('Debugger.enable');
    if (enabled.error) return { enabled, error: enabled.error };
    let resolvePaused;
    const paused = new Promise((resolve) => {
      resolvePaused = resolve;
    });
    client.on('Debugger.paused', (event) => {
      resolvePaused({
        reason: event.reason,
        callFrames: event.callFrames.slice(0, 30).map((frame) => ({
          functionName: frame.functionName,
          url: frame.url,
          line: frame.location.lineNumber + 1,
          column: frame.location.columnNumber + 1,
        })),
      });
    });
    const pause = await send('Debugger.pause');
    if (pause.error) return { enabled, pause, paused: null };
    const state = await Promise.race([paused, wait(timeoutMs)]);
    return {
      enabled,
      pause,
      paused: state && {
        reason: state.reason,
        callFrames: state.callFrames.map((frame) => ({
          ...frame,
          url: frame.url.split('/').slice(-3).join('/'),
        })),
      },
    };
  } catch (error) {
    return { error: error instanceof Error ? error.message : String(error) };
  }
}

async function upload(page, name, bytes, inputId = 'file-input') {
  await page.locator(`#${inputId}`).setInputFiles({
    name,
    mimeType: inputId === 'attachment-files-input' ? 'text/plain' : 'application/pdf',
    buffer: bytes,
  });
}

async function uploadMany(page, files, inputId = 'file-input') {
  await page.locator(`#${inputId}`).setInputFiles(
    files.map(({ name, bytes }) => ({
      name,
      mimeType: inputId === 'attachment-files-input' ? 'text/plain' : 'application/pdf',
      buffer: bytes,
    })),
  );
}

async function waitForEditorReady(page) {
  await page.locator('#embed-pdf-wrapper:not(.hidden)').waitFor({ state: 'visible', timeout: 180_000 });
  await page.waitForFunction(() => {
    const entries = [...document.querySelectorAll('#file-display-area > div')];
    return entries.length > 0 && entries.every((entry) => !entry.hasAttribute('data-pending-name'));
  }, null, { timeout: 180_000 });
  await page.locator('#download-edited-pdf:not(.hidden)').waitFor({ state: 'visible', timeout: 120_000 });
  await page.getByRole('button', { name: 'Search', exact: true }).waitFor({ state: 'visible', timeout: 30_000 });
  await page.locator(
    '#embed-pdf-container [data-viewer-surface] [data-page-index="0"][data-document-id]',
  ).first().waitFor({ state: 'visible', timeout: 60_000 });
}

function pdfPointToClient(box, pageSize, point) {
  return {
    x: box.x + (point.x / pageSize.width) * box.width,
    y: box.y + (1 - point.y / pageSize.height) * box.height,
  };
}

async function waitForStablePdfSurface(surface) {
  let previous = null;
  let stable = 0;
  const deadline = Date.now() + 10_000;
  while (Date.now() < deadline) {
    const box = await surface.boundingBox();
    if (box && box.width > 0 && box.height > 0) {
      const key = [box.x, box.y, box.width, box.height].map((value) => value.toFixed(2)).join(',');
      if (key === previous) {
        stable += 1;
        if (stable >= 4) return box;
      } else {
        previous = key;
        stable = 0;
      }
    } else {
      previous = null;
      stable = 0;
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error('the PDF page surface did not settle before a pointer interaction');
}

async function markStep(page, label) {
  await page.evaluate((step) => {
    window.__laneBLastStep = step;
    if (!Array.isArray(window.__laneBStepHistory)) window.__laneBStepHistory = [];
    window.__laneBStepHistory.push(step);
    if (window.__laneBStepHistory.length > 25) window.__laneBStepHistory.shift();
  }, label);
}

async function findEmptyPdfPoint(page, surface, pageSize) {
  await surface.evaluate((node) => {
    const root = node.ownerDocument.documentElement;
    const previousScrollBehavior = root.style.scrollBehavior;
    root.style.scrollBehavior = 'auto';
    node.scrollIntoView({ block: 'center', inline: 'center' });
    root.style.scrollBehavior = previousScrollBehavior;
  });
  await surface.evaluate(() => new Promise((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(resolve));
  }));
  const box = await waitForStablePdfSurface(surface);
  const deadline = Date.now() + 10_000;
  while (Date.now() < deadline) {
    const found = await surface.evaluate((node, { pageSize: size, box: rect }) => {
      const deepestAt = (x, y) => {
        let current = node.ownerDocument.elementFromPoint(x, y);
        while (current?.shadowRoot) {
          const inner = current.shadowRoot.elementFromPoint(x, y);
          if (!inner || inner === current) break;
          current = inner;
        }
        return current;
      };
      const candidates = [];
      const xs = [size.width - 10, 10, size.width / 2, size.width * 0.25, size.width * 0.75];
      for (let y = size.height - 10; y >= 10; y -= 20) {
        for (const x of xs) candidates.push({ x, y });
      }
      for (let y = size.height - 10; y >= 10; y -= 25) {
        for (let x = 10; x <= size.width - 10; x += 25) candidates.push({ x, y });
      }
      const seen = new Set();
      for (const point of candidates) {
        const key = `${point.x.toFixed(1)},${point.y.toFixed(1)}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const clientX = rect.x + (point.x / size.width) * rect.width;
        const clientY = rect.y + (1 - point.y / size.height) * rect.height;
        if (clientX < 0 || clientY < 0 || clientX >= window.innerWidth || clientY >= window.innerHeight) continue;
        if (deepestAt(clientX, clientY) === node) return point;
      }
      return null;
    }, { pageSize, box });
    if (found) return found;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error('could not find an uncovered page point to dismiss the annotation selection');
}

async function dismissAnnotationSelection(page, surface, pageSize, toggleTool, label = 'annotation') {
  const menu = page.locator('#embed-pdf-container [data-epdf-i="annotation"]:visible');
  await markStep(page, `editor ${label}: wait selection menu visible`);
  await menu.waitFor({ state: 'visible', timeout: 30_000 });
  await markStep(page, `editor ${label}: toggle tool off`);
  await toggleTool();
  await markStep(page, `editor ${label}: find uncovered page point`);
  const point = await findEmptyPdfPoint(page, surface, pageSize);
  await markStep(page, `editor ${label}: click uncovered page point ${Math.round(point.x)},${Math.round(point.y)}`);
  await clickPdf(page, surface, pageSize, point);
  await markStep(page, `editor ${label}: wait selection menu hidden`);
  await menu.waitFor({ state: 'hidden', timeout: 30_000 });
}

async function dragPdf(page, surface, pageSize, from, to, steps = 8) {
  const debug = await surface.evaluate((node, info) => {
    const boxOf = () => {
      const rect = node.getBoundingClientRect();
      return {
        x: Math.round(rect.x * 100) / 100,
        y: Math.round(rect.y * 100) / 100,
        width: Math.round(rect.width * 100) / 100,
        height: Math.round(rect.height * 100) / 100,
      };
    };
    const scrolls = () => {
      const result = [];
      let current = node.parentElement;
      while (current) {
        if (current.scrollHeight > current.clientHeight || current.scrollWidth > current.clientWidth) {
          result.push({
            node: `${current.tagName?.toLowerCase()}.${String(current.className ?? '').split(/\s+/).slice(0, 2).join('.')}`,
            scrollTop: Math.round(current.scrollTop),
            scrollLeft: Math.round(current.scrollLeft),
            scrollHeight: current.scrollHeight,
            clientHeight: current.clientHeight,
          });
        }
        if (current.shadowRoot?.host) current = current.shadowRoot.host;
        else current = current.parentElement;
      }
      return result.slice(0, 5);
    };
    const entry = {
      kind: 'drag',
      from: info.from,
      to: info.to,
      before: boxOf(),
      scrollBefore: scrolls(),
      windowYBefore: Math.round(window.scrollY),
    };
    const root = node.ownerDocument.documentElement;
    const previousScrollBehavior = root.style.scrollBehavior;
    root.style.scrollBehavior = 'auto';
    node.scrollIntoView({ block: 'center', inline: 'center' });
    root.style.scrollBehavior = previousScrollBehavior;
    entry.afterScrollCall = boxOf();
    entry.scrollAfterScrollCall = scrolls();
    if (!Array.isArray(window.__laneBCalls)) window.__laneBCalls = [];
    window.__laneBCalls.push(entry);
    return window.__laneBCalls.length - 1;
  }, { from, to });
  await surface.evaluate(() => new Promise((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(resolve));
  }));
  const box = await waitForStablePdfSurface(surface);
  assert.ok(box && box.width > 0 && box.height > 0, 'the editor page surface should have a visible bounding box');
  const start = pdfPointToClient(box, pageSize, from);
  const end = pdfPointToClient(box, pageSize, to);
  await page.evaluate(({ index, measuredBox, startPoint, endPoint }) => {
    const entry = window.__laneBCalls?.[index];
    if (!entry) return;
    entry.box = measuredBox;
    entry.start = startPoint;
    entry.end = endPoint;
    entry.elementAtStart = window.__laneBElementAt(startPoint.x, startPoint.y);
    entry.elementAtEnd = window.__laneBElementAt(endPoint.x, endPoint.y);
  }, {
    index: debug,
    measuredBox: { x: box.x, y: box.y, width: box.width, height: box.height },
    startPoint: { x: Math.round(start.x * 100) / 100, y: Math.round(start.y * 100) / 100 },
    endPoint: { x: Math.round(end.x * 100) / 100, y: Math.round(end.y * 100) / 100 },
  });
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(end.x, end.y, { steps });
  await page.mouse.up();
  await surface.evaluate((node, index) => {
    const entry = window.__laneBCalls?.[index];
    if (!entry) return;
    const rect = node.getBoundingClientRect();
    entry.after = {
      x: Math.round(rect.x * 100) / 100,
      y: Math.round(rect.y * 100) / 100,
      width: Math.round(rect.width * 100) / 100,
      height: Math.round(rect.height * 100) / 100,
    };
    entry.windowYAfter = Math.round(window.scrollY);
  }, debug);
}

async function clickPdf(page, surface, pageSize, point) {
  const debug = await surface.evaluate((node, info) => {
    const boxOf = () => {
      const rect = node.getBoundingClientRect();
      return {
        x: Math.round(rect.x * 100) / 100,
        y: Math.round(rect.y * 100) / 100,
        width: Math.round(rect.width * 100) / 100,
        height: Math.round(rect.height * 100) / 100,
      };
    };
    const scrolls = () => {
      const result = [];
      let current = node.parentElement;
      while (current) {
        if (current.scrollHeight > current.clientHeight || current.scrollWidth > current.clientWidth) {
          result.push({
            node: `${current.tagName?.toLowerCase()}.${String(current.className ?? '').split(/\s+/).slice(0, 2).join('.')}`,
            scrollTop: Math.round(current.scrollTop),
            scrollLeft: Math.round(current.scrollLeft),
            scrollHeight: current.scrollHeight,
            clientHeight: current.clientHeight,
          });
        }
        if (current.shadowRoot?.host) current = current.shadowRoot.host;
        else current = current.parentElement;
      }
      return result.slice(0, 5);
    };
    const entry = {
      kind: 'click',
      point: info.point,
      before: boxOf(),
      scrollBefore: scrolls(),
      windowYBefore: Math.round(window.scrollY),
    };
    const root = node.ownerDocument.documentElement;
    const previousScrollBehavior = root.style.scrollBehavior;
    root.style.scrollBehavior = 'auto';
    node.scrollIntoView({ block: 'center', inline: 'center' });
    root.style.scrollBehavior = previousScrollBehavior;
    entry.afterScrollCall = boxOf();
    entry.scrollAfterScrollCall = scrolls();
    if (!Array.isArray(window.__laneBCalls)) window.__laneBCalls = [];
    window.__laneBCalls.push(entry);
    return window.__laneBCalls.length - 1;
  }, { point });
  await surface.evaluate(() => new Promise((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(resolve));
  }));
  const box = await waitForStablePdfSurface(surface);
  assert.ok(box && box.width > 0 && box.height > 0, 'the editor page surface should have a visible bounding box');
  const target = pdfPointToClient(box, pageSize, point);
  await page.evaluate(({ index, measuredBox, clickPoint }) => {
    const entry = window.__laneBCalls?.[index];
    if (!entry) return;
    entry.box = measuredBox;
    entry.target = clickPoint;
    entry.elementAt = window.__laneBElementAt(clickPoint.x, clickPoint.y);
  }, {
    index: debug,
    measuredBox: { x: box.x, y: box.y, width: box.width, height: box.height },
    clickPoint: { x: Math.round(target.x * 100) / 100, y: Math.round(target.y * 100) / 100 },
  });
  await page.mouse.click(target.x, target.y);
  await surface.evaluate((node, index) => {
    const entry = window.__laneBCalls?.[index];
    if (!entry) return;
    const rect = node.getBoundingClientRect();
    entry.after = {
      x: Math.round(rect.x * 100) / 100,
      y: Math.round(rect.y * 100) / 100,
      width: Math.round(rect.width * 100) / 100,
      height: Math.round(rect.height * 100) / 100,
    };
    entry.windowYAfter = Math.round(window.scrollY);
  }, debug);
}

async function editorAnnotations(bytes) {
  const document = await PDFDocument.load(bytes, { updateMetadata: false });
  const annotations = [];
  for (const page of document.getPages()) {
    for (const reference of page.node.Annots()?.asArray() ?? []) {
      const annotation = document.context.lookup(reference);
      if (annotation) annotations.push(annotation);
    }
  }
  return {
    document,
    annotations,
    subtypes: annotations.map((annotation) => String(annotation.get(PDFName.of('Subtype')))),
  };
}

async function createEditorLinesPdf() {
  const pageSize = { width: 400, height: 500 };
  const lines = [
    ['LANE B HIGHLIGHT ME', 430],
    ['LANE B UNDERLINE ME', 390],
    ['LANE B STRIKEOUT ME', 350],
    ['LANE B SQUIGGLY ME', 310],
    ['LANE B REDACT ME', 270],
    ['LANE B KEEP ME', 230],
  ];
  const document = await PDFDocument.create();
  const font = await document.embedFont(StandardFonts.Helvetica);
  const page = document.addPage([pageSize.width, pageSize.height]);
  for (const [text, y] of lines) {
    page.drawText(text, { x: 20, y, size: 16, font, color: rgb(0, 0, 0) });
  }
  const bytes = Buffer.from(await document.save({ useObjectStreams: false }));
  return { bytes, pageSize, lines };
}

async function waitForProcess(page) {
  await page.locator('#process-btn').waitFor({ state: 'visible', timeout: 20_000 });
}

async function clickAndReadDownload(page, selector = '#process-btn') {
  const [download] = await Promise.all([
    page.waitForEvent('download', { timeout }),
    page.locator(selector).click(),
  ]);
  const path = await download.path();
  assert.ok(path, `${download.suggestedFilename()} should be downloaded`);
  return new Uint8Array(await readFile(path));
}

async function clickAndReadDownloadOrReportAlert(page, selector = '#process-btn') {
  const result = await Promise.race([
    clickAndReadDownload(page, selector).then((bytes) => ({ kind: 'download', bytes })),
    page.locator('#alert-modal:not(.hidden)').waitFor({ state: 'visible', timeout }).then(async () => ({
      kind: 'alert',
      title: await page.locator('#alert-title').innerText(),
      message: await page.locator('#alert-message').innerText(),
    })),
  ]);
  if (result.kind === 'alert') {
    throw new Error(`Signing did not download a PDF: ${result.title}: ${result.message}`);
  }
  return result.bytes;
}

async function readPdf(bytes, options = {}) {
  const document = await PDFDocument.load(bytes, { updateMetadata: false, ...options });
  return document;
}

async function readPdfJs(bytes, options = {}) {
  const loadingTask = pdfjs.getDocument({
    data: new Uint8Array(bytes),
    isEvalSupported: false,
    useWorkerFetch: false,
    verbosity: 0,
    ...options,
  });
  return loadingTask.promise;
}

function parsePpm(bytes) {
  const state = { offset: 0 };
  const readToken = () => {
    while (state.offset < bytes.length) {
      if (bytes[state.offset] === 35) {
        while (state.offset < bytes.length && bytes[state.offset] !== 10) state.offset += 1;
      } else if (bytes[state.offset] <= 32) {
        state.offset += 1;
      } else {
        break;
      }
    }
    const start = state.offset;
    while (state.offset < bytes.length && bytes[state.offset] > 32 && bytes[state.offset] !== 35) state.offset += 1;
    return bytes.toString('ascii', start, state.offset);
  };

  assert.equal(readToken(), 'P6', 'Poppler should render the PDF as a binary PPM image');
  const width = Number(readToken());
  const height = Number(readToken());
  assert.equal(Number(readToken()), 255, 'the PPM raster should use 8-bit RGB channels');
  assert.ok(bytes[state.offset] <= 32, 'PPM should separate its header from image bytes');
  if (bytes[state.offset] === 13 && bytes[state.offset + 1] === 10) {
    state.offset += 2;
  } else {
    state.offset += 1;
  }
  const pixels = bytes.subarray(state.offset);
  assert.equal(pixels.length, width * height * 3, 'PPM should contain exactly three bytes per pixel');
  return { width, height, pixels };
}

async function rasterizePdfPage(bytes, pageNumber = 1) {
  const directory = await mkdtemp(join(tmpdir(), 'lane-b-pdf-raster-'));
  try {
    const inputPath = join(directory, 'source.pdf');
    const outputPrefix = join(directory, 'page');
    await writeFile(inputPath, bytes);
    await execFileAsync('pdftoppm', [
      '-f', String(pageNumber),
      '-l', String(pageNumber),
      '-singlefile',
      '-r', '72',
      inputPath,
      outputPrefix,
    ], { timeout: 60_000 });
    return parsePpm(await readFile(`${outputPrefix}.ppm`));
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

function countChangedPixels(before, after, channelThreshold = 16) {
  assert.deepEqual(
    [before.width, before.height],
    [after.width, after.height],
    'source and output pages should have the same raster dimensions',
  );
  let changed = 0;
  for (let offset = 0; offset < before.pixels.length; offset += 3) {
    const differs = [0, 1, 2].some((channel) =>
      Math.abs(before.pixels[offset + channel] - after.pixels[offset + channel]) > channelThreshold,
    );
    if (differs) changed += 1;
  }
  return changed;
}

function estimateRasterTextSkew({ width, height, pixels }) {
  const candidates = [];
  const centerX = width / 2;
  const centerY = height / 2;
  const histogramLength = Math.ceil(Math.hypot(width, height)) + 2;
  for (let angle = -5; angle <= 5; angle += 0.2) {
    const radians = (angle * Math.PI) / 180;
    const sine = Math.sin(radians);
    const cosine = Math.cos(radians);
    const rows = new Uint32Array(histogramLength);
    let darkPixels = 0;
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const pixel = (y * width + x) * 3;
        if (pixels[pixel] < 150 && pixels[pixel + 1] < 150 && pixels[pixel + 2] < 150) {
          darkPixels += 1;
          const row = Math.round(
            sine * (x - centerX) + cosine * (y - centerY) + histogramLength / 2,
          );
          rows[row] += 1;
        }
      }
    }
    const score = rows.reduce((total, count) => total + count * count, 0);
    candidates.push({ angle, darkPixels, score });
  }
  candidates.sort((left, right) => right.score - left.score);
  return candidates[0];
}

async function pdfTextItems(bytes, options = {}) {
  const document = await readPdfJs(bytes, options);
  try {
    const pages = [];
    for (let index = 1; index <= document.numPages; index += 1) {
      const page = await document.getPage(index);
      const content = await page.getTextContent();
      pages.push(
        content.items
          .filter((item) => typeof item.str === 'string')
          .map((item) => ({
            text: item.str,
            x: item.transform?.[4] ?? 0,
            y: item.transform?.[5] ?? 0,
            scale: Math.hypot(item.transform?.[0] ?? 0, item.transform?.[1] ?? 0),
            width: item.width ?? 0,
          })),
      );
    }
    return pages;
  } finally {
    await document.destroy();
  }
}

function multiplyPdfTransforms(left, right) {
  const [a, b, c, d, e, f] = left;
  const [g, h, i, j, k, l] = right;
  return [
    a * g + c * h,
    b * g + d * h,
    a * i + c * j,
    b * i + d * j,
    a * k + c * l + e,
    b * k + d * l + f,
  ];
}

async function pdfImageDraws(bytes, pageNumber = 1) {
  const document = await readPdfJs(bytes);
  try {
    const page = await document.getPage(pageNumber);
    const operators = await page.getOperatorList();
    const stack = [];
    let transform = [1, 0, 0, 1, 0, 0];
    const draws = [];

    for (let index = 0; index < operators.fnArray.length; index += 1) {
      const operation = operators.fnArray[index];
      if (operation === pdfjs.OPS.save) {
        stack.push(transform);
      } else if (operation === pdfjs.OPS.restore) {
        transform = stack.pop() || [1, 0, 0, 1, 0, 0];
      } else if (operation === pdfjs.OPS.transform) {
        transform = multiplyPdfTransforms(transform, operators.argsArray[index]);
      } else if (operation === pdfjs.OPS.paintImageXObject || operation === pdfjs.OPS.paintInlineImageXObject) {
        const [a, b, c, d, e, f] = transform;
        draws.push({
          width: Math.hypot(a, b),
          height: Math.hypot(c, d),
          centerX: e + (a + c) / 2,
          centerY: f + (b + d) / 2,
          angle: (Math.atan2(b, a) * 180) / Math.PI,
        });
      }
    }
    return draws;
  } finally {
    await document.destroy();
  }
}

async function pdfPageTexts(bytes, options = {}) {
  const pages = await pdfTextItems(bytes, options);
  return pages.map((items) => items.map((item) => item.text).join(' ').replace(/\s+/g, ' ').trim());
}

async function pdfText(bytes) {
  return (await pdfPageTexts(bytes)).join('\n');
}

async function pdfPageLabels(bytes) {
  const document = await readPdfJs(bytes);
  try {
    return document.getPageLabels();
  } finally {
    await document.destroy();
  }
}

async function pdfAttachments(bytes) {
  const document = await readPdfJs(bytes);
  try {
    return (await document.getAttachments()) || {};
  } finally {
    await document.destroy();
  }
}

async function assertPageFillColor(bytes, expected) {
  const document = await readPdfJs(bytes);
  try {
    const page = await document.getPage(1);
    const operatorList = await page.getOperatorList();
    const matchesColor = (value) => {
      if (!Array.isArray(value) && !ArrayBuffer.isView(value)) return false;
      const channels = Array.from(value);
      if (channels.length >= 3 && channels.slice(0, 3).every((channel) => typeof channel === 'number')) {
        const normalized = channels.slice(0, 3).map((channel) => (channel > 1 ? channel / 255 : channel));
        if (normalized.every((channel, index) => Math.abs(channel - expected[index]) < 0.02)) return true;
      }
      return channels.some(matchesColor);
    };
    const matched = operatorList.argsArray.some(matchesColor);
    assert.ok(matched, `downloaded PDF should contain fill color ${expected.join(', ')}`);
  } finally {
    await document.destroy();
  }
}

async function assertPageStrokeColor(bytes, expected) {
  const document = await readPdfJs(bytes);
  try {
    const page = await document.getPage(1);
    const operators = await page.getOperatorList();
    const strokeColors = operators.fnArray.flatMap((operation, index) =>
      operation === pdfjs.OPS.setStrokeRGBColor
        ? [Array.from(operators.argsArray[index]).slice(0, 3).map((channel) => channel > 1 ? channel / 255 : channel)]
        : [],
    );
    const matched = strokeColors.some((actual) =>
      expected.every((channel, channelIndex) => Math.abs(actual[channelIndex] - channel) < 0.02),
    );
    assert.ok(
      matched,
      `downloaded PDF should contain the selected stroke color ${expected.join(', ')}; received ${JSON.stringify(strokeColors)}`,
    );
  } finally {
    await document.destroy();
  }
}

function zipEntries(bytes) {
  return unzipSync(new Uint8Array(bytes));
}

function zipPdfEntries(bytes) {
  return Object.entries(zipEntries(bytes)).filter(([name]) => name.toLowerCase().endsWith('.pdf'));
}

async function assertPageMarkers(bytes, expected) {
  const pages = await pdfPageTexts(bytes);
  assert.equal(pages.length, expected.length, 'downloaded PDF page count should match the selected page structure');
  for (let index = 0; index < expected.length; index += 1) {
    if (expected[index] === null) {
      assert.equal(pages[index], '', `downloaded PDF page ${index + 1} should be blank`);
    } else {
      assert.match(pages[index], new RegExp(expected[index]), `downloaded PDF page ${index + 1} should retain its expected source content`);
    }
  }
}

function assertPosition(item, position, pageWidth = 300, pageHeight = 400) {
  assert.ok(item, `${position} text should be present in the downloaded PDF`);
  if (position.includes('left')) assert.ok(item.x < pageWidth / 3, `${position} text should be in the left third`);
  if (position.includes('center')) {
    assert.ok(Math.abs(item.x + item.width / 2 - pageWidth / 2) < 20, `${position} text should be centered`);
  }
  if (position.includes('right')) assert.ok(item.x + item.width > (pageWidth * 2) / 3, `${position} text should be in the right third`);
  if (position.startsWith('top')) assert.ok(item.y > pageHeight * 0.75, `${position} text should be in the top quarter`);
  if (position.startsWith('bottom')) assert.ok(item.y < pageHeight * 0.25, `${position} text should be in the bottom quarter`);
}

test('BentoPDF View Metadata displays known PDF title, author, subject, and keywords', { timeout }, async () => {
  const fixture = await createPdf();
  await withPage('/pdf/view-metadata', async (page) => {
    await upload(page, 'metadata-fixture.pdf', fixture);
    const displayed = page.locator('#metadata-display');
    await displayed.waitFor({ state: 'visible', timeout: 20_000 });
    await page.waitForFunction(() =>
      document.querySelector('#metadata-display')?.textContent?.includes('BentoPDF fixture title'),
    );
    const text = await displayed.innerText();
    for (const expected of [
      'BentoPDF fixture title',
      'BentoPDF fixture author',
      'BentoPDF fixture subject',
      'fixture',
      'operations',
    ]) {
      assert.ok(text.includes(expected), `visible metadata should include ${expected}`);
    }
  });
});

test('BentoPDF Edit Metadata saves every standard metadata field and a custom field into the downloaded PDF', { timeout }, async () => {
  const fixture = await createPdf();
  await withPage('/pdf/edit-metadata', async (page) => {
    await upload(page, 'edit-metadata-fixture.pdf', fixture);
    await page.locator('#meta-title').waitFor({ state: 'visible', timeout: 20_000 });
    await page.locator('#meta-title').fill('Edited fixture title');
    await page.locator('#meta-author').fill('Edited fixture author');
    await page.locator('#meta-subject').fill('Edited fixture subject');
    await page.locator('#meta-keywords').fill('red, green, blue');
    await page.locator('#meta-creator').fill('Edited fixture creator');
    await page.locator('#meta-producer').fill('Edited fixture producer');
    await page.locator('#meta-creation-date').fill('2020-01-02T03:04');
    await page.locator('#meta-mod-date').fill('2021-02-03T04:05');
    await page.locator('#add-custom-field').click();
    await page.locator('.custom-meta-key').last().fill('FixtureCustomKey');
    await page.locator('.custom-meta-value').last().fill('FixtureCustomValue');

    const output = await clickAndReadDownload(page);
    const document = await readPdf(output);
    assert.equal(document.getTitle(), 'Edited fixture title');
    assert.equal(document.getAuthor(), 'Edited fixture author');
    assert.equal(document.getSubject(), 'Edited fixture subject');
    assert.equal(document.getKeywords(), 'red green blue');
    assert.equal(document.getCreator(), 'Edited fixture creator');
    assert.equal(document.getProducer(), 'Edited fixture producer');
    assert.equal(document.getCreationDate()?.toISOString(), '2020-01-02T03:04:00.000Z');
    assert.equal(document.getModificationDate()?.toISOString(), '2021-02-03T04:05:00.000Z');

    const infoRef = document.context.trailerInfo.Info;
    assert.ok(infoRef, 'downloaded PDF should retain its information dictionary');
    const info = document.context.lookup(infoRef);
    const customRef = info.lookup(PDFName.of('FixtureCustomKey'));
    assert.ok(customRef, 'downloaded PDF should retain the custom metadata key');
    const customValue = document.context.lookup(customRef);
    assert.equal(customValue?.decodeText?.(), 'FixtureCustomValue');
  });
});

test('BentoPDF Remove Metadata clears the visible document information from its downloaded PDF', { timeout }, async () => {
  const fixture = await createPdf();
  await withPage('/pdf/remove-metadata', async (page) => {
    await upload(page, 'remove-metadata-fixture.pdf', fixture);
    await waitForProcess(page);
    const output = await clickAndReadDownload(page);
    const document = await readPdf(output);
    for (const [field, value] of Object.entries({
      title: document.getTitle(),
      author: document.getAuthor(),
      subject: document.getSubject(),
      keywords: document.getKeywords(),
      creator: document.getCreator(),
    })) {
      assert.equal(value || '', '', `downloaded PDF ${field} metadata should be empty`);
    }
    assert.equal(document.getProducer() || '', '', 'downloaded PDF producer metadata should be empty');
  });
});

test('BentoPDF Page Dimensions renders all unit choices and exports the selected values as CSV', { timeout }, async () => {
  const fixture = await createPdf({ markers: ['DIMENSION CHECK'], pageSizes: [[72, 144]] });
  await withPage('/pdf/page-dimensions', async (page) => {
    await upload(page, 'dimensions-fixture.pdf', fixture);
    await page.locator('#dimensions-results').waitFor({ state: 'visible', timeout: 20_000 });

    const expected = new Map([
      ['pt', '72.00 x 144.00 pt'],
      ['in', '1.00 x 2.00 in'],
      ['mm', '25.40 x 50.80 mm'],
      ['px', '96.00 x 192.00 px'],
    ]);
    for (const [unit, dimensions] of expected) {
      await page.locator('#units-select').selectOption(unit);
      const displayed = await page.locator('#dimensions-table-body tr:first-child td:nth-child(2)').innerText();
      assert.equal(displayed, dimensions, `page dimensions should be correct in ${unit}`);

      const csv = await clickAndReadDownload(page, '#export-csv-btn');
      const text = Buffer.from(csv).toString('utf8');
      assert.match(text, new RegExp(`Width \\(${unit}\\).*Height \\(${unit}\\)`, 'i'));
      assert.match(text, /\n1,/, 'downloaded CSV should contain the measured first page');
      if (unit === 'pt') assert.match(text, /\n1,72\.00,144\.00,/);
      if (unit === 'in') assert.match(text, /\n1,1\.00,2\.00,/);
      if (unit === 'mm') assert.match(text, /\n1,25\.40,50\.80,/);
      if (unit === 'px') assert.match(text, /\n1,96\.00,192\.00,/);
    }
  });
});

test('BentoPDF Add Blank Page inserts the requested number at the requested page position', { timeout }, async () => {
  const fixture = await createPdf();
  await withPage('/pdf/add-blank-page', async (page) => {
    await upload(page, 'blank-page-fixture.pdf', fixture);
    await page.locator('#page-position').waitFor({ state: 'visible', timeout: 20_000 });
    await page.locator('#page-position').fill('1');
    await page.locator('#page-count').fill('2');
    const output = await clickAndReadDownload(page);
    await assertPageMarkers(output, ['FIRST PAGE', null, null, 'SECOND PAGE', 'THIRD PAGE']);
  });
});

test('BentoPDF Delete Pages removes the page selected in the rendered thumbnail UI', { timeout }, async () => {
  const fixture = await createPdf();
  await withPage('/pdf/delete-pages', async (page) => {
    await upload(page, 'delete-pages-fixture.pdf', fixture);
    const pageTwo = page.locator('#delete-pages-preview [data-page="2"]');
    await pageTwo.waitFor({ state: 'visible', timeout: 30_000 });
    await pageTwo.click();
    assert.equal(await page.locator('#pages-to-delete').inputValue(), '2');
    const output = await clickAndReadDownload(page);
    await assertPageMarkers(output, ['FIRST PAGE', 'THIRD PAGE']);
  });
});

test('BentoPDF Remove Blank Pages detects and removes the blank page at the default sensitivity', { timeout: 300_000 }, async () => {
  const fixture = await createPdf({
    markers: ['FIRST PAGE', 'BLANK PAGE', 'THIRD PAGE'],
    blankPages: [1],
    nonBlankBorderPages: [0, 2],
  });
  await withPage('/pdf/remove-blank-pages', async (page) => {
    await upload(page, 'blank-page-detection-fixture.pdf', fixture);
    await page.locator('#sensitivity-slider').waitFor({ state: 'visible', timeout: 20_000 });
    assert.equal(await page.locator('#sensitivity-slider').inputValue(), '80', 'the fixture should run at the displayed default sensitivity');
    await page.locator('#detect-btn').click();
    const detectedBlank = page.locator('#blank-pages-preview [data-page-index="1"][data-selected="true"]');
    await detectedBlank.waitFor({ state: 'visible', timeout: 30_000 });
    assert.match(await page.locator('#preview-info').innerText(), /1/, 'the UI should report one detected blank page');
    const output = await clickAndReadDownload(page);
    await assertPageMarkers(output, ['FIRST PAGE', 'THIRD PAGE']);
  });
});

test('BentoPDF Rotate PDF exercises per-page and all-page left/right controls in the downloaded PDF', { timeout: 300_000 }, async () => {
  const fixture = await createPdf();
  const normalizedRotations = async (bytes) => {
    const document = await readPdf(bytes);
    return document.getPages().map((page) => ((page.getRotation().angle % 360) + 360) % 360);
  };

  await withPage('/pdf/rotate-pdf', async (page) => {
    await upload(page, 'rotate-fixture.pdf', fixture);
    const pageTwoButtons = page.locator('#page-thumbnails .page-thumbnail[data-page-index="1"] button');
    await pageTwoButtons.first().waitFor({ state: 'visible', timeout: 30_000 });
    await page.locator('#rotate-all-right').click();
    await pageTwoButtons.nth(0).click();
    const rightThenPageLeft = await clickAndReadDownload(page);
    assert.deepEqual(await normalizedRotations(rightThenPageLeft), [90, 0, 90]);
    await assertPageMarkers(rightThenPageLeft, ['FIRST PAGE', 'SECOND PAGE', 'THIRD PAGE']);

    await page.goto(`${baseUrl}/pdf/rotate-pdf`, { waitUntil: 'domcontentloaded', timeout });
    await upload(page, 'rotate-fixture.pdf', fixture);
    const secondPageControls = page.locator('#page-thumbnails .page-thumbnail[data-page-index="1"] button');
    await secondPageControls.nth(1).waitFor({ state: 'visible', timeout: 30_000 });
    await page.locator('#rotate-all-left').click();
    await secondPageControls.nth(1).click();
    const leftThenPageRight = await clickAndReadDownload(page);
    assert.deepEqual(await normalizedRotations(leftThenPageRight), [270, 0, 270]);
    await assertPageMarkers(leftThenPageRight, ['FIRST PAGE', 'SECOND PAGE', 'THIRD PAGE']);
  });
});

test('BentoPDF Split PDF covers range, parity, all-page, visual, N-page grouping, and PDF/ZIP outputs', { timeout: 1_200_000 }, async () => {
  const fixture = await createPdf({ markers: ['FIRST PAGE', 'SECOND PAGE', 'THIRD PAGE', 'FOURTH PAGE', 'FIFTH PAGE'] });
  const cases = [
    {
      name: 'range to one PDF',
      setup: async (page) => {
        await page.locator('#split-mode').selectOption('range');
        await page.locator('#page-range').fill('2,4-5');
      },
      verify: async (output) => assertPageMarkers(output, ['SECOND PAGE', 'FOURTH PAGE', 'FIFTH PAGE']),
    },
    {
      name: 'range to ZIP',
      setup: async (page) => {
        await page.locator('#split-mode').selectOption('range');
        await page.locator('#page-range').fill('1-2,4-5');
        await page.locator('#output-separate').check();
      },
      verify: async (output) => {
        const entries = zipPdfEntries(output);
        assert.equal(entries.length, 2, 'range-separated output should contain both selected page groups');
        await assertPageMarkers(entries[0][1], ['FIRST PAGE', 'SECOND PAGE']);
        await assertPageMarkers(entries[1][1], ['FOURTH PAGE', 'FIFTH PAGE']);
      },
    },
    {
      name: 'even pages to one PDF',
      setup: async (page) => {
        await page.locator('#split-mode').selectOption('even-odd');
        await page.locator('#split-even').check();
      },
      verify: async (output) => assertPageMarkers(output, ['SECOND PAGE', 'FOURTH PAGE']),
    },
    {
      name: 'odd pages to one PDF',
      setup: async (page) => {
        await page.locator('#split-mode').selectOption('even-odd');
        await page.locator('#split-odd').check();
      },
      verify: async (output) => assertPageMarkers(output, ['FIRST PAGE', 'THIRD PAGE', 'FIFTH PAGE']),
    },
    {
      name: 'all pages to ZIP',
      setup: async (page) => page.locator('#split-mode').selectOption('all'),
      verify: async (output) => {
        const entries = zipPdfEntries(output);
        assert.equal(entries.length, 5, 'all-pages output should have one PDF for each input page');
        for (let index = 0; index < entries.length; index += 1) {
          await assertPageMarkers(entries[index][1], [['FIRST PAGE', 'SECOND PAGE', 'THIRD PAGE', 'FOURTH PAGE', 'FIFTH PAGE'][index]]);
        }
      },
    },
    {
      name: 'visual selection to one PDF',
      setup: async (page) => {
        await page.locator('#split-mode').selectOption('visual');
        await page.locator('#page-selector-grid [data-page-index="0"]').waitFor({ state: 'visible', timeout: 30_000 });
        await page.locator('#page-selector-grid [data-page-index="0"]').click();
        await page.locator('#page-selector-grid [data-page-index="3"]').click();
      },
      verify: async (output) => assertPageMarkers(output, ['FIRST PAGE', 'FOURTH PAGE']),
    },
    {
      name: 'visual selection to ZIP',
      setup: async (page) => {
        await page.locator('#split-mode').selectOption('visual');
        await page.locator('#page-selector-grid [data-page-index="1"]').waitFor({ state: 'visible', timeout: 30_000 });
        await page.locator('#page-selector-grid [data-page-index="1"]').click();
        await page.locator('#page-selector-grid [data-page-index="4"]').click();
        await page.locator('#output-separate').check();
      },
      verify: async (output) => {
        const entries = zipPdfEntries(output);
        assert.equal(entries.length, 2, 'visual-separated output should contain one PDF per selected page');
        await assertPageMarkers(entries[0][1], ['SECOND PAGE']);
        await assertPageMarkers(entries[1][1], ['FIFTH PAGE']);
      },
    },
    {
      name: 'N pages per ZIP entry',
      setup: async (page) => {
        await page.locator('#split-mode').selectOption('n-times');
        await page.locator('#split-n-value').fill('2');
      },
      verify: async (output) => {
        const entries = zipPdfEntries(output);
        assert.equal(entries.length, 3, 'N=2 should create two-page, two-page, and one-page PDF groups');
        await assertPageMarkers(entries[0][1], ['FIRST PAGE', 'SECOND PAGE']);
        await assertPageMarkers(entries[1][1], ['THIRD PAGE', 'FOURTH PAGE']);
        await assertPageMarkers(entries[2][1], ['FIFTH PAGE']);
      },
    },
  ];

  for (const scenario of cases) {
    await withPage('/pdf/split-pdf', async (page) => {
      await upload(page, 'split-fixture.pdf', fixture);
      await page.locator('#split-mode').waitFor({ state: 'visible', timeout: 20_000 });
      await scenario.setup(page);
      const output = await clickAndReadDownload(page);
      await scenario.verify(output);
    });
  }
});

test('BentoPDF Reverse Pages reverses single-PDF downloads and every PDF inside multi-file ZIP output', { timeout: 300_000 }, async () => {
  const first = await createPdf({ markers: ['ALPHA FIRST', 'ALPHA SECOND', 'ALPHA THIRD'] });
  const second = await createPdf({ markers: ['BRAVO FIRST', 'BRAVO SECOND'] });
  await withPage('/pdf/reverse-pages', async (page) => {
    await upload(page, 'alpha.pdf', first);
    await waitForProcess(page);
    const single = await clickAndReadDownload(page);
    await assertPageMarkers(single, ['ALPHA THIRD', 'ALPHA SECOND', 'ALPHA FIRST']);

    await page.goto(`${baseUrl}/pdf/reverse-pages`, { waitUntil: 'domcontentloaded', timeout });
    await uploadMany(page, [
      { name: 'alpha.pdf', bytes: first },
      { name: 'bravo.pdf', bytes: second },
    ]);
    await waitForProcess(page);
    const multiple = await clickAndReadDownload(page);
    const entries = zipPdfEntries(multiple);
    assert.equal(entries.length, 2, 'multi-file reverse should download a ZIP with one PDF per input');
    const byName = new Map(entries.map(([name, bytes]) => [name, bytes]));
    await assertPageMarkers(byName.get('alpha.pdf'), ['ALPHA THIRD', 'ALPHA SECOND', 'ALPHA FIRST']);
    await assertPageMarkers(byName.get('bravo.pdf'), ['BRAVO SECOND', 'BRAVO FIRST']);
  });
});

test('BentoPDF Page Numbers exercises every position and both number formats in the downloaded PDF', { timeout: 900_000 }, async () => {
  const fixture = await createPdf();
  const positions = [
    'bottom-center',
    'bottom-left',
    'bottom-right',
    'top-center',
    'top-left',
    'top-right',
  ];

  for (const position of positions) {
    for (const format of ['page_only', 'page_x_of_y']) {
      await withPage('/pdf/page-numbers', async (page) => {
        await upload(page, 'page-numbers-fixture.pdf', fixture);
        await page.locator('#position').waitFor({ state: 'visible', timeout: 20_000 });
        await page.locator('#position').selectOption(position);
        await page.locator('#number-format').selectOption(format);
        await page.locator('#font-size').fill('16');
        await page.locator('#text-color').fill('#cc0000');
        const output = await clickAndReadDownload(page);
        const pages = await pdfTextItems(output);
        assert.equal(pages.length, 3, 'page-number output should retain the three fixture pages');
        for (let index = 0; index < pages.length; index += 1) {
          const numberText = format === 'page_only' ? String(index + 1) : `${index + 1} / 3`;
          const numberItem = pages[index].find((item) => item.text.replace(/\s+/g, ' ').trim() === numberText);
          assertPosition(numberItem, position);
          assert.ok(numberItem.scale >= 15, 'page number should use the requested 16-point text size');
        }
        await assertPageFillColor(output, [0.8, 0, 0]);
      });
    }
  }
});

test('BentoPDF Header & Footer writes all six positions only to the requested page range', { timeout }, async () => {
  const fixture = await createPdf();
  const fields = [
    ['header-left', 'HEADER LEFT TOKEN', 'top-left'],
    ['header-center', 'HEADER CENTER TOKEN', 'top-center'],
    ['header-right', 'HEADER RIGHT TOKEN', 'top-right'],
    ['footer-left', 'FOOTER LEFT TOKEN', 'bottom-left'],
    ['footer-center', 'FOOTER CENTER TOKEN', 'bottom-center'],
    ['footer-right', 'FOOTER RIGHT TOKEN', 'bottom-right'],
  ];

  await withPage('/pdf/header-footer', async (page) => {
    await upload(page, 'header-footer-fixture.pdf', fixture);
    await page.locator('#header-left').waitFor({ state: 'visible', timeout: 20_000 });
    await page.locator('#page-range').fill('1');
    await page.locator('#font-size').fill('14');
    await page.locator('#font-color').fill('#0066cc');
    for (const [field, value] of fields) await page.locator(`#${field}`).fill(value);

    const output = await clickAndReadDownload(page);
    const pages = await pdfTextItems(output);
    assert.equal(pages.length, 3);
    for (const [, value, position] of fields) {
      const item = pages[0].find((candidate) => candidate.text.includes(value));
      assertPosition(item, position);
    }
    await assertPageFillColor(output, [0, 0.4, 0.8]);
    assert.ok(!pages.slice(1).flat().some((item) => fields.some(([, value]) => item.text.includes(value))), 'header and footer text should not leak outside page range 1');
  });
});

test('BentoPDF Add Attachments embeds document-level and page-level files in the downloaded PDF', { timeout: 600_000 }, async () => {
  const fixture = await createPdf();
  const documentBytes = Buffer.from('document-level attachment: alpha\n');
  const secondDocumentBytes = Buffer.from('document-level attachment: bravo\n');
  const pageBytes = Buffer.from('page-level attachment: bravo\n');

  await withPage('/pdf/add-attachments', async (page) => {
    await upload(page, 'add-attachment-fixture.pdf', fixture);
    await page.locator('#attachment-files-input').waitFor({ state: 'visible', timeout: 20_000 });
    await uploadMany(page, [
      { name: 'document-note.txt', bytes: documentBytes },
      { name: 'second-document-note.txt', bytes: secondDocumentBytes },
    ], 'attachment-files-input');
    await waitForProcess(page);
    await page.locator('input[name="attachment-level"][value="document"]').check();
    const output = await clickAndReadDownload(page);
    const attachments = Object.values(await pdfAttachments(output));
    const embedded = attachments.find((attachment) => attachment.filename === 'document-note.txt');
    const secondEmbedded = attachments.find((attachment) => attachment.filename === 'second-document-note.txt');
    assert.ok(embedded, 'downloaded PDF should contain the document-level attachment');
    assert.ok(secondEmbedded, 'downloaded PDF should contain every selected document-level attachment');
    assert.deepEqual(Buffer.from(embedded.content), documentBytes, 'document attachment bytes should be preserved');
    assert.deepEqual(Buffer.from(secondEmbedded.content), secondDocumentBytes, 'second document attachment bytes should be preserved');
  });

  await withPage('/pdf/add-attachments', async (page) => {
    await upload(page, 'add-page-attachment-fixture.pdf', fixture);
    await page.locator('#attachment-files-input').waitFor({ state: 'visible', timeout: 20_000 });
    await upload(page, 'page-note.txt', pageBytes, 'attachment-files-input');
    await page.locator('input[name="attachment-level"][value="page"]').check();
    await page.locator('#attachment-page-range').fill('2');
    await waitForProcess(page);
    const output = await clickAndReadDownload(page);
    const document = await readPdfJs(output);
    try {
      const pageOne = await document.getPage(1);
      const pageTwo = await document.getPage(2);
      const firstAnnotations = await pageOne.getAnnotations({ intent: 'display' });
      const secondAnnotations = await pageTwo.getAnnotations({ intent: 'display' });
      assert.ok(!firstAnnotations.some((annotation) => annotation.subtype === 'FileAttachment'), 'page 1 should not receive the page-level attachment');
      const fileAnnotation = secondAnnotations.find((annotation) => annotation.subtype === 'FileAttachment');
      assert.equal(fileAnnotation?.file?.filename, 'page-note.txt');
      assert.deepEqual(Buffer.from(fileAnnotation.file.content), pageBytes, 'page-level attachment bytes should be preserved');
    } finally {
      await document.destroy();
    }
  });
});

test('BentoPDF Extract Attachments downloads a ZIP containing every embedded file with exact bytes', { timeout }, async () => {
  const firstBytes = Buffer.from('first embedded synthetic file\n');
  const secondBytes = Buffer.from('second embedded synthetic file\n');
  const fixture = await createPdf({
    attachments: [
      { name: 'first-note.txt', bytes: firstBytes },
      { name: 'second-note.txt', bytes: secondBytes },
    ],
  });

  await withPage('/pdf/extract-attachments', async (page) => {
    await upload(page, 'extract-attachments-fixture.pdf', fixture);
    await waitForProcess(page);
    const output = await clickAndReadDownload(page);
    const entries = zipEntries(output);
    const firstName = 'extract-attachments-fixture_first-note.txt';
    const secondName = 'extract-attachments-fixture_second-note.txt';
    assert.deepEqual([...Object.keys(entries)].sort(), [firstName, secondName]);
    assert.deepEqual(Buffer.from(entries[firstName]), firstBytes);
    assert.deepEqual(Buffer.from(entries[secondName]), secondBytes);
  });
});

test('BentoPDF Edit Attachments removes a selected file and supports removing all files', { timeout: 600_000 }, async () => {
  const firstBytes = Buffer.from('remove selected attachment\n');
  const secondBytes = Buffer.from('keep selected attachment\n');
  const fixture = await createPdf({
    attachments: [
      { name: 'remove-me.txt', bytes: firstBytes },
      { name: 'keep-me.txt', bytes: secondBytes },
    ],
  });

  await withPage('/pdf/edit-attachments', async (page) => {
    await upload(page, 'edit-attachments-fixture.pdf', fixture);
    await page.locator('#attachments-list [data-attachment-index="0"] button').waitFor({ state: 'visible', timeout: 30_000 });
    await page.locator('#attachments-list [data-attachment-index="0"] button').click();
    const selectedOutput = await clickAndReadDownload(page);
    const selectedAttachments = Object.values(await pdfAttachments(selectedOutput));
    assert.deepEqual(selectedAttachments.map((attachment) => attachment.filename), ['keep-me.txt']);
    assert.deepEqual(Buffer.from(selectedAttachments[0].content), secondBytes);

    await page.goto(`${baseUrl}/pdf/edit-attachments`, { waitUntil: 'domcontentloaded', timeout });
    await upload(page, 'edit-all-attachments-fixture.pdf', fixture);
    const removeAll = page.getByRole('button', { name: 'Remove All Attachments', exact: true });
    await removeAll.waitFor({ state: 'visible', timeout: 30_000 });
    await removeAll.click();
    const allOutput = await clickAndReadDownload(page);
    assert.deepEqual(Object.values(await pdfAttachments(allOutput)), [], 'Remove All should clear all attachments from the downloaded PDF');
  });
});

test('BentoPDF Flatten PDF flattens form fields for single PDF and multi-PDF ZIP output', { timeout: 300_000 }, async () => {
  const fixture = await createPdf({ form: true });
  await withPage('/pdf/flatten-pdf', async (page) => {
    await upload(page, 'flatten-one.pdf', fixture);
    await waitForProcess(page);
    const single = await clickAndReadDownload(page);
    const document = await readPdf(single);
    assert.equal(document.getForm().getFields().length, 0, 'flattened single PDF should no longer contain interactive form fields');
    assert.match((await pdfPageTexts(single))[0], /VISIBLE FORM VALUE/, 'flattened single PDF should retain the visible form value');

    await page.goto(`${baseUrl}/pdf/flatten-pdf`, { waitUntil: 'domcontentloaded', timeout });
    await uploadMany(page, [
      { name: 'flatten-one.pdf', bytes: fixture },
      { name: 'flatten-two.pdf', bytes: fixture },
    ]);
    await waitForProcess(page);
    const multiple = await clickAndReadDownload(page);
    const entries = zipPdfEntries(multiple);
    assert.equal(entries.length, 2, 'multi-PDF flatten output should be a ZIP containing both processed PDFs');
    for (const [, bytes] of entries) {
      const flattened = await readPdf(bytes);
      assert.equal(flattened.getForm().getFields().length, 0);
      assert.match((await pdfPageTexts(bytes))[0], /VISIBLE FORM VALUE/);
    }
  });
});

test('BentoPDF Change Permissions preserves all seven checkbox choices and both output passwords', { timeout }, async () => {
  const fixture = await createPdf();
  const userPassword = 'virki-user-test-42';
  const ownerPassword = 'virki-owner-test-42';
  const permissionIds = [
    'allow-printing',
    'allow-copying',
    'allow-modifying',
    'allow-annotating',
    'allow-filling-forms',
    'allow-document-assembly',
    'allow-page-extraction',
  ];
  const flags = new Map([
    ['allow-printing', 4],
    ['allow-modifying', 8],
    ['allow-copying', 16],
    ['allow-annotating', 32],
    ['allow-filling-forms', 256],
    ['allow-document-assembly', 1024],
    ['allow-page-extraction', 16],
  ]);
  const cases = [
    { name: 'all permissions enabled', changes: {} },
    ...permissionIds.map((id) => ({ name: `${id} disabled`, changes: { [id]: false } })),
  ];

  await withPage('/pdf/change-permissions', async (page) => {
    for (let index = 0; index < cases.length; index += 1) {
      if (index > 0) {
        const response = await page.goto(`${baseUrl}/pdf/change-permissions`, { waitUntil: 'domcontentloaded', timeout });
        assert.equal(response?.status(), 200, 'Change Permissions should remain available for every option case');
      }
      const scenario = cases[index];
      await upload(page, 'permissions-fixture.pdf', fixture);
      await page.locator('#new-user-password').waitFor({ state: 'visible', timeout: 20_000 });
      await page.locator('#new-user-password').fill(userPassword);
      await page.locator('#new-owner-password').fill(ownerPassword);
      for (const id of permissionIds) {
        const value = scenario.changes[id] ?? true;
        if (value) await page.locator(`#${id}`).check();
        else await page.locator(`#${id}`).uncheck();
      }

      const output = await clickAndReadDownload(page);
      const document = await readPdfJs(output, { password: userPassword });
      try {
        assert.equal(document.numPages, 3, `${scenario.name}: encrypted output should preserve the input pages`);
        const permissions = await document.getPermissions();
        assert.ok(permissions, `${scenario.name}: encrypted output should expose a PDF permissions array`);
        for (const id of permissionIds) {
          const expected = scenario.changes[id] ?? true;
          const shouldAllowExtraction = (scenario.changes['allow-copying'] ?? true) && (scenario.changes['allow-page-extraction'] ?? true);
          const flagExpected = id === 'allow-copying' || id === 'allow-page-extraction'
            ? shouldAllowExtraction
            : expected;
          assert.equal(permissions.includes(flags.get(id)), flagExpected, `${scenario.name}: ${id} should match its checkbox`);
        }
        const ownerOpened = await readPdfJs(output, { password: ownerPassword });
        try {
          assert.equal(ownerOpened.numPages, 3, `${scenario.name}: owner password should open the downloaded PDF`);
        } finally {
          await ownerOpened.destroy();
        }
      } finally {
        await document.destroy();
      }
    }
  });
});

test('BentoPDF Remove Restrictions decrypts a restricted file created through the permissions UI', { timeout: 300_000 }, async () => {
  const fixture = await createPdf();
  const ownerPassword = 'virki-owner-test-42';
  await withPage('/pdf/change-permissions', async (page) => {
    await upload(page, 'restricted-source.pdf', fixture);
    await page.locator('#new-owner-password').waitFor({ state: 'visible', timeout: 20_000 });
    await page.locator('#new-owner-password').fill(ownerPassword);
    await page.locator('#allow-copying').uncheck();
    const restricted = await clickAndReadDownload(page);

    const response = await page.goto(`${baseUrl}/pdf/remove-restrictions`, { waitUntil: 'domcontentloaded', timeout });
    assert.equal(response?.status(), 200, 'Remove Restrictions should load successfully');
    await upload(page, 'restricted-output.pdf', Buffer.from(restricted));
    await page.locator('#owner-password-remove').waitFor({ state: 'visible', timeout: 20_000 });
    await page.locator('#owner-password-remove').fill(ownerPassword);
    const unlocked = await clickAndReadDownload(page);
    const document = await readPdf(unlocked);
    assert.equal(document.getPageCount(), 3, 'unlocked PDF should preserve all pages');
    await assertPageMarkers(unlocked, ['FIRST PAGE', 'SECOND PAGE', 'THIRD PAGE']);
  });
});

test('BentoPDF Add Watermark applies every text-position preset to a known PDF page', { timeout: 600_000 }, async () => {
  const positions = [
    ['Top Left', 'top left'],
    ['Top', 'top'],
    ['Top Right', 'top right'],
    ['Left', 'left'],
    ['Center', 'center'],
    ['Right', 'right'],
    ['Bottom Left', 'bottom left'],
    ['Bottom', 'bottom'],
    ['Bottom Right', 'bottom right'],
  ];
  const fixture = await createPdf({ markers: ['WATERMARK SOURCE PAGE'] });

  for (const [index, [label, position]] of positions.entries()) {
    await withPage('/pdf/add-watermark', async (page) => {
      await upload(page, 'watermark-position.pdf', fixture);
      await waitForProcess(page);
      const watermark = 'LANE B WATERMARK ' + label.toUpperCase().replaceAll(' ', '_');
      await page.locator('#watermark-text').fill(watermark);
      await page.locator('#font-size').fill('24');
      await page.locator('#text-color').evaluate((input) => {
        input.value = '#e42615';
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.dispatchEvent(new Event('change', { bubbles: true }));
      });
      for (const [selector, value] of [['#opacity-text', '0.75'], ['#angle-text', '0']]) {
        await page.locator(selector).evaluate((input, nextValue) => {
          const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
          setter?.call(input, nextValue);
          input.dispatchEvent(new Event('input', { bubbles: true }));
          input.dispatchEvent(new Event('change', { bubbles: true }));
        }, value);
      }
      await page.locator('.pos-preset-btn').nth(index).click();
      const preset = await page.locator('.pos-preset-btn').nth(index).getAttribute('data-pos');
      assert.ok(preset, `${label} position preset should expose its selected coordinates`);
      const [xRatio, yRatio] = preset.split(',').map(Number);

      const output = await clickAndReadDownload(page);
      const pages = await pdfTextItems(output);
      assert.equal(pages.length, 1, 'watermark output should preserve the source page count');
      assert.ok(pages[0].some((item) => item.text === 'WATERMARK SOURCE PAGE'));
      const draws = await pdfImageDraws(output);
      assert.equal(draws.length, 1, `${label} text should produce one visible watermark image`);
      assert.ok(draws[0].width > 0 && draws[0].height > 0, `${label} watermark image should have visible dimensions`);
      assert.ok(Math.abs(draws[0].centerX - xRatio * 300) < 2, `${position} watermark should use the selected horizontal position`);
      assert.ok(Math.abs(draws[0].centerY - (1 - yRatio) * 400) < 2, `${position} watermark should use the selected vertical position`);
      assert.ok(Math.abs(draws[0].angle) < 0.5, `${label} watermark with a zero angle should stay upright`);
    });
  }
});

test('BentoPDF Add Watermark tiles exact text on only the selected page', { timeout: 300_000 }, async () => {
  const fixture = await createPdf({ markers: ['WATERMARK RANGE PAGE ONE', 'WATERMARK RANGE PAGE TWO'] });

  await withPage('/pdf/add-watermark', async (page) => {
    await upload(page, 'watermark-range.pdf', fixture);
    await waitForProcess(page);
    assert.equal(await page.locator('#apply-all-pages').isChecked(), true, 'apply-to-all should start enabled');
    await page.locator('#watermark-text').fill('LANE B TILED WATERMARK');
    await page.locator('#layout-tile-btn').click();
    for (const [selector, value] of [
      ['#tile-gap-x', '100'],
      ['#tile-gap-y', '50'],
      ['#opacity-text', '0.6'],
      ['#angle-text', '15'],
    ]) {
      await page.locator(selector).evaluate((input, nextValue) => {
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
        setter?.call(input, nextValue);
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.dispatchEvent(new Event('change', { bubbles: true }));
      }, value);
    }
    await page.locator('#page-range-input').fill('2');

    const output = await clickAndReadDownload(page);
    const pages = await pdfTextItems(output);
    assert.equal(pages.length, 2, 'page-range watermark output should preserve both source pages');
    assert.ok(pages[0].some((item) => item.text === 'WATERMARK RANGE PAGE ONE'));
    assert.ok(pages[1].some((item) => item.text === 'WATERMARK RANGE PAGE TWO'));
    assert.equal((await pdfImageDraws(output, 1)).length, 0, 'page one is outside the selected range');
    assert.ok((await pdfImageDraws(output, 2)).length > 1, 'the selected page should contain repeated visible watermark images');
  });
});

test('BentoPDF Add Watermark explains empty text input before downloading', { timeout: 120_000 }, async () => {
  const fixture = await createPdf({ markers: ['WATERMARK EMPTY INPUT SOURCE'] });

  await withPage('/pdf/add-watermark', async (page) => {
    await upload(page, 'watermark-empty-text.pdf', fixture);
    await waitForProcess(page);
    await page.locator('#watermark-text').fill('   ');
    await page.locator('#process-btn').click();
    await page.locator('#alert-modal:not(.hidden)').waitFor({ state: 'visible', timeout: 20_000 });
    assert.equal(await page.locator('#alert-title').innerText(), 'Error');
    assert.match(await page.locator('#alert-message').innerText(), /Please enter text for the watermark/i);
  });
});

test('BentoPDF Add Watermark applies per-page settings only to pages with watermark content', { timeout: 300_000 }, async () => {
  const fixture = await createPdf({ markers: ['PER PAGE SOURCE ONE', 'PER PAGE SOURCE TWO'] });
  const initialWatermark = 'LANE B WATERMARK BASE';

  await withPage('/pdf/add-watermark', async (page) => {
    await upload(page, 'watermark-per-page.pdf', fixture);
    await waitForProcess(page);
    await page.locator('#watermark-text').fill(initialWatermark);
    await page.locator('#apply-all-pages').uncheck();
    await page.locator('#watermark-text').fill('LANE B PAGE ONE WATERMARK');

    await page.locator('#next-page-btn').click();
    await page.waitForFunction((value) => {
      return document.querySelector('#watermark-text')?.value === value;
    }, initialWatermark);
    await page.locator('#watermark-text').fill('');

    const output = await clickAndReadDownload(page);
    const pages = await pdfTextItems(output);
    assert.equal(pages.length, 2, 'per-page watermark output should preserve both source pages');
    assert.ok(pages[0].some((item) => item.text === 'PER PAGE SOURCE ONE'));
    assert.ok(pages[1].some((item) => item.text === 'PER PAGE SOURCE TWO'));
    assert.equal((await pdfImageDraws(output, 1)).length, 1, 'page one should contain its specific watermark image');
    assert.equal((await pdfImageDraws(output, 2)).length, 0, 'page two should not inherit page one edits');
  });
});

test('BentoPDF Add Watermark explains a missing image watermark file', { timeout: 120_000 }, async () => {
  const fixture = await createPdf({ markers: ['WATERMARK IMAGE ERROR SOURCE'] });

  await withPage('/pdf/add-watermark', async (page) => {
    await upload(page, 'watermark-image-error.pdf', fixture);
    await waitForProcess(page);
    await page.locator('#type-image-btn').click();
    await page.locator('#process-btn').click();
    await page.locator('#alert-modal:not(.hidden)').waitFor({ state: 'visible', timeout: 20_000 });
    assert.equal(await page.locator('#alert-title').innerText(), 'Error');
    assert.match(await page.locator('#alert-message').innerText(), /Please select an image file for the watermark/i);
  });
});

test('BentoPDF Add Watermark embeds PNG watermarks in single, tiled, and flattened output', { timeout: 300_000 }, async () => {
  const fixture = await createPdf({ markers: ['WATERMARK IMAGE SOURCE'] });

  await withPage('/pdf/add-watermark', async (page) => {
    await upload(page, 'watermark-image.pdf', fixture);
    await waitForProcess(page);
    await page.locator('#type-image-btn').click();

    const imageBase64 = await page.evaluate(() => {
      const canvas = document.createElement('canvas');
      canvas.width = 8;
      canvas.height = 8;
      const drawing = canvas.getContext('2d');
      if (!drawing) throw new Error('Canvas 2D is unavailable');
      drawing.fillStyle = '#e42615';
      drawing.fillRect(0, 0, 4, 4);
      drawing.fillStyle = '#1584e4';
      drawing.fillRect(4, 0, 4, 4);
      drawing.fillStyle = '#2ba04a';
      drawing.fillRect(0, 4, 4, 4);
      drawing.fillStyle = '#f0c820';
      drawing.fillRect(4, 4, 4, 4);
      return canvas.toDataURL('image/png').split(',')[1];
    });
    await page.locator('#image-watermark-input').setInputFiles({
      name: 'lane-b-watermark.png',
      mimeType: 'image/png',
      buffer: Buffer.from(imageBase64, 'base64'),
    });
    for (const [selector, value] of [
      ['#image-scale', '125'],
      ['#opacity-image', '0.65'],
      ['#angle-image', '30'],
    ]) {
      await page.locator(selector).evaluate((input, nextValue) => {
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
        setter?.call(input, nextValue);
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.dispatchEvent(new Event('change', { bubbles: true }));
      }, value);
    }

    const hasImage = async (bytes, expectedCount) => {
      const document = await readPdfJs(bytes);
      try {
        const page = await document.getPage(1);
        const operators = await page.getOperatorList();
        const count = operators.fnArray.filter((operator) => (
          operator === pdfjs.OPS.paintImageXObject ||
          operator === pdfjs.OPS.paintInlineImageXObject
        )).length;
        assert.ok(count >= expectedCount, 'downloaded PDF should contain the expected number of parsed image draws');
      } finally {
        await document.destroy();
      }
    };

    const single = await clickAndReadDownload(page);
    assert.match((await pdfPageTexts(single)).join(' '), /WATERMARK IMAGE SOURCE/);
    await hasImage(single, 1);
    const singleDraws = await pdfImageDraws(single);
    assert.equal(singleDraws.length, 1, 'the single PNG watermark should produce one image draw');
    assert.ok(Math.abs(singleDraws[0].width - 10) < 1, '125 percent of an 8x8 PNG should draw a 10 point wide watermark');
    assert.ok(Math.abs(Math.abs(singleDraws[0].angle) - 30) < 1, 'the selected 30 degree angle should rotate the PNG watermark');
    await page.locator('#alert-modal:not(.hidden)').waitFor({ state: 'visible', timeout: 20_000 });
    await page.locator('#alert-ok').click();

    await page.locator('#layout-tile-btn').click();
    for (const [selector, value] of [['#tile-gap-x', '100'], ['#tile-gap-y', '50']]) {
      await page.locator(selector).evaluate((input, nextValue) => {
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
        setter?.call(input, nextValue);
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.dispatchEvent(new Event('change', { bubbles: true }));
      }, value);
    }
    const tiled = await clickAndReadDownload(page);
    assert.match((await pdfPageTexts(tiled)).join(' '), /WATERMARK IMAGE SOURCE/);
    await hasImage(tiled, 2);
    const tiledDraws = await pdfImageDraws(tiled);
    assert.ok(tiledDraws.length > 1, 'the tiled PNG watermark should produce repeated image draws');
    assert.ok(tiledDraws.every((draw) => Math.abs(draw.width - 10) < 1 && Math.abs(Math.abs(draw.angle) - 30) < 1), 'every tiled PNG watermark should keep its selected scale and angle');
    await page.locator('#alert-modal:not(.hidden)').waitFor({ state: 'visible', timeout: 20_000 });
    await page.locator('#alert-ok').click();

    await page.locator('#flatten-watermark').check();
    const flattened = await clickAndReadDownload(page);
    assert.doesNotMatch((await pdfPageTexts(flattened)).join(' '), /WATERMARK IMAGE SOURCE/);
    await hasImage(flattened, 1);
  });
});

test('BentoPDF Add Watermark renders the exact configured text on both catalog fixture pages', { timeout: 600_000 }, async () => {
  const fixture = await createCatalogFixture();
  const source = await readPdf(fixture);
  assert.equal(source.getPageCount(), 2, 'the catalog fixture should have two pages');
  assert.equal(source.getTitle(), 'LANE B FIXTURE');
  const sourceDraws = [await pdfImageDraws(fixture, 1), await pdfImageDraws(fixture, 2)];
  const sourceRasters = [await rasterizePdfPage(fixture, 1), await rasterizePdfPage(fixture, 2)];

  await withPage('/pdf/add-watermark', async (page) => {
    await upload(page, 'lane-b-watermark-catalog.pdf', fixture);
    await waitForProcess(page);
    await page.locator('#watermark-text').fill('Add Watermark');
    await page.locator('#font-size').fill('24');
    await page.locator('#text-color').evaluate((input) => {
      input.value = '#e42615';
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
    });
    for (const [selector, value] of [['#opacity-text', '0.75'], ['#angle-text', '0']]) {
      await page.locator(selector).evaluate((input, nextValue) => {
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
        setter?.call(input, nextValue);
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.dispatchEvent(new Event('change', { bubbles: true }));
      }, value);
    }
    await page.locator('.pos-preset-btn').nth(4).click();
    assert.equal(await page.locator('.pos-preset-btn').nth(4).getAttribute('data-pos'), '0.5,0.5');

    const output = await clickAndReadDownload(page);
    const saved = await readPdf(output);
    assert.equal(saved.getPageCount(), 2, 'watermark output should preserve both catalog fixture pages');
    assert.equal(saved.getTitle(), 'LANE B FIXTURE', 'watermark output should preserve the fixture title');
    const pages = await pdfPageTexts(output);
    assert.match(pages[0], /LANE B PAGE ONE/, 'page one should keep its marker');
    assert.match(pages[0], /alpha\s+1/, 'page one should keep the first table row');
    assert.match(pages[0], /beta\s+2/, 'page one should keep the second table row');
    assert.match(pages[1], /LANE B PAGE TWO/, 'page two should keep its marker');

    for (let pageNumber = 1; pageNumber <= 2; pageNumber += 1) {
      const draws = await pdfImageDraws(output, pageNumber);
      assert.equal(
        draws.length,
        sourceDraws[pageNumber - 1].length + 1,
        `page ${pageNumber} should add one watermark image without dropping the embedded source PNG`,
      );
      const watermark = draws[draws.length - 1];
      assert.ok(watermark.width > 60 && watermark.height > 15, `page ${pageNumber} watermark should span the configured text`);
      assert.ok(Math.abs(watermark.centerX - 150) < 2, `page ${pageNumber} watermark should be centered horizontally`);
      assert.ok(Math.abs(watermark.centerY - 200) < 2, `page ${pageNumber} watermark should be centered vertically`);
      assert.ok(Math.abs(watermark.angle) < 0.5, `page ${pageNumber} watermark should stay upright at zero angle`);
      const raster = await rasterizePdfPage(output, pageNumber);
      const changed = countChangedPixels(sourceRasters[pageNumber - 1], raster, 16);
      assert.ok(changed > 100, `page ${pageNumber} should visibly render the watermark over the source page`);
      assertRegionPixel(
        raster,
        { xStart: 50, xEnd: 250, yStart: 160, yEnd: 240 },
        [235, 92, 80],
        35,
        `page ${pageNumber} red watermark at 0.75 opacity`,
        100,
      );
    }
  });
});

test('BentoPDF Add Watermark explains invalid files, unreadable PDFs, and unsupported image types', { timeout: 300_000 }, async () => {
  const fixture = await createPdf({ markers: ['WATERMARK INPUT ERROR SOURCE'] });

  await withPage('/pdf/add-watermark', async (page) => {
    await page.locator('#file-input').setInputFiles({
      name: 'lane-b-watermark-input.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from('not a PDF'),
    });
    await page.locator('#alert-modal:not(.hidden)').waitFor({ state: 'visible', timeout: 20_000 });
    assert.equal(await page.locator('#alert-title').innerText(), 'Invalid File');
    assert.equal(await page.locator('#alert-message').innerText(), 'Please upload a valid PDF file.');
    assert.equal(await page.locator('#editor-panel').isVisible(), false, 'invalid input should not open the watermark editor');
  });

  await withPage('/pdf/add-watermark', async (page) => {
    await upload(page, 'lane-b-watermark-corrupt.pdf', corruptPdf);
    await page.locator('#alert-modal:not(.hidden)').waitFor({ state: 'visible', timeout: 60_000 });
    assert.equal(await page.locator('#alert-title').innerText(), 'Error');
    assert.equal(await page.locator('#alert-message').innerText(), 'Failed to load PDF file.');
    assert.equal(await page.locator('#editor-panel').isVisible(), false, 'an unreadable PDF should not open the watermark editor');
  });

  await withPage('/pdf/add-watermark', async (page) => {
    let downloaded = false;
    page.on('download', () => { downloaded = true; });
    await upload(page, 'lane-b-watermark-image-type.pdf', fixture);
    await waitForProcess(page);
    await page.locator('#type-image-btn').click();
    await page.locator('#image-watermark-input').setInputFiles({
      name: 'lane-b-watermark.gif',
      mimeType: 'image/gif',
      buffer: Buffer.from('GIF89a\x01\x00\x01\x00\x80\x00\x00\x00\x00\x00\xff\xff\xff\x2c\x00\x00\x00\x00\x01\x00\x01\x00\x00\x02\x02\x44\x01\x00\x3b', 'binary'),
    });
    await page.locator('#process-btn').click();
    await page.locator('#alert-modal:not(.hidden)').waitFor({ state: 'visible', timeout: 20_000 });
    assert.equal(await page.locator('#alert-title').innerText(), 'Error');
    assert.match(await page.locator('#alert-message').innerText(), /Unsupported Image/);
    await page.waitForTimeout(500);
    assert.equal(downloaded, false, 'an unsupported image watermark should not download a PDF');
  });
});

test('BentoPDF Add Watermark embeds JPEG image watermarks with the selected size, opacity, and position', { timeout: 300_000 }, async () => {
  const fixture = await createPdf({ markers: ['WATERMARK JPEG SOURCE'] });

  await withPage('/pdf/add-watermark', async (page) => {
    await upload(page, 'lane-b-watermark-jpeg.pdf', fixture);
    await waitForProcess(page);
    await page.locator('#type-image-btn').click();
    const jpegBase64 = await page.evaluate(() => {
      const canvas = document.createElement('canvas');
      canvas.width = 64;
      canvas.height = 64;
      const drawing = canvas.getContext('2d');
      if (!drawing) throw new Error('Canvas 2D is unavailable');
      drawing.fillStyle = '#e42615';
      drawing.fillRect(0, 0, 32, 32);
      drawing.fillStyle = '#1584e4';
      drawing.fillRect(32, 0, 32, 32);
      drawing.fillStyle = '#2ba04a';
      drawing.fillRect(0, 32, 32, 32);
      drawing.fillStyle = '#f0c820';
      drawing.fillRect(32, 32, 32, 32);
      return canvas.toDataURL('image/jpeg', 0.95).split(',')[1];
    });
    await page.locator('#image-watermark-input').setInputFiles({
      name: 'lane-b-watermark.jpg',
      mimeType: 'image/jpeg',
      buffer: Buffer.from(jpegBase64, 'base64'),
    });
    for (const [selector, value] of [
      ['#image-scale', '125'],
      ['#opacity-image', '0.5'],
      ['#angle-image', '0'],
    ]) {
      await page.locator(selector).evaluate((input, nextValue) => {
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
        setter?.call(input, nextValue);
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.dispatchEvent(new Event('change', { bubbles: true }));
      }, value);
    }

    const output = await clickAndReadDownload(page);
    assert.match((await pdfPageTexts(output)).join(' '), /WATERMARK JPEG SOURCE/);
    const draws = await pdfImageDraws(output);
    assert.equal(draws.length, 1, 'the JPEG watermark should produce one image draw');
    assert.ok(Math.abs(draws[0].width - 80) < 2, '125 percent of a 64x64 JPEG should draw an 80 point wide watermark');
    assert.ok(Math.abs(draws[0].height - 80) < 2, '125 percent of a 64x64 JPEG should draw an 80 point tall watermark');
    assert.ok(Math.abs(draws[0].centerX - 150) < 2, 'the JPEG watermark should use the selected horizontal position');
    assert.ok(Math.abs(draws[0].centerY - 200) < 2, 'the JPEG watermark should use the selected vertical position');
    assert.ok(Math.abs(draws[0].angle) < 0.5, 'a zero angle should keep the JPEG watermark upright');
    const raster = await rasterizePdfPage(output);
    assertRegionPixel(
      raster,
      { xStart: 115, xEnd: 145, yStart: 160, yEnd: 195 },
      [242, 146, 138],
      35,
      'the top-left red JPEG quadrant at 0.5 opacity',
      100,
    );
    assertRegionPixel(
      raster,
      { xStart: 155, xEnd: 185, yStart: 160, yEnd: 195 },
      [135, 194, 242],
      35,
      'the top-right blue JPEG quadrant at 0.5 opacity',
      100,
    );
  });
});

test('BentoPDF PDFs to ZIP preserves every uploaded PDF byte for byte and rejects unsupported input', { timeout: 300_000 }, async () => {
  const first = await createPdf({ markers: ['ZIP FIRST PDF'] });
  const second = await createPdf({ markers: ['ZIP SECOND PDF'] });

  await withPage('/pdf/pdf-to-zip', async (page) => {
    await uploadMany(page, [
      { name: 'lane-b-first.pdf', bytes: first },
      { name: 'lane-b-second.pdf', bytes: second },
    ]);
    await waitForProcess(page);
    const archive = await clickAndReadDownload(page);
    const entries = zipEntries(archive);
    assert.deepEqual(Object.keys(entries).sort(), ['lane-b-first.pdf', 'lane-b-second.pdf']);
    assert.equal(Buffer.compare(Buffer.from(entries['lane-b-first.pdf']), first), 0);
    assert.equal(Buffer.compare(Buffer.from(entries['lane-b-second.pdf']), second), 0);
  });

  await withPage('/pdf/pdf-to-zip', async (page) => {
    await page.locator('#file-input').setInputFiles({
      name: 'lane-b-invalid.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from('This is not a PDF.'),
    });
    await page.locator('#alert-modal:not(.hidden)').waitFor({ state: 'visible', timeout: 20_000 });
    assert.equal(await page.locator('#alert-title').innerText(), 'Invalid Files');
    assert.equal(await page.locator('#alert-message').innerText(), 'Only PDF files can be added to the ZIP archive.');
  });
});

test('BentoPDF Alternate Merge interleaves known pages and preserves labels only when selected', { timeout: 600_000 }, async () => {
  const first = await createPageLabeledPdf(['ALPHA PAGE ONE', 'ALPHA PAGE TWO'], 'Alpha-');
  const second = await createPageLabeledPdf(['BRAVO PAGE ONE', 'BRAVO PAGE TWO'], 'Bravo-');
  assert.deepEqual(await pdfPageLabels(first), ['Alpha-1', 'Alpha-2']);
  assert.deepEqual(await pdfPageLabels(second), ['Bravo-1', 'Bravo-2']);

  await withPage('/pdf/alternate-merge', async (page) => {
    const files = [
      { name: 'lane-b-alpha.pdf', bytes: first },
      { name: 'lane-b-bravo.pdf', bytes: second },
    ];
    await uploadMany(page, files);
    await waitForProcess(page);
    const naturalLabels = await clickAndReadDownload(page);
    await assertPageMarkers(naturalLabels, ['ALPHA PAGE ONE', 'BRAVO PAGE ONE', 'ALPHA PAGE TWO', 'BRAVO PAGE TWO']);
    const naturalPageLabels = await pdfPageLabels(naturalLabels);
    assert.ok(!naturalPageLabels?.some((label) => /^(Alpha|Bravo)-/.test(label)), 'default output should use natural labels');

    await page.locator('#alert-modal:not(.hidden)').waitFor({ state: 'visible', timeout: 20_000 });
    await page.locator('#alert-ok').click();
    await uploadMany(page, files);
    await waitForProcess(page);
    await page.locator('#retain-page-labels').check();
    const retainedLabels = await clickAndReadDownload(page);
    await assertPageMarkers(retainedLabels, ['ALPHA PAGE ONE', 'BRAVO PAGE ONE', 'ALPHA PAGE TWO', 'BRAVO PAGE TWO']);
    assert.deepEqual(await pdfPageLabels(retainedLabels), ['Alpha-1', 'Bravo-1', 'Alpha-2', 'Bravo-2']);
  });

  await withPage('/pdf/alternate-merge', async (page) => {
    await page.locator('#file-input').setInputFiles([
      { name: 'lane-b-invalid-one.pdf', mimeType: 'application/pdf', buffer: Buffer.from('not a PDF') },
      { name: 'lane-b-invalid-two.pdf', mimeType: 'application/pdf', buffer: Buffer.from('not a PDF') },
    ]);
    await page.locator('#alert-modal:not(.hidden)').waitFor({ state: 'visible', timeout: 20_000 });
    assert.equal(await page.locator('#alert-title').innerText(), 'Error');
    assert.equal(await page.locator('#alert-message').innerText(), 'Failed to load one or more PDF files.');
  });
});

test('BentoPDF Alternate Merge retains labels holding PDF delimiters and non-Latin text', { timeout: 600_000 }, async () => {
  const first = await createPageLabeledPdf(['ALPHA PAGE ONE'], 'A)\\');
  const second = await createPageLabeledPdf(['BRAVO PAGE ONE'], 'Ω(');
  await withPage('/pdf/alternate-merge', async (page) => {
    await uploadMany(page, [{ name: 'alpha.pdf', bytes: first }, { name: 'bravo.pdf', bytes: second }]);
    await waitForProcess(page);
    await page.locator('#retain-page-labels').check();
    assert.deepEqual(await pdfPageLabels(await clickAndReadDownload(page)), ['A)\\1', 'Ω(1']);
  });
});

test('BentoPDF Extract Images returns each embedded image individually and in the exact bulk ZIP', { timeout: 600_000 }, async () => {
  await withPage('/pdf/extract-images', async (page) => {
    const png = await createRasterImage(page, 'image/png', ['#ff0000', '#00ff00', '#0000ff', '#ffffff']);
    const jpeg = await createRasterImage(page, 'image/jpeg', ['#ffff00', '#00ffff', '#ff00ff', '#111111']);
    const fixture = await createImagePdf(png, jpeg);
    await upload(page, 'lane-b-image-source.pdf', fixture);
    await waitForProcess(page);
    await page.locator('#process-btn').click();
    await page.locator('#images-container:not(.hidden)').waitFor({ state: 'visible', timeout: 120_000 });
    await page.locator('#alert-modal:not(.hidden)').waitFor({ state: 'visible', timeout: 120_000 });
    assert.equal(await page.locator('#alert-title').innerText(), 'Extraction Complete');
    assert.equal(await page.locator('#images-grid img').count(), 2, 'both embedded images should appear in the preview grid');
    await page.locator('#alert-ok').click();

    const [individualDownload] = await Promise.all([
      page.waitForEvent('download', { timeout }),
      page.locator('#images-grid button').first().click(),
    ]);
    const individualPath = await individualDownload.path();
    assert.ok(individualPath, 'individual image download should produce bytes');
    const individualBytes = new Uint8Array(await readFile(individualPath));

    const archive = await clickAndReadDownload(page, '#download-all-btn');
    const images = Object.entries(zipEntries(archive));
    assert.equal(images.length, 2, 'bulk ZIP should contain both embedded images');
    assert.ok(images.some(([name]) => /\.png$/i.test(name)), 'bulk ZIP should retain the embedded PNG format');
    assert.ok(images.some(([name]) => /\.jpe?g$/i.test(name)), 'bulk ZIP should retain the embedded JPEG format');
    assert.ok(images.some(([, bytes]) => Buffer.compare(Buffer.from(bytes), Buffer.from(individualBytes)) === 0), 'individual and bulk image outputs should match byte for byte');

    const inspectImage = async (bytes, mimeType) => page.evaluate(async ({ base64, mimeType }) => {
      const image = new Image();
      image.src = `data:${mimeType};base64,${base64}`;
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Canvas 2D is unavailable while checking extracted images.');
      context.drawImage(image, 0, 0);
      const sample = (x, y) => [...context.getImageData(x, y, 1, 1).data].slice(0, 3);
      return { width: canvas.width, height: canvas.height, samples: [sample(1, 1), sample(6, 1), sample(1, 6), sample(6, 6)] };
    }, { base64: Buffer.from(bytes).toString('base64'), mimeType });

    for (const [, bytes] of images) {
      const isPng = bytes[0] === 0x89 && bytes[1] === 0x50;
      const image = await inspectImage(bytes, isPng ? 'image/png' : 'image/jpeg');
      assert.deepEqual([image.width, image.height], [8, 8]);
      const expected = isPng
        ? [[255, 0, 0], [0, 255, 0], [0, 0, 255], [255, 255, 255]]
        : [[255, 255, 0], [0, 255, 255], [255, 0, 255], [17, 17, 17]];
      const tolerance = isPng ? 0 : 45;
      image.samples.forEach((sample, index) => {
        sample.forEach((channel, channelIndex) => {
          assert.ok(Math.abs(channel - expected[index][channelIndex]) <= tolerance, `${isPng ? 'PNG' : 'JPEG'} extracted pixel ${index} should match its input color`);
        });
      });
    }
  });

  await withPage('/pdf/extract-images', async (page) => {
    await upload(page, 'lane-b-invalid.pdf', Buffer.from('not a PDF'));
    await waitForProcess(page);
    await page.locator('#process-btn').click();
    await page.locator('#alert-modal:not(.hidden)').waitFor({ state: 'visible', timeout: 20_000 });
    assert.equal(await page.locator('#alert-title').innerText(), 'Error');
    assert.match(await page.locator('#alert-message').innerText(), /An error occurred during extraction\./);
  });
});

test('BentoPDF N-Up applies every page count, paper size, orientation, margin, and border option', { timeout: 900_000 }, async () => {
  const markers = ['NUP PAGE ONE', 'NUP PAGE TWO', 'NUP PAGE THREE', 'NUP PAGE FOUR'];
  const fixture = await createPdf({ markers });

  await withPage('/pdf/n-up-pdf', async (page) => {
    const run = async ({ pagesPerSheet = '4', pageSize = 'Letter', orientation = 'auto', margins = false, border = false } = {}) => {
      await upload(page, 'lane-b-n-up.pdf', fixture);
      await waitForProcess(page);
      await page.locator('#pages-per-sheet').selectOption(pagesPerSheet);
      await page.locator('#output-page-size').selectOption(pageSize);
      await page.locator('#output-orientation').selectOption(orientation);
      const marginOption = page.locator('#add-margins');
      if (margins) await marginOption.check(); else await marginOption.uncheck();
      const borderOption = page.locator('#add-border');
      if (border) {
        await borderOption.check();
        const borderColorInput = page.locator('#border-color');
        await borderColorInput.evaluate((input) => {
          const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
          setter?.call(input, '#e42615');
          input.dispatchEvent(new Event('input', { bubbles: true }));
          input.dispatchEvent(new Event('change', { bubbles: true }));
        });
        assert.equal(await borderColorInput.inputValue(), '#e42615', 'the UI should use the selected border color');
      } else {
        await borderOption.uncheck();
      }

      const bytes = await clickAndReadDownload(page);
      const pdf = await readPdf(bytes);
      const outputPages = pdf.getPages();
      const countPerSheet = Number(pagesPerSheet);
      const expectedPageCount = Math.ceil(markers.length / countPerSheet);
      assert.equal(outputPages.length, expectedPageCount, `${pagesPerSheet}-up should group the four input pages as configured`);
      const pageTexts = await pdfPageTexts(bytes);
      const expectedMarkersByPage = Array.from({ length: expectedPageCount }, (_, pageIndex) =>
        markers.slice(pageIndex * countPerSheet, (pageIndex + 1) * countPerSheet),
      );
      assert.deepEqual(
        pageTexts.map((text) => markers
          .filter((marker) => text.includes(marker))
          .sort((left, right) => text.indexOf(left) - text.indexOf(right))),
        expectedMarkersByPage,
        `${pagesPerSheet}-up should preserve every page marker in reading order`,
      );

      const { width, height } = outputPages[0].getSize();
      const pageDimensions = {
        Letter: [612, 792],
        A4: [595.28, 841.89],
        Legal: [612, 1008],
        A3: [841.89, 1190.55],
      }[pageSize];
      const expectedDimensions = orientation === 'landscape'
        ? [pageDimensions[1], pageDimensions[0]]
        : pageDimensions;
      assert.ok(Math.abs(width - expectedDimensions[0]) < 1, `${pageSize} ${orientation} output width should match its selected paper`);
      assert.ok(Math.abs(height - expectedDimensions[1]) < 1, `${pageSize} ${orientation} output height should match its selected paper`);
      if (border) await assertPageStrokeColor(bytes, [228 / 255, 38 / 255, 21 / 255]);

      await page.locator('#alert-modal:not(.hidden)').waitFor({ state: 'visible', timeout: 20_000 });
      await page.locator('#alert-ok').click();
      return bytes;
    };

    for (const pagesPerSheet of ['2', '4', '9', '16']) await run({ pagesPerSheet });
    for (const pageSize of ['Letter', 'A4', 'Legal', 'A3']) await run({ pageSize });
    for (const orientation of ['auto', 'portrait', 'landscape']) await run({ orientation });
    const noMargins = await run({ margins: false });
    const withMargins = await run({ margins: true });
    const [withoutMarginText] = await pdfTextItems(noMargins);
    const [withMarginText] = await pdfTextItems(withMargins);
    assert.ok(withMarginText[0].scale < withoutMarginText[0].scale, 'Add Margins should reduce the placed page content size');
    await run({ border: true });
  });

  await withPage('/pdf/n-up-pdf', async (page) => {
    await upload(page, 'lane-b-invalid.pdf', Buffer.from('not a PDF'));
    await page.locator('#alert-modal:not(.hidden)').waitFor({ state: 'visible', timeout: 20_000 });
    assert.equal(await page.locator('#alert-title').innerText(), 'Error');
    assert.equal(await page.locator('#alert-message').innerText(), 'Failed to load PDF file.');
  });
});

for (const route of ['/pdf/remove-metadata', '/pdf/reverse-pages']) {
  test(`BentoPDF ${route} explains malformed PDF input in the UI`, { timeout: 120_000 }, async () => {
    await withPage(route, async (page) => {
      await upload(page, 'lane-b-invalid.pdf', Buffer.from('not a PDF'));
      await page.locator('#process-btn').click();
      await page.locator('#alert-modal:not(.hidden)').waitFor({ state: 'visible', timeout: 20_000 });
      assert.equal(await page.locator('#alert-title').innerText(), 'Error');
    });
  });
}

async function openTool(page, route) {
  await page.goto(`${baseUrl}${route}`, { waitUntil: 'domcontentloaded', timeout });
}

async function assertAlert(page, title, message) {
  await page.locator('#alert-modal:not(.hidden)').waitFor({ state: 'visible', timeout: 30_000 });
  assert.equal(await page.locator('#alert-title').innerText(), title);
  assert.equal(await page.locator('#alert-message').innerText(), message);
}

const corruptPdf = Buffer.from('not a PDF');

for (const route of ['/pdf/page-dimensions', '/pdf/edit-metadata', '/pdf/add-blank-page', '/pdf/delete-pages']) {
  test(`BentoPDF ${route} says a corrupted file failed to load`, { timeout: 120_000 }, async () => {
    await withPage(route, async (page) => {
      await upload(page, 'lane-b-corrupt.pdf', corruptPdf);
      await assertAlert(page, 'Error', 'Failed to load PDF file.');
    });
  });
}

test('BentoPDF View Metadata copies the metadata as JSON and explains a corrupted file', { timeout: 300_000 }, async () => {
  const fixture = await createPdf();
  await withPage('/pdf/view-metadata', async (page) => {
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    await upload(page, 'metadata-fixture.pdf', fixture);
    await page.locator('#copy-metadata').waitFor({ state: 'visible', timeout: 30_000 });
    await page.locator('#copy-metadata').click();
    await assertAlert(page, 'Copied', 'Metadata copied to clipboard as JSON.');
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    JSON.parse(copied);
    for (const expected of ['BentoPDF fixture title', 'BentoPDF fixture author', 'BentoPDF fixture subject']) {
      assert.ok(copied.includes(expected), `copied JSON should include ${expected}; received ${copied}`);
    }

    await openTool(page, '/pdf/view-metadata');
    await upload(page, 'lane-b-corrupt.pdf', corruptPdf);
    await assertAlert(page, 'Error', 'Could not fully analyze the PDF. It may be corrupted or have an unusual structure.');
  });
});

test('BentoPDF Edit Metadata drops a removed custom field and keeps the remaining one', { timeout }, async () => {
  const fixture = await createPdf();
  await withPage('/pdf/edit-metadata', async (page) => {
    await upload(page, 'custom-field-fixture.pdf', fixture);
    await page.locator('#add-custom-field').waitFor({ state: 'visible', timeout: 20_000 });
    for (const name of ['RemovedKey', 'KeptKey']) {
      await page.locator('#add-custom-field').click();
      await page.locator('.custom-meta-key').last().fill(name);
      await page.locator('.custom-meta-value').last().fill(`${name} value`);
    }
    await page.locator('#custom-fields-container > div').first().locator('button').click();
    const document = await readPdf(await clickAndReadDownload(page));
    const info = document.context.lookup(document.context.trailerInfo.Info);
    assert.equal(info.lookup(PDFName.of('KeptKey'))?.decodeText(), 'KeptKey value');
    assert.equal(info.lookup(PDFName.of('RemovedKey')), undefined);
  });
});

test('BentoPDF Add Blank Page inserts at both ends and explains out-of-range input', { timeout: 300_000 }, async () => {
  const fixture = await createPdf();
  const open = async (page, position, count) => {
    await openTool(page, '/pdf/add-blank-page');
    await upload(page, 'blank-ends-fixture.pdf', fixture);
    await page.locator('#page-position').waitFor({ state: 'visible', timeout: 20_000 });
    await page.locator('#page-position').fill(position);
    await page.locator('#page-count').fill(count);
  };
  await withPage('/pdf/add-blank-page', async (page) => {
    await open(page, '0', '1');
    await assertPageMarkers(await clickAndReadDownload(page), [null, 'FIRST PAGE', 'SECOND PAGE', 'THIRD PAGE']);
    await open(page, '3', '1');
    await assertPageMarkers(await clickAndReadDownload(page), ['FIRST PAGE', 'SECOND PAGE', 'THIRD PAGE', null]);
    await open(page, '4', '1');
    await page.locator('#process-btn').click();
    await assertAlert(page, 'Invalid Input', 'Please enter a number between 0 and 3.');
    await open(page, '1', '0');
    await page.locator('#process-btn').click();
    await assertAlert(page, 'Invalid Input', 'Please enter a valid number of pages (1 or more).');
  });
});

test('BentoPDF Delete Pages accepts typed ranges and refuses an empty or complete selection', { timeout: 300_000 }, async () => {
  const fixture = await createPdf();
  const open = async (page) => {
    await openTool(page, '/pdf/delete-pages');
    await upload(page, 'delete-range-fixture.pdf', fixture);
    await page.locator('#delete-pages-preview [data-page="3"]').waitFor({ state: 'visible', timeout: 30_000 });
  };
  await withPage('/pdf/delete-pages', async (page) => {
    for (const [range, remaining] of [['1,3', ['SECOND PAGE']], ['2-3', ['FIRST PAGE']]]) {
      await open(page);
      await page.locator('#pages-to-delete').fill(range);
      await assertPageMarkers(await clickAndReadDownload(page), remaining);
    }
    await open(page);
    await page.locator('#process-btn').click();
    await assertAlert(page, 'No Pages', 'Please select pages to delete.');
    await open(page);
    await page.locator('#pages-to-delete').fill('1-3');
    await page.locator('#process-btn').click();
    await assertAlert(page, 'Error', 'Cannot delete all pages.');
  });
});

test('BentoPDF Flatten PDF explains a corrupted file', { timeout: 120_000 }, async () => {
  await withPage('/pdf/flatten-pdf', async (page) => {
    await upload(page, 'lane-b-corrupt.pdf', corruptPdf);
    await page.locator('#process-btn').click();
    await page.locator('#alert-modal:not(.hidden)').waitFor({ state: 'visible', timeout: 30_000 });
    assert.equal(await page.locator('#alert-title').innerText(), 'Error');
    assert.match(await page.locator('#alert-message').innerText(), /PDF/i);
  });
});

// /pdf/linearize-pdf redirects to the native single-file tool, so it has its own upload control.
test('BentoPDF linearize alias explains a corrupted file', { timeout: 120_000 }, async () => {
  await withPage('/pdf/linearize-pdf', async (page) => {
    await page.waitForURL((url) => new URL(url).pathname === '/pdf-linearize', { timeout: 20_000 });
    await page.locator('input[type="file"]').first().setInputFiles({
      name: 'lane-b-corrupt.pdf',
      mimeType: 'application/pdf',
      buffer: corruptPdf,
    });
    await page.getByText(/An error occured processing\s+linearized_lane-b-corrupt\.pdf/i).waitFor({ state: 'visible', timeout: 30_000 });
  });
});

test('BentoPDF Extract Attachments handles several files and explains missing or corrupted input', { timeout: 300_000 }, async () => {
  const alpha = await createPdf({ attachments: [{ name: 'alpha.txt', bytes: Buffer.from('alpha bytes\n') }] });
  const bravo = await createPdf({ attachments: [{ name: 'bravo.txt', bytes: Buffer.from('bravo bytes\n') }] });
  const plain = await createPdf();
  await withPage('/pdf/extract-attachments', async (page) => {
    await uploadMany(page, [{ name: 'one.pdf', bytes: alpha }, { name: 'two.pdf', bytes: bravo }]);
    await waitForProcess(page);
    const entries = zipEntries(await clickAndReadDownload(page));
    assert.deepEqual(Object.keys(entries).sort(), ['one_alpha.txt', 'two_bravo.txt']);
    assert.equal(Buffer.from(entries['one_alpha.txt']).toString(), 'alpha bytes\n');
    assert.equal(Buffer.from(entries['two_bravo.txt']).toString(), 'bravo bytes\n');

    await openTool(page, '/pdf/extract-attachments');
    await upload(page, 'plain.pdf', plain);
    await page.locator('#process-btn').click();
    await assertAlert(page, 'No Attachments', 'The PDF file(s) do not contain any attachments to extract.');

    await openTool(page, '/pdf/extract-attachments');
    await upload(page, 'lane-b-corrupt.pdf', corruptPdf);
    await page.locator('#process-btn').click();
    await page.getByText('Error: Failed to load PDF file.', { exact: true }).waitFor({ state: 'visible', timeout: 30_000 });
  });
});

for (const route of ['/pdf/rotate-pdf', '/pdf/page-numbers', '/pdf/header-footer', '/pdf/add-attachments', '/pdf/remove-blank-pages', '/pdf/split-pdf']) {
  test(`BentoPDF ${route} explains a corrupted PDF`, { timeout: 120_000 }, async () => {
    await withPage(route, async (page) => {
      await upload(page, 'lane-b-corrupt.pdf', corruptPdf);
      await assertAlert(page, 'Error', 'Failed to load PDF file.');
    });
  });
}

test('BentoPDF Edit Attachments explains a corrupted file and a save with nothing selected', { timeout: 300_000 }, async () => {
  const fixture = await createPdf({ attachments: [{ name: 'note.txt', bytes: Buffer.from('note\n') }] });
  await withPage('/pdf/edit-attachments', async (page) => {
    await upload(page, 'nothing-selected.pdf', fixture);
    await page.locator('#process-btn').click();
    await assertAlert(page, 'No Changes', 'No attachments selected for removal.');

    await openTool(page, '/pdf/edit-attachments');
    await upload(page, 'lane-b-corrupt.pdf', corruptPdf);
    await page.locator('#alert-modal:not(.hidden)').waitFor({ state: 'visible', timeout: 30_000 });
    assert.equal(await page.locator('#alert-title').innerText(), 'Error');
    assert.match(await page.locator('#alert-message').innerText(), /^Failed to load PDF/);
  });
});

test('BentoPDF Add Attachments requires a page range for page-level files', { timeout: 300_000 }, async () => {
  const fixture = await createPdf();
  await withPage('/pdf/add-attachments', async (page) => {
    await upload(page, 'page-range-fixture.pdf', fixture);
    await page.locator('#attachment-files-input').waitFor({ state: 'visible', timeout: 20_000 });
    await upload(page, 'page-note.txt', Buffer.from('note\n'), 'attachment-files-input');
    await page.locator('input[name="attachment-level"][value="page"]').check();
    await waitForProcess(page);
    await page.locator('#process-btn').click();
    await assertAlert(page, 'Error', 'Please specify a page range for page-level attachments.');
  });
});

test('BentoPDF Header & Footer fills page placeholders on every page and refuses an invalid range', { timeout: 300_000 }, async () => {
  const fixture = await createPdf();
  await withPage('/pdf/header-footer', async (page) => {
    await upload(page, 'placeholders.pdf', fixture);
    await page.locator('#header-left').waitFor({ state: 'visible', timeout: 20_000 });
    await page.locator('#footer-center').fill('Sheet {page} of {total}');
    const texts = await pdfPageTexts(await clickAndReadDownload(page));
    assert.equal(texts.length, 3);
    texts.forEach((text, index) => assert.ok(text.includes(`Sheet ${index + 1} of 3`), `page ${index + 1}: ${text}`));

    await openTool(page, '/pdf/header-footer');
    await upload(page, 'placeholders.pdf', fixture);
    await page.locator('#header-left').waitFor({ state: 'visible', timeout: 20_000 });
    await page.locator('#header-left').fill('X');
    await page.locator('#page-range').fill('9');
    await page.locator('#process-btn').click();
    await assertAlert(page, 'Error', 'Invalid page range specified.');
  });
});

test('BentoPDF Remove Blank Pages sensitivity changes what counts as blank', { timeout: 300_000 }, async () => {
  const document = await PDFDocument.create();
  const font = await document.embedFont(StandardFonts.Helvetica);
  for (const marker of ['FIRST PAGE', 'THIRD PAGE']) {
    const full = document.addPage([300, 400]);
    full.drawRectangle({ x: 20, y: 20, width: 260, height: 100, color: rgb(0, 0, 0) });
    full.drawText(marker, { x: 12, y: 200, size: 10, font });
  }
  // About 2% of the middle page is dark: blank at sensitivity 0 (5% limit), not at 100 (0.1% limit).
  const faint = document.insertPage(1, [300, 400]);
  faint.drawRectangle({ x: 100, y: 180, width: 60, height: 40, color: rgb(0, 0, 0) });
  const fixture = Buffer.from(await document.save());

  await withPage('/pdf/remove-blank-pages', async (page) => {
    await upload(page, 'faint.pdf', fixture);
    await page.locator('#sensitivity-slider').waitFor({ state: 'visible', timeout: 20_000 });
    await page.locator('#sensitivity-slider').fill('100');
    await page.locator('#detect-btn').click();
    await assertAlert(page, 'Info', 'No blank pages detected in this PDF.');

    await openTool(page, '/pdf/remove-blank-pages');
    await upload(page, 'faint.pdf', fixture);
    await page.locator('#sensitivity-slider').waitFor({ state: 'visible', timeout: 20_000 });
    await page.locator('#sensitivity-slider').fill('0');
    await page.locator('#detect-btn').click();
    await page.locator('#blank-pages-preview [data-page-index="1"][data-selected="true"]').waitFor({ state: 'visible', timeout: 30_000 });
    await assertPageMarkers(await clickAndReadDownload(page), ['FIRST PAGE', 'THIRD PAGE']);
  });
});

async function createBookmarkedPdf({ topTitle = 'Chapter', childTitle = 'Section', pageSize = [300, 400] } = {}) {
  const document = await PDFDocument.load(await createPdf({
    markers: ['P1', 'P2', 'P3', 'P4', 'P5'],
    pageSizes: Array.from({ length: 5 }, () => pageSize),
  }));
  const { context } = document;
  const pages = document.getPages();
  const [root, top, child] = [context.nextRef(), context.nextRef(), context.nextRef()];
  const item = (title, pageIndex, extra) => context.obj({
    Title: PDFString.of(title),
    Dest: [pages[pageIndex].ref, 'Fit'],
    ...extra,
  });
  context.assign(top, item(topTitle, 2, { Parent: root, First: child, Last: child, Count: 1 }));
  context.assign(child, item(childTitle, 4, { Parent: top }));
  context.assign(root, context.obj({ Type: 'Outlines', First: top, Last: top, Count: 2 }));
  document.catalog.set(PDFName.of('Outlines'), root);
  return Buffer.from(await document.save());
}

async function createTablePdf() {
  const document = await PDFDocument.create();
  const page = document.addPage([320, 240]);
  const font = await document.embedFont(StandardFonts.Helvetica);
  const x = [30, 170, 290];
  const top = 190;
  const rowHeight = 40;
  for (let row = 0; row <= 3; row += 1) {
    const y = top - row * rowHeight;
    page.drawLine({ start: { x: x[0], y }, end: { x: x[2], y }, thickness: 1, color: rgb(0, 0, 0) });
  }
  for (const edge of x) {
    page.drawLine({ start: { x: edge, y: top }, end: { x: edge, y: top - 3 * rowHeight }, thickness: 1, color: rgb(0, 0, 0) });
  }
  const rows = [['Name', 'Count'], ['alpha', '1'], ['beta', '2']];
  rows.forEach((row, rowIndex) => row.forEach((value, columnIndex) => {
    page.drawText(value, { x: x[columnIndex] + 8, y: top - (rowIndex + 1) * rowHeight + 14, size: 12, font });
  }));
  return Buffer.from(await document.save({ useObjectStreams: false }));
}

test('BentoPDF Table of Contents honors every font choice, size, and bookmark setting', { timeout: 1_200_000 }, async () => {
  const fixture = await createBookmarkedPdf({ topTitle: 'A', childTitle: 'I', pageSize: [612, 792] });
  await withPage('/pdf/table-of-contents', async (page) => {
    const sizeValues = await page.locator('#font-size option').evaluateAll((options) => options.map((option) => option.value));
    const fontValues = await page.locator('#font-family option').evaluateAll((options) => options.map((option) => option.value));
    assert.deepEqual(sizeValues, ['10', '11', '12', '14', '16', '18', '20', '22', '24', '26', '30', '36', '42', '48', '60', '72']);
    assert.equal(fontValues.length, 12, 'all twelve advertised built-in fonts should be available');

    const generate = async (size, font, addBookmark = false) => {
      await page.locator('#file-input').setInputFiles({
        name: 'lane-b-bookmarks.pdf',
        mimeType: 'application/pdf',
        buffer: fixture,
      });
      await page.locator('#toc-title').fill('TOC');
      await page.locator('#font-size').selectOption(size);
      await page.locator('#font-family').selectOption(font);
      await page.locator('#add-bookmark').setChecked(addBookmark);
      const [download] = await Promise.all([
        page.waitForEvent('download', { timeout }),
        page.locator('#generate-btn').click(),
      ]);
      const path = await download.path();
      assert.ok(path, 'the generated table of contents should download a PDF');
      return Buffer.from(await readFile(path));
    };

    for (const size of sizeValues) {
      const bytes = await generate(size, '4', size === sizeValues[0]);
      const pages = await pdfTextItems(bytes);
      assert.ok(pages.length > 5, `${size} pt should insert contents before the five input pages`);
      const contentsPages = pages.slice(0, -5);
      const contentsText = contentsPages.flat().map((item) => item.text).join(' ');
      const extractedPages = pages.map((items) => items.map((item) => item.text).join(' ').replace(/\s+/g, ' ').trim());
      assert.match(contentsText, /TOC/, `${size} pt should keep the contents title; extracted pages: ${JSON.stringify(extractedPages)}`);
      assert.match(contentsText, /\bA\b/, `${size} pt should keep the top-level bookmark`);
      assert.match(contentsText, /\bI\b/, `${size} pt should keep the nested bookmark; extracted pages: ${JSON.stringify(extractedPages)}`);
      assert.deepEqual(
        pages.slice(-5).map((items) => items.map((item) => item.text).join(' ').replace(/\s+/g, ' ').trim()),
        ['P1', 'P2', 'P3', 'P4', 'P5'],
        `${size} pt should keep all five source pages after any contents pages`,
      );
      if (size === sizeValues[0]) {
        const parsed = await readPdfJs(bytes);
        try {
          const outline = await parsed.getOutline();
          const titles = (entries) => entries.flatMap((entry) => [entry.title, ...titles(entry.items ?? [])]);
          assert.ok(titles(outline ?? []).includes('TOC'), 'the selected option should add the contents page to the PDF outline');
          const annotations = (await (await parsed.getPage(1)).getAnnotations()).filter((item) => item.subtype === 'Link');
          assert.equal(annotations.length, 4, 'each bookmark title and page number should link from the generated contents page');
          const targetPages = [];
          for (const annotation of annotations) {
            const destination = typeof annotation.dest === 'string'
              ? await parsed.getDestination(annotation.dest)
              : annotation.dest;
            assert.ok(Array.isArray(destination), 'each contents link should have a page destination');
            targetPages.push((await parsed.getPageIndex(destination[0])) + 1);
          }
          assert.deepEqual(targetPages.sort((a, b) => a - b), [4, 4, 6, 6], 'title and page-number links should follow the inserted page offset');
        }
        finally {
          await parsed.destroy();
        }
      }
    }
    for (const font of fontValues) {
      const bytes = await generate('12', font, false);
      assert.equal((await readPdf(bytes)).getPageCount(), 6, `font family ${font} should keep the contents and source pages`);
    }
  });
});

test('BentoPDF Extract Tables exports the known table as CSV, JSON, and Markdown', { timeout: 900_000 }, async () => {
  const fixture = await createTablePdf();
  for (const format of ['csv', 'json', 'markdown']) {
    await withPage('/pdf/extract-tables', async (page) => {
      await upload(page, 'lane-b-table.pdf', fixture);
      await page.locator(`input[name="export-format"][value="${format}"]`).check({ force: true });
      const output = Buffer.from(await clickAndReadDownload(page));
      if (format === 'json') {
        assert.deepEqual(JSON.parse(output.toString('utf8')), [['Name', 'Count'], ['alpha', '1'], ['beta', '2']]);
      }
      else {
        const text = output.toString('utf8');
        assert.match(text, /alpha/);
        assert.match(text, /beta/);
        assert.match(text, /Count/);
      }
    });
  }
});

test('BentoPDF PDF Layers saves a new optional-content group with its exact name', { timeout: 600_000 }, async () => {
  const fixture = await createPdf({ markers: ['LAYER SOURCE'] });
  await withPage('/pdf/pdf-layers', async (page) => {
    await upload(page, 'layer-source.pdf', fixture);
    await page.locator('#process-btn').click();
    await page.locator('#layers-container:not(.hidden)').waitFor({ state: 'visible', timeout: 180_000 });
    await page.locator('#new-layer-name').fill('LANE_B_OPTIONAL_LAYER');
    await page.locator('#add-layer-btn').click();
    await page.getByText('LANE_B_OPTIONAL_LAYER', { exact: true }).waitFor({ state: 'visible', timeout: 30_000 });
    const bytes = await clickAndReadDownload(page, '#save-layers-btn');
    assert.equal((await readPdf(bytes)).getPageCount(), 1);
    assert.ok(Buffer.from(bytes).includes(Buffer.from('LANE_B_OPTIONAL_LAYER')), 'the new optional-content group name should be stored in the PDF');
    assert.ok(Buffer.from(bytes).includes(Buffer.from('/OCProperties')), 'the saved PDF should expose optional content groups');
    assert.match(await pdfText(bytes), /LAYER SOURCE/);
  });
});

test('BentoPDF Crop PDF applies the crop to one or all pages and can flatten the result', { timeout: 900_000 }, async () => {
  const fixture = await createPdf({
    markers: ['CROP PAGE ONE', 'CROP PAGE TWO'],
    pageSizes: [[600, 800], [600, 800]],
    markerX: 120,
  });
  const run = async ({ applyToAll = false, destructive = false } = {}) => withPage('/pdf/crop-pdf', async (page) => {
    await upload(page, 'lane-b-crop.pdf', fixture);
    await page.locator('#cropper-editor:not(.hidden)').waitFor({ state: 'visible', timeout: 60_000 });
    const cropBox = page.locator('#cropper-container .cropper-crop-box');
    const image = page.locator('#cropper-container .cropper-canvas');
    const handle = page.locator('#cropper-container .cropper-point.point-se');
    await handle.scrollIntoViewIfNeeded();
    const current = await cropBox.boundingBox();
    let imageBounds = await image.boundingBox();
    const corner = await handle.boundingBox();
    assert.ok(current && imageBounds && corner, 'the cropper should expose the current box and resize handle');
    await page.mouse.move(corner.x + corner.width / 2, corner.y + corner.height / 2);
    await page.mouse.down();
    await page.mouse.move(current.x + imageBounds.width * 5 / 6, current.y + current.height, { steps: 5 });
    await page.mouse.up();
    const heightHandle = page.locator('#cropper-container .cropper-point.point-s');
    await heightHandle.scrollIntoViewIfNeeded();
    const widthAdjusted = await cropBox.boundingBox();
    imageBounds = await image.boundingBox();
    const south = await heightHandle.boundingBox();
    assert.ok(widthAdjusted && imageBounds && south, 'the cropper should expose the bottom-center resize handle');
    const southX = south.x + south.width / 2;
    const southY = south.y + south.height / 2;
    await page.mouse.move(southX, southY);
    await page.mouse.down();
    const targetHeight = imageBounds.height * 7 / 8;
    await page.mouse.move(southX, southY + targetHeight - widthAdjusted.height, { steps: 5 });
    await page.mouse.up();
    const selected = await cropBox.boundingBox();
    assert.ok(selected, 'the requested crop box should remain visible');
    assert.ok(
      Math.abs(selected.width / imageBounds.width - 5 / 6) <= 0.04,
      `the cropper should select five sixths of the preview width; got ${(selected.width / imageBounds.width).toFixed(3)}`,
    );
    assert.ok(
      Math.abs(selected.height / imageBounds.height - 7 / 8) <= 0.04,
      `the cropper should select seven eighths of the preview height; got ${(selected.height / imageBounds.height).toFixed(3)}`,
    );
    if (applyToAll) await page.locator('#apply-to-all-toggle').check();
    if (destructive) await page.locator('#destructive-crop-toggle').check();
    return Buffer.from(await clickAndReadDownload(page, '#crop-button'));
  });

  const onePage = await readPdf(await run());
  assert.equal(onePage.getPageCount(), 2);
  const firstCrop = onePage.getPage(0).getCropBox();
  const secondCrop = onePage.getPage(1).getCropBox();
  assert.ok(Math.abs(firstCrop.width - 500) <= 20 && Math.abs(firstCrop.height - 700) <= 25,
    `the selected page should use the measured 500 by 700 point crop box; got ${firstCrop.width.toFixed(1)} by ${firstCrop.height.toFixed(1)} points`);
  assert.deepEqual([secondCrop.width, secondCrop.height], [600, 800], 'the other page should keep its original box');
  const allPagesBytes = await run({ applyToAll: true });
  const allPages = await readPdf(allPagesBytes);
  assert.equal(allPages.getPageCount(), 2);
  assert.ok(allPages.getPages().every((page) => page.getCropBox().width < 600 && page.getCropBox().height < 800),
    'Apply to all pages should use the selected crop on both pages');
  assert.match(await pdfText(allPagesBytes), /CROP PAGE ONE/);

  const destructive = await run({ destructive: true });
  assert.equal((await readPdf(destructive)).getPageCount(), 2);
  assert.deepEqual(
    await pdfPageTexts(destructive),
    ['', 'CROP PAGE TWO'],
    'flattening should replace text on the selected page and preserve the other page',
  );
  const flattened = await readPdfJs(destructive);
  try {
    const operators = await (await flattened.getPage(1)).getOperatorList();
    assert.ok(
      operators.fnArray.some((operator) => (
        operator === pdfjs.OPS.paintImageXObject || operator === pdfjs.OPS.paintInlineImageXObject
      )),
      'the selected page should be a raster image after flattening',
    );
  } finally {
    await flattened.destroy();
  }
});

test('BentoPDF Add Stamps saves the selected image stamp with its source PDF', { timeout: 600_000 }, async () => {
  const source = await createPdf({ markers: ['STAMP SOURCE'], pageSizes: [[240, 120]] });

  await withPage('/pdf/add-stamps', async (page) => {
    const viewerPageErrors = [];
    const viewerConsoleErrors = [];
    const viewerConsole = [];
    const viewerFailedRequests = [];
    const viewerResponses = [];
    const viewerDialogs = [];
    const viewerFrameEvents = [];
    await page.addInitScript(() => {
      window.addEventListener('error', (event) => {
        console.error('[viewer-error]', event.message, event.filename, event.lineno, event.error?.stack || '');
      });
      window.addEventListener('unhandledrejection', (event) => {
        console.error('[viewer-rejection]', event.reason?.stack || String(event.reason));
      });
    });
    page.on('pageerror', (error) => viewerPageErrors.push(error.message));
    page.on('console', (message) => {
      const entry = {
        type: message.type(),
        text: message.text().slice(0, 240),
        location: (() => {
          const value = message.location();
          return `${value.url}:${value.lineNumber}:${value.columnNumber}`;
        })(),
      };
      if (message.type() === 'error') viewerConsoleErrors.push(message.text());
      if (viewerConsole.length < 120) viewerConsole.push(entry);
    });
    page.on('requestfailed', (request) => viewerFailedRequests.push({
      url: request.url(),
      error: request.failure()?.errorText,
    }));
    page.on('response', (response) => {
      if (!response.url().includes('/pdfjs-annotation-viewer/')) return;
      if (viewerResponses.length < 40) viewerResponses.push({
        url: response.url().split('/pdfjs-annotation-viewer/').at(-1),
        status: response.status(),
        contentType: response.headers()['content-type'] || '',
      });
    });
    page.on('dialog', async (dialog) => {
      viewerDialogs.push({ type: dialog.type(), message: dialog.message() });
      await dialog.dismiss().catch(() => {});
    });
    page.on('frameattached', (frame) => viewerFrameEvents.push({ type: 'attached', name: frame.name(), url: frame.url() }));
    page.on('framenavigated', (frame) => viewerFrameEvents.push({ type: 'navigated', name: frame.name(), url: frame.url() }));
    page.on('framedetached', (frame) => viewerFrameEvents.push({ type: 'detached', name: frame.name(), url: frame.url() }));
    const stampPng = await createRasterImage(page, 'image/png', ['#e42615', '#00ff00', '#0000ff', '#ffffff'], 16);
    await page.locator('#stamp-username').fill('Lane B Reviewer');
    await page.locator('#pdfFile').setInputFiles({
      name: 'lane-b-stamp-source.pdf',
      mimeType: 'application/pdf',
      buffer: source,
    });
    await page.locator('#viewer-card:not(.hidden)').waitFor({ state: 'visible', timeout: 120_000 });

    const frame = page.frameLocator('#stamp-viewer-container iframe');
    await frame.locator('.page canvas').first().waitFor({ state: 'visible', timeout: 120_000 }).catch(async (error) => {
      const viewerState = await inspectPageForFailure(page, () => {
        const body = document.body;
        const viewerCard = document.getElementById('viewer-card');
        const container = document.getElementById('stamp-viewer-container');
        const iframe = container?.querySelector('iframe');
        const viewerDocument = iframe?.contentDocument;
        const describe = (element) => {
          if (!element) return null;
          const bounds = element.getBoundingClientRect();
          return {
            className: element.className,
            rect: { x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height },
            html: element.outerHTML.slice(0, 1600),
          };
        };
        const selectors = ['#loadingBar', '#errorWrapper', '#errorMessage', '#viewerContainer', '#editorModeButtons'];
        return {
          pageUrl: location.href,
          pageTitle: document.title,
          pageReadyState: document.readyState,
          bodyText: body.innerText.slice(0, 1400),
          viewerCard: describe(viewerCard),
          container: describe(container),
          iframeAttached: Boolean(iframe),
          iframeSrc: iframe?.src ?? null,
          url: viewerDocument?.URL ?? null,
          title: viewerDocument?.title ?? null,
          readyState: viewerDocument?.readyState ?? null,
          bodyText: viewerDocument?.body?.innerText.slice(0, 1200) ?? null,
          appPresent: Boolean(iframe?.contentWindow?.PDFViewerApplication),
          pageCount: viewerDocument?.querySelectorAll('.page').length ?? 0,
          canvasCount: viewerDocument?.querySelectorAll('.page canvas').length ?? 0,
          selectors: Object.fromEntries(selectors.map((selector) => {
            const element = viewerDocument?.querySelector(selector);
            return [selector, element ? {
              text: element.textContent?.trim().slice(0, 300),
              className: element.className,
              hidden: element.hasAttribute('hidden'),
              display: viewerDocument?.defaultView?.getComputedStyle(element).display ?? null,
            } : null];
          })),
        };
      });
      const annotationFrame = page.frames().find((candidate) => candidate.url().includes('/pdfjs-annotation-viewer/web/viewer.html'));
      const annotationFrameState = annotationFrame
        ? await inspectFrameForFailure(annotationFrame, () => {
          const app = window.PDFViewerApplication;
          const loadingBar = document.getElementById('loadingBar');
          const errorWrapper = document.getElementById('errorWrapper');
          const describe = (element) => element ? {
            className: element.className,
            hidden: element.hasAttribute('hidden'),
            text: element.textContent?.trim().slice(0, 600) ?? '',
          } : null;
          return {
            readyState: document.readyState,
            title: document.title,
            bodyText: document.body?.innerText.slice(0, 1200) ?? null,
            pageCount: document.querySelectorAll('.page').length,
            canvasCount: document.querySelectorAll('.page canvas').length,
            loadingBar: describe(loadingBar),
            errorWrapper: describe(errorWrapper),
            appPresent: Boolean(app),
            documentLoaded: Boolean(app?.pdfDocument),
            pagesCount: app?.pdfViewer?.pagesCount ?? null,
            annotationEditorMode: app?.pdfViewer?.annotationEditorMode ?? null,
          };
        })
        : { error: 'annotation viewer frame was not attached' };
      const renderer = viewerState.inspection.error || annotationFrameState.inspection?.error
        ? await pauseRenderer(page)
        : null;
      throw new Error(`Stamp viewer did not render a page: ${JSON.stringify(viewerState)}; annotationFrame=${JSON.stringify(annotationFrameState)}; renderer=${JSON.stringify(renderer)}; frameEvents=${JSON.stringify(viewerFrameEvents)}; dialogs=${JSON.stringify(viewerDialogs)}; pageErrors=${JSON.stringify(viewerPageErrors)}; consoleErrors=${JSON.stringify(viewerConsoleErrors)}; console=${JSON.stringify(viewerConsole)}; responses=${JSON.stringify(viewerResponses)}; failedRequests=${JSON.stringify(viewerFailedRequests)}; ${error instanceof Error ? error.message : String(error)}`);
    });
    const stampTool = frame.locator('#editorStampButton:visible:not([disabled]), #editorStamp:visible:not([disabled])').first();
    await stampTool.waitFor({ state: 'visible', timeout: 30_000 }).catch(async (error) => {
      const stampState = await frame.locator('body').evaluate(() => {
        const button = document.getElementById('editorStamp');
        const modeButtons = document.getElementById('editorModeButtons');
        const ancestors = [];
        for (let current = button; current && ancestors.length < 8; current = current.parentElement) {
          const style = getComputedStyle(current);
          const bounds = current.getBoundingClientRect();
          ancestors.push({
            tag: current.tagName,
            id: current.id,
            className: current.className,
            hidden: current.hasAttribute('hidden'),
            disabled: current instanceof HTMLButtonElement ? current.disabled : undefined,
            display: style.display,
            visibility: style.visibility,
            rect: { x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height },
          });
        }
        return {
          buttonFound: Boolean(button),
          modeButtons: modeButtons ? {
            className: modeButtons.className,
            hidden: modeButtons.hasAttribute('hidden'),
            display: getComputedStyle(modeButtons).display,
          } : null,
          viewport: { width: innerWidth, height: innerHeight },
          ancestors,
        };
      });
      throw new Error(`Stamp toolbar did not become visible: ${JSON.stringify(stampState)}; ${error instanceof Error ? error.message : String(error)}`);
    });
    if ((await stampTool.getAttribute('aria-checked')) !== 'true') await stampTool.click();
    const addImageButton = frame.locator('#editorStampAddImage');
    await addImageButton.waitFor({ state: 'visible', timeout: 30_000 });
    const [chooser] = await Promise.all([
      page.waitForEvent('filechooser', { timeout: 30_000 }),
      addImageButton.click(),
    ]);
    await chooser.setFiles({ name: 'lane-b-stamp.png', mimeType: 'image/png', buffer: Buffer.from(stampPng) });
    await frame.locator('.page').first().click({ position: { x: 80, y: 60 } });

    const output = await clickAndReadDownload(page, '#save-stamped-btn');
    assert.match(await pdfText(output), /STAMP SOURCE/, 'the stamped PDF should retain the exact source page text');
    const document = await readPdf(output);
    const annotations = document.getPage(0).node.Annots();
    assert.ok(annotations, 'the exported PDF should retain the stamp annotation');
    const stamps = annotations.asArray()
      .map((reference) => document.context.lookup(reference))
      .filter((annotation) => annotation.lookup(PDFName.of('Subtype'))?.toString() === '/Stamp');
    assert.equal(stamps.length, 1, 'the exported page should contain one selected image stamp');
    const appearance = stamps[0].lookup(PDFName.of('AP'))?.lookup(PDFName.of('N'));
    assert.ok(appearance?.dict, 'the exported stamp should retain its image appearance');
    const imageObjects = appearance.dict.lookup(PDFName.of('Resources'))?.lookup(PDFName.of('XObject'));
    assert.ok(imageObjects?.keys().length, 'the stamp appearance should include its selected image pixels');
    const imageDimensions = imageObjects.keys()
      .map((key) => imageObjects.lookup(key))
      .filter((object) => object.dict?.lookup(PDFName.of('Subtype'))?.toString() === '/Image')
      .map((image) => [
        image.dict.lookup(PDFName.of('Width')).asNumber(),
        image.dict.lookup(PDFName.of('Height')).asNumber(),
      ]);
    assert.ok(imageDimensions.some(([width, height]) => width === 16 && height === 16), 'the saved stamp should retain the 16x16 source pixels');
  });
});

test('BentoPDF Add Stamps explains a non-PDF file before opening the viewer', { timeout: 120_000 }, async () => {
  await withPage('/pdf/add-stamps', async (page) => {
    const diagnostics = [];
    const record = (entry) => {
      if (diagnostics.length < 30) diagnostics.push(entry);
    };
    page.on('console', (message) => {
      if (message.type() === 'error' || message.type() === 'warning') {
        record(`console ${message.type()}: ${message.text()}`);
      }
    });
    page.on('pageerror', (error) => record(`pageerror: ${error.stack || error.message}`));
    page.on('requestfailed', (request) => {
      record(`requestfailed: ${request.url()} (${request.failure()?.errorText || 'unknown'})`);
    });
    page.on('response', (response) => {
      if (response.status() >= 400) record(`response ${response.status()}: ${response.url()}`);
    });
    page.on('worker', (worker) => record(`worker: ${worker.url()}`));
    let downloads = 0;
    page.on('download', () => { downloads += 1; });
    await page.locator('#pdfFile').setInputFiles({
      name: 'lane-b-stamps-invalid.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from('this is not a PDF'),
    });
    try {
      await page.locator('#alert-modal:not(.hidden)').waitFor({ state: 'visible', timeout: 30_000 });
    } catch (error) {
      const state = await page.evaluate(() => {
        const file = document.querySelector('#pdfFile')?.files?.[0];
        const alert = document.querySelector('#alert-modal');
        return {
          path: location.pathname,
          file: file ? { name: file.name, type: file.type, size: file.size } : null,
          inputAccept: document.querySelector('#pdfFile')?.getAttribute('accept'),
          alert: alert ? {
            className: alert.className,
            title: document.querySelector('#alert-title')?.textContent?.trim() || '',
            message: document.querySelector('#alert-message')?.textContent?.trim() || '',
          } : null,
          viewerVisible: Boolean(document.querySelector('#viewer-card')?.getClientRects().length),
          saveVisible: Boolean(document.querySelector('#save-stamped-btn')?.getClientRects().length),
        };
      }).catch((snapshotError) => ({ snapshotError: snapshotError.message }));
      throw new Error(
        `invalid-file alert wait failed: ${error instanceof Error ? error.message : String(error)}; `
          + `browser diagnostics=${JSON.stringify(diagnostics)}; ui=${JSON.stringify(state)}`,
        { cause: error },
      );
    }
    assert.equal(await page.locator('#alert-title').innerText(), 'Invalid File');
    assert.equal(await page.locator('#alert-message').innerText(), 'Please upload a valid PDF file.');
    assert.equal(await page.locator('#viewer-card').isVisible(), false, 'invalid input should not open the stamp viewer');
    assert.equal(await page.locator('#save-stamped-btn').isVisible(), false, 'invalid input should not offer a save button');
    assert.equal(downloads, 0, 'invalid input should not download a PDF');
  });
});

test('BentoPDF Sign PDF writes every signature mode, font and flatten setting', { timeout: 1_200_000 }, async () => {
  const source = await createPdf({ markers: ['SIGN SOURCE'], pageSizes: [[300, 400]] });
  const sourceDocument = await readPdfJs(source);
  const sourceOperatorCount = (await (await sourceDocument.getPage(1)).getOperatorList()).fnArray.length;
  await sourceDocument.destroy();
  const signatureOptions = [
    ...['cursive', 'Kalam', 'Sacramento', 'AlexBrush', 'Allura', 'Handlee'].map((font) => ({
      mode: 'type',
      font,
      description: `LANE B TYPED ${font}`,
    })),
    { mode: 'draw', description: 'LANE B DRAWN SIGNATURE' },
    { mode: 'image', description: 'LANE B IMAGE SIGNATURE' },
  ];

  for (const option of signatureOptions) {
    for (const flattened of [false, true]) {
      await withPage('/pdf/sign-pdf', async (page) => {
        await upload(page, 'lane-b-sign-source.pdf', source);
        await page.locator('#canvas-container-sign').scrollIntoViewIfNeeded();
        const frame = page.frameLocator('#canvas-container-sign iframe');
        const signatureTool = frame.locator('#editorSignatureButton:not([disabled])');
        await signatureTool.waitFor({ state: 'visible', timeout: 120_000 });
        await signatureTool.click();
        const addSignature = frame.locator('#editorSignatureAddSignature');
        await addSignature.waitFor({ state: 'visible', timeout: 30_000 });
        await addSignature.click();
        await frame.locator('#addSignatureDialog[open]').waitFor({ state: 'visible', timeout: 30_000 });

        if (option.mode === 'type') {
          await frame.locator('#addSignatureTypeInput').fill(option.description);
          await frame.locator('#signatureFontSelect').selectOption(option.font);
        } else if (option.mode === 'draw') {
          await frame.locator('#addSignatureDrawButton').click();
          const drawing = frame.locator('#addSignatureDraw');
          const bounds = await drawing.boundingBox();
          assert.ok(bounds, 'the draw mode should expose its signature canvas');
          const points = [
            [bounds.x + 12, bounds.y + bounds.height * 0.7],
            [bounds.x + bounds.width * 0.35, bounds.y + bounds.height * 0.3],
            [bounds.x + bounds.width * 0.55, bounds.y + bounds.height * 0.7],
            [bounds.x + bounds.width - 12, bounds.y + bounds.height * 0.35],
          ];
          await page.mouse.move(points[0][0], points[0][1]);
          await page.mouse.down();
          for (const [x, y] of points.slice(1)) await page.mouse.move(x, y, { steps: 4 });
          await page.mouse.up();
        } else {
          await frame.locator('#addSignatureImageButton').click();
          const image = await createSignatureImage(page);
          await frame.locator('#addSignatureFilePicker').setInputFiles({
            name: 'lane-b-signature.png',
            mimeType: 'image/png',
            buffer: image,
          });
        }

        await frame.locator('#addSignatureDescInput:not([disabled])').waitFor({ state: 'visible', timeout: 30_000 });
        await frame.locator('#addSignatureDescInput').fill(option.description);
        await frame.locator('#signatureColorPicker').evaluate((input) => {
          input.value = '#e42615';
          input.dispatchEvent(new Event('input', { bubbles: true }));
          input.dispatchEvent(new Event('change', { bubbles: true }));
        });
        const saveSignatureCheckbox = frame.locator('#addSignatureSaveCheckbox');
        await saveSignatureCheckbox.focus();
        if ((await saveSignatureCheckbox.isChecked()) !== flattened) await saveSignatureCheckbox.press('Space');
        assert.equal(await saveSignatureCheckbox.isChecked(), flattened, 'the save-signature preference should match the selected flatten case');
        const addButton = frame.locator('#addSignatureAddButton:not([disabled])');
        await addButton.waitFor({ state: 'visible', timeout: 30_000 });
        await addButton.click().catch(async (error) => {
          const signatureState = await frame.locator('body').evaluate(() => {
            const describe = (selector) => {
              const element = document.querySelector(selector);
              if (!element) return null;
              const bounds = element.getBoundingClientRect();
              const style = getComputedStyle(element);
              return {
                rect: { x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height },
                position: style.position,
                display: style.display,
                visibility: style.visibility,
                overflowY: style.overflowY,
                clientHeight: element.clientHeight,
                scrollHeight: element.scrollHeight,
                scrollTop: element.scrollTop,
                className: element.className,
              };
            };
            return {
              viewport: { width: innerWidth, height: innerHeight },
              dialog: describe('#addSignatureDialog'),
              container: describe('#addSignatureContainer'),
              actionContainer: describe('#addSignatureActionContainer'),
              actionGroup: describe('#addSignatureActionContainer > .dialogButtonsGroup'),
              addButton: describe('#addSignatureAddButton'),
            };
          });
          const hostState = await page.locator('#canvas-container-sign').evaluate((container) => {
            const iframe = container.querySelector('iframe');
            const describe = (element) => {
              if (!element) return null;
              const bounds = element.getBoundingClientRect();
              const style = getComputedStyle(element);
              return {
                rect: { x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height },
                position: style.position,
                overflow: style.overflow,
                display: style.display,
                visibility: style.visibility,
              };
            };
            return {
              viewport: { width: innerWidth, height: innerHeight, scrollY },
              container: describe(container),
              iframe: describe(iframe),
            };
          });
          throw new Error(`Signature action remained outside the viewport: ${JSON.stringify(signatureState)}; host=${JSON.stringify(hostState)}; ${error instanceof Error ? error.message : String(error)}`);
        });
        await frame.locator('#addSignatureDialog[open]').waitFor({ state: 'detached', timeout: 30_000 });
        await frame.locator('.page').first().click({ position: { x: 80, y: 80 } });
        await page.locator('#flatten-signature-toggle').setChecked(flattened);

        const output = await clickAndReadDownload(page, '#process-btn');
        assert.match(await pdfText(output), /SIGN SOURCE/, 'signed output should preserve the exact source page text');
        const document = await readPdfJs(output);
        try {
          const signedPage = await document.getPage(1);
          const annotations = await signedPage.getAnnotations();
          if (flattened) {
            assert.equal(annotations.length, 0, 'flattening should merge the signature into page content');
            const operators = await signedPage.getOperatorList();
            assert.ok(
              operators.fnArray.length > sourceOperatorCount,
              'the flattened output should add signature drawing operations to the source page',
            );
          } else {
            const annotationsWithAppearance = annotations.filter((annotation) => annotation.hasAppearance);
            const annotationSummary = annotations.map((annotation) => ({
              type: annotation.annotationType,
              id: annotation.id,
              contents: annotation.contents,
              alternativeText: annotation.alternativeText,
              hasAppearance: annotation.hasAppearance,
              rect: annotation.rect,
            }));
            assert.equal(
              annotationsWithAppearance.length,
              1,
              `${option.mode} signature should export exactly one annotation with its appearance; got ${JSON.stringify(annotationSummary)}`,
            );
          }
        } finally {
          await document.destroy();
        }
      });
    }
  }
});

test('BentoPDF Sign PDF explains a non-PDF input before creating a signature viewer', { timeout }, async () => {
  const downloads = [];
  await withPage('/pdf/sign-pdf', async (page) => {
    page.on('download', (download) => downloads.push(download.suggestedFilename()));
    await page.locator('#file-input').setInputFiles({
      name: 'lane-b-not-a-pdf.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from('this is not a PDF'),
    });
    await page.locator('#alert-modal:not(.hidden)').waitFor({ state: 'visible', timeout: 30_000 });
    assert.equal(await page.locator('#alert-title').innerText(), 'Invalid File');
    assert.equal(await page.locator('#alert-message').innerText(), 'Please select a PDF file.');
    assert.deepEqual(downloads, [], 'invalid input must not produce a signed file');
  });
});

test('BentoPDF Digital Signature rejects an incorrect PFX password and writes visible signatures on each page option', { timeout: 1_200_000 }, async () => {
  const source = await createPdf({
    markers: ['DIGITAL SIGNATURE PAGE ONE', 'DIGITAL SIGNATURE PAGE TWO'],
    pageSizes: [[300, 400], [300, 400]],
  });
  const certificate = createDigitalSigningCertificate();
  const cases = [
    {
      format: 'pem',
      visible: false,
      reason: 'LANE B APPROVAL',
      location: 'Cuiaba',
      contact: 'lane-b@example.test',
    },
    { format: 'pem', page: '0', fallback: true },
    { format: 'pfx', page: '0', imageType: 'image/png', text: 'VISIBLE FIRST PAGE', rejectWrongPassword: true },
    { format: 'pem', page: 'last', imageType: 'image/jpeg', text: 'VISIBLE LAST PAGE' },
    { format: 'pfx', page: 'all', imageType: 'image/webp', text: 'VISIBLE ALL PAGES' },
    { format: 'pem', page: 'custom', customPage: '2', imageType: 'image/png', text: 'VISIBLE CUSTOM PAGE' },
  ];

  for (const item of cases) {
    await withPage('/pdf/digital-sign-pdf', async (page) => {
      await page.locator('#file-input').setInputFiles({
        name: 'lane-b-digital-signature.pdf',
        mimeType: 'application/pdf',
        buffer: source,
      });
      await page.locator('#certificate-section:not(.hidden)').waitFor({ state: 'visible', timeout: 30_000 });
      const certBytes = item.format === 'pem' ? certificate.pem : certificate.pfx;
      await page.locator('#cert-input').setInputFiles({
        name: `lane-b-signer.${item.format}`,
        mimeType: item.format === 'pem' ? 'application/x-pem-file' : 'application/x-pkcs12',
        buffer: certBytes,
      });
      if (item.format === 'pfx') {
        await page.locator('#cert-password-section:not(.hidden)').waitFor({ state: 'visible', timeout: 30_000 });
        if (item.rejectWrongPassword) {
          const status = page.locator('#cert-status');
          const initialStatus = (await status.innerText()).trim();
          await page.locator('#cert-password').fill('incorrect-lane-b-password');
          await page.waitForFunction((previousStatus) => {
            const element = document.querySelector('#cert-status');
            return element?.classList.contains('text-red-400') && element.textContent?.trim() !== previousStatus;
          }, initialStatus, { timeout: 30_000 });
          const passwordError = (await status.innerText()).trim();
          assert.match(passwordError, /incorrect|wrong|invalid|incorret|inválid/i, 'an incorrect certificate password should show a clear password error');
          assert.equal(await page.locator('#signature-options').isVisible(), false, 'an invalid password should not enable signing');
          assert.equal(await page.locator('#process-btn').isVisible(), false, 'an invalid password should not offer a signing result');
        }
        await page.locator('#cert-password').fill(certificate.password);
      }
      await page.locator('#cert-info:not(.hidden)').waitFor({ state: 'visible', timeout: 30_000 });
      assert.match(await page.locator('#cert-subject').innerText(), /LANE B TEST SIGNER/);
      await page.locator('#signature-options:not(.hidden)').waitFor({ state: 'visible', timeout: 30_000 });
      await page.locator('#sign-reason').fill(item.reason || 'LANE B TEST SIGNING');
      await page.locator('#sign-location').fill(item.location || 'Cuiaba');
      await page.locator('#sign-contact').fill(item.contact || 'lane-b@example.test');

      if (item.visible !== false) {
        const visibleSignatureToggle = page.locator('#enable-visible-sig');
        await visibleSignatureToggle.focus();
        if (!(await visibleSignatureToggle.isChecked())) await visibleSignatureToggle.press('Space');
        assert.equal(await visibleSignatureToggle.isChecked(), true, 'visible signature placement should be enabled');
        await page.locator('#visible-sig-options:not(.hidden)').waitFor({ state: 'visible', timeout: 30_000 });
        await page.locator('#sig-page').selectOption(item.page);
        if (item.customPage) await page.locator('#sig-custom-page').fill(item.customPage);
        await page.locator('#sig-x').fill('18');
        await page.locator('#sig-y').fill('26');
        await page.locator('#sig-width').fill('170');
        await page.locator('#sig-height').fill('76');
        if (item.imageType) {
          const image = await createRasterImage(page, item.imageType, ['#e42615', '#00ff00', '#0000ff', '#ffffff'], 16);
          const imageExtension = item.imageType === 'image/jpeg' ? 'jpg' : item.imageType === 'image/webp' ? 'webp' : 'png';
          await page.locator('#sig-image-input').setInputFiles({
            name: `lane-b-visible-signature.${imageExtension}`,
            mimeType: item.imageType,
            buffer: Buffer.from(image),
          });
          await page.locator('#sig-image-preview:not(.hidden)').waitFor({ state: 'visible', timeout: 30_000 });
        }
        if (item.text) {
          const signatureTextToggle = page.locator('#enable-sig-text');
          await signatureTextToggle.focus();
          if (!(await signatureTextToggle.isChecked())) await signatureTextToggle.press('Space');
          assert.equal(await signatureTextToggle.isChecked(), true, 'visible signature text should be enabled');
          await page.locator('#sig-text-options:not(.hidden)').waitFor({ state: 'visible', timeout: 30_000 });
          await page.locator('#sig-text').fill(item.text);
          await page.locator('#sig-text-color').evaluate((input) => {
            input.value = '#e42615';
            input.dispatchEvent(new Event('input', { bubbles: true }));
            input.dispatchEvent(new Event('change', { bubbles: true }));
          });
          await page.locator('#sig-text-size').fill('16');
        }
      }

      const output = await clickAndReadDownloadOrReportAlert(page, '#process-btn');
      const pageTexts = await pdfPageTexts(output);
      assert.equal(pageTexts.length, 2, 'digital signing should preserve both source pages');
      assert.match(pageTexts[0], /DIGITAL SIGNATURE PAGE ONE/);
      assert.match(pageTexts[1], /DIGITAL SIGNATURE PAGE TWO/);

      const bytes = Buffer.from(output);
      const raw = bytes.toString('latin1');
      const byteRange = /\/ByteRange\s*\[\s*(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s*\]/.exec(raw);
      assert.ok(byteRange, 'the output should contain a parseable digital-signature ByteRange');
      const [start, firstLength, secondStart, secondLength] = byteRange.slice(1).map(Number);
      assert.equal(start, 0);
      assert.ok(firstLength > 0 && secondStart > firstLength);
      assert.equal(secondStart + secondLength, bytes.length, 'the signature ByteRange should cover the full PDF');
      const contents = /\/Contents\s*<([0-9a-f]+)>/i.exec(raw)?.[1];
      assert.ok(contents && contents.length > 100, 'the PDF should contain a non-empty CMS signature');
      assert.equal(Buffer.from(contents, 'hex')[0], 0x30, 'the CMS signature should start with an ASN.1 sequence');

      if (item.visible !== false) {
        const visiblePages = item.page === 'all' ? [0, 1] : item.page === 'last' || item.customPage === '2' ? [1] : [0];
        const signed = await PDFDocument.load(output);
        for (let pageIndex = 0; pageIndex < pageTexts.length; pageIndex += 1) {
          const page = signed.getPages()[pageIndex];
          const annotations = page.node.Annots()?.asArray() ?? [];
          const signatureWidget = annotations
            .map((reference) => signed.context.lookup(reference))
            .find((annotation) => String(annotation?.get?.(PDFName.of('Subtype'))) === '/Widget');
          const appearance = signatureWidget?.get?.(PDFName.of('AP'));
          const normalAppearance = appearance
            ? signed.context.lookup(appearance)?.get?.(PDFName.of('N'))
            : null;
          const changedPixels = countChangedPixels(
            await rasterizePdfPage(source, pageIndex + 1),
            await rasterizePdfPage(output, pageIndex + 1),
          );
          if (visiblePages.includes(pageIndex)) {
            assert.ok(normalAppearance, `page ${pageIndex + 1} should contain the selected signature appearance`);
            assert.ok(changedPixels > 10, `page ${pageIndex + 1} should visibly render its selected signature`);
          } else {
            assert.ok(changedPixels <= 10, `page ${pageIndex + 1} should not render a signature outside the selected page range`);
          }
        }
      }
    });
  }
});

test('BentoPDF Deskew detects three degrees and honors every threshold and DPI option', { timeout: 1_200_000 }, async () => {
  const settings = [
    { threshold: '0.1', dpi: '100' },
    { threshold: '0.5', dpi: '150' },
    { threshold: '1.0', dpi: '200' },
    { threshold: '2.0', dpi: '300' },
  ];

  await withPage('/pdf/deskew-pdf', async (page) => {
    const fixture = await createDeskewScanPdf(page);
    await upload(page, 'lane-b-tilted-scan.pdf', fixture);
    await page.locator('#deskew-options:not(.hidden)').waitFor({ state: 'visible', timeout: 30_000 });

    for (const setting of settings) {
      await page.locator('#deskew-threshold').selectOption(setting.threshold);
      await page.locator('#deskew-dpi').selectOption(setting.dpi);
      const output = await clickAndReadDownload(page, '#process-btn');
      assert.equal(await page.locator('#result-total').innerText(), '1', 'deskew should report the single input page');
      assert.equal(await page.locator('#result-corrected').innerText(), '1', `${setting.threshold} degree threshold should correct a three-degree skew`);
      const detectedAngle = Number(/(-?\d+(?:\.\d+)?)°/.exec(await page.locator('#angles-list').innerText())?.[1]);
      assert.ok(Number.isFinite(detectedAngle) && Math.abs(Math.abs(detectedAngle) - 3) <= 1, `OpenCV should detect about three degrees at ${setting.dpi} DPI, got ${detectedAngle}`);

      const document = await readPdf(output);
      assert.equal(document.getPageCount(), 1, 'deskew should preserve one page');
      const { width, height } = document.getPage(0).getSize();
      assert.equal(width, 612);
      assert.equal(height, 792);
      assert.ok((await pdfImageDraws(output)).length > 0, 'deskew output should contain rasterized page content');
      assert.equal((await pdfPageTexts(output))[0], '', 'deskew output should not claim to preserve selectable source text');
      const raster = await rasterizePdfPage(output);
      const outputSkew = estimateRasterTextSkew(raster);
      assert.ok(outputSkew.darkPixels > 500, 'the converted scan should retain its known text marker pixels');
      assert.ok(Math.abs(outputSkew.angle) <= 1, `the output text baseline should be horizontal within one degree, got ${outputSkew.angle} degrees`);
      await page.locator('#alert-ok').click();
    }
  });

  await withPage('/pdf/deskew-pdf', async (page) => {
    await upload(page, 'lane-b-corrupt-deskew.pdf', corruptPdf);
    await page.locator('#deskew-options:not(.hidden)').waitFor({ state: 'visible', timeout: 30_000 });
    await page.locator('#process-btn').click();
    await page.locator('#alert-modal:not(.hidden)').waitFor({ state: 'visible', timeout: 120_000 });
    assert.equal(await page.locator('#alert-title').innerText(), 'Error');
    assert.match(await page.locator('#alert-message').innerText(), /^Failed to deskew PDF:/);
    assert.equal(await page.locator('#results-area').isVisible(), false, 'an unreadable PDF should not report a successful deskew result');
  });
});

test('BentoPDF PSD to PDF preserves each RGB quadrant and multiple pages', { timeout: 600_000 }, async () => {
  const files = [
    { name: 'lane-b-psd-square.psd', buffer: createPsdFixture(64, 64) },
    { name: 'lane-b-psd-portrait.psd', buffer: createPsdFixture(32, 48) },
  ];
  await withPage('/pdf/psd-to-pdf', async (page) => {
    await page.locator('#file-input').setInputFiles(
      files.map((file) => ({ name: file.name, mimeType: 'image/vnd.adobe.photoshop', buffer: file.buffer })),
    );
    await page.locator('#process-btn').waitFor({ state: 'visible', timeout: 30_000 });
    const output = await clickAndReadDownload(page, '#process-btn');
    const document = await readPdfJs(output);
    try {
      assert.equal(document.numPages, files.length, 'each input PSD should become one PDF page');
      for (let index = 0; index < files.length; index += 1) {
        const pdfPage = await document.getPage(index + 1);
        const expected = index === 0 ? [48, 48] : [24, 36];
        assert.equal(pdfPage.getViewport({ scale: 1 }).width, expected[0]);
        assert.equal(pdfPage.getViewport({ scale: 1 }).height, expected[1]);
        assert.ok((await pdfImageDraws(output, index + 1)).length > 0, `PSD page ${index + 1} should contain its converted image`);
        const raster = await rasterizePdfPage(output, index + 1);
        const samples = [
          [0.25, 0.25],
          [0.75, 0.25],
          [0.25, 0.75],
          [0.75, 0.75],
        ].map(([xFraction, yFraction]) => {
          const x = Math.min(raster.width - 1, Math.floor(raster.width * xFraction));
          const y = Math.min(raster.height - 1, Math.floor(raster.height * yFraction));
          const offset = (y * raster.width + x) * 3;
          return [...raster.pixels.subarray(offset, offset + 3)];
        });
        const expectedColors = [[255, 0, 0], [0, 255, 0], [0, 0, 255], [255, 255, 255]];
        for (let colorIndex = 0; colorIndex < expectedColors.length; colorIndex += 1) {
          const actualColor = samples[colorIndex];
          const expectedColor = expectedColors[colorIndex];
          assert.ok(
            actualColor.every((channel, channelIndex) => Math.abs(channel - expectedColor[channelIndex]) <= 1),
            `PSD page ${index + 1} should preserve source color ${colorIndex + 1} within one RGB level: expected ${expectedColor}, got ${actualColor}`,
          );
        }
      }
    } finally {
      await document.destroy();
    }
  });

  await withPage('/pdf/psd-to-pdf', async (page) => {
    await page.locator('#file-input').setInputFiles({
      name: 'lane-b-corrupt.psd',
      mimeType: 'image/vnd.adobe.photoshop',
      buffer: Buffer.from('not a PSD'),
    });
    await page.locator('#process-btn').waitFor({ state: 'visible', timeout: 30_000 });
    await page.locator('#process-btn').click();
    await page.locator('#alert-modal:not(.hidden)').waitFor({ state: 'visible', timeout: 120_000 });
    assert.equal(await page.locator('#alert-title').innerText(), 'Error');
    assert.match(await page.locator('#alert-message').innerText(), /An error occurred during conversion/);
  });
});

test('BentoPDF PDF Editor preserves source annotations and saves a comment', { timeout: 600_000 }, async () => {
  const markers = ['PDF EDITOR PAGE ONE', 'PDF EDITOR PAGE TWO'];
  const comment = 'LANE B COMMENT';
  const sourceNote = 'SOURCE TEXT NOTE';
  const sourceHighlight = 'SOURCE HIGHLIGHT';
  const sourceLink = 'https://example.test/source-link';
  const source = await PDFDocument.load(await createPdf({ markers }));
  const annotation = (extra) => source.context.register(source.context.obj({
    Type: 'Annot',
    Rect: [180, 100, 250, 125],
    ...extra,
  }));
  source.getPage(0).node.set(PDFName.of('Annots'), source.context.obj([
    annotation({
      Subtype: 'Link',
      Rect: [180, 280, 250, 305],
      A: { Type: 'Action', S: 'URI', URI: PDFString.of(sourceLink) },
    }),
    annotation({
      Subtype: 'Highlight',
      Rect: [100, 200, 200, 220],
      QuadPoints: [100, 220, 200, 220, 100, 200, 200, 200],
      C: [1, 1, 0],
      Contents: PDFString.of(sourceHighlight),
    }),
    annotation({ Subtype: 'Text', Contents: PDFString.of(sourceNote) }),
  ]));
  const fixture = Buffer.from(await source.save({ useObjectStreams: false }));
  await withPage('/pdf/edit-pdf', async (page) => {
    await upload(page, 'lane-b-editor.pdf', fixture);
    await page.locator('#embed-pdf-wrapper:not(.hidden)').waitFor({ state: 'visible', timeout: 180_000 });
    await page.waitForFunction(() => {
      const entry = document.querySelector('#file-display-area > div');
      return entry && !entry.hasAttribute('data-pending-name');
    }, null, { timeout: 180_000 });
    await page.locator('#download-edited-pdf:not(.hidden)').waitFor({ state: 'visible', timeout: 120_000 });
    await page.getByRole('button', { name: 'Search', exact: true }).waitFor({ state: 'visible', timeout: 30_000 });
    await page.getByRole('button', { name: 'Annotate', exact: true }).click();
    const noteTool = page.locator('#embed-pdf-container [data-epdf-i="add-comment"] button');
    await noteTool.waitFor({ state: 'visible', timeout: 30_000 });
    await noteTool.click();
    const firstPageSurface = page.locator(
      '#embed-pdf-container [data-viewer-surface] [data-page-index="0"][data-document-id]',
    ).first();
    await firstPageSurface.waitFor({ state: 'visible', timeout: 30_000 });
    await firstPageSurface.click({ position: { x: 60, y: 60 } });
    const commentPanelButton = page.locator(
      '#embed-pdf-container [data-epdf-i="comment-button"] button',
    ).first();
    await commentPanelButton.waitFor({ state: 'visible', timeout: 30_000 });
    await commentPanelButton.click();
    const commentEditor = page.locator('#embed-pdf-container input[placeholder="Add comment..."]');
    await commentEditor.waitFor({ state: 'visible', timeout: 30_000 });
    await commentEditor.fill(comment);
    await commentEditor.press('Enter');
    await page.getByText(comment, { exact: true }).waitFor({ state: 'visible', timeout: 30_000 });

    const output = await clickAndReadDownload(page, '#download-edited-pdf');
    await assertPageMarkers(output, markers);
    const edited = await PDFDocument.load(output);
    const annotations = edited.getPages()[0].node.Annots()?.asArray() ?? [];
    const exported = annotations
      .map((annotation) => edited.context.lookup(annotation))
      .filter(Boolean);
    const subtype = (annotation) => String(annotation.get(PDFName.of('Subtype')));
    const contents = (annotation) => {
      const value = annotation.get(PDFName.of('Contents'));
      return value instanceof PDFString || value instanceof PDFHexString ? value.decodeText() : '';
    };
    const links = exported.filter((annotation) => subtype(annotation) === '/Link');
    const highlights = exported.filter((annotation) => subtype(annotation) === '/Highlight');
    const notes = exported.filter((annotation) => subtype(annotation) === '/Text');
    assert.ok(
      notes.some((annotation) => contents(annotation) === comment),
      `expected PDF note annotation ${comment}; got ${JSON.stringify(notes.map(contents))}`,
    );
    assert.equal(links.length, 1, 'the source link annotation should survive the edit');
    const action = links[0].get(PDFName.of('A'));
    const uri = action?.get(PDFName.of('URI'));
    assert.ok(uri instanceof PDFString || uri instanceof PDFHexString);
    assert.equal(uri.decodeText(), sourceLink);
    assert.equal(highlights.length, 1, 'the source highlight annotation should survive the edit');
    assert.equal(contents(highlights[0]), sourceHighlight);
    assert.deepEqual(
      notes.map(contents).sort(),
      [comment, sourceNote].sort(),
      'the source text note and the new comment should both survive the edit',
    );
  });
});

test('BentoPDF PDF Editor saves text markup and freehand ink annotations', { timeout: 600_000 }, async () => {
  const { bytes, pageSize, lines } = await createEditorLinesPdf();
  await withPage('/pdf/edit-pdf', async (page) => {
    await upload(page, 'lane-b-editor-markup.pdf', bytes);
    await waitForEditorReady(page);
    await page.getByRole('button', { name: 'Annotate', exact: true }).click();
    const surface = page.locator(
      '#embed-pdf-container [data-viewer-surface] [data-page-index="0"][data-document-id]',
    ).first();
    await surface.waitFor({ state: 'visible', timeout: 30_000 });
    const tool = async (id) => {
      const button = page.locator(`#embed-pdf-container [data-epdf-i="${id}"] button`);
      await button.waitFor({ state: 'visible', timeout: 30_000 });
      await button.click();
    };
    const selectLine = async (baseline) => {
      await dragPdf(page, surface, pageSize, { x: 20, y: baseline + 13 }, { x: 300, y: baseline - 3 }, 10);
    };
    const markupLine = async (id, baseline) => {
      await tool(id);
      await selectLine(baseline);
      await dismissAnnotationSelection(page, surface, pageSize, () => tool(id));
    };
    const drawInk = async (id, from, to) => {
      await tool(id);
      await dragPdf(page, surface, pageSize, from, to, 12);
      await dismissAnnotationSelection(page, surface, pageSize, () => tool(id));
    };
    await markupLine('add-highlight', 430);
    await markupLine('add-underline', 390);
    await markupLine('add-strikeout', 350);
    await markupLine('add-squiggly', 310);
    await drawInk('add-ink', { x: 50, y: 180 }, { x: 160, y: 160 });
    await drawInk('add-ink-highlighter', { x: 50, y: 140 }, { x: 160, y: 120 });

    const output = await clickAndReadDownload(page, '#download-edited-pdf');
    const { subtypes } = await editorAnnotations(output);
    const count = (subtype) => subtypes.filter((value) => value === subtype).length;
    assert.equal(count('/Highlight'), 1, `expected one highlight annotation; got ${JSON.stringify(subtypes)}`);
    assert.equal(count('/Underline'), 1, `expected one underline annotation; got ${JSON.stringify(subtypes)}`);
    assert.equal(count('/StrikeOut'), 1, `expected one strikeout annotation; got ${JSON.stringify(subtypes)}`);
    assert.equal(count('/Squiggly'), 1, `expected one squiggly annotation; got ${JSON.stringify(subtypes)}`);
    assert.ok(count('/Ink') >= 2, `expected pen and highlighter ink annotations; got ${JSON.stringify(subtypes)}`);
    const text = (await pdfPageTexts(output))[0];
    for (const [line] of lines) {
      assert.ok(text.includes(line), `the edited PDF should retain source line ${line}; got ${JSON.stringify(text)}`);
    }
  });
});

test('BentoPDF PDF Editor draws shapes, inserts text, stamps an image, and applies a redaction', { timeout: 600_000 }, async () => {
  const { bytes, pageSize } = await createEditorLinesPdf();
  await withPage('/pdf/edit-pdf', async (page) => {
    await markStep(page, 'shapes: upload edited document');
    await upload(page, 'lane-b-editor-shapes.pdf', bytes);
    await waitForEditorReady(page);
    await markStep(page, 'shapes: open Annotate mode');
    await page.getByRole('button', { name: 'Annotate', exact: true }).click();
    const surface = page.locator(
      '#embed-pdf-container [data-viewer-surface] [data-page-index="0"][data-document-id]',
    ).first();
    await surface.waitFor({ state: 'visible', timeout: 30_000 });
    const tool = async (id) => {
      await markStep(page, `shapes: click tool ${id}`);
      const button = page.locator(`#embed-pdf-container [data-epdf-i="${id}"] button`);
      await button.waitFor({ state: 'visible', timeout: 30_000 });
      await button.click();
    };

    await markStep(page, 'shapes: create free text annotation');
    await tool('add-text');
    await clickPdf(page, surface, pageSize, { x: 30, y: 100 });
    const editor = page.locator('#embed-pdf-container [contenteditable="true"]');
    await editor.waitFor({ state: 'visible', timeout: 30_000 });
    await editor.fill('LANE B EDITOR TEXT');
    await editor.evaluate((node) => node.blur());
    await tool('add-text');
    await markStep(page, 'shapes: dismiss free text selection');
    await clickPdf(page, surface, pageSize, { x: 370, y: 20 });
    await expect(editor).toHaveCount(0, { timeout: 30_000 });

    await markStep(page, 'shapes: insert image stamp');
    await tool('add-stamp');
    const chooserPromise = page.waitForEvent('filechooser', { timeout: 30_000 });
    await clickPdf(page, surface, pageSize, { x: 200, y: 60 });
    const chooser = await chooserPromise;
    await chooser.setFiles({
      name: 'lane-b-editor-stamp.png',
      mimeType: 'image/png',
      buffer: createQuadrantPng(16),
    });
    await dismissAnnotationSelection(page, surface, pageSize, () => tool('add-stamp'), 'add-stamp');

    const drawShape = async (id, from, to) => {
      await markStep(page, `shapes: draw ${id}`);
      await tool(id);
      await dragPdf(page, surface, pageSize, from, to, 8);
      await dismissAnnotationSelection(page, surface, pageSize, () => tool(id), id);
    };
    await markStep(page, 'shapes: open Shapes tab');
    await page.getByRole('button', { name: 'Shapes', exact: true }).click();
    await drawShape('add-rectangle', { x: 220, y: 195 }, { x: 280, y: 150 });
    await drawShape('add-circle', { x: 300, y: 195 }, { x: 360, y: 150 });
    await drawShape('add-line', { x: 220, y: 120 }, { x: 280, y: 105 });
    await drawShape('add-arrow', { x: 300, y: 120 }, { x: 360, y: 105 });

    await markStep(page, 'shapes: draw redaction');
    await page.getByRole('button', { name: 'Redact', exact: true }).click();
    await tool('redact');
    await dragPdf(page, surface, pageSize, { x: 15, y: 290 }, { x: 300, y: 245 }, 8);
    await page.waitForTimeout(500);

    await markStep(page, 'shapes: confirm redaction download');
    const downloadPromise = page.waitForEvent('download', { timeout: 120_000 });
    await page.locator('#download-edited-pdf').click();
    const dialog = page.getByRole('dialog');
    await dialog.waitFor({ state: 'visible', timeout: 30_000 });
    assert.equal(await dialog.locator('#edit-pdf-confirm-title').innerText(), 'Apply redactions?');
    assert.match(await dialog.innerText(), /1 redaction mark/);
    await dialog.getByRole('button', { name: 'Apply and download', exact: true }).click();
    const download = await downloadPromise;
    await markStep(page, 'shapes: verify downloaded PDF');
    assert.equal(await download.failure(), null, 'the redacted PDF download should complete');
    const downloadPath = await download.path();
    assert.ok(downloadPath, 'Playwright should expose the redacted PDF download');
    const output = await readFile(downloadPath);

    const { subtypes } = await editorAnnotations(output);
    const count = (subtype) => subtypes.filter((value) => value === subtype).length;
    assert.ok(count('/Square') >= 1, `expected a rectangle annotation; got ${JSON.stringify(subtypes)}`);
    assert.ok(count('/Circle') >= 1, `expected a circle annotation; got ${JSON.stringify(subtypes)}`);
    assert.ok(count('/Line') >= 2, `expected line and arrow annotations; got ${JSON.stringify(subtypes)}`);
    assert.ok(count('/Stamp') >= 1, `expected the inserted image stamp annotation; got ${JSON.stringify(subtypes)}`);
    assert.equal(count('/Redact'), 0, `the applied redaction mark should be removed; got ${JSON.stringify(subtypes)}`);
    const text = (await pdfPageTexts(output))[0];
    assert.match(text, /LANE B HIGHLIGHT ME/, 'the source page text should remain visible');
    assert.match(text, /LANE B KEEP ME/, 'text outside the redaction should remain visible');
    assert.match(text, /LANE B EDITOR TEXT/, 'inserted text should be flattened into the exported page text');
    assert.doesNotMatch(text, /LANE B REDACT ME/, 'the redacted source text should be removed from the output');
  });
});

test('BentoPDF PDF Editor search honors both flags and switches between open document tabs', { timeout: 600_000 }, async () => {
  const searchFixture = await createPdf({ markers: ['LANE B SEARCH ALPHA', 'LANE B SEARCH BETA'] });
  await withPage('/pdf/edit-pdf', async (page) => {
    await markStep(page, 'search: upload search fixture');
    await upload(page, 'lane-b-editor-search.pdf', searchFixture);
    await waitForEditorReady(page);
    await markStep(page, 'search: open search panel');
    await page.getByRole('button', { name: 'Search', exact: true }).click();
    const searchInput = page.locator('#embed-pdf-container input[placeholder="Search"]');
    await searchInput.waitFor({ state: 'visible', timeout: 30_000 });
    await markStep(page, 'search: initial SEARCH results');
    await searchInput.fill('SEARCH');
    await page.getByText('2 results found', { exact: true }).waitFor({ state: 'visible', timeout: 30_000 });
    await page.getByText('Page 1', { exact: true }).first().waitFor({ state: 'visible', timeout: 30_000 });
    await page.getByText('Page 2', { exact: true }).first().waitFor({ state: 'visible', timeout: 30_000 });

    await markStep(page, 'search: case-sensitive lowercase gives zero');
    await page.getByLabel('Case sensitive').check();
    await searchInput.fill('');
    await searchInput.fill('search');
    await page.getByText('0 results found', { exact: true }).waitFor({ state: 'visible', timeout: 30_000 });
    await markStep(page, 'search: case-insensitive uppercase gives two');
    await page.getByLabel('Case sensitive').uncheck();
    await searchInput.fill('SEARCH');
    await page.getByText('2 results found', { exact: true }).waitFor({ state: 'visible', timeout: 30_000 });

    await markStep(page, 'search: whole-word partial gives zero');
    await page.getByLabel('Whole word').check();
    await searchInput.fill('SEARC');
    await page.getByText('0 results found', { exact: true }).waitFor({ state: 'visible', timeout: 30_000 });
    await markStep(page, 'search: whole-word full gives two');
    await searchInput.fill('SEARCH');
    await page.getByText('2 results found', { exact: true }).waitFor({ state: 'visible', timeout: 30_000 });
  });

  const first = await createPdf({ markers: ['LANE B TAB ONE'] });
  const second = await createPdf({ markers: ['LANE B TAB TWO'] });
  await withPage('/pdf/edit-pdf', async (page) => {
    await markStep(page, 'tabs: upload two PDFs');
    await uploadMany(page, [
      { name: 'lane-b-tabs-one.pdf', bytes: first },
      { name: 'lane-b-tabs-two.pdf', bytes: second },
    ]);
    await waitForEditorReady(page);
    const tabs = page.locator('#embed-pdf-container [role="tab"]');
    await markStep(page, 'tabs: expect two tabs');
    await expect(tabs).toHaveCount(2, { timeout: 60_000 });
    assert.equal(await tabs.count(), 2, 'both uploaded PDFs should open as document tabs');
    assert.match(await tabs.nth(0).innerText(), /0_lane-b-tabs-one\.pdf/);
    assert.match(await tabs.nth(1).innerText(), /1_lane-b-tabs-two\.pdf/);
    assert.equal(await tabs.nth(0).getAttribute('aria-selected'), 'true', 'the first uploaded PDF should start active');
    assert.equal(await tabs.nth(1).getAttribute('aria-selected'), 'false', 'the second uploaded PDF should start inactive');

    await markStep(page, 'tabs: select and export second tab');
    await tabs.nth(1).click();
    await expect(tabs.nth(1)).toHaveAttribute('aria-selected', 'true', { timeout: 30_000 });
    const secondExport = await clickAndReadDownload(page, '#download-edited-pdf');
    await assertPageMarkers(secondExport, ['LANE B TAB TWO']);
    assert.ok(!(await pdfText(secondExport)).includes('TAB ONE'), 'exporting the second tab should not include the first tab content');

    await markStep(page, 'tabs: close active second tab');
    const closeSecond = page
      .getByRole('tab', { name: /1_lane-b-tabs-two\.pdf/ })
      .getByRole('button', { name: 'Close 1_lane-b-tabs-two.pdf' });
    await closeSecond.click();
    await markStep(page, 'tabs: expect one viewer tab after close');
    await expect(tabs).toHaveCount(1, { timeout: 30_000 });
    await markStep(page, 'tabs: expect one file entry after close');
    await expect(page.locator('#file-display-area > div')).toHaveCount(1, { timeout: 30_000 });
    assert.equal(await tabs.count(), 1, 'closing one tab should leave the other PDF open');
    assert.match(await tabs.nth(0).innerText(), /0_lane-b-tabs-one\.pdf/);
    assert.equal(await tabs.nth(0).getAttribute('aria-selected'), 'true', 'the remaining PDF should become active');
    await markStep(page, 'tabs: export remaining first tab');
    const firstExport = await clickAndReadDownload(page, '#download-edited-pdf');
    await assertPageMarkers(firstExport, ['LANE B TAB ONE']);
  });
});

test('BentoPDF PDF Editor explains a non-PDF file before opening the viewer', { timeout }, async () => {
  await withPage('/pdf/edit-pdf', async (page) => {
    await page.locator('#file-input').setInputFiles({
      name: 'lane-b-not-a-pdf.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from('this is not a PDF'),
    });
    await page.locator('#alert-modal:not(.hidden)').waitFor({ state: 'visible', timeout: 30_000 });
    assert.equal(await page.locator('#alert-title').innerText(), 'Invalid File');
    assert.equal(await page.locator('#alert-message').innerText(), 'Please upload a valid PDF file.');
    assert.equal(await page.locator('#embed-pdf-wrapper:not(.hidden)').count(), 0, 'invalid input should not initialize the viewer');
  });
});

test('BentoPDF Edit PDF Text replaces all matching text on every page', { timeout: 600_000 }, async () => {
  const oldText = 'LANE B OLD TEXT';
  const newText = 'LANE B EDITED';
  const fixture = await createPdf({ markers: [oldText, oldText] });
  await withPage('/pdf/edit-pdf-text', async (page) => {
    await upload(page, 'lane-b-edit-text.pdf', fixture);
    await page.locator('#text-editor-app:not([hidden])').waitFor({ state: 'visible', timeout: 180_000 });
    await page.locator('#find').click();
    await page.locator('#findText').fill(oldText);
    await page.locator('#replText').fill(newText);
    await page.locator('#replAll').click();
    await page.waitForFunction(() => {
      const save = document.querySelector('#save');
      return save instanceof HTMLButtonElement && !save.disabled;
    }, undefined, { timeout: 30_000 });
    const output = await clickAndReadDownload(page, '#save');
    const text = await pdfText(output);
    await assertPageMarkers(output, [newText, newText]);
    assert.equal(
      text.split(newText).length - 1,
      2,
      `replace all should update both pages, got ${JSON.stringify(text)}`,
    );
    assert.ok(!text.includes(oldText), `did not expect ${oldText} in ${JSON.stringify(text)}`);
  });
});

test('BentoPDF Edit PDF Text explains an unreadable PDF', { timeout }, async () => {
  await withPage('/pdf/edit-pdf-text', async (page) => {
    await upload(page, 'lane-b-corrupt-edit-text.pdf', corruptPdf);
    const toast = page.locator('#toast');
    await toast.waitFor({ state: 'visible', timeout: 30_000 });
    assert.ok((await toast.innerText()).trim(), 'the editor should explain why the unreadable PDF did not open');
    assert.equal(await page.locator('#pageLabel').innerText(), '– / –', 'an unreadable PDF should not load a page');
    assert.equal(await page.locator('#save').isEnabled(), false, 'an unreadable PDF should not enable saving');
  });
});

test('BentoPDF OCR PDF preserves exact scan text across every resolution and recognition option', { timeout: 900_000 }, async () => {
  const sourceText = 'LANE B OCR 123';
  const lettersText = 'LANE B OCR';
  const numbersText = '1234567890';
  const cases = [
    { name: 'English language', languages: ['eng'], expected: sourceText },
    { name: 'Portuguese language', languages: ['por'], expected: sourceText },
    { name: 'combined languages', languages: ['eng', 'por'], expected: sourceText },
    { name: 'standard resolution', resolution: '2.0', expected: sourceText },
    { name: 'high resolution', resolution: '3.0', expected: sourceText },
    { name: 'ultra resolution', resolution: '4.0', expected: sourceText },
    { name: 'binarize off', binarize: false, expected: sourceText },
    { name: 'binarize on', binarize: true, expected: sourceText },
    { name: 'full fonts off', fullFonts: false, expected: sourceText },
    { name: 'full fonts on', fullFonts: true, expected: sourceText },
    { name: 'no whitelist', whitelist: '', expected: sourceText },
    { name: 'alphanumeric whitelist', whitelist: 'alphanumeric', expected: sourceText },
    {
      name: 'currency whitelist',
      sourceText: numbersText,
      whitelist: 'numbers-currency',
      expected: numbersText,
    },
    { name: 'letters whitelist', sourceText: lettersText, whitelist: 'letters-only', expected: lettersText },
    { name: 'numbers whitelist', sourceText: numbersText, whitelist: 'numbers-only', expected: numbersText },
    { name: 'invoice whitelist', sourceText: numbersText, whitelist: 'invoice', expected: numbersText },
    { name: 'forms whitelist', whitelist: 'forms', expected: sourceText },
    { name: 'custom whitelist', whitelist: 'custom', expected: sourceText, customWhitelist: 'LANE BORC123 ' },
  ];

  for (const settings of cases) {
    await withPage('/pdf/ocr-pdf', async (page) => {
      const fixture = await createOcrPdf(page, settings.sourceText || sourceText);
      await upload(page, 'lane-b-scan.pdf', fixture);
      await page.locator('#tool-options:not(.hidden)').waitFor({ state: 'visible', timeout: 30_000 });
      await page.locator('#tool-options details > summary').click();
      const selectedLanguages = settings.languages || ['eng'];
      for (const language of ['eng', 'por']) {
        await page.locator(`.lang-checkbox[value="${language}"]`).setChecked(selectedLanguages.includes(language));
      }
      if (settings.resolution) {
        await page.locator('#ocr-resolution').selectOption(settings.resolution);
      }
      if (settings.binarize !== undefined) {
        await page.locator('#ocr-binarize').setChecked(settings.binarize);
      }
      if (settings.fullFonts !== undefined) {
        await page.locator('#ocr-embed-full-fonts').setChecked(settings.fullFonts);
      }
      if (settings.whitelist !== undefined) {
        await page.locator('#whitelist-preset').selectOption(settings.whitelist);
        if (settings.customWhitelist) await page.locator('#ocr-whitelist').fill(settings.customWhitelist);
      }

      await page.locator('#process-btn').click();
      await page.locator('#ocr-results:not(.hidden)').waitFor({ state: 'visible', timeout: 180_000 });
      const recognized = (await page.locator('#ocr-text-output').inputValue()).replace(/\s+/g, ' ').trim();
      assert.equal(
        recognized,
        settings.expected,
        `${settings.name} should recognize the expected scan text`,
      );

      const textOutput = await clickAndReadDownload(page, '#download-txt-btn');
      assert.equal(
        Buffer.from(textOutput).toString('utf8').replace(/\s+/g, ' ').trim(),
        settings.expected,
        `${settings.name} TXT download should contain the recognized text`,
      );
      const pdfOutput = await clickAndReadDownload(page, '#download-searchable-pdf');
      assert.equal(
        (await pdfText(pdfOutput)).replace(/\s+/g, ' ').trim(),
        settings.expected,
        `${settings.name} searchable PDF should preserve the recognized text`,
      );
    });
  }
});

test('BentoPDF OCR PDF extracts both catalog pages into the exact text and searchable PDF', { timeout: 600_000 }, async () => {
  const pageOne = 'LANE B OCR PAGE ONE';
  const pageTwo = 'LANE B OCR PAGE TWO';
  await withPage('/pdf/ocr-pdf', async (page) => {
    const fixture = await createOcrPagesPdf(page, [pageOne, pageTwo]);
    await upload(page, 'lane-b-ocr-two-pages.pdf', fixture);
    await page.locator('#tool-options:not(.hidden)').waitFor({ state: 'visible', timeout: 30_000 });
    await page.locator('.lang-checkbox[value="eng"]').setChecked(true);
    await page.locator('#process-btn').click();
    await page.locator('#ocr-results:not(.hidden)').waitFor({ state: 'visible', timeout: 180_000 });
    assert.equal(
      (await page.locator('#ocr-text-output').inputValue()).replace(/\s+/g, ' ').trim(),
      `${pageOne} ${pageTwo}`,
      'OCR should extract both catalog page markers in page order',
    );

    const textOutput = await clickAndReadDownload(page, '#download-txt-btn');
    assert.equal(
      Buffer.from(textOutput).toString('utf8').replace(/\s+/g, ' ').trim(),
      `${pageOne} ${pageTwo}`,
      'the TXT download should contain both catalog page markers in page order',
    );
    const pdfOutput = await clickAndReadDownload(page, '#download-searchable-pdf');
    const pdfPages = await pdfPageTexts(pdfOutput);
    assert.equal(pdfPages.length, 2, 'the searchable PDF should keep both source scan pages');
    assert.equal(pdfPages[0].replace(/\s+/g, ' ').trim(), pageOne, 'searchable PDF page one should extract the exact marker');
    assert.equal(pdfPages[1].replace(/\s+/g, ' ').trim(), pageTwo, 'searchable PDF page two should extract the exact marker');
  });
});

test('BentoPDF OCR PDF refuses to start without a selected language', { timeout: 300_000 }, async () => {
  await withPage('/pdf/ocr-pdf', async (page) => {
    let downloaded = false;
    page.on('download', () => { downloaded = true; });
    const fixture = await createOcrPdf(page, 'LANE B OCR PAGE ONE');
    await upload(page, 'lane-b-ocr-no-language.pdf', fixture);
    await page.locator('#tool-options:not(.hidden)').waitFor({ state: 'visible', timeout: 30_000 });
    await page.locator('#tool-options details > summary').click();
    for (const checkbox of await page.locator('.lang-checkbox').all()) await checkbox.setChecked(false);
    assert.equal(await page.locator('.lang-checkbox:checked').count(), 0, 'the fixture should start the check with every language unchecked');
    assert.equal(await page.locator('#selected-langs-display').innerText(), 'None', 'the UI should report that no OCR language is selected');
    await page.waitForFunction(() => document.getElementById('process-btn')?.disabled === true);
    assert.equal(await page.locator('#process-btn').isDisabled(), true, 'OCR must not start without a selected language');
    assert.equal(await page.locator('#ocr-results').isVisible(), false, 'missing language selection should not show OCR results');
    await page.waitForTimeout(500);
    assert.equal(downloaded, false, 'missing language selection should not download an OCR output');
  });
});

test('BentoPDF OCR PDF explains an unreadable file', { timeout }, async () => {
  await withPage('/pdf/ocr-pdf', async (page) => {
    await upload(page, 'lane-b-corrupt-ocr.pdf', corruptPdf);
    await assertAlert(page, 'Error', 'Failed to load PDF file. It may be corrupt or password-protected.');
    assert.equal(await page.locator('#tool-options:not(.hidden)').count(), 0, 'OCR options should stay unavailable without a readable PDF');
  });
});

test('BentoPDF Compare PDFs identifies the exact changed text in both view modes', { timeout: 600_000 }, async () => {
  const originalText = 'COMPARE ORIGINAL MARKER';
  const revisedText = 'COMPARE REVISED MARKER';
  const original = await createPdf({ markers: [originalText] });
  const revised = await createPdf({ markers: [revisedText] });

  await withPage('/pdf/compare-pdfs', async (page) => {
    await upload(page, 'lane-b-original.pdf', original, 'file-input-1');
    await upload(page, 'lane-b-revised.pdf', revised, 'file-input-2');
    await page.locator('#compare-viewer:not(.hidden)').waitFor({ state: 'visible', timeout: 180_000 });
    await page.waitForFunction(() => {
      const list = document.querySelector('#compare-change-list');
      const text = list?.textContent || '';
      return !!list && !list.classList.contains('hidden') && text.includes('ORIGINAL') && text.includes('REVISED');
    }, undefined, { timeout: 180_000 });

    const changes = await page.locator('#compare-change-list').innerText();
    assert.match(changes, /ORIGINAL/);
    assert.match(changes, /REVISED/);
    assert.equal(await page.locator('#current-page-display-compare').innerText(), '1');
    assert.equal(await page.locator('#total-pages-display-compare').innerText(), '1');

    const changeTypes = [
      ['added', '#summary-added-count'],
      ['removed', '#summary-removed-count'],
      ['modified', '#summary-modified-count'],
      ['moved', '#summary-moved-count'],
      ['style-changed', '#summary-style-changed-count'],
    ];
    const changeCounts = await Promise.all(
      changeTypes.map(async ([type, selector]) => [type, Number(await page.locator(selector).innerText())]),
    );
    assert.ok(changeCounts.some(([, count]) => count > 0), 'the comparison should report at least one specific change type');
    for (const [type, count] of changeCounts) {
      const button = page.locator(`#filter-${type}`);
      if (type === 'style-changed') {
        assert.equal(await button.isEnabled(), true, 'style changes should be filterable in the default scope');
      }
      await button.click();
      assert.equal(
        await page.locator('#compare-change-list').isVisible(),
        count > 0,
        `${type} filter should show only its reported changes`,
      );
      await button.click();
      assert.equal(await page.locator('#compare-change-list').isVisible(), true, 'clearing a type filter should restore every change');
    }

    await page.locator('#compare-search-input').fill('REVISED');
    await page.waitForFunction(() => document.querySelector('#compare-change-list')?.textContent?.includes('REVISED'));
    await page.locator('#compare-search-input').fill('NO SUCH CHANGE');
    await page.locator('#change-list-empty:not(.hidden)').waitFor({ state: 'visible' });
    await page.locator('#compare-search-input').fill('');
    await page.waitForFunction(() => document.querySelector('#compare-change-list')?.textContent?.includes('ORIGINAL'));

    for (const category of ['text', 'image', 'header-footer', 'annotation', 'formatting', 'background']) {
      const button = page.locator(`#category-${category}`);
      const wasActive = await button.evaluate((element) => element.classList.contains('active'));
      await button.click();
      assert.equal(await button.evaluate((element) => element.classList.contains('active')), !wasActive);
      await button.click();
      assert.equal(await button.evaluate((element) => element.classList.contains('active')), wasActive);
    }

    await page.locator('#ocr-toggle').uncheck();
    assert.equal(await page.locator('#overlay-ocr-toggle').isChecked(), false, 'the side view OCR toggle should update the shared OCR setting');
    await page.locator('#ocr-toggle').check();
    assert.equal(await page.locator('#overlay-ocr-toggle').isChecked(), true, 'the side view OCR toggle should restore the shared OCR setting');
    await page.locator('#sync-scroll-toggle').uncheck();
    assert.equal(await page.locator('#sync-scroll-toggle').isChecked(), false);
    await page.locator('#sync-scroll-toggle').check();
    assert.equal(await page.locator('#sync-scroll-toggle').isChecked(), true);

    await page.locator('#view-mode-overlay').click();
    await page.locator('#overlay-controls:not(.hidden)').waitFor({ state: 'visible' });
    await page.locator('#overlay-ocr-toggle').uncheck();
    assert.equal(await page.locator('#ocr-toggle').isChecked(), false, 'the overlay OCR toggle should update the shared OCR setting');
    await page.locator('#overlay-ocr-toggle').check();
    assert.equal(await page.locator('#ocr-toggle').isChecked(), true, 'the overlay OCR toggle should restore the shared OCR setting');
    const opacity = page.locator('#opacity-slider');
    await opacity.focus();
    await opacity.press('End');
    assert.equal(await opacity.inputValue(), '1');
    await page.locator('#flicker-btn').click();
    await page.waitForFunction(() => {
      const canvas = document.querySelector('#canvas-compare-2');
      return !!canvas && getComputedStyle(canvas).opacity === '0';
    });
    assert.equal(await page.locator('#canvas-compare-2').evaluate((canvas) => getComputedStyle(canvas).opacity), '0');
    await page.locator('#flicker-btn').click();
    await opacity.press('Home');
    assert.equal(await opacity.inputValue(), '0');
    await opacity.press('ArrowRight');
    assert.equal(await opacity.inputValue(), '0.05');
    await page.locator('#overlay-scope-content-only').click();
    await page.locator('#overlay-scope-all').click();
    await page.locator('#view-mode-side').click();
    await page.locator('#side-by-side-controls:not(.hidden)').waitFor({ state: 'visible' });
    assert.match(await page.locator('#compare-change-list').innerText(), /ORIGINAL/);
    assert.match(await page.locator('#compare-change-list').innerText(), /REVISED/);

    const exports = [
      { mode: 'split', pages: 1, markers: [originalText, revisedText] },
      { mode: 'alternating', pages: 2, markers: [originalText, revisedText] },
      { mode: 'left', pages: 1, markers: [originalText] },
      { mode: 'right', pages: 1, markers: [revisedText] },
    ];
    for (const item of exports) {
      await page.locator('#export-dropdown-btn').click();
      const output = await clickAndReadDownload(page, `[data-export-mode="${item.mode}"]`);
      const pages = await pdfPageTexts(output);
      assert.equal(pages.length, item.pages, `${item.mode} export should have the expected page count`);
      for (const marker of item.markers) {
        assert.ok(pages.some((content) => content.includes(marker)), `${item.mode} export should include ${marker}`);
      }
      if (item.mode === 'alternating') {
        assert.ok(pages[0].includes(originalText), 'the first alternating page should be the original PDF');
        assert.ok(pages[1].includes(revisedText), 'the second alternating page should be the revised PDF');
      }
    }

    await page.locator('#view-mode-overlay').click();
    await page.locator('#overlay-controls:not(.hidden)').waitFor({ state: 'visible' });
    await page.locator('#export-dropdown-btn').click();
    const overlayOutput = await clickAndReadDownload(page, '[data-export-mode="overlay"]');
    const overlayPages = await pdfPageTexts(overlayOutput);
    assert.equal(overlayPages.length, 1, 'overlay export should contain one paired page');
    assert.ok(overlayPages[0].includes(originalText), 'overlay export should include the original text');
    assert.ok(overlayPages[0].includes(revisedText), 'overlay export should include the revised text');
  });
});

test('BentoPDF Compare PDFs names the exact changed page and fixture text difference', { timeout: 600_000 }, async () => {
  const originalFixture = await createCatalogFixture();
  const revisedFixture = await createCatalogFixture({ markers: ['LANE B PAGE ONE', 'LANE B PAGE THREE'] });
  assert.equal((await readPdf(originalFixture)).getTitle(), 'LANE B FIXTURE');
  assert.equal((await readPdf(revisedFixture)).getTitle(), 'LANE B FIXTURE');

  await withPage('/pdf/compare-pdfs', async (page) => {
    await upload(page, 'lane-b-compare-original.pdf', originalFixture, 'file-input-1');
    await upload(page, 'lane-b-compare-revised.pdf', revisedFixture, 'file-input-2');
    await page.locator('#compare-viewer:not(.hidden)').waitFor({ state: 'visible', timeout: 180_000 });
    await page.waitForFunction(() => {
      const empty = document.querySelector('#change-list-empty');
      const total = document.querySelector('#total-pages-display-compare')?.textContent?.trim();
      return total === '2' && empty && !empty.classList.contains('hidden') && /No differences detected on this page/i.test(empty.textContent || '');
    }, undefined, { timeout: 180_000 });
    assert.equal(await page.locator('#current-page-display-compare').innerText(), '1', 'the comparison should start on page one');
    assert.equal(await page.locator('#total-pages-display-compare').innerText(), '2', 'the catalog fixture should compare two pages');
    assert.equal(await page.locator('#compare-change-list').isVisible(), false, 'the unchanged first fixture page should report no differences');

    await page.locator('#next-page-compare').click();
    await page.waitForFunction(() => {
      const current = document.querySelector('#current-page-display-compare')?.textContent?.trim();
      const list = document.querySelector('#compare-change-list');
      const text = list?.textContent || '';
      return current === '2'
        && list
        && !list.classList.contains('hidden')
        && text.includes('Replaced "TWO" with "THREE"');
    }, undefined, { timeout: 180_000 });
    assert.equal(await page.locator('#current-page-display-compare').innerText(), '2', 'the changed fixture page should be page two');
    const changes = await page.locator('#compare-change-list').innerText();
    assert.match(changes, /Replaced "TWO" with "THREE"/, 'the change list should name the exact fixture word difference');
    assert.equal(await page.locator('#summary-modified-count').innerText(), '1', 'only the page two marker word should be modified');
    assert.equal(await page.locator('#summary-added-count').innerText(), '0', 'the fixture difference should not be reported as a pure addition');
    assert.equal(await page.locator('#summary-removed-count').innerText(), '0', 'the fixture difference should not be reported as a pure deletion');
    assert.equal(await page.locator('#category-count-header-footer').innerText(), '1', 'the top-zone fixture marker difference should be classified as header or footer');
    assert.equal(await page.locator('#category-count-text').innerText(), '0', 'the top-zone fixture marker difference should not be classified as body text');
    await page.locator('#compare-search-input').fill('THREE');
    assert.match(await page.locator('#compare-change-list').innerText(), /Replaced "TWO" with "THREE"/);
    await page.locator('#compare-search-input').fill('NO SUCH CHANGE');
    await page.locator('#change-list-empty:not(.hidden)').waitFor({ state: 'visible' });
  });
});

test('BentoPDF Compare PDFs explains an unreadable input', { timeout }, async () => {
  await withPage('/pdf/compare-pdfs', async (page) => {
    await upload(page, 'lane-b-corrupt-comparison.pdf', corruptPdf, 'file-input-1');
    await assertAlert(page, 'Error', 'Could not load PDF. It may be corrupt or password-protected.');
    assert.equal(await page.locator('#compare-viewer:not(.hidden)').count(), 0);
  });
});

test('BentoPDF Create PDF Form writes the configured text field and checked checkbox', { timeout: 600_000 }, async () => {
  await withPage('/pdf/form-creator', async (page) => {
    await page.locator('#blankPdfBtn').click();
    await page.locator('#pageSizeSelect').selectOption('letter');
    await page.locator('#confirmBlankBtn').click();
    const canvas = page.locator('#pdfCanvas');
    await canvas.waitFor({ state: 'visible', timeout: 30_000 });
    await canvas.scrollIntoViewIfNeeded();

    const addField = async (type, yFraction, id) => {
      const tool = page.locator(`.tool-item[data-type="${type}"]`);
      await tool.click();
      assert.match(await tool.getAttribute('class') ?? '', /ring-2/, 'the selected form tool should be active');
      const bounds = await canvas.boundingBox();
      assert.ok(bounds, 'the blank PDF page should be visible');
      await canvas.click({ position: { x: bounds.width * 0.35, y: bounds.height * yFraction } });
      const expectedCount = id === 'field_1' ? '1' : '2';
      await page.waitForFunction((count) => document.getElementById('fieldCount')?.textContent?.trim() === count, expectedCount);
      await page.locator(`#${id}`).waitFor({ state: 'visible', timeout: 30_000 });
      await page.locator(`#${id}`).click();
    };

    await addField('text', 0.65, 'field_1');
    await page.locator('#propName').fill('ApplicantName');
    await page.locator('#propValue').fill('Maria Teste');

    await addField('checkbox', 0.82, 'field_2');
    await page.locator('#propName').fill('Accepted');
    await page.locator('#propCheckedBtn').click();
    assert.equal(await page.locator('#fieldCount').innerText(), '2');

    const bytes = await clickAndReadDownload(page, '#downloadBtn');
    const form = (await readPdf(bytes)).getForm();
    assert.equal(form.getTextField('ApplicantName').getText(), 'Maria Teste');
    assert.equal(form.getCheckBox('Accepted').isChecked(), true);
  });
});

test('BentoPDF PDF Form Filler downloads the value entered in its PDF viewer', { timeout: 600_000 }, async () => {
  const fixture = await createFormFillerPdf();
  await withPage('/pdf/form-filler', async (page) => {
    await upload(page, 'lane-b-form.pdf', fixture);
    const frame = page.frameLocator('#pdf-viewer-container iframe');
    const field = frame.locator('.annotationLayer input:not([type="checkbox"])').first();
    await field.waitFor({ state: 'visible', timeout: 90_000 });
    await field.fill('Maria Teste');
    const checkBox = frame.locator('.annotationLayer input[type="checkbox"]').first();
    await checkBox.waitFor({ state: 'visible', timeout: 30_000 });
    if (!(await checkBox.isChecked())) await checkBox.check();
    const bytes = await clickAndReadDownload(page, '#process-btn');
    const form = (await readPdf(bytes)).getForm();
    assert.equal(form.getTextField('FixtureField').getText(), 'Maria Teste');
    assert.equal(form.getCheckBox('Accepted').isChecked(), true);
    assert.match(await pdfText(bytes), /FORM FILLER SOURCE/);
  });
});

test('BentoPDF Edit Bookmarks saves titles at the selected page destinations', { timeout: 600_000 }, async () => {
  const fixture = await createPdf({ markers: ['BOOKMARK PAGE ONE', 'BOOKMARK PAGE TWO', 'BOOKMARK PAGE THREE'] });
  await withPage('/pdf/bookmark', async (page) => {
    await upload(page, 'lane-b-bookmarks.pdf', fixture);
    await page.locator('#bookmark-title').fill('LANE B FIRST BOOKMARK');
    await page.locator('#add-top-level-btn').click();
    await page.locator('#bookmark-tree-list').getByText('LANE B FIRST BOOKMARK', { exact: true }).waitFor({ state: 'visible', timeout: 30_000 });

    await page.locator('#goto-page').fill('3');
    await page.locator('#goto-btn').click();
    await page.waitForFunction(() => {
      const text = document.getElementById('current-page-display')?.textContent ?? '';
      return text.match(/\d+/)?.[0] === '3';
    });
    await page.locator('#bookmark-title').fill('LANE B LAST BOOKMARK');
    await page.locator('#add-top-level-btn').click();
    await page.locator('#bookmark-tree-list').getByText('LANE B LAST BOOKMARK', { exact: true }).waitFor({ state: 'visible', timeout: 30_000 });

    const bytes = await clickAndReadDownload(page, '#download-btn');
    assert.deepEqual(await pdfTextItems(bytes).then((pages) => pages.map((items) => items.map((item) => item.text).join(' '))),
      ['BOOKMARK PAGE ONE', 'BOOKMARK PAGE TWO', 'BOOKMARK PAGE THREE']);
    const parsed = await readPdfJs(bytes);
    try {
      const outline = await parsed.getOutline();
      assert.deepEqual(outline?.map((item) => item.title), ['LANE B FIRST BOOKMARK', 'LANE B LAST BOOKMARK']);
      const targets = [];
      for (const item of outline ?? []) {
        const destination = typeof item.dest === 'string' ? await parsed.getDestination(item.dest) : item.dest;
        assert.ok(Array.isArray(destination), 'each bookmark should have a page destination');
        targets.push((await parsed.getPageIndex(destination[0])) + 1);
      }
      assert.deepEqual(targets, [1, 3]);
    }
    finally {
      await parsed.destroy();
    }
  });
});

test('BentoPDF Prepare PDF for AI extracts each page and batches files into a named ZIP', { timeout: 900_000 }, async () => {
  const singleFixture = await createPdf({ markers: ['AI SINGLE PAGE ONE', 'AI SINGLE PAGE TWO'] });
  await withPage('/pdf/prepare-pdf-for-ai', async (page) => {
    await upload(page, 'lane-b-single-ai.pdf', singleFixture);
    await page.locator('#extract-options:not(.hidden)').waitFor({ state: 'visible', timeout });
    const [download] = await Promise.all([
      page.waitForEvent('download', { timeout: 300_000 }),
      page.locator('#process-btn').click(),
    ]);
    assert.equal(download.suggestedFilename(), 'lane-b-single-ai_llm.json');
    const path = await download.path();
    assert.ok(path, 'single-PDF AI extraction should download its JSON document');
    const documents = JSON.parse((await readFile(path)).toString('utf8'));
    assert.equal(documents.length, 2, 'the JSON should contain one LlamaIndex document per source page');
    assert.ok(documents[0].text.includes('AI SINGLE PAGE ONE'));
    assert.ok(documents[1].text.includes('AI SINGLE PAGE TWO'));
    assert.ok(documents.every((document) => document.metadata && typeof document.metadata === 'object'),
      'every extracted page should retain its LlamaIndex metadata object');
  });

  const firstFixture = await createPdf({ markers: ['AI BATCH FIRST'] });
  const secondFixture = await createPdf({ markers: ['AI BATCH SECOND'] });
  await withPage('/pdf/prepare-pdf-for-ai', async (page) => {
    await uploadMany(page, [
      { name: 'lane-b-ai-first.pdf', bytes: firstFixture },
      { name: 'lane-b-ai-second.pdf', bytes: secondFixture },
    ]);
    await page.locator('#extract-options:not(.hidden)').waitFor({ state: 'visible', timeout });
    const archive = await clickAndReadDownload(page, '#process-btn');
    const entries = zipEntries(archive);
    assert.deepEqual(Object.keys(entries).sort(), ['lane-b-ai-first_llm.json', 'lane-b-ai-second_llm.json']);
    const firstDocuments = JSON.parse(Buffer.from(entries['lane-b-ai-first_llm.json']).toString('utf8'));
    const secondDocuments = JSON.parse(Buffer.from(entries['lane-b-ai-second_llm.json']).toString('utf8'));
    assert.equal(firstDocuments.length, 1);
    assert.equal(secondDocuments.length, 1);
    assert.ok(firstDocuments[0].text.includes('AI BATCH FIRST'));
    assert.ok(secondDocuments[0].text.includes('AI BATCH SECOND'));
  });
});

test('BentoPDF Split PDF splits by every bookmark level and explains unusable selections', { timeout: 900_000 }, async () => {
  const fixture = await createBookmarkedPdf();
  const open = async (page, mode) => {
    await openTool(page, '/pdf/split-pdf');
    await upload(page, 'bookmarks.pdf', fixture);
    await page.locator('#split-mode').waitFor({ state: 'visible', timeout: 20_000 });
    await page.locator('#split-mode').selectOption(mode);
  };
  await withPage('/pdf/split-pdf', async (page) => {
    for (const [level, groups] of [
      ['all', [['P1', 'P2'], ['P3', 'P4'], ['P5']]],
      ['0', [['P1', 'P2'], ['P3', 'P4', 'P5']]],
      ['1', [['P1', 'P2', 'P3', 'P4'], ['P5']]],
    ]) {
      await open(page, 'bookmarks');
      await page.locator('#bookmark-level').selectOption(level);
      const entries = zipPdfEntries(await clickAndReadDownload(page));
      assert.equal(entries.length, groups.length, `bookmark level ${level} file count`);
      for (let index = 0; index < groups.length; index += 1) await assertPageMarkers(entries[index][1], groups[index]);
    }
    for (const level of ['2', '3']) {
      await open(page, 'bookmarks');
      await page.locator('#bookmark-level').selectOption(level);
      await page.locator('#process-btn').click();
      await assertAlert(page, 'Error', 'No bookmarks found at the selected level.');
    }
    await open(page, 'range');
    await page.locator('#process-btn').click();
    await assertAlert(page, 'Error', 'Choose a valid page range.');
    await open(page, 'range');
    await page.locator('#page-range').fill('9');
    await page.locator('#process-btn').click();
    await assertAlert(page, 'Error', 'No pages were selected for splitting.');
    await open(page, 'n-times');
    await page.locator('#split-n-value').fill('0');
    await page.locator('#process-btn').click();
    await assertAlert(page, 'Error', 'N must be at least 1.');
  });
});

test('BentoPDF Remove Restrictions refuses a wrong password and a corrupted file', { timeout: 300_000 }, async () => {
  const locked = await createLockedPdf();
  await withPage('/pdf/remove-restrictions', async (page) => {
    await upload(page, 'locked.pdf', locked);
    await page.locator('#owner-password-remove').waitFor({ state: 'visible', timeout: 20_000 });
    await page.locator('#owner-password-remove').fill('wrong-password');
    await page.locator('#process-btn').click();
    await assertAlert(page, 'Operation Failed', 'An error occurred: The PDF might be corrupted or password-protected.');

    await openTool(page, '/pdf/remove-restrictions');
    await upload(page, 'lane-b-corrupt.pdf', corruptPdf);
    await page.locator('#process-btn').click();
    await page.locator('#alert-modal:not(.hidden)').waitFor({ state: 'visible', timeout: 30_000 });
    assert.equal(await page.locator('#alert-title').innerText(), 'Operation Failed');
    assert.match(await page.locator('#alert-message').innerText(), /PDF/i);
  });
});

async function createLockedPdf() {
  const fixture = await createPdf();
  return withPage('/pdf/change-permissions', async (page) => {
    await upload(page, 'to-lock.pdf', fixture);
    await page.locator('#new-user-password').waitFor({ state: 'visible', timeout: 20_000 });
    await page.locator('#new-user-password').fill('virki-user-test-42');
    await page.locator('#new-owner-password').fill('virki-owner-test-42');
    return Buffer.from(await clickAndReadDownload(page));
  });
}

test('BentoPDF Change Permissions handles the current password and explains invalid input', { timeout: 300_000 }, async () => {
  const locked = await createLockedPdf();
  const open = async (page, bytes) => {
    await openTool(page, '/pdf/change-permissions');
    await upload(page, 'locked.pdf', bytes);
    await page.locator('#current-password').waitFor({ state: 'visible', timeout: 20_000 });
  };
  await withPage('/pdf/change-permissions', async (page) => {
    await open(page, locked);
    await page.locator('#current-password').fill('virki-user-test-42');
    await assertPageMarkers(await clickAndReadDownload(page), ['FIRST PAGE', 'SECOND PAGE', 'THIRD PAGE']);

    await open(page, locked);
    await page.locator('#current-password').fill('wrong-password');
    await page.locator('#process-btn').click();
    await assertAlert(page, 'Processing Failed', 'An error occurred: The PDF might be corrupted or password protected.');

    await open(page, locked);
    await page.locator('#new-user-password').fill('only-a-user-password');
    await page.locator('#process-btn').click();
    await assertAlert(page, 'Owner Password Required', 'An owner password is required when setting permissions');

    await open(page, corruptPdf);
    await page.locator('#process-btn').click();
    await page.locator('#alert-modal:not(.hidden)').waitFor({ state: 'visible', timeout: 30_000 });
    assert.equal(await page.locator('#alert-title').innerText(), 'Processing Failed');
    assert.match(await page.locator('#alert-message').innerText(), /PDF/i);
  });
});

test('BentoPDF PDF Workflow Builder runs a loaded reverse-pages pipeline and rejects a corrupted source', { timeout: 900_000 }, async () => {
  const fixture = await createPdf({ markers: ['WORKFLOW FIRST PAGE', 'WORKFLOW SECOND PAGE', 'WORKFLOW THIRD PAGE'] });
  const workflow = {
    version: 1,
    nodes: [
      { id: 'source', type: 'PDFInputNode', position: { x: 80, y: 80 }, controls: {} },
      { id: 'reverse', type: 'ReversePagesNode', position: { x: 80, y: 280 }, controls: {} },
      { id: 'download', type: 'DownloadNode', position: { x: 80, y: 480 }, controls: { filename: 'lane-b-workflow-result' } },
    ],
    connections: [
      { id: 'source-to-reverse', source: 'source', sourceOutput: 'pdf', target: 'reverse', targetInput: 'pdf' },
      { id: 'reverse-to-download', source: 'reverse', sourceOutput: 'pdf', target: 'download', targetInput: 'pdf' },
    ],
  };
  const importWorkflow = async (page) => {
    const [chooser] = await Promise.all([
      page.waitForEvent('filechooser', { timeout: 20_000 }),
      page.locator('#import-btn').click(),
    ]);
    await chooser.setFiles({
      name: 'lane-b-workflow.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(workflow)),
    });
    await page.waitForFunction(() => document.getElementById('node-count')?.textContent === '3 nodes');
  };
  const selectPdfInput = async (page) => {
    const nodes = page.locator('#rete-container wf-node');
    await page.waitForFunction(() => document.querySelectorAll('#rete-container wf-node').length === 3);
    assert.equal(await nodes.count(), 3, 'the imported workflow should render its three nodes');
    let input;
    for (let index = 0; index < await nodes.count(); index += 1) {
      await nodes.nth(index).click();
      const candidate = page.locator('#settings-content input[type="file"]');
      if (await candidate.count() > 0) {
        input = candidate;
        break;
      }
    }
    assert.ok(input, 'the imported PDF Input node should expose its file picker');
    return input;
  };

  await withPage('/pdf/pdf-workflow', async (page) => {
    await importWorkflow(page);
    const input = await selectPdfInput(page);
    await input.setInputFiles({ name: 'lane-b-workflow-source.pdf', mimeType: 'application/pdf', buffer: fixture });
    await page.getByText('lane-b-workflow-source.pdf', { exact: true }).waitFor({ state: 'visible', timeout: 30_000 });
    const bytes = await clickAndReadDownload(page, '#run-btn');
    await assertPageMarkers(bytes, ['WORKFLOW THIRD PAGE', 'WORKFLOW SECOND PAGE', 'WORKFLOW FIRST PAGE']);
  });

  await withPage('/pdf/pdf-workflow', async (page) => {
    await importWorkflow(page);
    const invalidInput = await selectPdfInput(page);
    await invalidInput.setInputFiles({ name: 'lane-b-corrupt-workflow.pdf', mimeType: 'application/pdf', buffer: corruptPdf });
    await page.locator('#alert-modal:not(.hidden)').waitFor({ state: 'visible', timeout: 30_000 });
    assert.equal(await page.locator('#alert-title').innerText(), 'Error');
    assert.match(await page.locator('#alert-message').innerText(), /Failed to load PDF:/);
  });
});

test('BentoPDF PDF Multi Tool merges selected PDFs and exports their exact page order', { timeout: 600_000 }, async () => {
  const first = await createPdf({ markers: ['MULTI FIRST PAGE ONE', 'MULTI FIRST PAGE TWO'] });
  const second = await createPdf({ markers: ['MULTI SECOND PAGE'] });
  await withPage('/pdf/pdf-multi-tool', async (page) => {
    await page.locator('#pdf-file-input').setInputFiles([
      { name: 'multi-first.pdf', mimeType: 'application/pdf', buffer: first },
      { name: 'multi-second.pdf', mimeType: 'application/pdf', buffer: second },
    ]);
    await page.locator('#export-pdf-btn').waitFor({ state: 'visible', timeout: 180_000 });
    const bytes = await clickAndReadDownload(page, '#export-pdf-btn');
    assert.deepEqual(await pdfPageTexts(bytes), [
      'MULTI FIRST PAGE ONE',
      'MULTI FIRST PAGE TWO',
      'MULTI SECOND PAGE',
    ], 'the export should preserve every selected PDF page in upload order');
  });
});

test('BentoPDF PDF Multi Tool explains a corrupted PDF and leaves export unavailable', { timeout: 300_000 }, async () => {
  await withPage('/pdf/pdf-multi-tool', async (page) => {
    let downloaded = false;
    page.on('download', () => { downloaded = true; });
    await page.locator('#pdf-file-input').setInputFiles({
      name: 'multi-corrupt.pdf',
      mimeType: 'application/pdf',
      buffer: corruptPdf,
    });
    await page.locator('#modal:not(.hidden)').waitFor({ state: 'visible', timeout: 180_000 });
    assert.equal(await page.locator('#modal-title').innerText(), 'Error');
    assert.match(await page.locator('#modal-message').innerText(), /Failed to load.*multi-corrupt\.pdf/i);
    await page.locator('#export-pdf-btn').waitFor({ state: 'hidden' });
    assert.equal(downloaded, false, 'a damaged source must not produce a result');
  });
});

test('BentoPDF Markdown to PDF exercises presets, render options, upload, theme, and print output', { timeout: 300_000 }, async () => {
  const marker = 'BENTO_MARKDOWN_FIXTURE_27C4';
  const markdown = [
    `# ${marker}`,
    '',
    'First line',
    'Second line',
    '',
    'Visit https://example.test',
    '',
    '"Quoted words" and more...',
    '',
    '<strong>HTML_MARKER_27C4</strong>',
  ].join('\n');

  await withPage('/pdf/markdown-to-pdf', async (page) => {
    const editor = page.locator('#mdTextarea');
    const preview = page.locator('#mdPreview');
    await editor.waitFor({ state: 'visible', timeout: 30_000 });
    await editor.fill(markdown);
    await page.waitForFunction((text) => document.getElementById('mdPreview')?.textContent?.includes(text), marker);

    const syncButton = page.locator('#mdSyncScroll');
    const syncBefore = await syncButton.getAttribute('class');
    await syncButton.click();
    assert.notEqual(await syncButton.getAttribute('class'), syncBefore, 'sync-scroll should toggle its visible state');

    const themeButton = page.locator('#themeToggle');
    const themeBefore = await themeButton.evaluate((element) => element.classList.contains('active'));
    await themeButton.click();
    assert.notEqual(await themeButton.evaluate((element) => element.classList.contains('active')), themeBefore);

    await page.locator('#mdSettings').click();
    const settings = page.locator('#mdSettingsModal');
    await page.waitForFunction(() => getComputedStyle(document.getElementById('mdSettingsModal')).display === 'flex');
    const option = (id) => page.locator(`#${id}`);
    const assertOptions = async (expected) => {
      for (const [id, checked] of Object.entries(expected)) {
        assert.equal(await option(id).isChecked(), checked, `${id} should be ${checked ? 'enabled' : 'disabled'}`);
      }
    };

    const initial = { mdOptHtml: true, mdOptBreaks: false, mdOptLinkify: true, mdOptTypographer: true };
    await assertOptions(initial);
    await page.locator('#mdPreset').selectOption('commonmark');
    await assertOptions({ mdOptHtml: false, mdOptBreaks: false, mdOptLinkify: false, mdOptTypographer: false });
    await page.locator('#mdPreset').selectOption('zero');
    await assertOptions({ mdOptHtml: false, mdOptBreaks: false, mdOptLinkify: false, mdOptTypographer: false });
    await page.locator('#mdPreset').selectOption('default');
    await assertOptions(initial);

    await option('mdOptBreaks').check();
    assert.equal(await preview.locator('br').count(), 1, 'line-breaks should preserve the source newline');
    await option('mdOptBreaks').uncheck();
    assert.equal(await preview.locator('br').count(), 0, 'line-breaks off should use normal Markdown paragraphs');

    await option('mdOptHtml').uncheck();
    assert.equal(await preview.locator('strong').count(), 0, 'raw HTML should be disabled when its option is off');
    assert.match(await preview.textContent(), /<strong>HTML_MARKER_27C4<\/strong>/);
    await option('mdOptHtml').check();
    assert.equal(await preview.locator('strong').innerText(), 'HTML_MARKER_27C4');

    await option('mdOptLinkify').uncheck();
    assert.equal(await preview.locator('a[href="https://example.test"]').count(), 0, 'bare URLs should remain text when linkify is off');
    await option('mdOptLinkify').check();
    assert.equal(await preview.locator('a[href="https://example.test"]').count(), 1, 'linkify should make the bare URL clickable');

    await option('mdOptTypographer').uncheck();
    assert.match(await preview.textContent(), /more\.\.\./);
    await option('mdOptTypographer').check();
    assert.match(await preview.textContent(), /more…/);
    await settings.locator('#mdCloseSettings').click();
    await page.waitForFunction(() => getComputedStyle(document.getElementById('mdSettingsModal')).display === 'none');

    const fileChooserPromise = page.waitForEvent('filechooser');
    await page.locator('#mdUpload').click();
    const fileChooser = await fileChooserPromise;
    await fileChooser.setFiles({
      name: 'fixture.md',
      mimeType: 'text/markdown',
      buffer: Buffer.from(markdown),
    });
    await page.waitForFunction((text) => document.getElementById('mdTextarea')?.value === text, markdown);

    await page.evaluate(() => {
      window.__laneBPrintCalled = false;
      window.print = () => { window.__laneBPrintCalled = true; };
    });
    await page.locator('#mdExport').click();
    assert.equal(await page.evaluate(() => window.__laneBPrintCalled), true, 'Export PDF should invoke the browser print output');
    await page.emulateMedia({ media: 'print' });
    const output = await page.pdf({ printBackground: true });
    const outputText = (await pdfTextItems(output)).flat().map((item) => item.text).join(' ');
    assert.ok(outputText.includes(marker), 'the printed PDF should preserve the exact Markdown marker');
  });
});
