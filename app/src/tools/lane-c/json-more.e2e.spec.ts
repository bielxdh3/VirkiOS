import { readFileSync } from 'node:fs';
import { type Locator, type Page, expect, test } from '@playwright/test';
import { parse } from 'yaml';

const en = parse(readFileSync('locales/en.yml', 'utf8'));
const texts = (tool: string) => en.tools[tool].texts;
const join = (...lines: string[]) => lines.join('\n');

const area = (page: Page, nth = 0) => page.getByTestId('area-content').nth(nth);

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

async function chooseCustomSelect(page: Page, nth: number, option: string) {
  await expect(page.locator('.c-select-dropdown-option:visible')).toHaveCount(0);
  await page.locator('.c-select-input').nth(nth).click();
  const entry = page.locator('.c-select-dropdown-option:visible').getByText(option, { exact: true });
  await expect(entry).toHaveCount(1);
  await entry.click();
  await expect(page.locator('.c-select-dropdown-option:visible')).toHaveCount(0);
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

test('json-viewer: formats sorted JSON, every option, both views, download, repair and schema validation', async ({ page }) => {
  const tool = texts('json-viewer');
  const viewerText = en.tools['json-viewer'].text;
  await page.goto('/json-prettify');
  const raw = page.getByPlaceholder(tool['placeholder-paste-your-raw-json-here']);
  const rawFeedback = page
    .locator('.n-form-item')
    .filter({ has: page.locator('.n-form-item-label').getByText(tool['label-your-raw-json'], { exact: true }) })
    .locator('.n-form-item-feedback');
  const visiblePane = () => page.locator('.n-tab-pane:visible');
  const output = () =>
    visiblePane().locator('[data-test-id="area-content"], .code-block__editor .cm-content');
  const toggle = (label: string) =>
    page
      .locator('.n-form-item')
      .filter({ has: page.locator('.n-form-item-label').getByText(label, { exact: true }) })
      .getByRole('switch');
  const indent = page.locator('.n-input-number input');

  await raw.fill('{"hello": "world", "foo": "bar"}');
  await shows(output(), join('{', '   "foo": "bar",', '   "hello": "world"', '}'));
  const file = await downloadText(
    visiblePane().getByRole('button', { name: en.textareaCopyable.download, exact: true }),
  );
  expect(file.filename).toBe('output.json');
  expect(file.content).toBe(join('{', '   "foo": "bar",', '   "hello": "world"', '}'));

  await page.locator('.n-tabs-tab').getByText(tool['label-viewer'], { exact: true }).click();
  await expect(page.locator('.n-tabs-tab--active')).toContainText(tool['label-viewer']);
  await shows(output(), join('{', '   "foo": "bar",', '   "hello": "world"', '}'));
  const viewerFile = await downloadText(
    visiblePane().getByRole('button', { name: en.textareaCopyable.download, exact: true }),
  );
  expect(viewerFile.filename).toBe('output.json');
  expect(viewerFile.content).toBe(file.content);
  await page
    .locator('.n-tabs-tab')
    .getByText(tool['label-prettified-version-of-your-json'], { exact: true })
    .click();

  await toggle(tool['label-sort-keys']).click();
  await shows(output(), join('{', '   "hello": "world",', '   "foo": "bar"', '}'));
  await toggle(tool['label-sort-keys']).click();
  await shows(output(), join('{', '   "foo": "bar",', '   "hello": "world"', '}'));

  await setNumber(indent, '2');
  await shows(output(), join('{', '  "foo": "bar",', '  "hello": "world"', '}'));
  await setNumber(indent, '0');
  await shows(output(), '{"foo":"bar","hello":"world"}');
  await setNumber(indent, '2');

  const escaped = '"{\\"id\\":\\"123\\",\\"name\\":\\"test\\"}"';
  await raw.fill(escaped);
  await shows(output(), escaped);
  await toggle(tool['label-unescape-json-string']).click();
  await shows(output(), join('{', '  "id": "123",', '  "name": "test"', '}'));
  await toggle(tool['label-unescape-json-string']).click();
  await shows(output(), escaped);

  await raw.fill('{"word":"caf\\u00e9"}');
  await shows(output(), join('{', '  "word": "caf\u00e9"', '}'));
  await toggle(tool['label-unescape-unicode']).click();
  await shows(output(), join('{', '  "word": "caf\u00e9"', '}'));
  await toggle(tool['label-unescape-unicode']).click();

  await raw.fill('{"foo": "bar", "baz":}');
  await shows(output(), join('{', '  "baz": null,', '  "foo": "bar"', '}'));
  const repair = toggle(`${viewerText['repair-json']} :`);
  await repair.click();
  await expect(rawFeedback).toHaveText(
    `${viewerText['provided-json-is-not-valid']}Try again with "${viewerText['repair-json']}"`,
  );
  await shows(output(), '');
  await repair.click();
  await shows(output(), join('{', '  "baz": null,', '  "foo": "bar"', '}'));

  await raw.fill('{"foo":"bar"}');
  await chooseNativeSelect(page, page.locator('.n-select').first(), tool['label-custom']);
  const schema = page.getByPlaceholder(tool['placeholder-paste-your-json-schema-here']);
  await schema.fill('{"type":"object","required":["name"]}');
  await expect(page.getByText(tool['title-schema-validation-errors'], { exact: true })).toBeVisible();
  await expect(page.getByText('instance requires property "name"')).toBeVisible();
  await raw.fill('{"name":"ok"}');
  await expect(page.getByText(tool['title-schema-validation-errors'], { exact: true })).toHaveCount(0);
});

test('json-sort-master: sorts keys and selected array values in both directions and rejects invalid JSON', async ({ page }) => {
  const tool = texts('json-sort-master');
  await page.goto('/json-sort-master');
  const raw = page.locator('textarea').first();
  const output = page.locator('.code-block__editor .cm-content');

  await raw.fill('{"b":1,"a":2}');
  await shows(output, join('{', '   "a": 2,', '   "b": 1', '}'));

  await page.goto('/json-sort-master?indent=2');
  const complex = '{"items":[{"id":2,"name":"b"},{"id":1,"name":"a"},{"id":3,"name":"c"}],"z":1,"a":2}';
  await raw.fill(complex);
  await shows(
    output,
    join(
      '{',
      '  "a": 2,',
      '  "items": [',
      '    {',
      '      "id": 2,',
      '      "name": "b"',
      '    },',
      '    {',
      '      "id": 1,',
      '      "name": "a"',
      '    },',
      '    {',
      '      "id": 3,',
      '      "name": "c"',
      '    }',
      '  ],',
      '  "z": 1',
      '}',
    ),
  );

  await chooseCustomSelect(page, 0, tool['label-key-name-descending']);
  await shows(
    output,
    join(
      '{',
      '  "z": 1,',
      '  "items": [',
      '    {',
      '      "name": "b",',
      '      "id": 2',
      '    },',
      '    {',
      '      "name": "a",',
      '      "id": 1',
      '    },',
      '    {',
      '      "name": "c",',
      '      "id": 3',
      '    }',
      '  ],',
      '  "a": 2',
      '}',
    ),
  );

  await chooseCustomSelect(page, 0, tool['label-key-value']);
  const keyName = page.getByLabel(tool['label-key-name'], { exact: true });
  await keyName.fill('id');
  await shows(
    output,
    join(
      '{',
      '  "a": 2,',
      '  "items": [',
      '    {',
      '      "id": 1,',
      '      "name": "a"',
      '    },',
      '    {',
      '      "id": 2,',
      '      "name": "b"',
      '    },',
      '    {',
      '      "id": 3,',
      '      "name": "c"',
      '    }',
      '  ],',
      '  "z": 1',
      '}',
    ),
  );

  await chooseCustomSelect(page, 0, tool['label-key-value-descending']);
  await keyName.fill('name');
  await shows(
    output,
    join(
      '{',
      '  "z": 1,',
      '  "items": [',
      '    {',
      '      "id": 3,',
      '      "name": "c"',
      '    },',
      '    {',
      '      "id": 2,',
      '      "name": "b"',
      '    },',
      '    {',
      '      "id": 1,',
      '      "name": "a"',
      '    }',
      '  ],',
      '  "a": 2',
      '}',
    ),
  );

  await raw.fill('{');
  await expect(page.getByText(tool['message-provided-json-is-not-valid'], { exact: true })).toBeVisible();
  await shows(output, '');
});

test('json-patch: lists escaped paths, copies them, generates a patch and applies it with clear errors', async ({ page }) => {
  const tool = texts('json-patch');
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/json-patch');
  const tab = (label: string) => page.locator('.n-tabs-tab').getByText(label, { exact: true });

  const input = page.getByLabel(tool['label-input-json'], { exact: true });
  await input.fill('{"a":1,"b":{"c":"x"},"d":[true,null],"e/f":2,"g~h":{"i":3}}');
  await page.getByRole('button', { name: tool['tag-generate-paths'], exact: true }).click();
  const rows = page.locator('.n-data-table-tbody tr');
  await expect(rows).toHaveCount(6);
  const expectedRows = [
    ['replace', '/a', '1'],
    ['replace', '/b/c', 'x'],
    ['replace', '/d/0', 'true'],
    ['replace', '/d/1', 'null'],
    ['replace', '/e~1f', '2'],
    ['replace', '/g~0h/i', '3'],
  ];
  for (const [index, cells] of expectedRows.entries()) {
    await expect(rows.nth(index).locator('td')).toHaveText(cells);
  }
  const paths = expectedRows.map((row) => row[1]).join('\n');
  await page.getByRole('button', { name: tool['tag-copy-json-paths'], exact: true }).click();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(paths);

  await input.fill('{');
  await page.getByRole('button', { name: tool['tag-generate-paths'], exact: true }).click();
  await expect(rows).toHaveCount(0);

  await tab(tool['tab-generate-patch']).click();
  await expect(page.locator('.n-tabs-tab--active')).toContainText(tool['tab-generate-patch']);
  const before = page.getByLabel(tool['label-before-json'], { exact: true });
  const after = page.getByLabel(tool['label-after-json'], { exact: true });
  const patchCard = () =>
    page.locator('.n-card').filter({ hasText: tool['title-generate-json-patch'] });
  const cardOutput = (card: Locator) => card.locator('.code-block__editor .cm-content');
  await before.fill('{"a":1,"b":2,"old":true}');
  await after.fill('{"a":1,"b":3,"new":"x"}');
  await page.getByRole('button', { name: tool['tag-generate-patch'], exact: true }).click();
  const generated = join(
    '[',
    '  {',
    '    "op": "remove",',
    '    "path": "/old"',
    '  },',
    '  {',
    '    "op": "replace",',
    '    "path": "/b",',
    '    "value": 3',
    '  },',
    '  {',
    '    "op": "add",',
    '    "path": "/new",',
    '    "value": "x"',
    '  }',
    ']',
  );
  await shows(cardOutput(patchCard()), generated);

  await before.fill('{');
  await page.getByRole('button', { name: tool['tag-generate-patch'], exact: true }).click();
  await shows(cardOutput(patchCard()), 'Invalid JSON');

  await tab(tool['tab-apply-patch']).click();
  await expect(page.locator('.n-tabs-tab--active')).toContainText(tool['tab-apply-patch']);
  const toPatch = page.getByLabel(tool['label-json-to-patch'], { exact: true });
  const patchInput = page.getByLabel(tool['label-json-patch-array'], { exact: true });
  const applyCard = () => page.locator('.n-card').filter({ hasText: tool['title-patched-json'] });
  await toPatch.fill('{"a":1,"b":2,"old":true}');
  await patchInput.fill(generated);
  await page.getByRole('button', { name: tool['tag-apply-patch'], exact: true }).click();
  await shows(cardOutput(applyCard()), join('{', '  "a": 1,', '  "b": 3,', '  "new": "x"', '}'));

  await toPatch.fill('{');
  await page.getByRole('button', { name: tool['tag-apply-patch'], exact: true }).click();
  await shows(cardOutput(applyCard()), 'Invalid JSON or patch');

  await toPatch.fill('{"a":1}');
  await patchInput.fill('not-json');
  await page.getByRole('button', { name: tool['tag-apply-patch'], exact: true }).click();
  await shows(cardOutput(applyCard()), 'Invalid JSON or patch');
});

test('jq-tester: runs jq and JSONPath expressions, reports query errors and rejects invalid JSON', async ({ page }) => {
  const tool = texts('jq-tester');
  await page.goto('/jq-tester');
  const expression = page.getByPlaceholder(tool['placeholder-put-your-jq-or-jsonpath-here']);
  const json = page.getByPlaceholder(tool['placeholder-put-your-json-here']);
  const output = page.locator('.code-block__editor .cm-content');

  await expression.fill('.a[]');
  await json.fill('{"a":[1,2,3],"b":{"c":"x"}}');
  await shows(output, join('[', '  1,', '  2,', '  3', ']'));

  await expression.fill('[.a[0], (.a | length)]');
  await shows(output, join('[', '  1,', '  3', ']'));

  await page.locator('.n-radio').filter({ hasText: tool['label-jsonpath'] }).click();
  await expression.fill('$.a[*]');
  await shows(output, join('[', '  1,', '  2,', '  3', ']'));
  await expression.fill('$.b.c');
  await shows(output, join('[', '  "x"', ']'));

  await page.locator('.n-radio').filter({ hasText: tool['label-jq'] }).click();
  await expression.fill('.[');
  await expect(output).toContainText('Failed to execute JSON query');

  await json.fill('{');
  await expect(page.locator('.feedback')).toHaveText(tool['message-provided-json-is-not-valid']);
});

test('objgen-json: parses comments, types, arrays and nested objects, honours indent and downloads output', async ({ page }) => {
  await page.goto('/objgen-json');
  const input = page.getByTestId('input');
  const output = page.locator('.n-tab-pane:visible').getByTestId('area-content');
  const model = join(
    '// Widget model',
    'name = Widget',
    'price n = 12.5',
    'active b = true',
    'created d = 2025-06-09',
    'tags[] s = a, b',
    'owner',
    '  id n = 7',
    '  email = a@example.com',
    'items[]',
    '  label = first',
    'items[]',
    '  label = second',
  );
  const expected = join(
    '{',
    '  "name": "Widget",',
    '  "price": 12.5,',
    '  "active": true,',
    '  "created": "2025-06-09T00:00:00.000Z",',
    '  "tags": [',
    '    "a",',
    '    "b"',
    '  ],',
    '  "owner": {',
    '    "id": 7,',
    '    "email": "a@example.com"',
    '  },',
    '  "items": [',
    '    {',
    '      "label": "first"',
    '    },',
    '    {',
    '      "label": "second"',
    '    }',
    '  ]',
    '}',
  );
  await input.fill(model);
  await shows(output, expected);
  const file = await downloadText(page.getByRole('button', { name: en.formatTransformer.download, exact: true }));
  expect(file.filename).toBe('output.json');
  expect(file.content).toBe(expected);

  await page.goto('/objgen-json?indent=4');
  await input.fill('id n = 1\nname = test');
  await shows(output, join('{', '    "id": 1,', '    "name": "test"', '}'));
});

test('json-to-php-array: converts JSON5 objects, arrays, escaping and empty values and rejects invalid JSON', async ({ page }) => {
  const tool = texts('json-to-php-array');
  await page.goto('/json-to-php-array');
  await page
    .getByTestId('input')
    .fill('{ a: "b", arr: [1, "2"], nested: { c: 12, d: "az" }, empty: {}, none: null, list: [] }');
  await shows(
    area(page),
    join(
      'array(',
      '\t"a" => "b",',
      '\t"arr" => array(',
      '\t\t1,',
      '\t\t"2"',
      '\t),',
      '\t"nested" => array(',
      '\t\t"c" => 12,',
      '\t\t"d" => "az"',
      '\t),',
      '\t"empty" => array(),',
      '\t"none" => null,',
      '\t"list" => array()',
      ');',
    ),
  );

  await page.getByTestId('input').fill('{');
  await expect(page.locator('.feedback')).toHaveText(tool['message-provided-json-is-not-valid']);
  await shows(area(page), '');
});

test('json-to-msgpack: converts JSON5 to exact hex, downloads the binary and rejects invalid input', async ({ page }) => {
  const tool = texts('json-to-msgpack');
  await page.goto('/json-to-msgpack');
  const filename = page.getByLabel(tool['label-output-filename'], { exact: true });
  const input = page.getByLabel(tool['label-json-to-convert'], { exact: true });
  const convert = page.getByRole('button', { name: tool['tag-convert'], exact: true });
  const binaryCard = () => page.locator('.c-card').filter({ hasText: tool['title-msgpack-binary'] });

  await filename.fill('data.msgpack');
  await input.fill('{z:-2,n:300,list:[true,null,"hi"]}');
  await convert.click();
  const hex = 'de0003a17afea16ecd012ca46c69737493c3c0a26869';
  await shows(binaryCard().getByTestId('area-content'), hex);

  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: tool['tag-download-msgpack-file'], exact: true }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe('data.msgpack');
  const path = await download.path();
  if (!path) {
    throw new Error('The browser did not provide a download path');
  }
  expect(readFileSync(path).toString('hex')).toBe(hex);

  await input.fill('{');
  await expect(page.locator('.feedback')).toHaveText(tool['message-json-is-invalid']);
  const downloadButton = page.getByRole('button', { name: tool['tag-download-msgpack-file'], exact: true });
  await expect(downloadButton).toBeDisabled();
  await convert.click();
  await expect(binaryCard()).toHaveCount(0);
  await expect(page.locator('.n-alert')).toContainText('JSON5');
});

