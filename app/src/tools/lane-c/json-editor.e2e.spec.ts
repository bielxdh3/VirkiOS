import { readFileSync } from 'node:fs';
import { type Locator, type Page, expect, test } from '@playwright/test';
import { parse } from 'yaml';

const en = parse(readFileSync('locales/en.yml', 'utf8'));
const texts = (tool: string) => en.tools[tool].texts;
const join = (...lines: string[]) => lines.join('\n');

const LINTER_ERROR = join(
  'Error: Parse error on line 1:',
  'not json',
  '^',
  "Expecting 'STRING', 'NUMBER', 'NULL', 'TRUE', 'FALSE', '{', '[', got 'undefined'",
);

async function shows(target: Locator, expected: string) {
  await expect
    .poll(async () => (await target.innerText()).replace(/\r/g, '').trim(), { timeout: 15000 })
    .toBe(expected);
}

async function downloadText(button: Locator) {
  const downloadPromise = button.page().waitForEvent('download');
  await button.click();
  const download = await downloadPromise;
  const path = await download.path();
  if (!path) {
    throw new Error('The browser did not provide a download path');
  }
  return { filename: download.suggestedFilename(), content: readFileSync(path, 'utf8') };
}

async function chooseNativeSelect(page: Page, select: Locator, option: string) {
  await select.click();
  const menu = page.locator('.n-base-select-menu:visible');
  await expect(menu).toHaveCount(1);
  const entry = menu.locator('.n-base-select-option:visible').getByText(option, { exact: true });
  await expect(entry).toHaveCount(1);
  await entry.click();
  await expect(menu).toBeHidden();
}

async function setNumber(input: Locator, value: string) {
  await input.fill(value);
  await input.press('Enter');
  await input.blur();
  await expect(input).toHaveValue(value);
}

async function setCheckbox(page: Page, label: string, checked: boolean) {
  const checkbox = page.getByRole('checkbox', { name: label, exact: true });
  const current = (await checkbox.getAttribute('aria-checked')) === 'true';
  if (current !== checked) {
    await checkbox.click();
  }
  await expect(checkbox).toHaveAttribute('aria-checked', String(checked));
  return checkbox;
}

async function replaceJsonEditorText(page: Page, value: string) {
  const editor = page.locator('.jse-text-mode .cm-content');
  await expect(editor).toBeVisible();
  await editor.click();
  await page.keyboard.press('Control+A');
  await page.keyboard.insertText(value);
  await expect.poll(async () => (await editor.innerText()).replace(/\r/g, '').trim()).toBe(value);
}

async function replaceMonacoText(page: Page, value: string) {
  const editor = page.locator('.monaco-editor');
  await expect(editor.locator('.view-lines')).toBeVisible();
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.evaluate((text) => navigator.clipboard.writeText(text), value);
  await editor.click();
  await page.keyboard.press('Control+A');
  await page.keyboard.press('Control+V');
  await expect
    .poll(async () => (await editor.locator('.view-line').allInnerTexts()).join('\n').replace(/\u00a0/g, ' '))
    .toBe(value);
}

const formItem = (page: Page, label: string) =>
  page.locator('.n-form-item').filter({
    has: page.locator('.n-form-item-label').getByText(label, { exact: true }),
  });

const alertWithTitle = (page: Page, title: string) =>
  page.locator('.n-alert').filter({
    has: page.locator('.n-alert-body__title').getByText(title, { exact: true }),
  });

test('json-editor: edits JSON, reports selection mode, honours indent and height, repairs and downloads JSON', async ({ page }) => {
  const tool = texts('json-editor');
  await page.goto('/json-editor');
  const editor = page.locator('.jse-text-mode .cm-content');
  await expect(editor).toBeVisible();
  const pathOutput = formItem(page, tool['label-current-selected-node-jsonpath']).getByTestId('area-content');
  const output = formItem(page, tool['label-your-edited-json']).getByTestId('area-content');
  const indent = page.locator('.n-input-number input');
  const editorWrapper = page.locator('.jse-main').locator('..');

  await shows(
    output,
    join('{', '   "a": {', '      "array": [', '         1,', '         2,', '         3', '      ]', '   }', '}'),
  );

  await editor.click({ position: { x: 120, y: 10 } });
  await shows(pathOutput, 'No available in this mode');

  await replaceJsonEditorText(page, '{"name":"Ada","items":[1,2]}');
  await shows(output, join('{', '   "name": "Ada",', '   "items": [', '      1,', '      2', '   ]', '}'));

  await setNumber(indent, '2');
  const twoSpaceOutput = join('{', '  "name": "Ada",', '  "items": [', '    1,', '    2', '  ]', '}');
  await shows(output, twoSpaceOutput);
  const file = await downloadText(page.getByRole('button', { name: en.textareaCopyable.download, exact: true }));
  expect(file.filename).toBe('output.json');
  expect(file.content).toBe(twoSpaceOutput);

  await setNumber(indent, '0');
  await shows(output, '{"name":"Ada","items":[1,2]}');

  await setNumber(indent, '2');
  await expect(editorWrapper).not.toHaveAttribute('style', /height:\s*80vh/);
  await setCheckbox(page, tool['label-auto-height'], true);
  await expect(editorWrapper).toHaveAttribute('style', /height:\s*80vh/);
  await setCheckbox(page, tool['label-auto-height'], false);
  await expect(editorWrapper).not.toHaveAttribute('style', /height:\s*80vh/);

  await replaceJsonEditorText(page, '{"a": 1');
  await shows(output, '{"a": 1');
  await page.getByRole('button', { name: tool['repair-json'], exact: true }).click();
  await expect.poll(async () => (await editor.innerText()).replace(/\r/g, '').trim()).toBe('{"a": 1}');
  await shows(output, join('{', '  "a": 1', '}'));

  await replaceJsonEditorText(page, '{"a":1}');
  await shows(output, join('{', '  "a": 1', '}'));
  await setCheckbox(page, tool['label-auto-height'], true);
  await expect(editorWrapper).toHaveAttribute('style', /height:\s*80vh/);
  await page.reload();

  await expect(page.locator('.jse-text-mode .cm-content')).toHaveText('{"a": 1}');
  await shows(formItem(page, tool['label-your-edited-json']).getByTestId('area-content'), join('{', '  "a": 1', '}'));
  await expect(page.locator('.n-input-number input')).toHaveValue('2');
  await expect(page.getByRole('checkbox', { name: tool['label-auto-height'], exact: true })).toHaveAttribute(
    'aria-checked',
    'true',
  );
  await expect(page.locator('.jse-main').locator('..')).toHaveAttribute('style', /height:\s*80vh/);
});

