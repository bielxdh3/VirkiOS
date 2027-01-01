import { readFile } from 'node:fs/promises';
import { type Page, expect, test } from '@playwright/test';
import { parse as parseYaml } from 'yaml';
import * as XLSX from 'xlsx';

const htmlTable = [
  '<table>',
  '<thead>',
  '<tr><th>id</th><th>name</th><th>info.age</th><th>active</th><th>rating</th></tr>',
  '</thead>',
  '<tbody>',
  '<tr><td>1</td><td>Alice</td><td>30</td><td>true</td><td>4.5</td></tr>',
  '<tr><td>2</td><td>Bob</td><td>25</td><td>false</td><td>3.0</td></tr>',
  '</tbody>',
  '</table>',
].join('\n');

const untypedRows = [
  { id: '1', name: 'Alice', 'info.age': '30', active: 'true', rating: '4.5' },
  { id: '2', name: 'Bob', 'info.age': '25', active: 'false', rating: '3.0' },
];

const typedRows = [
  { id: 1, name: 'Alice', 'info.age': 30, active: true, rating: 4.5 },
  { id: 2, name: 'Bob', 'info.age': 25, active: false, rating: 3 },
];

const htmlInput = (page: Page) => page.getByPlaceholder('Your HTML here...');
const output = (page: Page) => page.getByTestId('area-content');

function formItem(page: Page, label: string) {
  return page.locator('.n-form-item').filter({ has: page.getByText(label, { exact: true }) }).first();
}

async function selectFormat(page: Page, label: string) {
  const select = formItem(page, 'Select output format:').locator('.n-base-selection');
  await select.click();
  await page.locator('.n-base-select-option:visible').getByText(label, { exact: true }).click();
  await expect(select).toContainText(label);
}

async function toggleOption(page: Page, label: string, checked = true) {
  const checkbox = formItem(page, label).locator('.n-checkbox');
  await checkbox.click();
  if (checked) {
    await expect(checkbox).toHaveClass(/n-checkbox--checked/);
  } else {
    await expect(checkbox).not.toHaveClass(/n-checkbox--checked/);
  }
}

async function convert(page: Page, expected: string) {
  await page.getByRole('button', { name: 'Convert', exact: true }).click();
  await expect.poll(async () => (await output(page).innerText()).trim()).toBe(expected.trim());
}

async function downloadWorkbook(page: Page) {
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Convert', exact: true }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe('TableName.xlsx');
  const bytes = await readFile((await download.path())!);
  return XLSX.read(new Uint8Array(bytes), { type: 'array' });
}

