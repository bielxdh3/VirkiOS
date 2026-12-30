import { Buffer } from 'node:buffer';
import { type Page, expect, test } from '@playwright/test';
import * as XLSX from 'xlsx';
import { download, file, upload } from './helpers';

// A minimal Outlook message: a compound file with one stream per property.
function msg() {
  const cfb = XLSX.CFB.utils.cfb_new();
  const add = (path: string, content: Buffer) => XLSX.CFB.utils.cfb_add(cfb, path, content);
  const text = (folder: string, tag: string, value: string) => add(`${folder}__substg1.0_${tag}001F`, Buffer.from(value, 'utf16le'));
  text('/', '0037', 'Lane E subject');
  text('/', '1000', 'Body of the lane E message');
  text('/', '0C1A', 'Ann Sender');
  text('/', '0C1F', 'ann@example.com');
  const recipient = '/__recip_version1.0_#00000000/';
  text(recipient, '3001', 'Bob Reader');
  text(recipient, '3003', 'bob@example.com');
  const attachment = '/__attach_version1.0_#00000000/';
  text(attachment, '3707', 'notes.txt');
  add(`${attachment}__substg1.0_37010102`, Buffer.from('attached notes'));
  return Buffer.from(XLSX.CFB.write(cfb, { type: 'buffer' }) as Uint8Array);
}

test('outlook-parser shows the message and hands out its attachment', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/outlook-parser');
  await upload(page, file('lane-e.msg', msg()));
  const value = (label: string) => page.getByLabel(label);
  // Say why when the output card never shows.
  await expect.poll(async () => (await value('Subject').count()) || [...errors, ...await page.locator('.c-alert').allTextContents()].join()).toBe(1);
  await expect(value('Subject')).toHaveValue('Lane E subject');
  await expect(value('Sender name')).toHaveValue('Ann Sender');
  await expect(value('Sender email')).toHaveValue('ann@example.com');
  await expect.poll(() => page.locator('input').evaluateAll(inputs => inputs.map(input => (input as HTMLInputElement).value))).toContain('Bob Reader/bob@example.com');
  await page.getByText('See content').click();
  await expect(page.getByText('Body of the lane E message')).toBeVisible();
  const row = page.getByRole('row').filter({ hasText: 'notes.txt' });
  const saved = await download(page, () => row.getByRole('button').click());
  expect([saved.name, saved.bytes.toString()]).toEqual(['notes.txt', 'attached notes']);

  await upload(page, file('broken.msg', 'this is not a message'));
  await expect(page.locator('.c-alert')).toContainText(/error/i);
  await expect(page.getByText('notes.txt')).toHaveCount(0);
});

// Parquet metadata is Thrift compact protocol: these are the few shapes it needs.
type Field = [id: number, type: 'i32' | 'i64' | 'string' | 'struct' | 'list', value: unknown];
const codes = { i32: 5, i64: 6, string: 8, list: 9, struct: 12 };
const varint = (n: number): number[] => (n > 127 ? [(n & 127) | 128, ...varint(n >>> 7)] : [n]);
function encode(type: keyof typeof codes, value: unknown): number[] {
  if (type === 'i32' || type === 'i64') {
    return varint((value as number) * 2);
  }
  if (type === 'string') {
    const bytes = [...Buffer.from(value as string)];
    return [...varint(bytes.length), ...bytes];
  }
  if (type === 'list') {
    const [of, items] = value as [keyof typeof codes, unknown[]];
    return [(items.length << 4) | codes[of], ...items.flatMap(item => encode(of, item))];
  }
  let last = 0;
  const out = (value as Field[]).flatMap(([id, kind, content]) => {
    const header = ((id - last) << 4) | codes[kind];
    last = id;
    return [header, ...encode(kind, content)];
  });
  return [...out, 0];
}

// Two required columns, `id` (INT64) and `name` (UTF8), uncompressed, plain encoded.
function parquet(rows: [number, string][]) {
  const parts = [Buffer.from('PAR1')];
  let offset = 4;
  const columns = ([['id', 2], ['name', 6]] as const).map(([name, type], column) => {
    const data = Buffer.concat(rows.map((row) => {
      if (column === 0) {
        const number = Buffer.alloc(8);
        number.writeBigInt64LE(BigInt(row[0]));
        return number;
      }
      const length = Buffer.alloc(4);
      length.writeUInt32LE(Buffer.byteLength(row[1]));
      return Buffer.concat([length, Buffer.from(row[1])]);
    }));
    const header = Buffer.from(encode('struct', [[1, 'i32', 0], [2, 'i32', data.length], [3, 'i32', data.length], [5, 'struct', [[1, 'i32', rows.length], [2, 'i32', 0], [3, 'i32', 3], [4, 'i32', 3]]]]));
    const size = header.length + data.length;
    const chunk: Field[] = [[2, 'i64', offset], [3, 'struct', [[1, 'i32', type], [2, 'list', ['i32', [0]]], [3, 'list', ['string', [name]]], [4, 'i32', 0], [5, 'i64', rows.length], [6, 'i64', size], [7, 'i64', size], [9, 'i64', offset]]]];
    parts.push(header, data);
    offset += size;
    return chunk;
  });
  const schema = [
    [[4, 'string', 'schema'], [5, 'i32', 2]],
    [[1, 'i32', 2], [3, 'i32', 0], [4, 'string', 'id']],
    [[1, 'i32', 6], [3, 'i32', 0], [4, 'string', 'name'], [6, 'i32', 0]],
  ];
  const footer = Buffer.from(encode('struct', [[1, 'i32', 1], [2, 'list', ['struct', schema]], [3, 'i64', rows.length], [4, 'list', ['struct', [[[1, 'list', ['struct', columns]], [2, 'i64', offset - 4], [3, 'i64', rows.length]]]]]]));
  const length = Buffer.alloc(4);
  length.writeUInt32LE(footer.length);
  return Buffer.concat([...parts, footer, length, Buffer.from('PAR1')]);
}

