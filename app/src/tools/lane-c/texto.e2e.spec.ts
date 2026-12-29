import { readFileSync } from 'node:fs';
import { type Page, expect, test } from '@playwright/test';
import { parse } from 'yaml';

// Labels come from the English locale the screen shows, so each case only names option keys.
const en = parse(readFileSync('locales/en.yml', 'utf8')).tools;

type Options = Record<string, string | number | boolean>;

async function setOption(page: Page, tool: string, key: string, value: string | number | boolean) {
  const option = en[tool].options[key];
  const label = new RegExp(`^\\s*${option.label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`);
  const field = page.locator('.vk-field').filter({ has: page.locator('.vk-field-label, .vk-sr', { hasText: label }) });
  if (typeof value === 'boolean') {
    const toggle = field.getByRole('switch');
    if ((await toggle.getAttribute('aria-checked')) !== String(value)) {
      await toggle.click();
    }
    await expect(toggle).toHaveAttribute('aria-checked', String(value));
  }
  else if (option.values && await field.getByRole('radiogroup').count()) {
    await field.getByRole('radio', { name: option.values[value as string], exact: true }).click();
  }
  else if (option.values) {
    const combobox = field.getByRole('combobox');
    await combobox.click();
    await expect(combobox).toHaveAttribute('aria-expanded', 'true');
    const listId = await combobox.getAttribute('aria-controls');
    expect(listId).toBeTruthy();
    const list = page.locator(`[id="${listId}"]`);
    await expect(list).toBeVisible();
    const selectedOption = list.getByRole('option', { name: option.values[value as string], exact: true });
    await expect(selectedOption).toBeVisible();
    await selectedOption.click();
    await expect(combobox).toHaveAttribute('aria-expanded', 'false');
    await expect(combobox).toContainText(option.values[value as string]);
  }
  else {
    const input = field.locator('input, textarea').first();
    await input.fill(String(value));
    await input.blur();
  }
}

async function runTool(page: Page, tool: string, input: string, options: Options = {}) {
  await page.goto(`/${tool}`);
  await page.locator('[data-test=input] textarea').first().fill(input);
  for (const [key, value] of Object.entries(options)) {
    await setOption(page, tool, key, value);
  }
  await page.locator('[data-test=run]').click();
  return page.locator('[data-test=output] textarea').first();
}

async function runToolWithZeroRandom(page: Page, tool: string, input: string, options: Options = {}) {
  await page.goto(`/${tool}`);
  await page.locator('[data-test=input] textarea').first().fill(input);
  for (const [key, value] of Object.entries(options)) {
    await setOption(page, tool, key, value);
  }
  await page.evaluate(() => {
    Math.random = () => 0;
  });
  await page.locator('[data-test=run]').click();
  return page.locator('[data-test=output] textarea').first();
}

// [name, input, options, expected output]
type Case = [string, string, Options, string];

function outputs(tool: string, cases: Case[]) {
  for (const [name, input, options, expected] of cases) {
    test(`${tool}: ${name}`, async ({ page }) => {
      await expect(await runTool(page, tool, input, options)).toHaveValue(expected);
    });
  }
}

// [name, input, options, error code]
function errors(tool: string, cases: [string, string, Options, string][]) {
  for (const [name, input, options, code] of cases) {
    test(`${tool}: ${name}`, async ({ page }) => {
      await runTool(page, tool, input, options);
      await expect(page.locator('.vk-why')).toContainText(en[tool].errors[code].what);
      await expect(page.locator('[data-test=output]')).toHaveCount(0);
    });
  }
}