test('json-to-csharp: reflects every checkbox in exact C# output and downloads the selected output', async ({ page }) => {
  const tool = texts('json-to-csharp');
  await page.goto('/json-to-csharp');
  const input = page.getByPlaceholder(tool['placeholder-put-your-json-string-here']);
  const output = area(page);
  const rootName = page.getByLabel(tool['label-root-type-name'], { exact: true });

  await input.fill('{name:"John", age:30}');
  const defaultRecord = join(
    'using System;',
    'using System.Text.Json;',
    '',
    'public record Root(',
    '\t[property: JsonPropertyName("name")]',
    '\tstring Name,',
    '\t[property: JsonPropertyName("age")]',
    '\tint Age',
    ');',
  );
  await shows(output, defaultRecord);
  await expect(page.getByRole('checkbox', { name: tool['tag-use-record-types'], exact: true })).toHaveAttribute(
    'aria-checked',
    'true',
  );
  const nullIgnore = page.getByRole('checkbox', {
    name: tool['tag-use-nullvaluehandling-ignore'],
    exact: true,
  });
  await expect(nullIgnore).toHaveClass(/n-checkbox--disabled/);

  await setCheckbox(page, tool['tag-use-pascal-case'], false);
  await shows(
    output,
    join(
      'using System;',
      'using System.Text.Json;',
      '',
      'public record Root(',
      '\t[property: JsonPropertyName("name")]',
      '\tstring name,',
      '\t[property: JsonPropertyName("age")]',
      '\tint age',
      ');',
    ),
  );
  await setCheckbox(page, tool['tag-use-record-types'], false);
  await shows(
    output,
    join(
      'using System;',
      'using System.Text.Json;',
      '',
      'public class Root',
      '{',
      '\t[JsonPropertyName("name")]',
      '\tpublic string name { get; set; }',
      '\t[JsonPropertyName("age")]',
      '\tpublic int age { get; set; }',
      '}',
    ),
  );
  await setCheckbox(page, tool['tag-use-pascal-case'], true);
  await setCheckbox(page, tool['tag-use-fields'], true);
  await shows(
    output,
    join(
      'using System;',
      'using System.Text.Json;',
      '',
      'public class Root',
      '{',
      '\t[JsonPropertyName("name")]',
      '\tpublic string Name;',
      '\t[JsonPropertyName("age")]',
      '\tpublic int Age;',
      '}',
    ),
  );
  await setCheckbox(page, tool['tag-use-nullable-types'], true);
  await shows(
    output,
    join(
      'using System;',
      'using System.Text.Json;',
      '',
      'public class Root',
      '{',
      '\t[JsonPropertyName("name")]',
      '\tpublic string Name;',
      '\t[JsonPropertyName("age")]',
      '\tpublic int? Age;',
      '}',
    ),
  );

  await setCheckbox(page, tool['tag-add-jsonproperty-attributes'], true);
  await expect(nullIgnore).not.toHaveClass(/n-checkbox--disabled/);
  await shows(
    output,
    join(
      'using System;',
      'using Newtonsoft.Json;',
      'using System.Text.Json;',
      '',
      'public class Root',
      '{',
      '\t[JsonProperty("name", NullValueHandling = NullValueHandling.Ignore)]',
      '\t[JsonPropertyName("name")]',
      '\tpublic string Name;',
      '\t[JsonProperty("age", NullValueHandling = NullValueHandling.Ignore)]',
      '\t[JsonPropertyName("age")]',
      '\tpublic int? Age;',
      '}',
    ),
  );
  await setCheckbox(page, tool['tag-use-nullvaluehandling-ignore'], false);
  await shows(
    output,
    join(
      'using System;',
      'using Newtonsoft.Json;',
      'using System.Text.Json;',
      '',
      'public class Root',
      '{',
      '\t[JsonProperty("name")]',
      '\t[JsonPropertyName("name")]',
      '\tpublic string Name;',
      '\t[JsonProperty("age")]',
      '\t[JsonPropertyName("age")]',
      '\tpublic int? Age;',
      '}',
    ),
  );
  await setCheckbox(page, tool['tag-add-jsonpropertyname-attributes'], false);
  await shows(
    output,
    join(
      'using System;',
      'using Newtonsoft.Json;',
      '',
      'public class Root',
      '{',
      '\t[JsonProperty("name")]',
      '\tpublic string Name;',
      '\t[JsonProperty("age")]',
      '\tpublic int? Age;',
      '}',
    ),
  );
  await setCheckbox(page, tool['tag-add-jsonproperty-attributes'], false);
  await expect(nullIgnore).toHaveClass(/n-checkbox--disabled/);
  await shows(
    output,
    join(
      'using System;',
      '',
      'public class Root',
      '{',
      '\tpublic string Name;',
      '\tpublic int? Age;',
      '}',
    ),
  );
  await setCheckbox(page, tool['tag-use-fields'], false);
  await shows(
    output,
    join(
      'using System;',
      '',
      'public class Root',
      '{',
      '\tpublic string Name { get; set; }',
      '\tpublic int? Age { get; set; }',
      '}',
    ),
  );
  await setCheckbox(page, tool['tag-use-nullable-types'], false);
  const finalClass = join(
    'using System;',
    '',
    'public class Root',
    '{',
    '\tpublic string Name { get; set; }',
    '\tpublic int Age { get; set; }',
    '}',
  );
  await shows(output, finalClass);

  await rootName.fill('Person');
  const renamed = finalClass.replace('public class Root', 'public class Person');
  await shows(output, renamed);

  const file = await downloadText(page.getByRole('button', { name: en.textareaCopyable.download, exact: true }));
  expect(file.filename).toBe('output.cs');
  expect(file.content.trim()).toBe(renamed);
});

