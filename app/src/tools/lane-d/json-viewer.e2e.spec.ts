import { readFile } from 'node:fs/promises';
import { type Page, expect, test } from '@playwright/test';

const rawJsonInput = (page: Page) => page.getByPlaceholder('Paste your raw JSON here...');
const customSchemaInput = (page: Page) => page.getByPlaceholder('Paste your JSON Schema here...');
const output = (page: Page) => page.getByTestId('area-content').last();
const formItem = (page: Page, label: string) =>
  page.locator('.n-form-item').filter({ hasText: label });
const switchFor = (page: Page, label: string) => formItem(page, label).locator('.n-switch');
const schemaSelect = (page: Page) => formItem(page, 'JSON schema:').locator('.n-base-selection');

async function expectOutput(page: Page, expected: string) {
  await expect.poll(async () => (await output(page).innerText()).replace(/\r/g, '').trim()).toBe(expected);
}

async function setIndent(page: Page, value: number) {
  const input = formItem(page, 'Indent size :').locator('.n-input-number input');
  await input.fill(String(value));
  await input.press('Tab');
}

async function chooseSchema(page: Page, label: string) {
  await schemaSelect(page).click();
  const menu = page.locator('.n-base-select-menu:visible');
  await expect(menu).toHaveCount(1);
  await menu.locator('.n-base-select-option').getByText(label, { exact: true }).click();
  await expect(menu).toHaveCount(0);
  await expect(schemaSelect(page)).toContainText(label);
}

test.describe('Tool - JSON viewer', () => {
  test('formats JSON with sorting, indentation, unescaping, repair and downloads the output', async ({ page }) => {
    await page.goto('/json-prettify');

    await expect(page).toHaveTitle('JSON prettify and format - Virki OS');
    await expectOutput(page, ['{', '   "foo": "bar",', '   "hello": "world"', '}'].join('\n'));

    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download', exact: true }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toBe('output.json');
    expect(await readFile((await download.path())!, 'utf8')).toBe(
      ['{', '   "foo": "bar",', '   "hello": "world"', '}'].join('\n'),
    );

    await rawJsonInput(page).fill('{"b":1,"a":{"d":4,"c":3}}');
    await expectOutput(page, ['{', '   "a": {', '      "c": 3,', '      "d": 4', '   },', '   "b": 1', '}'].join('\n'));

    await switchFor(page, 'Sort keys :').click();
    await expectOutput(page, ['{', '   "b": 1,', '   "a": {', '      "d": 4,', '      "c": 3', '   }', '}'].join('\n'));

    await setIndent(page, 0);
    await expectOutput(page, '{"b":1,"a":{"d":4,"c":3}}');
    await setIndent(page, 2);
    await expectOutput(page, ['{', '  "b": 1,', '  "a": {', '    "d": 4,', '    "c": 3', '  }', '}'].join('\n'));

    await switchFor(page, 'Sort keys :').click();
    await rawJsonInput(page).fill('{"label": "\\\\u00e9"}');
    await expectOutput(page, ['{', '  "label": "\\\\u00e9"', '}'].join('\n'));
    await switchFor(page, 'Unescape Unicode :').click();
    await expectOutput(page, ['{', '  "label": "é"', '}'].join('\n'));

    await rawJsonInput(page).fill('"{\\"b\\":2,\\"a\\":1}"');
    await expectOutput(page, '"{\\"b\\":2,\\"a\\":1}"');
    await switchFor(page, 'Unescape JSON string:').click();
    await expectOutput(page, ['{', '  "a": 1,', '  "b": 2', '}'].join('\n'));
    await switchFor(page, 'Unescape JSON string:').click();

    await rawJsonInput(page).fill('{"foo": "bar", "baz":}');
    await switchFor(page, 'Repair JSON :').click();
    await expect(page.getByText('Provided JSON is not valid.', { exact: false })).toBeVisible();
    await expect(page.getByText('Try again with "Repair JSON"', { exact: false })).toBeVisible();
    await expectOutput(page, '');
    await switchFor(page, 'Repair JSON :').click();
    await expect(page.getByText('Provided JSON is not valid.', { exact: false })).toHaveCount(0);
    await expectOutput(page, ['{', '  "baz": null,', '  "foo": "bar"', '}'].join('\n'));
  });

  test('shows the viewer tab and validates the JSON against custom schemas', async ({ page }) => {
    await page.goto('/json-prettify');
    await rawJsonInput(page).fill('{"name":"Ada","age":36}');

    const schema = {
      type: 'object',
      required: ['name', 'age'],
      properties: { name: { type: 'string' }, age: { type: 'integer' } },
    };
    await chooseSchema(page, 'Custom');
    await customSchemaInput(page).fill(JSON.stringify(schema));
    await expect(page.locator('.n-alert')).toHaveCount(0);

    await rawJsonInput(page).fill('{"name":42}');
    const alert = page.locator('.n-alert').filter({ hasText: 'Schema Validation Errors' });
    await expect(alert).toBeVisible();
    await expect(alert).toContainText('instance.name is not of a type(s) string');
    await expect(alert).toContainText('instance requires property "age"');

    await rawJsonInput(page).fill('{"name":"Ada","age":36}');
    await expect(alert).toHaveCount(0);

    await rawJsonInput(page).fill('{"name":42,"age":"old"}');
    await expect(alert).toBeVisible();
    await expect(alert).toContainText('instance.name is not of a type(s) string');
    await expect(alert).toContainText('instance.age is not of a type(s) integer');

    await customSchemaInput(page).fill('{ not a schema');
    await expect(alert).toContainText('Schema parsing error');
    await rawJsonInput(page).fill('{"name":"Ada","age":36}');
    await expect(alert).toContainText('Schema parsing error');
    await expect(alert).not.toContainText('is not of a type(s)');

    await customSchemaInput(page).fill(JSON.stringify(schema));
    await expect(alert).toHaveCount(0);

    await chooseSchema(page, 'No validation');
    await rawJsonInput(page).fill('{"name":42,"age":"old"}');
    await expect(alert).toHaveCount(0);

    await page.locator('.n-tabs-tab').getByText('Viewer', { exact: true }).click();
    const viewer = page.locator('.n-tab-pane:visible .cm-content');
    await expect(viewer).toContainText('"name": 42');
    await expect(viewer).toContainText('"age": "old"');
  });
});