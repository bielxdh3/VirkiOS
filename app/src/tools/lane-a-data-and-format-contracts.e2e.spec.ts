import { readFile } from 'node:fs/promises';
import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { Font, woff2 } from 'fonteditor-core';
import { strFromU8, unzlibSync, unzipSync } from 'fflate';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { Mesh, Vector3 } from 'three';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { PLYLoader } from 'three/examples/jsm/loaders/PLYLoader.js';
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js';

const upload = (name: string, content: string, mimeType = 'text/csv') => ({ name, mimeType, buffer: Buffer.from(content, 'utf8') });

async function chooseRadio(page: Page, group: string, option: string) {
  await page.getByRole('radiogroup', { name: group }).getByRole('radio', { name: option, exact: true }).click();
}

async function download(page: Page, testInfo: TestInfo, filename: string): Promise<Buffer> {
  await expect(page.locator('[data-test="download-one"]')).toBeVisible();
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('[data-test="download-one"]').click(),
  ]);
  const path = testInfo.outputPath(filename);
  await file.saveAs(path);
  return readFile(path);
}

async function csvSplit(page: Page, testInfo: TestInfo, rows: number, header: boolean) {
  await page.goto('/csv-split');
  await page.locator('[data-test="file-input"]').setInputFiles(upload(
    'lane-a-rows.csv',
    'id,name\n1,alpha\n2,beta\n3,gamma\n4,delta\n',
  ));
  await page.getByRole('spinbutton', { name: 'Rows per part' }).fill(String(rows));
  const checkbox = page.getByRole('checkbox', { name: 'First line is a header (repeat it in every part)' });
  if (header) {
    await checkbox.check();
  }
  else {
    await checkbox.uncheck();
  }
  await expect(page.locator('[data-test="run"]')).toBeEnabled();
  await page.locator('[data-test="run"]').click();
  const files = unzipSync(new Uint8Array(await download(page, testInfo, `lane-a-csv-parts-${rows}-${header}.zip`)));
  return Object.fromEntries(Object.entries(files).sort(([a], [b]) => a.localeCompare(b)).map(([name, data]) => [name, strFromU8(data)]));
}