test('json-to-csharp: covers arrays, readonly and record types, immutable classes, every JSON type and invalid input', async ({ page }) => {
  const tool = texts('json-to-csharp');
  await page.goto('/json-to-csharp');
  const input = page.getByPlaceholder(tool['placeholder-put-your-json-string-here']);
  const output = area(page);

  await input.fill('{"items":[{"name":"x"}]}');
  await shows(
    output,
    join(
      'using System;',
      'using System.Text.Json;',
      '',
      'public record Root(',
      '\t[property: JsonPropertyName("items")]',
      '\tItemsItem[] Items',
      ');',
      '',
      'public record ItemsItem(',
      '\t[property: JsonPropertyName("name")]',
      '\tstring Name',
      ');',
    ),
  );

  await setCheckbox(page, tool['tag-use-readonly-lists'], true);
  await shows(
    output,
    join(
      'using System;',
      'using System.Text.Json;',
      '',
      'public record Root(',
      '\t[property: JsonPropertyName("items")]',
      '\tIReadonlyList<ItemsItem> Items',
      ');',
      '',
      'public record ItemsItem(',
      '\t[property: JsonPropertyName("name")]',
      '\tstring Name',
      ');',
    ),
  );
  await setCheckbox(page, tool['tag-use-record-types'], false);
  await shows(
    output,
    join(
      'using System;',
      'using System.Text.Json;',
      '',
      'public class Root',
      '{',
      '\t[JsonPropertyName("items")]',
      '\tpublic List<ItemsItem> Items { get; } = new List<ItemsItem>;',
      '}',
      '',
      'public class ItemsItem',
      '{',
      '\t[JsonPropertyName("name")]',
      '\tpublic string Name { get; set; }',
      '}',
    ),
  );

  await input.fill('{"title":"Book","pages":300}');
  await setCheckbox(page, tool['tag-generate-immutable-classes'], true);
  await shows(
    output,
    join(
      'using System;',
      'using System.Text.Json;',
      '',
      'public class Root',
      '{',
      '\tpublic Root(',
      '\t\tstring title,',
      '\t\tint pages',
      '\t){',
      '\t\tthis.Title = title;',
      '\t\tthis.Pages = pages;',
      '\t}',
      '',
      '\t[JsonPropertyName("title")]',
      '\tpublic string Title { get; }',
      '\t[JsonPropertyName("pages")]',
      '\tpublic int Pages { get; }',
      '}',
    ),
  );

  await setCheckbox(page, tool['tag-use-readonly-lists'], false);
  await setCheckbox(page, tool['tag-generate-immutable-classes'], false);
  await setCheckbox(page, tool['tag-use-record-types'], true);
  await input.fill('{"id":1,"when":"2025-06-09","price":1.5,"active":true,"note":"x","tags":["a"]}');
  await shows(
    output,
    join(
      'using System;',
      'using System.Text.Json;',
      '',
      'public record Root(',
      '\t[property: JsonPropertyName("id")]',
      '\tint Id,',
      '\t[property: JsonPropertyName("when")]',
      '\tDateTime When,',
      '\t[property: JsonPropertyName("price")]',
      '\tdouble Price,',
      '\t[property: JsonPropertyName("active")]',
      '\tbool Active,',
      '\t[property: JsonPropertyName("note")]',
      '\tstring Note,',
      '\t[property: JsonPropertyName("tags")]',
      '\tstring[] Tags',
      ');',
    ),
  );

  await input.fill('[{"age":30}]');
  await shows(
    output,
    join(
      'using System;',
      'using System.Text.Json;',
      '',
      'public record RootItem(',
      '\t[property: JsonPropertyName("age")]',
      '\tint Age',
      ');',
    ),
  );

  await input.fill('{');
  await expect(page.getByText(tool['message-provided-json-is-not-valid'], { exact: true })).toBeVisible();
  await shows(output, '');
});