test('json-editor: validates custom schemas, keeps parse errors and persists the selected schema', async ({ page }) => {
  const tool = texts('json-editor');
  await page.goto('/json-editor');
  const schema = page.getByPlaceholder(tool['placeholder-paste-your-json-schema-here']);
  const schemaAlert = alertWithTitle(page, tool['title-schema-validation-errors']);
  const schemaText = '{"type":"object","required":["name"]}';

  await replaceJsonEditorText(page, '{"id":1}');
  await chooseNativeSelect(page, page.locator('.n-select').first(), tool['label-custom']);
  await schema.fill(schemaText);
  await expect(schemaAlert).toBeVisible();
  await expect(schemaAlert.locator('li')).toHaveText(['instance requires property "name"']);

  await replaceJsonEditorText(page, '{"name":"ok"}');
  await expect(schemaAlert).toHaveCount(0);

  await schema.fill('{"type":');
  await expect(schemaAlert).toBeVisible();
  await expect(schemaAlert.locator('li')).toHaveText([/^Schema parsing error:/]);
  await replaceJsonEditorText(page, '{"name":"still"}');
  await expect(schemaAlert).toBeVisible();
  await expect(schemaAlert.locator('li')).toHaveText([/^Schema parsing error:/]);

  await schema.fill('{"type":"object","required":["name","id"]}');
  await expect(schemaAlert.locator('li')).toHaveText(['instance requires property "id"']);
  await replaceJsonEditorText(page, '{"name":"ok","id":7}');
  await expect(schemaAlert).toHaveCount(0);
  await expect(page).toHaveURL(/[?&]schema=custom/);

  await page.reload();
  await expect(schema).toBeVisible();
  await expect(schema).toHaveValue('{"type":"object","required":["name","id"]}');
  await expect(schemaAlert).toHaveCount(0);
  await expect(page.locator('.jse-text-mode .cm-content')).toHaveText('{"name":"ok","id":7}');

  await chooseNativeSelect(page, page.locator('.n-select').first(), tool['label-no-validation']);
  await expect(schema).toHaveCount(0);
  await expect(schemaAlert).toHaveCount(0);
  await chooseNativeSelect(page, page.locator('.n-select').first(), tool['label-custom']);
  await expect(schema).toBeVisible();
  await expect(schema).toHaveValue('{"type":"object","required":["name","id"]}');
  await expect(schemaAlert).toHaveCount(0);
});

