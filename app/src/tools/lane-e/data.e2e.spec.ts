import { Buffer } from 'node:buffer';
import { type Page, expect, test } from '@playwright/test';
import * as XLSX from 'xlsx';
import YAML from 'yaml';
import { download, file, upload } from './helpers';

const rows = [{ 'id': '1', 'user.name': 'Ann' }, { 'id': '2', 'user.name': 'O\'Hara' }];
const nested = [{ id: '1', user: { name: 'Ann' } }, { id: '2', user: { name: 'O\'Hara' } }];

const formats = [
  ['JSON', 'json', (text: string) => expect(JSON.parse(text)).toEqual(rows)],
  ['YAML', 'yaml', (text: string) => expect(YAML.parse(text)).toEqual(rows)],
  ['SQL INSERT', 'sql', (text: string) => expect(text).toBe('INSERT INTO people (id, user.name) VALUES (\'1\', \'Ann\');\nINSERT INTO people (id, user.name) VALUES (\'2\', \'O\'\'Hara\');')],
  ['CSV (comma)', 'csv', (text: string) => expect(text).toBe('"id","user.name"\n"1","Ann"\n"2","O\'Hara"')],
  ['CSV (semicolon)', 'csv', (text: string) => expect(text).toBe('"id";"user.name"\n"1";"Ann"\n"2";"O\'Hara"')],
  ['CSV (tab)', 'tsv', (text: string) => expect(text).toBe('"id"\t"user.name"\n"1"\t"Ann"\n"2"\t"O\'Hara"')],
  ['Markdown', 'md', (text: string) => expect(text).toBe('| id | user.name |\n| --- | --- |\n| 1 | Ann |\n| 2 | O\'Hara |')],
  ['XML', 'xml', (text: string) => expect(text).toBe('<root><id>1</id><user.name>Ann</user.name></root><root><id>2</id><user.name>O\'Hara</user.name></root>')],
] as const;

async function pickFormat(page: Page, label: string) {
  await page.locator('.n-base-selection').last().click();
  await page.locator('.n-base-select-option').filter({ has: page.getByText(label, { exact: true }) }).click();
}

async function converted(page: Page) {
  const result = await download(page, () => page.getByRole('button', { name: 'Download', exact: true }).click());
  return { name: result.name, text: result.bytes.toString('utf8') };
}

async function everyFormat(page: Page, available: typeof formats[number][]) {
  const convert = page.getByRole('button', { name: 'Convert', exact: true });
  for (const [label, extension, check] of available) {
    await pickFormat(page, label);
    if (label === 'SQL INSERT') {
      await page.getByLabel('Table Name:').fill('people');
    }
    await convert.click();
    await expect(page.locator('[data-test-id="area-content"]')).toContainText('Ann');
    const result = await converted(page);
    expect(result.name, label).toBe(`output.${extension}`);
    check(result.text);
  }
}

async function workbook(page: Page, sheet: string) {
  const result = await download(page, () => page.getByRole('button', { name: 'Convert', exact: true }).click());
  expect(result.name).toBe(`${sheet}.xlsx`);
  const book = XLSX.read(result.bytes, { type: 'buffer' });
  expect(book.SheetNames).toEqual([sheet]);
  return XLSX.utils.sheet_to_json(book.Sheets[sheet]);
}

test('csv-to-data converts a file or pasted text to every format', async ({ page }) => {
  await page.goto('/csv-to-data');
  await upload(page, file('people.csv', 'id,user.name\n1,Ann\n2,O\'Hara', 'text/csv'));
  await everyFormat(page, [...formats]);
  await pickFormat(page, 'XLSX');
  expect(await workbook(page, 'people')).toEqual(rows);

  await pickFormat(page, 'JSON');
  const convert = page.getByRole('button', { name: 'Convert', exact: true });
  const nestify = page.locator('.n-form-item').filter({ hasText: 'Nestify' }).getByRole('checkbox');
  await nestify.click();
  await convert.click();
  await expect.poll(async () => JSON.parse((await converted(page)).text)).toEqual(nested);
  await nestify.click();
  await page.locator('.n-form-item').filter({ hasText: 'Typed Values' }).getByRole('checkbox').click();
  await convert.click();
  await expect.poll(async () => JSON.parse((await converted(page)).text)).toEqual(rows.map(row => ({ ...row, id: Number(row.id) })));

  await page.locator('.n-radio').filter({ hasText: 'Content' }).click();
  await page.locator('textarea').first().fill('a;b\n3;4');
  await convert.click();
  await expect.poll(async () => JSON.parse((await converted(page)).text)).toEqual([{ a: 3, b: 4 }]);
  await page.locator('textarea').first().fill('only,headers');
  await convert.click();
  await expect(page.locator('.c-alert')).toContainText('No data rows found');
});