function arrayBufferOf(bytes: Uint8Array | Buffer): ArrayBuffer {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

async function parsedModel(bytes: Buffer, format: 'obj' | 'stl' | 'gltf' | 'glb' | 'ply') {
  if (format === 'obj') {
    const scene = new OBJLoader().parse(bytes.toString('utf8'));
    const positions: number[][] = [];
    const faces: number[] = [];
    scene.traverse((object) => {
      const mesh = object as Mesh;
      if (!mesh.isMesh) {
        return;
      }
      const position = mesh.geometry.getAttribute('position');
      for (let i = 0; i < position.count; i++) {
        positions.push([position.getX(i), position.getY(i), position.getZ(i)]);
      }
      faces.push((mesh.geometry.index?.count ?? position.count) / 3);
    });
    return { vertices: positions.length, faces: faces.reduce((a, b) => a + b, 0) };
  }
  if (format === 'stl') {
    const geometry = new STLLoader().parse(arrayBufferOf(bytes));
    geometry.computeBoundingBox();
    const size = geometry.boundingBox!.getSize(new Vector3());
    return { vertices: geometry.getAttribute('position').count, triangles: geometry.getAttribute('position').count / 3, size: [size.x, size.y, size.z] };
  }
  if (format === 'ply') {
    const geometry = new PLYLoader().parse(arrayBufferOf(bytes));
    geometry.computeBoundingBox();
    const size = geometry.boundingBox!.getSize(new Vector3());
    return { vertices: geometry.getAttribute('position').count, triangles: (geometry.index?.count ?? geometry.getAttribute('position').count) / 3, size: [size.x, size.y, size.z] };
  }
  let json: { meshes?: { primitives?: { attributes?: { POSITION?: number }; indices?: number }[] }[]; accessors?: { count: number; min?: number[]; max?: number[] }[] };
  let magic: string | undefined;
  if (format === 'glb') {
    magic = bytes.toString('ascii', 0, 4);
    const jsonLength = bytes.readUInt32LE(12);
    json = JSON.parse(bytes.toString('utf8', 20, 20 + jsonLength));
  }
  else {
    json = JSON.parse(bytes.toString('utf8'));
  }
  const primitive = json.meshes?.[0]?.primitives?.[0];
  const position = primitive?.attributes?.POSITION;
  const accessor = position === undefined ? undefined : json.accessors?.[position];
  const indices = primitive?.indices;
  const indexCount = indices === undefined ? accessor?.count : json.accessors?.[indices]?.count;
  return { vertices: accessor?.count, triangles: indexCount === undefined ? undefined : indexCount / 3, min: accessor?.min, max: accessor?.max, magic };
}

async function fontShape(bytes: Buffer, format: 'ttf' | 'woff' | 'woff2') {
  if (format === 'woff2') {
    await woff2.init();
  }
  const font = Font.create(arrayBufferOf(bytes), {
    type: format,
    inflate: (data: number[]) => Array.from(unzlibSync(Uint8Array.from(data))),
  });
  return { family: font.get().name.fontFamily, glyphs: font.get().glyf.length };
}

test.describe('Lane A native file tools: additional parsed output contracts', () => {
  for (const rows of [1, 2]) {
    for (const header of [true, false]) {
      test(`csv-split parses every ZIP part with rows=${rows} and header=${header}`, async ({ page }, testInfo) => {
        const files = await csvSplit(page, testInfo, rows, header);
        const records = Object.values(files).map((text) => text.replace(/\r\n/g, '\n'));
        let expected: string[];
        if (header && rows === 1) {
          expected = [
            'id,name\n1,alpha\n',
            'id,name\n2,beta\n',
            'id,name\n3,gamma\n',
            'id,name\n4,delta\n',
          ];
        }
        else if (header) {
          expected = ['id,name\n1,alpha\n2,beta\n', 'id,name\n3,gamma\n4,delta\n'];
        }
        else if (rows === 1) {
          expected = ['id,name\n', '1,alpha\n', '2,beta\n', '3,gamma\n', '4,delta\n'];
        }
        else {
          expected = ['id,name\n1,alpha\n', '2,beta\n3,gamma\n', '4,delta\n'];
        }
        expect(records).toEqual(expected);
      });
    }
  }

  test('csv-split default rows and header keep a short input unchanged', async ({ page }, testInfo) => {
    const source = 'id,name\n1,alpha\n';
    await page.goto('/csv-split');
    await page.locator('[data-test="file-input"]').setInputFiles(upload('lane-a-short.csv', source));
    await expect(page.locator('[data-test="run"]')).toBeEnabled();
    await page.locator('[data-test="run"]').click();
    await expect(page.getByText('this table already fits in one part, so there is nothing to split.')).toBeVisible();
    expect((await download(page, testInfo, 'lane-a-short.csv')).toString('utf8')).toBe(source);
  });

  test('csv-split explains an empty CSV without offering an output', async ({ page }) => {
    await page.goto('/csv-split');
    await page.locator('[data-test="file-input"]').setInputFiles(upload('lane-a-empty.csv', ''));
    await expect(page.locator('[data-test="run"]')).toBeEnabled();
    await page.locator('[data-test="run"]').click();
    await expect(page.locator('[data-test="run-alert"]')).toContainText('this file has no rows.');
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });

  for (const header of [true, false]) {
    test(`csv-merge parses the exact rows with header=${header}`, async ({ page }, testInfo) => {
      await page.goto('/csv-merge');
      await page.locator('[data-test="file-input"]').setInputFiles([
        upload('lane-a-first.csv', 'name,count\nalpha,1\n'),
        upload('lane-a-second.csv', 'count,name\n2,beta\n'),
      ]);
      const checkbox = page.getByRole('checkbox', { name: 'First line is a header (match columns by name)' });
      if (header) {
        await checkbox.check();
      }
      else {
        await checkbox.uncheck();
      }
      await expect(page.locator('[data-test="run"]')).toBeEnabled();
      await page.locator('[data-test="run"]').click();
      const output = (await download(page, testInfo, `lane-a-merged-${header}.csv`)).toString('utf8').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
      expect(output).toBe(header
        ? 'name,count\nalpha,1\nbeta,2\n'
        : 'name,count\nalpha,1\ncount,name\n2,beta\n');
    });
  }

  test('csv-merge explains when all uploaded CSV files are empty', async ({ page }) => {
    await page.goto('/csv-merge');
    await page.locator('[data-test="file-input"]').setInputFiles([
      upload('lane-a-empty-one.csv', ''),
      upload('lane-a-empty-two.csv', ''),
    ]);
    await expect(page.locator('[data-test="run"]')).toBeEnabled();
    await page.locator('[data-test="run"]').click();
    await expect(page.locator('[data-test="run-alert"]')).toContainText('all these files are empty.');
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });

  test('pdf-to-markdown parses the known title, paragraphs and list from the downloaded Markdown', async ({ page }, testInfo) => {
    const pdf = await PDFDocument.create();
    const regular = await pdf.embedFont(StandardFonts.Helvetica);
    const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
    const pagePdf = pdf.addPage([595, 842]);
    pagePdf.drawText('Lane A title', { x: 50, y: 780, size: 28, font: bold });
    pagePdf.drawText('Lane A body paragraph.', { x: 50, y: 740, size: 12, font: regular });
    pagePdf.drawText('1. Lane A item one', { x: 50, y: 700, size: 12, font: regular });
    pagePdf.drawText('2. Lane A item two', { x: 50, y: 686, size: 12, font: regular });

    await page.goto('/pdf-to-markdown');
    await page.locator('[data-test="file-input"]').setInputFiles({
      name: 'lane-a-document.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from(await pdf.save()),
    });
    await expect(page.locator('[data-test="run"]')).toBeEnabled();
    await page.locator('[data-test="run"]').click();
    const markdown = (await download(page, testInfo, 'lane-a-document.md')).toString('utf8');
    expect(markdown).toBe('# Lane A title\n\nLane A body paragraph.\n\n1. Lane A item one\n2. Lane A item two\n');
  });

  test('pdf-to-markdown explains a PDF without selectable text', async ({ page }) => {
    const pdf = await PDFDocument.create();
    pdf.addPage([595, 842]);
    await page.goto('/pdf-to-markdown');
    await page.locator('[data-test="file-input"]').setInputFiles({
      name: 'lane-a-empty-page.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from(await pdf.save()),
    });
    await expect(page.locator('[data-test="run"]')).toBeEnabled();
    await page.locator('[data-test="run"]').click();
    await expect(page.locator('[data-test="run-alert"]')).toContainText('this PDF has no text to convert.');
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });

  for (const format of ['obj', 'stl', 'gltf', 'glb', 'ply'] as const) {
    test(`model-3d-converter parses a one-triangle ${format.toUpperCase()} output`, async ({ page }, testInfo) => {
      const source = [
        'o lane-a-triangle',
        'v 0 0 0',
        'v 1 0 0',
        'v 0 1 0',
        'f 1 2 3',
      ].join('\n');
      await page.goto('/model-3d-converter');
      await page.locator('[data-test="file-input"]').setInputFiles(upload('lane-a-triangle.obj', source, 'model/obj'));
      await chooseRadio(page, 'Convert to', format.toUpperCase() === 'GLTF' ? 'glTF' : format.toUpperCase());
      await expect(page.locator('[data-test="run"]')).toBeEnabled();
      await page.locator('[data-test="run"]').click();
      const bytes = await download(page, testInfo, `lane-a-triangle.${format}`);
      const parsed = await parsedModel(bytes, format);
      const expected = format === 'obj'
        ? { vertices: 3, faces: 1 }
        : format === 'stl' || format === 'ply'
          ? { vertices: 3, triangles: 1, size: [1, 1, 0] }
          : { vertices: 3, triangles: 1, min: [0, 0, 0], max: [1, 1, 0], magic: format === 'glb' ? 'glTF' : undefined };
      expect(parsed).toMatchObject(expected);
    });
  }

  test('model-3d-converter explains an OBJ with no mesh', async ({ page }) => {
    await page.goto('/model-3d-converter');
    await page.locator('[data-test="file-input"]').setInputFiles(upload('lane-a-empty.obj', 'o lane-a-empty\n', 'model/obj'));
    await expect(page.locator('[data-test="run"]')).toBeEnabled();
    await page.locator('[data-test="run"]').click();
    await expect(page.locator('[data-test="run-alert"]')).toContainText('this 3D file has no shapes to convert.');
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });

  for (const format of ['ttf', 'woff', 'woff2'] as const) {
    test(`font-converter parses the downloaded ${format.toUpperCase()} font`, async ({ page }, testInfo) => {
      const source = await readFile(new URL('../../node_modules/@fontsource/dm-sans/files/dm-sans-latin-400-normal.woff', import.meta.url));
      const before = await fontShape(source, 'woff');
      await page.goto('/font-converter');
      await page.locator('[data-test="file-input"]').setInputFiles({ name: 'lane-a-font.woff', mimeType: 'font/woff', buffer: source });
      await chooseRadio(page, 'Convert to', format.toUpperCase());
      await expect(page.locator('[data-test="run"]')).toBeEnabled();
      await page.locator('[data-test="run"]').click();
      const output = await download(page, testInfo, `lane-a-font.${format}`);
      expect(await fontShape(output, format)).toEqual(before);
    });
  }

  test('font-converter explains a file that is not a font', async ({ page }) => {
    await page.goto('/font-converter');
    await page.locator('[data-test="file-input"]').setInputFiles(upload('lane-a-broken.woff', 'not a font', 'font/woff'));
    await expect(page.locator('[data-test="run"]')).toBeEnabled();
    await page.locator('[data-test="run"]').click();
    await expect(page.locator('[data-test="run-alert"]')).toContainText('Virki could not read this font.');
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });
});

test('a page whose script chunk was cancelled once still opens', async ({ page }) => {
  let requests = 0;
  await page.route('**/assets/pinia-*.js', (route) => (requests++ === 0 ? route.abort('aborted') : route.continue()));
  await page.goto('/csv-merge');
  await expect(page.locator('.app-root')).toBeVisible();
  expect(requests).toBeGreaterThan(1);
});

test('a script chunk that never loads does not reload the page for ever', async ({ page }) => {
  let documents = 0;
  page.on('request', (request) => request.resourceType() === 'document' && documents++);
  await page.route('**/assets/pinia-*.js', (route) => route.abort('failed'));
  await page.goto('/csv-merge');
  await page.waitForTimeout(3_000);
  expect(documents).toBe(2);
});

test.describe('startup recovery', () => {
  // Without the worker every chunk request can be intercepted on both visits.
  test.use({ serviceWorkers: 'block' });

  test('a chunk cancelled again soon after a successful start is recovered too', async ({ page }) => {
    let cancel = true;
    await page.route('**/assets/pinia-*.js', (route) => {
      const abort = cancel;
      cancel = false;
      return abort ? route.abort('aborted') : route.continue();
    });
    await page.goto('/csv-merge');
    await expect(page.locator('.app-root')).toBeVisible();
    cancel = true;
    await page.goto('/csv-split');
    await expect(page.locator('.app-root')).toBeVisible();
  });
});
