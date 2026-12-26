import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { chromium } from '@playwright/test';
import JSZip from 'jszip';
import { PDFDocument, PDFName, PDFString, StandardFonts, rgb } from 'pdf-lib';

const baseUrl = (process.env.LANE_B_BASE_URL || 'http://127.0.0.1:8473').replace(/\/$/, '');

const RED = [255, 0, 0];
const GREEN = [0, 255, 0];
const BLUE = [0, 0, 255];
const BLACK = [0, 0, 0];
const WHITE = [255, 255, 255];

async function withTool(route, work) {
  const browser = await chromium.launch({ headless: true });
  try {
    const context = await browser.newContext({ locale: 'en-US', serviceWorkers: 'block', acceptDownloads: true });
    await context.addInitScript(() => window.localStorage.setItem('locale', 'en'));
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

async function download(page, button = '#process-btn') {
  const [file] = await Promise.all([
    page.waitForEvent('download', { timeout: 180_000 }),
    page.locator(button).click(),
  ]).catch(async (error) => {
    const alert = await page.evaluate(() => `${document.querySelector('#alert-title')?.textContent?.trim()}: ${document.querySelector('#alert-message')?.textContent?.trim()}`);
    throw new Error(`${error.message}\nOn screen: ${alert}\nConsole: ${page.consoleLog.join(' | ').slice(0, 2000)}`);
  });
  return { name: file.suggestedFilename(), bytes: await readFile(file) };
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
    execFileSync('pdftoppm', ['-r', '72', '-f', String(pageNumber), '-l', String(pageNumber), '-singlefile', input, path.join(directory, 'out')]);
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
      if (!early) await page.locator('#process-btn').click();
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

test('/pdf/rotate-custom turns the page the way the preview shows it', options, async () => {
  const run = (angle) => withTool('rotate-custom', async (page) => {
    await upload(page, await colorPdf());
    await page.locator('#batch-custom-angle').fill(angle);
    await page.locator('#batch-apply').click();
    return render((await download(page)).bytes);
  });

  // A positive angle turns the preview counter-clockwise: the red left half goes to the bottom.
  const quarter = await run('90');
  assert.deepEqual(quarter.size, [120, 240]);
  assertPixels(quarter, [[60, 180, RED], [60, 20, WHITE]]);

  const eighth = await run('45');
  assert.ok(eighth.size.every((side) => Math.abs(side - 255) <= 2), `45 degrees should give a square, got ${eighth.size}`);
  assertPixels(eighth, [[85, 170, RED], [170, 40, WHITE]]);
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