test('parquets-reader shows the rows as JSON and as a table that exports to CSV', async ({ page }) => {
  await page.goto('/parquets-reader');
  await upload(page, file('people.parquet', parquet([[1, 'Ann'], [2, 'Bob']])));
  const json = await download(page, () => page.getByRole('button', { name: 'Download', exact: true }).click());
  expect(json.name).toBe('people.parquet.json');
  expect(JSON.parse(json.bytes.toString())).toEqual([{ id: 1, name: 'Ann' }, { id: 2, name: 'Bob' }]);
  await page.getByText('Table view').click();
  await expect(page.getByRole('cell', { name: 'Bob' })).toBeVisible();
  const csv = await download(page, () => page.getByRole('button', { name: /CSV/ }).click());
  expect(csv.name).toBe('people.parquet.csv');
  expect(csv.bytes.toString().replace(/^\uFEFF/, '').split(/\r?\n/)).toEqual(['id,name', '1,Ann', '2,Bob']);

  await upload(page, file('broken.parquet', 'this is not a parquet file'));
  await expect(page.locator('.c-alert')).toContainText(/parquet/i);
});

// Draws a black square in the middle of a white picture.
async function square(page: Page) {
  const url = await page.evaluate(() => {
    const canvas = Object.assign(document.createElement('canvas'), { width: 100, height: 100 });
    const context = canvas.getContext('2d')!;
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, 100, 100);
    context.fillStyle = '#000000';
    context.fillRect(25, 25, 50, 50);
    return canvas.toDataURL('image/png');
  });
  return Buffer.from(url.slice(url.indexOf(',') + 1), 'base64');
}

// Renders an SVG on white and reads the brightness at the centre and near a corner.
async function rendered(page: Page, svg: Buffer) {
  return page.evaluate(async (base64) => {
    const image = new Image();
    image.src = `data:image/svg+xml;base64,${base64}`;
    await image.decode();
    const context = Object.assign(document.createElement('canvas'), { width: 100, height: 100 }).getContext('2d')!;
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, 100, 100);
    context.drawImage(image, 0, 0, 100, 100);
    return [context.getImageData(50, 50, 1, 1).data[0]!, context.getImageData(5, 5, 1, 1).data[0]!];
  }, svg.toString('base64'));
}

test('potrace traces the shape in every mode and fitting and reports a broken image', async ({ page }) => {
  test.setTimeout(180_000);
  await page.goto('/potrace');
  await upload(page, file('square.png', await square(page), 'image/png'));
  const trace = page.getByRole('button', { name: 'Trace', exact: true });
  const check = async (label: string) => {
    await trace.click();
    await expect(page.locator('.n-spin')).toHaveCount(0);
    await expect(page.locator('.c-alert'), label).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Download', exact: true }), label).toBeVisible();
    const saved = await download(page, () => page.getByRole('button', { name: 'Download', exact: true }).click());
    expect(saved.name, label).toBe('output.svg');
    expect(saved.bytes.toString(), label).toContain('<path');
    const [centre, corner] = await rendered(page, saved.bytes);
    expect(centre!, label).toBeLessThan(150);
    expect(corner!, label).toBeGreaterThan(200);
  };
  for (const mode of ['BW', 'Grayscale', 'Color (Potrace)']) {
    await page.locator('.n-radio').filter({ hasText: mode }).click();
    await check(mode);
  }
  await page.getByText('Interpolate?').click();
  await check('interpolated');
  await page.locator('.n-radio').filter({ hasText: 'Color (VTracer)' }).click();
  for (const fitting of ['Spline', 'Polygon', 'Pixel']) {
    await page.locator('.n-base-selection').first().click();
    await page.locator('.n-base-select-option').filter({ hasText: fitting }).click();
    await check(fitting);
  }

  await upload(page, file('broken.png', 'this is not an image', 'image/png'));
  for (const mode of ['BW', 'Grayscale', 'Color (Potrace)', 'Color (VTracer)']) {
    await page.locator('.n-radio').filter({ hasText: mode }).click();
    await trace.click();
    await expect(page.locator('.c-alert'), mode).toContainText('This image cannot be traced');
  }
});
