import { readFileSync } from 'node:fs';
import { type Locator, type Page, expect, test } from '@playwright/test';
import { parse } from 'yaml';

const en = parse(readFileSync('locales/en.yml', 'utf8'));
const texts = (tool: string) => en.tools[tool].texts;

const area = (page: Page, nth = 0) => page.getByTestId('area-content').nth(nth);

async function shows(target: Locator, expected: string) {
  await expect
    .poll(async () => ((await target.textContent()) ?? '').replace(/\r/g, '').trim())
    .toBe(expected);
}

async function chooseNative(page: Page, select: Locator, option: string) {
  await select.click();
  const menu = page.locator('.n-base-select-menu:visible');
  await expect(menu).toHaveCount(1);
  const entry = menu.locator('.n-base-select-option:visible').getByText(option, { exact: true });
  await expect(entry).toHaveCount(1);
  await entry.click();
  await expect(menu).toBeHidden();
  await expect(select.locator('.n-base-selection')).toHaveText(option);
}

async function setColor(page: Page, index: number, value: string) {
  await page.locator('.tool-content .n-color-picker').nth(index).click();
  const input = page.locator('.n-color-picker-panel:visible input').last();
  await expect(input).toBeVisible();
  await input.fill(value);
  await input.press('Enter');
  await page.locator('.tool-content .n-form-item-label').first().click();
  await expect(page.locator('.n-color-picker-panel')).toBeHidden();
}

test('html-cleaner: strips unsafe tags and attributes and beautifies the result', async ({ page }) => {
  const tool = texts('html-cleaner');
  await page.goto('/html-cleaner');
  const input = page.getByPlaceholder(tool['placeholder-your-html-content']);
  await input.fill(
    '<div onclick="boom()" data-id="1" width="10"><p title="tip">Keep</p><span></span><script>alert(1)</script><section><p>Also</p></section></div>',
  );
  await shows(
    area(page),
    [
      '<div width="10">',
      '  <p>Keep</p>',
      '  <section>',
      '    <p>Also</p>',
      '  </section>',
      '</div>',
    ].join('\n'),
  );
});

test('html-minifier: removes newlines and whitespace between tags', async ({ page }) => {
  const tool = texts('html-minifier');
  await page.goto('/html-minifier');
  await page
    .getByPlaceholder(tool['placeholder-your-html-content'])
    .fill('<div>\n  <p>Hello</p>\n\n  <p>World</p>\n</div>');
  await shows(area(page), '<div><p>Hello</p><p>World</p></div>');
});

test('html-prettifier: indents nested elements', async ({ page }) => {
  const tool = texts('html-prettifier');
  await page.goto('/html-prettifier');
  await page
    .getByPlaceholder(tool['placeholder-your-html-content'])
    .fill('<div><p>Hello</p><ul><li>A</li><li>B</li></ul></div>');
  await shows(
    area(page),
    ['<div>', '  <p>Hello</p>', '  <ul>', '    <li>A</li>', '    <li>B</li>', '  </ul>', '</div>'].join('\n'),
  );
});