test('adblock-test: reports the cosmetic-only scope without an input', async ({ page }) => {
  const tool = en['adblock-test'];
  await page.goto('/adblock-test');
  await expect(page.locator('[data-test=input]')).toHaveCount(0);

  // This scope probes page elements only and does not contact third-party sites.
  await setOption(page, 'adblock-test', 'scope', 'cosmetic');
  const scope = page.getByRole('combobox', { name: tool.options.scope.label, exact: true });
  await expect(scope).toContainText(tool.options.scope.values.cosmetic);
  expect(await page.evaluate(() => crossOriginIsolated)).toBe(false);
  await page.locator('[data-test=run]').click();

  const vendor = tool.result.vendor.replace('{blocked}', '0').replace('{total}', '1');
  const expected = [
    tool.result.cosmetic.replace('{blocked}', '0').replace('{total}', '2'),
    tool.result['layer-unknown'],
    '',
    `== ${tool.groups.cosmetic}`,
    `ad-container: ${vendor}`,
    `adsense-slot: ${vendor}`,
  ].join('\n');
  const output = page.locator('[data-test=output] textarea').first();
  const why = page.locator('.vk-why');
  await expect.poll(async () => (await output.count()) + (await why.count()), { timeout: 5_000 }).toBeGreaterThan(0);
  if (await why.count()) {
    throw new Error(`adblock-test returned an error instead of results: ${await why.innerText()}`);
  }
  await expect(output).toHaveValue(expected);
});

outputs('csv-rows-to-columns', [
  ['preserves a quote inside an unquoted cell', 'a,6" pipe,b', {}, 'a\n"6"" pipe"\nb'],
]);

outputs('change-csv-separator', [
  ['default separators, comments removed, empty lines kept', '#note\na,b\n\n1,2', {}, 'a;b\n\n1;2'],
  ['deletes empty lines', 'a,b\n\n1,2', { emptyLines: true }, 'a;b\n1;2'],
  ['custom input separator, quote and comment', "%note\n'x|y'|2", { inputSeparator: '|', inputQuoteCharacter: "'", commentCharacter: '%', outputSeparator: ',' }, 'x|y,2'],
  ['quotes every field with the chosen quote', 'a,b', { outputQuoteAll: true, OutputQuoteCharacter: "'" }, "'a';'b'"],
]);

outputs('csv-rows-to-columns', [
  ['turns rows into columns and drops comments', '//note\na,b\n1,2', {}, 'a,1\nb,2'],
  ['fills a missing value with x', 'a,b\n1', {}, 'a,1\nb,x'],
  ['fills with the chosen value and comment prefix', '#note\na,b\n1', { customFiller: '-', commentCharacter: '#' }, 'a,1\nb,-'],
  ['leaves missing values empty', 'a,b\n1', { emptyValuesFilling: true }, 'a,1\nb,'],
  ['keeps a quoted comma in one cell', '"x,y",2', {}, '"x,y"\n2'],
]);

outputs('csv-to-tsv', [
  ['defaults drop comments and empty lines', '#note\nname,qty\n\napple,3', {}, 'name\tqty\napple\t3'],
  ['custom separator, quote and comment', "%note\n'a;b';2", { delimiter: ';', quoteCharacter: "'", commentCharacter: '%' }, 'a;b\t2'],
  ['drops the header row', 'name,qty\napple,3', { header: false }, 'apple\t3'],
  ['keeps empty lines', 'a,b\n\nc,d', { emptyLines: false }, 'a\tb\n\nc\td'],
]);

const report = (title: string, message: string) => `Title: ${title}\nMessage: ${message}`;
const missingColumn = report('Found missing column(s) on line 2', 'Line 2 has 1 missing column(s).');
outputs('find-incomplete-csv-records', [
  ['reports missing columns and values', 'a,b,c\n1,2\n\n3,,5', {}, `${missingColumn}\n\n${report('Found missing values on line 3', 'Empty values on line 3: column 2.')}`],
  ['reports empty lines when they are kept', 'a,b\n\n1,2', { emptyLines: false }, report('Missing Line', 'Line 2 is empty.')],
  ['ignores empty fields when asked', 'a,b,c\n1,2\n3,,5', { emptyValues: false }, missingColumn],
  ['limits the number of messages', 'a,b,c\n1,2\n3,,5', { messageLimit: true, messageNumber: 1 }, missingColumn],
  ['custom separator, quote and comment', "%x\n'a;b';c\n1;2", { csvSeparator: ';', quoteCharacter: "'", commentCharacter: '%' }, 'The Csv input is complete.'],
]);