test('json-to-data converts pasted text or a .json file to every format', async ({ page }) => {
  await page.goto('/json-to-data');
  const text = page.locator('textarea').first();
  await text.fill(JSON.stringify(rows));
  await everyFormat(page, formats.slice(1));
  await pickFormat(page, 'XLSX');
  expect(await workbook(page, 'people')).toEqual(rows);

  await pickFormat(page, 'YAML');
  const convert = page.getByRole('button', { name: 'Convert', exact: true });
  await page.locator('.n-form-item').filter({ hasText: 'Nestify' }).getByRole('checkbox').click();
  await page.locator('.n-radio').filter({ hasText: 'File' }).click();
  await upload(page, file('people.json', JSON.stringify(rows), 'application/json'));
  await convert.click();
  await expect.poll(async () => YAML.parse((await converted(page)).text)).toEqual(nested);

  await upload(page, file('bad.json', '{ nope', 'application/json'));
  await convert.click();
  await expect(page.locator('.c-alert')).toContainText('JSON5');
});

test('excel-to-data converts the chosen sheet to every format', async ({ page }) => {
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, XLSX.utils.json_to_sheet(rows), 'First');
  XLSX.utils.book_append_sheet(book, XLSX.utils.json_to_sheet([{ other: 'Ann B' }]), 'Second');
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([['header only']]), 'Empty');
  const bytes = XLSX.write(book, { type: 'buffer', bookType: 'xlsx' }) as Buffer;

  await page.goto('/excel-to-data');
  await upload(page, file('book.xlsx', bytes, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'));
  await everyFormat(page, [...formats]);

  await pickFormat(page, 'JSON');
  const convert = page.getByRole('button', { name: 'Convert', exact: true });
  await page.locator('.n-form-item').filter({ hasText: 'Nestify' }).getByRole('checkbox').click();
  await convert.click();
  await expect.poll(async () => JSON.parse((await converted(page)).text)).toEqual(nested);

  const sheet = async (name: string) => {
    await page.locator('.n-base-selection').first().click();
    await page.locator('.n-base-select-option').filter({ has: page.getByText(name, { exact: true }) }).click();
    await convert.click();
  };
  await sheet('Second');
  await expect.poll(async () => JSON.parse((await converted(page)).text)).toEqual([{ other: 'Ann B' }]);
  await sheet('Empty');
  await expect(page.locator('.c-alert')).toContainText('No data rows found');

  // A zip header with nothing readable behind it.
  await upload(page, file('broken.xlsx', Uint8Array.from([0x50, 0x4B, 3, 4, 1, 2, 3]), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'));
  await expect(page.locator('.c-alert')).toContainText('Error');
});

test('har-sanitizer redacts the checked secrets, keeps the rest and reports bad input', async ({ page }) => {
  const har = {
    log: {
      entries: [{
        request: {
          headers: [{ name: 'Authorization', value: 'Bearer SECRET-AUTH' }, { name: 'X-Keep', value: 'KEEP-ME' }],
          queryString: [{ name: 'token', value: 'SECRET-TOKEN' }],
          cookies: [{ name: 'sid', value: 'SECRET-COOKIE' }],
          postData: { params: [{ name: 'password', value: 'SECRET-PASSWORD' }] },
        },
        response: {
          headers: [],
          cookies: [],
          content: { mimeType: 'application/javascript', text: 'SECRET-SCRIPT' },
        },
      }],
    },
  };
  await page.goto('/har-sanitizer');
  await upload(page, file('trace.har', JSON.stringify(har, null, 2), 'application/json'));
  const save = async () => {
    const result = await download(page, () => page.getByRole('button', { name: 'Sanitize and download' }).click());
    expect(result.name).toBe('sanitized-trace.har');
    const text = result.bytes.toString('utf8');
    JSON.parse(text);
    return text;
  };
  const clean = await save();
  for (const secret of ['SECRET-AUTH', 'SECRET-TOKEN', 'SECRET-PASSWORD', 'SECRET-SCRIPT']) {
    expect(clean).not.toContain(secret);
  }
  expect(clean).toContain('KEEP-ME');
  expect(clean).toContain('SECRET-COOKIE');

  await page.getByRole('checkbox', { name: 'All Cookies' }).click();
  expect(await save()).not.toContain('SECRET-COOKIE');
  await page.getByRole('checkbox', { name: 'X-Keep' }).click();
  expect(await save()).not.toContain('KEEP-ME');

  await upload(page, file('bad.har', 'not a har', 'application/json'));
  await expect(page.locator('.c-alert')).toContainText('SyntaxError');
});