test.describe('Tool - HTML to data', () => {
  test('converts every text output format from the same HTML table', async ({ page }) => {
    await page.goto('/html-to-data');
    await expect(page).toHaveTitle('HTML to data - Virki OS');

    const input = htmlInput(page);
    const convertButton = page.getByRole('button', { name: 'Convert', exact: true });
    await expect(convertButton).toBeDisabled();
    await input.fill(htmlTable);
    await expect(convertButton).toBeEnabled();

    const json = JSON.stringify(untypedRows, null, 2);
    await convert(page, json);

    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download', exact: true }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toBe('output.json');
    expect(await readFile((await download.path())!, 'utf8')).toBe(json);

    await selectFormat(page, 'YAML');
    await page.getByRole('button', { name: 'Convert', exact: true }).click();
    await expect.poll(async () => (await output(page).innerText()).trim()).toContain('- id:');
    await expect.poll(async () => parseYaml((await output(page).innerText()).trim())).toEqual(untypedRows);

    await selectFormat(page, 'SQL INSERT');
    await page.locator('.c-input-text').filter({ hasText: 'Table Name:' }).locator('input').fill('report');
    await convert(
      page,
      [
        "INSERT INTO report (id, name, info.age, active, rating) VALUES ('1', 'Alice', '30', 'true', '4.5');",
        "INSERT INTO report (id, name, info.age, active, rating) VALUES ('2', 'Bob', '25', 'false', '3.0');",
      ].join('\n'),
    );

    const csvBody = ['"id","name","info.age","active","rating"', '"1","Alice","30","true","4.5"', '"2","Bob","25","false","3.0"'];
    await selectFormat(page, 'CSV (comma)');
    await convert(page, csvBody.join('\n'));
    await selectFormat(page, 'CSV (semicolon)');
    await convert(page, csvBody.map(line => line.replaceAll(',', ';')).join('\n'));
    await selectFormat(page, 'CSV (tab)');
    await convert(page, csvBody.map(line => line.replaceAll(',', '\t')).join('\n'));

    await selectFormat(page, 'Markdown');
    await convert(
      page,
      [
        '| id | name | info.age | active | rating |',
        '| --- | --- | --- | --- | --- |',
        '| 1 | Alice | 30 | true | 4.5 |',
        '| 2 | Bob | 25 | false | 3.0 |',
      ].join('\n'),
    );

    await selectFormat(page, 'XML');
    await convert(
      page,
      '<root><id>1</id><name>Alice</name><info.age>30</info.age><active>true</active><rating>4.5</rating></root>'
      + '<root><id>2</id><name>Bob</name><info.age>25</info.age><active>false</active><rating>3.0</rating></root>',
    );
  });

  test('parses typed values and applies nestify', async ({ page }) => {
    await page.goto('/html-to-data');
    await htmlInput(page).fill(htmlTable);

    await toggleOption(page, 'Typed Values');
    await convert(page, JSON.stringify(typedRows, null, 2));

    await selectFormat(page, 'YAML');
    await page.getByRole('button', { name: 'Convert', exact: true }).click();
    await expect.poll(async () => (await output(page).innerText()).trim()).toContain('- id:');
    await expect.poll(async () => parseYaml((await output(page).innerText()).trim())).toEqual(typedRows);

    await selectFormat(page, 'SQL INSERT');
    await page.locator('.c-input-text').filter({ hasText: 'Table Name:' }).locator('input').fill('report');
    await convert(
      page,
      [
        "INSERT INTO report (id, name, info.age, active, rating) VALUES (1, 'Alice', 30, true, 4.5);",
        "INSERT INTO report (id, name, info.age, active, rating) VALUES (2, 'Bob', 25, false, 3);",
      ].join('\n'),
    );

    await selectFormat(page, 'CSV (comma)');
    await convert(
      page,
      [
        '"id","name","info.age","active","rating"',
        '"1","Alice","30","true","4.5"',
        '"2","Bob","25","false","3"',
      ].join('\n'),
    );

    await selectFormat(page, 'JSON');
    await toggleOption(page, "Nestify ('a.b.c' to nested objects)");
    await page.getByRole('button', { name: 'Convert', exact: true }).click();
    await expect.poll(async () => JSON.parse((await output(page).innerText()).trim())).toEqual([
      { id: 1, name: 'Alice', info: { age: 30 }, active: true, rating: 4.5 },
      { id: 2, name: 'Bob', info: { age: 25 }, active: false, rating: 3 },
    ]);
  });

  test('downloads an XLSX workbook with raw and typed cells', async ({ page }) => {
    await page.goto('/html-to-data');
    await htmlInput(page).fill(htmlTable);
    await selectFormat(page, 'XLSX');

    const untypedWorkbook = await downloadWorkbook(page);
    expect(untypedWorkbook.SheetNames).toEqual(['TableName']);
    expect(XLSX.utils.sheet_to_json(untypedWorkbook.Sheets.TableName)).toEqual(untypedRows);

    await toggleOption(page, 'Typed Values');
    const typedWorkbook = await downloadWorkbook(page);
    expect(typedWorkbook.SheetNames).toEqual(['TableName']);
    expect(XLSX.utils.sheet_to_json(typedWorkbook.Sheets.TableName)).toEqual(typedRows);
  });

  test('shows clear errors for missing, multiple and empty tables', async ({ page }) => {
    await page.goto('/html-to-data');
    const input = htmlInput(page);
    const button = page.getByRole('button', { name: 'Convert', exact: true });
    const alert = page.locator('.c-alert');

    await input.fill('<p>Just some text without a table</p>');
    await button.click();
    await expect(alert).toHaveText('No HTML table was found in the provided content.');
    await expect(output(page)).toHaveCount(0);

    await input.fill(`${htmlTable}\n${htmlTable}`);
    await button.click();
    await expect(alert).toHaveText('Cannot convert multiple tables at once');
    await expect(output(page)).toHaveCount(0);

    await input.fill('<table><thead><tr><th>id</th><th>name</th></tr></thead><tbody></tbody></table>');
    await button.click();
    await expect(alert).toHaveText('The HTML table does not contain any data rows.');
    await expect(output(page)).toHaveCount(0);

    await input.fill(htmlTable);
    await button.click();
    await expect(alert).toHaveCount(0);
    await expect.poll(async () => (await output(page).innerText()).trim()).toBe(JSON.stringify(untypedRows, null, 2));
  });
});