outputs('insert-csv-columns', [
  ['appends', 'a,b\n1,2', { csvToInsert: 'c\n3' }, 'a,b,c\n1,2,3'],
  ['prepends', 'a,b\n1,2', { csvToInsert: 'c\n3', insertingPosition: 'prepend' }, 'c,a,b\n3,1,2'],
  ['inserts after a named column', 'a,b\n1,2', { csvToInsert: 'c\n3', insertingPosition: 'custom', headerName: 'a' }, 'a,c,b\n1,3,2'],
  ['inserts after a position', 'a,b\n1,2', { csvToInsert: 'c\n3', insertingPosition: 'custom', customPostionOptions: 'rowNumber', rowNumber: 1 }, 'a,c,b\n1,3,2'],
  ['fills missing values', 'a,b\n1', { csvToInsert: 'c', customFill: true, customFillValue: '-' }, 'a,b,c\n1,-,-'],
  ['custom separator, quote and comment keep a quoted cell', "%x\na;'b;c'", { csvToInsert: 'd', separator: ';', quoteChar: "'", commentCharacter: '%' }, "a;'b;c';d"],
]);
errors('insert-csv-columns', [
  ['rejects an unknown column name', 'a,b', { csvToInsert: 'c', insertingPosition: 'custom', headerName: 'zz' }, 'unknown-column'],
  ['rejects nothing to insert', 'a,b', {}, 'nothing-to-insert'],
]);

outputs('swap-csv-columns', [
  ['swaps the first two columns', '#x\na,b,c\n1,2,3', {}, 'b,a,c\n2,1,3'],
  ['swaps chosen positions', 'a,b,c\n1,2,3', { fromPosition: 1, toPosition: 3 }, 'c,b,a\n3,2,1'],
  ['swaps by names', 'a,b,c\n1,2,3', { fromPositionStatus: false, fromHeader: 'c', toPositionStatus: false, toHeader: 'a' }, 'c,b,a\n3,2,1'],
  ['leaves missing values empty', 'a,b\n1', {}, 'b,a\n,1'],
  ['fills missing values', 'a,b\n1', { emptyValuesFilling: false, customFiller: 'z' }, 'b,a\nz,1'],
  ['keeps comments when asked', '#x\na,b', { deleteComment: false }, ',#x\nb,a'],
  ['uses a custom comment prefix', '%x\na,b', { commentCharacter: '%' }, 'b,a'],
  ['keeps empty lines when asked', 'a,b\n\n1,2', { emptyLines: false }, 'b,a\n,\n2,1'],
  ['keeps a quoted comma in one cell', 'a,b\n"x,y",2', {}, 'b,a\n2,"x,y"'],
]);
errors('swap-csv-columns', [
  ['rejects a position past the end', 'a,b', { toPosition: 5 }, 'out-of-range'],
  ['rejects an unknown column name', 'a,b', { fromPositionStatus: false, fromHeader: 'zz' }, 'unknown-column'],
]);

outputs('transpose-csv', [
  ['transposes and drops comments', '#x\na,b\n1,2', {}, 'a,1\nb,2'],
  ['leaves missing values empty', 'a,b\n1', {}, 'a,1\nb,'],
  ['fills missing values', 'a,b\n1', { customFill: true, customFillValue: '-' }, 'a,1\nb,-'],
  ['custom separator, quote and comment keep a quoted cell', "%x\n'a;b';2", { separator: ';', quoteChar: "'", commentCharacter: '%' }, "'a;b'\n2"],
]);