test('html-to-data: converts every format, types values, nests columns and rejects multiple tables', async ({
  page,
}) => {
  const tool = texts('html-to-data');
  const formatSelect = page
    .locator('.n-form-item')
    .filter({ hasText: 'Select output format:' })
    .locator('.n-select');
  const option = (label: string) =>
    page.locator('.n-form-item').filter({ hasText: label }).locator('.n-checkbox');
  const convert = page.getByRole('button', { name: texts('csv-to-data')['tag-convert'], exact: true });
  const input = page.getByPlaceholder(tool['placeholder-your-html']);
  const table =
    '<table><tr><th>name</th><th>age</th></tr><tr><td>Alice</td><td>30</td></tr><tr><td>Bob</td><td>25</td></tr></table>';

  await page.goto('/html-to-data');
  await expect(convert).toBeDisabled();
  await input.fill(table);
  await expect(convert).toBeEnabled();

  const jsonRows = {
    strings:
      '[\n  {\n    "name": "Alice",\n    "age": "30"\n  },\n  {\n    "name": "Bob",\n    "age": "25"\n  }\n]',
    typed:
      '[\n  {\n    "name": "Alice",\n    "age": 30\n  },\n  {\n    "name": "Bob",\n    "age": 25\n  }\n]',
  };

  const convertAndShow = async (expected: string) => {
    await convert.click();
    await shows(area(page), expected);
  };

  await convertAndShow(jsonRows.strings);

  await option('Typed Values').click();
  await convertAndShow(jsonRows.typed);

  await input.fill(
    '<table><tr><th>name</th><th>info.age</th></tr><tr><td>Alice</td><td>30</td></tr><tr><td>Bob</td><td>25</td></tr></table>',
  );
  await option('Nestify').click();
  await convertAndShow(
    '[\n  {\n    "name": "Alice",\n    "info": {\n      "age": 30\n    }\n  },\n  {\n    "name": "Bob",\n    "info": {\n      "age": 25\n    }\n  }\n]',
  );

  await input.fill(table);
  await option('Nestify').click();
  await option('Typed Values').click();

  for (const [label, expected] of [
    ['JSON', jsonRows.strings],
    ['YAML', '- name: Alice\n  age: "30"\n- name: Bob\n  age: "25"'],
    ['CSV (comma)', '"name","age"\n"Alice","30"\n"Bob","25"'],
    ['CSV (semicolon)', '"name";"age"\n"Alice";"30"\n"Bob";"25"'],
    ['CSV (tab)', '"name"\t"age"\n"Alice"\t"30"\n"Bob"\t"25"'],
    ['Markdown', '| name | age |\n| --- | --- |\n| Alice | 30 |\n| Bob | 25 |'],
    ['XML', '<root><name>Alice</name><age>30</age></root><root><name>Bob</name><age>25</age></root>'],
  ] as const) {
    await chooseNative(page, formatSelect, label);
    await convertAndShow(expected);
  }

  await chooseNative(page, formatSelect, 'SQL INSERT');
  const tableName = page.getByLabel('Table Name:', { exact: true });
  await tableName.fill('people');
  await convertAndShow(
    "INSERT INTO people (name, age) VALUES ('Alice', '30');\nINSERT INTO people (name, age) VALUES ('Bob', '25');",
  );

  await chooseNative(page, formatSelect, 'XLSX');
  const [download] = await Promise.all([page.waitForEvent('download'), convert.click()]);
  expect(download.suggestedFilename()).toBe('people.xlsx');
  await expect(area(page)).toHaveCount(0);

  await input.fill(`${table}${table}`);
  await convert.click();
  await expect(page.locator('.c-alert')).toHaveText('Error: Cannot convert multiple tables at once');
});

test('html-wysiwyg-editor: edits raw HTML, keeps the editor in sync and switches prettify, minify and xhtml', async ({
  page,
}) => {
  const tool = texts('html-wysiwyg-editor');
  await page.goto('/html-wysiwyg-editor');
  await page.getByText(tool['tag-click-here-to-paste-or-edit-raw-html'], { exact: true }).click();
  const raw = page.getByPlaceholder(tool['placeholder-your-html-content']);
  const source = '<h2>Title</h2><p>Hi</p><hr><ul><li>A</li><li>B</li></ul>';
  await raw.fill(source);

  const editor = page.locator('.ProseMirror');
  await expect(editor.locator('h2')).toHaveText('Title');
  await expect(editor.locator('li')).toHaveText(['A', 'B']);
  await shows(
    area(page),
    [
      '<h2>Title</h2>',
      '<p>Hi</p>',
      '<hr>',
      '<ul>',
      '  <li>A</li>',
      '  <li>B</li>',
      '</ul>',
      '<p></p>',
    ].join('\n'),
  );

  const switches = page.getByRole('switch');
  await switches.nth(0).click();
  await shows(area(page), '<h2>Title</h2><p>Hi</p><hr><ul><li>A</li><li>B</li></ul><p></p>');

  await switches.nth(1).click();
  await shows(area(page), '<h2>Title</h2><p>Hi</p><hr /><ul><li>A</li><li>B</li></ul><p></p>');

  await switches.nth(0).click();
  await shows(
    area(page),
    ['<h2>Title</h2>', '<p>Hi</p>', '<hr />', '<ul>', '  <li>A</li>', '  <li>B</li>', '</ul>', '<p></p>'].join('\n'),
  );
});