test('json-linter: reports exact syntax errors, repairs and formats JSON, downloads and persists options', async ({ page }) => {
  const tool = texts('json-linter');
  await page.goto('/json-linter');
  const output = page.getByTestId('area-content');
  const title = page.locator('.c-card-title');
  const repairSwitch = page.getByRole('switch');
  const indent = page.locator('.n-input-number input');
  const conversionAlert = alertWithTitle(page, tool['title-the-following-errors-occured']);
  const successAlert = page.locator('.n-alert').filter({ hasText: tool['tag-validation-successful'] });

  await expect(repairSwitch).toHaveAttribute('aria-checked', 'true');
  await expect(title).toHaveText(tool['title-repaired-version']);

  await replaceMonacoText(page, '{"a":1,"b":[1,2]}');
  await expect(successAlert).toBeVisible();
  await expect(conversionAlert).toHaveCount(0);
  await expect(title).toHaveText(tool['title-repaired-version']);
  await shows(output, join('{', '   "a": 1,', '   "b": [', '      1,', '      2', '   ]', '}'));

  await setNumber(indent, '2');
  const twoSpaceOutput = join('{', '  "a": 1,', '  "b": [', '    1,', '    2', '  ]', '}');
  await shows(output, twoSpaceOutput);
  const file = await downloadText(page.getByRole('button', { name: en.textareaCopyable.download, exact: true }));
  expect(file.filename).toBe('output.json');
  expect(file.content).toBe(twoSpaceOutput);
  await setNumber(indent, '0');
  await shows(output, '{"a":1,"b":[1,2]}');
  await setNumber(indent, '2');

  await repairSwitch.click();
  await expect(repairSwitch).toHaveAttribute('aria-checked', 'false');
  await expect(title).toHaveText(tool['title-formatted-version']);
  await shows(output, twoSpaceOutput);

  await replaceMonacoText(page, 'not json');
  await expect(conversionAlert).toBeVisible();
  await expect.poll(async () => (await conversionAlert.locator('pre').textContent())?.trim()).toBe(LINTER_ERROR);
  await expect(successAlert).toHaveCount(0);
  await expect(title).toHaveCount(0);
  await expect(output).toHaveCount(0);

  await repairSwitch.click();
  await expect(repairSwitch).toHaveAttribute('aria-checked', 'true');
  await expect(title).toHaveText(tool['title-repaired-version']);
  await shows(output, '"not json"');
  await expect(conversionAlert).toBeVisible();

  await replaceMonacoText(page, '{a: 1, b: [2, 3]}');
  await expect(conversionAlert).toBeVisible();
  await expect(conversionAlert.locator('pre')).toContainText('Parse error on line 1:');
  await shows(output, join('{', '  "a": 1,', '  "b": [', '    2,', '    3', '  ]', '}'));

  await replaceMonacoText(page, '{"a":1,"b":[1,2]}');
  await expect(conversionAlert).toHaveCount(0);
  await expect(successAlert).toBeVisible();
  await shows(output, twoSpaceOutput);
});

test('json-linter: validates custom schemas, keeps parse errors and persists schema options', async ({ page }) => {
  const tool = texts('json-linter');
  await page.goto('/json-linter');
  const select = page.locator('.n-select').first();
  const schema = page.getByPlaceholder(tool['placeholder-paste-your-json-schema-here']);
  const schemaAlert = alertWithTitle(page, tool['title-schema-validation-errors']);
  const conversionAlert = alertWithTitle(page, tool['title-the-following-errors-occured']);
  const successAlert = page.locator('.n-alert').filter({ hasText: tool['tag-validation-successful'] });
  const output = page.getByTestId('area-content');
  const title = page.locator('.c-card-title');
  const repairSwitch = page.getByRole('switch');
  const schemaText = '{"type":"object","required":["name"]}';

  await replaceMonacoText(page, '{"name":"ok"}');
  await chooseNativeSelect(page, select, tool['label-custom']);
  await schema.fill(schemaText);
  await expect(schemaAlert).toHaveCount(0);

  await replaceMonacoText(page, '{"id":1}');
  await expect(schemaAlert).toBeVisible();
  await expect(schemaAlert.locator('li')).toHaveText(['instance requires property "name"']);

  await replaceMonacoText(page, '{"name":"ok"}');
  await schema.fill('{"type":');
  await expect(schemaAlert).toBeVisible();
  await expect(schemaAlert.locator('li')).toHaveText([/^Schema parsing error:/]);
  await replaceMonacoText(page, '{"name":"still"}');
  await expect(schemaAlert).toBeVisible();
  await expect(schemaAlert.locator('li')).toHaveText([/^Schema parsing error:/]);

  await schema.fill(schemaText);
  await expect(schemaAlert).toHaveCount(0);
  await expect(page).toHaveURL(/[?&]schema=custom/);
  await setNumber(page.locator('.n-input-number input'), '2');
  await repairSwitch.click();
  await expect(repairSwitch).toHaveAttribute('aria-checked', 'false');
  await page.reload();

  await expect(repairSwitch).toHaveAttribute('aria-checked', 'false');
  await expect(select).toContainText(tool['label-custom']);
  await expect(schema).toBeVisible();
  await expect(schema).toHaveValue(schemaText);

  await replaceMonacoText(page, '{"a":1}');
  await expect(page.locator('.n-input-number input')).toHaveValue('2');
  await expect(conversionAlert).toHaveCount(0);
  await expect(successAlert).toBeVisible();
  await expect(title).toHaveText(tool['title-formatted-version']);
  await shows(output, join('{', '  "a": 1', '}'));
  await expect(schemaAlert).toBeVisible();
  await expect(schemaAlert.locator('li')).toHaveText(['instance requires property "name"']);

  await replaceMonacoText(page, '{"name":"ok"}');
  await expect(schemaAlert).toHaveCount(0);
  await shows(output, join('{', '  "name": "ok"', '}'));

  await chooseNativeSelect(page, select, tool['label-no-validation']);
  await expect(schema).toHaveCount(0);
  await expect(schemaAlert).toHaveCount(0);
});