const tsv = 'name\tage\tok\tnote\nAna\t30\ttrue\t';
const typed = [{ name: 'Ana', age: 30, ok: true, note: '' }];
outputs('tsv-to-json', [
  ['typed values, an empty cell stays empty', `#x\n${tsv}`, {}, JSON.stringify(typed, null, 2)],
  ['keeps text when types are off', tsv, { dynamicTypes: false }, JSON.stringify([{ name: 'Ana', age: '30', ok: 'true', note: '' }], null, 2)],
  ['without a header row', 'a\t1', { useHeaders: false }, JSON.stringify([['a', 1]], null, 2)],
  ['tab indentation', tsv, { indentationType: 'tab' }, JSON.stringify(typed, null, '\t')],
  ['minified', tsv, { indentationType: 'none' }, JSON.stringify(typed)],
  ['four spaces', tsv, { spacesCount: 4 }, JSON.stringify(typed, null, 4)],
  ['custom separator, quote and comment', "%x\nk;v\n'a;b';2", { delimiter: ';', quote: "'", comment: '%' }, JSON.stringify([{ k: 'a;b', v: 2 }], null, 2)],
  ['skips lines with no data', 'k;v\n;;\n1;2', { delimiter: ';', indentationType: 'none' }, '[{"k":1,"v":2}]'],
  ['keeps lines with no data when asked', 'k;v\n;\n1;2', { delimiter: ';', indentationType: 'none', skipEmptyLines: false }, '[{"k":"","v":""},{"k":1,"v":2}]'],
]);

outputs('list-duplicates', [
  ['repeats the list twice', 'a b', {}, 'a b a b'],
  ['uses the chosen separators', 'a,b', { splitSeparator: ',', joinSeparator: '; ' }, 'a; b; a; b'],
  ['splits by regular expression', 'a1b22c', { splitOperatorType: 'regex', splitSeparator: '\\d+', copy: 1 }, 'a b c'],
  ['repeats one and a half times', 'a b', { copy: 1.5 }, 'a b a'],
  ['interleaves the copies', 'a b', { concatenate: false }, 'a a b b'],
  ['reverses the copies', 'a b', { reverse: true }, 'a b b a'],
]);
errors('list-duplicates', [
  ['rejects a broken regular expression', 'a', { splitOperatorType: 'regex', splitSeparator: '(' }, 'bad-regex'],
  ['rejects half a copy reversed', 'a b', { copy: 0.5, reverse: true }, 'bad-copies'],
  ['rejects a result that is too big', 'a b', { copy: 100000000 }, 'too-big'],
]);

outputs('list-most-popular', [
  ['counts in alphabetical order', 'b,a,b', {}, 'a: 1\nb: 2'],
  ['shows percentages, most repeated first', 'b,a,b', { displayFormat: 'percentage', sortingMethod: 'count' }, 'b: 2 (66.67%)\na: 1 (33.33%)'],
  ['shows out of total', 'b,a,b', { displayFormat: 'total' }, 'a: 1 (1 / 3)\nb: 2 (2 / 3)'],
  ['shows empty items', 'a,,a', { sortingMethod: 'count' }, 'a: 2\n␀: 1'],
  ['ignores empty items', 'a,,a', { deleteEmptyItems: true }, 'a: 2'],
  ['trims items', 'a, a', { trimItems: true }, 'a: 2'],
  ['ignores case', 'A,a', { ignoreItemCase: true }, 'a: 2'],
  ['splits by regular expression', 'a1b22a', { splitSeparatorType: 'regex', splitSeparator: '\\d+' }, 'a: 2\nb: 1'],
]);
errors('list-most-popular', [
  ['rejects a broken regular expression', 'a', { splitSeparatorType: 'regex', splitSeparator: '(' }, 'bad-regex'],
]);