test('http-status-codes: filters by code and text, shows WebDAV failures and empty search', async ({ page }) => {
  const tool = texts('http-status-codes');
  await page.goto('/http-status-codes');
  await expect(page.getByText('1xx informational response', { exact: true })).toBeVisible();
  await expect(page.getByText('100 Continue', { exact: true })).toBeVisible();

  const search = page.getByPlaceholder(tool['placeholder-search-http-status']);
  await search.fill('teapot');
  await expect(page.getByText('Search results', { exact: true })).toBeVisible();
  await expect(page.getByText("418 I'm a teapot", { exact: true })).toBeVisible();
  await expect(
    page.getByText('The server refuses the attempt to brew coffee with a teapot.', { exact: true }),
  ).toBeVisible();

  await search.fill('102');
  await expect(page.getByText('102 Processing', { exact: true })).toBeVisible();
  await expect(page.getByText(/For WebDav\./, { exact: false })).toBeVisible();

  await search.fill('nothing-matches-this');
  await expect(page.getByText('Search results', { exact: true })).toBeVisible();
  await expect(page.locator('.tool-content .c-card')).toHaveCount(0);
});

test('mime-types: maps MIME types and extensions both ways, shows no result and renders the table', async ({
  page,
}) => {
  await page.goto('/mime-types');
  const selects = page.locator('.tool-content .c-select');
  const cards = page.locator('.tool-content .c-card');

  const chooseSearchable = async (select: Locator, query: string, option: string) => {
    await select.locator('.c-select-input').click();
    const search = select.locator('input.search-input');
    await expect(search).toBeVisible();
    await search.fill(query);
    const entry = select.locator('.c-select-dropdown-option:visible').getByText(option, { exact: true });
    await expect(entry).toHaveCount(1);
    await entry.click();
    await expect(select.locator('.c-select-dropdown-option:visible')).toHaveCount(0);
  };

  await chooseSearchable(selects.nth(0), 'application/pdf', 'application/pdf');
  await expect(cards.nth(0).locator('.n-tag').first().locator('xpath=..')).toHaveText(
    'Extensions of files with the application/pdf mime-type: .pdf',
  );
  await expect(cards.nth(0).locator('.n-tag')).toHaveText(['application/pdf', '.pdf']);

  await chooseSearchable(selects.nth(1), 'pdf', '.pdf');
  await expect(cards.nth(1).locator('.n-tag').first().locator('xpath=..')).toHaveText(
    'Mime type associated to the extension .pdf file extension: application/pdf',
  );
  await expect(cards.nth(1).locator('.n-tag')).toHaveText(['.pdf', 'application/pdf']);

  await selects.nth(0).locator('.c-select-input').click();
  const search = selects.nth(0).locator('input.search-input');
  await search.fill('not-a-real-mime-type');
  await expect(selects.nth(0).getByText('No results found', { exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(selects.nth(0).locator('.c-select-dropdown-option:visible')).toHaveCount(0);
  await expect(cards.nth(0).locator('.n-tag')).toHaveText(['application/pdf', '.pdf']);

  const row = page.locator('tbody tr').filter({ hasText: 'application/pdf' });
  await expect(row.locator('.n-tag')).toHaveText(['.pdf']);
  await expect(row.locator('td').first()).toHaveText('application/pdf');
});

test('svg-placeholder-generator: updates every field, copies both SVG forms and downloads the SVG', async ({ page }) => {
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  const tool = texts('svg-placeholder-generator');
  await page.goto('/svg-placeholder-generator');

  const numbers = page.locator('.n-input-number input');
  for (const [index, value] of ['320', '240', '18'].entries()) {
    await numbers.nth(index).fill(value);
    await numbers.nth(index).press('Enter');
  }
  await setColor(page, 0, '#112233');
  await setColor(page, 1, '#ffeedd');
  await page.getByPlaceholder('Default is 320x240').fill('Hello');
  await page.getByRole('switch').click();

  const svg = [
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 240">',
    '  <rect width="320" height="240" fill="#112233"></rect>',
    '  <text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" font-family="monospace" font-size="18px" fill="#ffeedd">Hello</text>   ',
    '</svg>',
  ].join('\n');
  const base64 =
    'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAzMjAgMjQwIj4KICA8cmVjdCB3aWR0aD0iMzIwIiBoZWlnaHQ9IjI0MCIgZmlsbD0iIzExMjIzMyI+PC9yZWN0PgogIDx0ZXh0IHg9IjUwJSIgeT0iNTAlIiBkb21pbmFudC1iYXNlbGluZT0ibWlkZGxlIiB0ZXh0LWFuY2hvcj0ibWlkZGxlIiBmb250LWZhbWlseT0ibW9ub3NwYWNlIiBmb250LXNpemU9IjE4cHgiIGZpbGw9IiNmZmVlZGQiPkhlbGxvPC90ZXh0PiAgIAo8L3N2Zz4=';

  await shows(area(page, 0), svg);
  await shows(area(page, 1), base64);
  await expect(page.locator('img[alt="Image"]')).toHaveAttribute('src', base64);

  await page.getByRole('button', { name: tool['tag-copy-svg'], exact: true }).click();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(svg);

  await page.getByRole('button', { name: tool['tag-copy-base64'], exact: true }).click();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(base64);

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: tool['tag-download-svg'], exact: true }).click(),
  ]);
  expect(download.suggestedFilename()).toBe('file.svg');
  expect(readFileSync(await download.path(), 'utf8')).toBe(svg);
});