test.describe('list-shuffle', () => {
  const cases: [string, string, Options, string][] = [
    ['keeps every item in the deterministic shuffled order', 'a,b,c,d', {}, 'b,c,d,a'],
    ['uses the chosen separators', 'a b c d', { splitSeparator: ' ', joinSeparator: ';' }, 'b;c;d;a'],
    ['splits by regular expression', 'a1b22c333d', { splitOperatorType: 'regex', splitSeparator: '\\d+' }, 'b,c,d,a'],
  ];
  for (const [name, input, options, expected] of cases) {
    test(name, async ({ page }) => {
      const output = await runToolWithZeroRandom(page, 'list-shuffle', input, options);
      await expect(output).toHaveValue(expected);
    });
  }

  test('shows only the requested number of items', async ({ page }) => {
    const output = await runToolWithZeroRandom(page, 'list-shuffle', 'a,b,c,d', { length: '2' });
    await expect(output).toHaveValue('b,c');
  });
});
errors('list-shuffle', [
  ['rejects zero items', 'a,b', { length: '0' }, 'bad-length'],
  ['rejects a broken regular expression', 'a', { splitOperatorType: 'regex', splitSeparator: '(' }, 'bad-regex'],
]);

test('randomize-case: changes only the case of the letters', async ({ page }) => {
  const input = `${'abcdefghij'.repeat(10)} 123!`;
  const output = await runTool(page, 'randomize-case', input);
  await expect(output).not.toHaveValue('');
  const value = await output.inputValue();
  expect(value.toLowerCase()).toBe(input);
  expect(value).toMatch(/[a-j]/);
  expect(value).toMatch(/[A-J]/);
});

const tables = {
  markdown: '| name | qty |\n| --- | --- |\n| apple | 3 |',
  csv: 'name,qty\napple,3',
  tsv: 'name\tqty\napple\t3',
  html: '<table>\n  <thead>\n    <tr>\n      <th>name</th>\n      <th>qty</th>\n    </tr>\n  </thead>\n  <tbody>\n    <tr>\n      <td>apple</td>\n      <td>3</td>\n    </tr>\n  </tbody>\n</table>',
  mysql: '+-------+-----+\n| name  | qty |\n+-------+-----+\n| apple | 3   |\n+-------+-----+',
  json: JSON.stringify([{ name: 'apple', qty: '3' }], null, 2),
};
outputs('table-text-converter', Object.entries(tables).flatMap(([format, table]): Case[] => [
  [`writes ${format}`, tables.csv, { outputFormat: format }, table],
  [`detects ${format}`, table, { outputFormat: 'csv' }, tables.csv],
  [`reads ${format} with detection off`, table, { autodetect: false, inputFormat: format, outputFormat: 'tsv' }, tables.tsv],
]));
errors('table-text-converter', [
  ['rejects HTML without a table', 'plain', { autodetect: false, inputFormat: 'html' }, 'no-table'],
  ['rejects broken JSON', '{broken', {}, 'invalid-json'],
  ['rejects input with no table data', '+---+', {}, 'no-data'],
]);

const unix = 1742032800;
outputs('discord-timestamp', [
  ...['t', 'T', 'd', 'D', 'f', 'F', 'R'].map((format): Case => [`format ${format}`, '2025-03-15T10:00:00', { format }, `<t:${unix}:${format}>`]),
  // The browser runs in Europe/Paris, one hour ahead of UTC on that date.
  ['reads local time', '2025-03-15T10:00:00', { enforceUTC: false }, `<t:${unix - 3600}:F>`],
  ['marks an invalid line and keeps blank lines', '2025-03-15T10:00:00\n\nnope', {}, `<t:${unix}:F>\n\n❌  nope`],
]);

outputs('truncate-clock-time', [
  ['drops seconds with two digits', '1:2:3\n12:34:56', {}, '01:02\n12:34'],
  ['writes zero seconds', '1:2:3', { zeroPrint: true }, '01:02:00'],
  ['drops minutes and seconds', '1:2:3', { truncate: 'minutes' }, '01'],
  ['writes zero minutes and seconds', '1:2:3', { truncate: 'minutes', zeroPrint: true }, '01:00:00'],
  ['keeps single digits', '1:2:3', { zeroPadding: false }, '1:2'],
]);
errors('truncate-clock-time', [
  ['rejects a line that is not a time', '12:ab', {}, 'invalid-time'],
]);

errors('find-incomplete-csv-records', [
  ['rejects a message limit without a number', 'a,b', { messageLimit: true, messageNumber: '' }, 'message-number'],
]);