test('user-agent-parser: shows desktop and Android fields and all empty fallbacks', async ({ page }) => {
  const tool = texts('user-agent-parser');
  await page.goto('/user-agent-parser');
  const cards = page.locator('.tool-content .n-grid .c-card');
  const input = page.getByPlaceholder(tool['placeholder-put-your-user-agent-here']);

  const expectCard = async (index: number, tags: string[], fallbacks: string[]) => {
    await expect(cards).toHaveCount(5);
    await expect(cards.nth(index).locator('.n-tag')).toHaveText(tags);
    await expect(cards.nth(index).locator('[op-70]')).toHaveText(fallbacks);
  };

  await input.fill(
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
  );
  await expectCard(0, ['Chrome', '120.0.0.0'], []);
  await expectCard(1, ['Blink', '120.0.0.0'], []);
  await expectCard(2, ['Windows', '10'], []);
  await expectCard(3, [], [
    'No device model available',
    'No device type available',
    'No device vendor available',
  ]);
  await expectCard(4, ['amd64'], []);

  await input.fill(
    'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36',
  );
  await expectCard(0, ['Mobile Chrome', '120.0.0.0'], []);
  await expectCard(1, ['Blink', '120.0.0.0'], []);
  await expectCard(2, ['Android', '14'], []);
  await expectCard(3, ['Pixel 8', 'mobile', 'Google'], []);
  await expectCard(4, [], ['No CPU architecture available']);

  await input.fill('');
  await expectCard(0, [], ['No browser name available', 'No browser version available']);
  await expectCard(1, [], ['No engine name available', 'No engine version available']);
  await expectCard(2, [], ['No OS name available', 'No OS version available']);
  await expectCard(3, [], [
    'No device model available',
    'No device type available',
    'No device vendor available',
  ]);
  await expectCard(4, [], ['No CPU architecture available']);
});