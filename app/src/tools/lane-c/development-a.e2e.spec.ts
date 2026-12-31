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

function normalized(text: string) {
  return text
    .replace(/\r/g, '')
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter((line) => line.length > 0)
    .join('\n');
}

async function showsNormalized(target: Locator, expected: string) {
  await expect.poll(async () => normalized(await target.innerText()), { timeout: 15000 }).toBe(expected);
}

async function chooseCustomSelect(page: Page, nth: number, option: string) {
  await expect(page.locator('.c-select-dropdown-option:visible')).toHaveCount(0);
  await page.locator('.c-select-input').nth(nth).click();
  const search = page.getByPlaceholder('Search...', { exact: true });
  if (await search.isVisible()) {
    await search.fill(option);
  }
  const entry = page.locator('.c-select-dropdown-option:visible').getByText(option, { exact: true });
  await expect(entry).toHaveCount(1);
  await entry.click();
  await expect(page.locator('.c-select-dropdown-option:visible')).toHaveCount(0);
  await expect(page.locator('.c-select-input').nth(nth)).toContainText(option);
}

async function chooseNativeSelect(page: Page, select: Locator, option: string) {
  await expect(page.locator('.n-base-select-menu:visible')).toHaveCount(0);
  await select.click();
  const menu = page.locator('.n-base-select-menu:visible');
  await expect(menu).toHaveCount(1);
  const entry = menu.locator('.n-base-select-option:visible').getByText(option, { exact: true });
  await expect(entry).toHaveCount(1);
  await entry.click();
  await expect(menu).toBeHidden();
  await expect(select.locator('.n-base-selection')).toContainText(option);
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

async function setNumber(input: Locator, value: string) {
  await input.fill(value);
  await input.press('Enter');
  await input.blur();
  await expect(input).toHaveValue(value);
}

const formItem = (page: Page, label: string) =>
  page.locator('.n-form-item').filter({
    has: page.locator('.n-form-item-label').getByText(label, { exact: true }),
  });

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

test('javascript-prettifier: formats JavaScript with two-space indentation and clears the output for empty input', async ({
  page,
}) => {
  const tool = texts('javascript-prettifier');
  await page.goto('/javascript-prettifier');
  const input = page.getByPlaceholder(tool['placeholder-your-js-content']);
  const expected = join('function add(a, b) {', '  return a + b;', '}');

  await input.fill('function add(a,b){return a+b;}');
  await shows(area(page), expected);

  const file = await downloadText(
    page.getByRole('button', { name: en.textareaCopyable.download, exact: true }),
  );
  expect(file.filename).toBe('output.js');
  expect(file.content).toBe(expected);

  await input.fill('const x={a:1,b:[2,3]};');
  await shows(area(page), join('const x = {', '  a: 1,', '  b: [2, 3]', '};'));

  await input.fill('');
  await shows(area(page), '');
  await expect(page.getByRole('button', { name: en.textareaCopyable.download, exact: true })).toHaveCount(0);
});

test('json-to-protobuf: generates proto3 from JSON and renames the root message', async ({ page }) => {
  const tool = texts('json-to-protobuf');
  await page.goto('/json-to-protobuf');
  const input = page.getByTestId('input');
  const output = area(page);

  await input.fill('{"name":"Ada","city":"Paris"}');
  await showsNormalized(
    output,
    join('syntax = "proto3";', 'message RootName {', 'string name = 1;', 'string city = 2;', '}'),
  );

  await page.getByLabel(tool['label-root-name'], { exact: true }).fill('Person');
  await showsNormalized(
    output,
    join('syntax = "proto3";', 'message Person {', 'string name = 1;', 'string city = 2;', '}'),
  );

  await input.fill('{');
  await expect(page.locator('.feedback')).toHaveText(tool['message-provided-json-is-not-valid']);
});

test('json-to-typescript: edits the root name, applies every option and rejects invalid JSON', async ({ page }) => {
  const tool = texts('json-to-typescript');
  await page.goto('/json-to-typescript');
  const input = page.getByPlaceholder(tool['placeholder-put-your-json-string-here']);
  const output = area(page);
  const root = page.getByLabel(tool['label-root-name'], { exact: true });

  await input.fill('{"name":"Ada","city":"Paris"}');
  await root.fill('Person');
  await setCheckbox(page, tool['tag-use-interfaces-only'], true);
  await showsNormalized(output, join('export interface Person {', 'name: string;', 'city: string;', '}'));

  await input.fill('{"user_name":"Ada","user_city":"Paris"}');
  await setCheckbox(page, tool['tag-transform-property-names-to-javascripty'], true);
  await showsNormalized(output, join('export interface Person {', 'userName: string;', 'userCity: string;', '}'));

  await input.fill('{"name":"Ada"}');
  await setCheckbox(page, tool['tag-transform-property-names-to-javascripty'], false);
  await setCheckbox(page, tool['tag-make-all-properties-optional'], true);
  await showsNormalized(output, join('export interface Person {', 'name?: string;', '}'));

  await setCheckbox(page, tool['tag-use-readonly-type-members'], true);
  await showsNormalized(output, join('export interface Person {', 'readonly name?: string;', '}'));

  await setCheckbox(page, tool['tag-use-types-instead-of-interfaces'], true);
  await showsNormalized(output, join('export type Person = {', 'readonly name?: string;', '};'));

  for (const label of [
    tool['tag-explicitly-name-unions'],
    tool['tag-use-union-type-instead-of-enum'],
    tool['tag-use-string-instead-of-enum-for-single-value-enums'],
  ]) {
    await setCheckbox(page, label, true);
    await showsNormalized(output, join('export type Person = {', 'readonly name?: string;', '};'));
    await setCheckbox(page, label, false);
  }

  await setCheckbox(page, tool['tag-verify-json-parse-results-at-runtime'], false);
  const finalType = join('export type Person = {', 'readonly name?: string;', '};');
  await showsNormalized(output, finalType);
  const file = await downloadText(
    page.getByRole('button', { name: en.textareaCopyable.download, exact: true }),
  );
  expect(file.filename).toBe('output.ts');
  expect(normalized(file.content)).toBe(finalType);

  await input.fill('{');
  await expect(page.locator('.feedback')).toHaveText(tool['message-provided-json-is-not-valid']);
});

test('k6-script-generator: every preset and manual control produces the exact script', async ({ page }) => {
  const tool = texts('k6-script-generator');
  await page.goto('/k6-script-generator');
  const output = area(page);
  const scenario = formItem(page, tool['label-scenario-preset']).locator('.n-select');
  const apply = page.getByRole('button', { name: tool['tag-apply-preset'], exact: true });

  await showsNormalized(
    output,
    join(
      "import http from 'k6/http'",
      "import { sleep, check } from 'k6'",
      'export const options = {',
      'vus: 1,',
      "duration: '30s',",
      '}',
      'export default function () {',
      '}',
    ),
  );

  const expected: Record<string, [label: string, script: string]> = {
    smoke: [
      'Smoke Test',
      join(
        "import http from 'k6/http'",
        "import { sleep, check } from 'k6'",
        'export const options = {',
        'vus: 1,',
        "duration: '30s',",
        'thresholds: {',
        '"http_req_duration": ["p(95)<800"]',
        '},',
        '}',
        'export default function () {',
        '// Step 1: GET https://test.example.com',
        '{',
        'const res = http.get("https://test.example.com")',
        'check(res, {',
        '"status is 200": r => r.status === 200',
        '})',
        'sleep(1)',
        '}',
        '}',
      ),
    ],
    load: [
      'Load Test',
      join(
        "import http from 'k6/http'",
        "import { sleep, check } from 'k6'",
        'export const options = {',
        'vus: 50,',
        "duration: '5m',",
        'thresholds: {',
        '"http_req_duration": ["p(95)<500"],',
        '"http_req_failed": ["rate<0.01"]',
        '},',
        '}',
        'export default function () {',
        '// Step 1: GET https://test.example.com/api/users',
        '{',
        'const res = http.get("https://test.example.com/api/users")',
        'check(res, {',
        '"status is 200": r => r.status === 200,',
        '"body is not empty": r => r.body && r.body.length > 0',
        '})',
        'sleep(1)',
        '}',
        '// Step 2: POST https://test.example.com/api/login',
        '{',
        'const res = http.post("https://test.example.com/api/login", "{\\"user\\":\\"test\\"}", { headers: {"Content-Type":"application/json"} })',
        'check(res, {',
        '"status is 200": r => r.status === 200,',
        '"body is not empty": r => r.body && r.body.length > 0',
        '})',
        'sleep(1)',
        '}',
        '}',
      ),
    ],
    stress: [
      'Stress Test',
      join(
        "import http from 'k6/http'",
        "import { sleep, check } from 'k6'",
        'export const options = {',
        'stages: [',
        "{ duration: '2m', target: 200 },",
        "{ duration: '1m', target: 200 },",
        "{ duration: '2m', target: 0 }",
        '],',
        'thresholds: {',
        '"http_req_duration": ["p(99)<1500"],',
        '"http_req_failed": ["rate<0.05"]',
        '},',
        '}',
        'export default function () {',
        '// Step 1: GET https://test.example.com/api/health',
        '{',
        'const res = http.get("https://test.example.com/api/health")',
        'check(res, {',
        '"status is 200": r => r.status === 200,',
        '"response < 1500ms": r => r.timings.duration < 1500',
        '})',
        'sleep(0)',
        '}',
        '}',
      ),
    ],
    spike: [
      'Spike Test',
      join(
        "import http from 'k6/http'",
        "import { sleep, check } from 'k6'",
        'export const options = {',
        'vus: 200,',
        "duration: '30s',",
        'thresholds: {',
        '"http_req_duration": ["p(95)<1000"]',
        '},',
        '}',
        'export default function () {',
        '}',
      ),
    ],
    soak: [
      'Soak Test',
      join(
        "import http from 'k6/http'",
        "import { sleep, check } from 'k6'",
        'export const options = {',
        'vus: 20,',
        "duration: '1h',",
        'thresholds: {',
        '"http_req_duration": ["p(95)<800"],',
        '"http_req_failed": ["rate<0.01"]',
        '},',
        '}',
        'export default function () {',
        '}',
      ),
    ],
  };

  for (const [value, [label, script]] of Object.entries(expected)) {
    await chooseNativeSelect(page, scenario, label);
    await apply.click();
    await showsNormalized(output, script);
  }

  await chooseNativeSelect(page, scenario, 'Stress Test');
  await apply.click();
  const rampUp = formItem(page, tool['label-ramp-up-duration']).locator('input');
  const rampDown = formItem(page, tool['label-ramp-down-duration']).locator('input');
  await rampUp.fill('3m');
  await rampUp.blur();
  await rampDown.fill('4m');
  await rampDown.blur();
  await showsNormalized(
    output,
    join(
      "import http from 'k6/http'",
      "import { sleep, check } from 'k6'",
      'export const options = {',
      'stages: [',
      "{ duration: '3m', target: 200 },",
      "{ duration: '1m', target: 200 },",
      "{ duration: '4m', target: 0 }",
      '],',
      'thresholds: {',
      '"http_req_duration": ["p(99)<1500"],',
      '"http_req_failed": ["rate<0.05"]',
      '},',
      '}',
      'export default function () {',
      '// Step 1: GET https://test.example.com/api/health',
      '{',
      'const res = http.get("https://test.example.com/api/health")',
      'check(res, {',
      '"status is 200": r => r.status === 200,',
      '"response < 1500ms": r => r.timings.duration < 1500',
      '})',
      'sleep(0)',
      '}',
      '}',
    ),
  );
});

test('k6-script-generator: manual threshold, check, step fields and invalid headers produce the exact script', async ({
  page,
}) => {
  const tool = texts('k6-script-generator');
  await page.goto('/k6-script-generator');
  const output = area(page);
  const vus = formItem(page, tool['label-virtual-users-vus']).locator('input');
  const duration = formItem(page, tool['label-duration']).locator('input');

  await setNumber(vus, '5');
  await duration.fill('2m');
  await duration.blur();

  await page.getByRole('button', { name: tool['tag-add-threshold'], exact: true }).click();
  await page.getByPlaceholder(tool['placeholder-metric'], { exact: true }).fill('http_req_duration');
  await page.getByPlaceholder(tool['placeholder-rule'], { exact: true }).fill('p(90)<300');
  await page.getByRole('button', { name: tool['tag-add-check'], exact: true }).click();
  await page.getByPlaceholder(tool['placeholder-check-name'], { exact: true }).fill('status is 204');
  await page.getByPlaceholder(tool['placeholder-expression'], { exact: true }).fill('r.status === 204');

  await page.getByRole('button', { name: tool['tag-add-step'], exact: true }).click();
  const url = page.getByPlaceholder(tool['placeholder-request-url'], { exact: true });
  const step = page.locator('.n-card').filter({ has: url });
  await chooseNativeSelect(page, step.locator('.n-select'), 'POST');
  await url.fill('https://example.com/items');
  await step.getByPlaceholder(tool['placeholder-payload-json-or-text'], { exact: true }).fill('{"id":1}');
  const headers = step.getByPlaceholder(tool['placeholder-headers-json'], { exact: true });
  await expect(headers).toHaveValue('');
  await headers.fill('{"X-Token":"abc"}');
  await setNumber(step.locator('input[type="number"]'), '2');

  await showsNormalized(
    output,
    join(
      "import http from 'k6/http'",
      "import { sleep, check } from 'k6'",
      'export const options = {',
      'vus: 5,',
      "duration: '2m',",
      'thresholds: {',
      '"http_req_duration": ["p(90)<300"]',
      '},',
      '}',
      'export default function () {',
      '// Step 1: POST https://example.com/items',
      '{',
      'const res = http.post("https://example.com/items", "{\\"id\\":1}", { headers: {"X-Token":"abc"} })',
      'check(res, {',
      '"status is 204": r => r.status === 204',
      '})',
      'sleep(2)',
      '}',
      '}',
    ),
  );

  await headers.fill('{');
  await expect
    .poll(async () => (await output.innerText()).replace(/\r/g, ''))
    .toContain('// error: SyntaxError');
  await expect
    .poll(async () => (await output.innerText()).replace(/\r/g, ''))
    .not.toContain('const res = http.');

  await headers.fill('{"X-Token":"abc"}');
  for (const [label, method] of [
    [tool['label-put'], 'put'],
    [tool['label-patch'], 'patch'],
    [tool['label-delete'], 'delete'],
  ] as const) {
    await chooseNativeSelect(page, step.locator('.n-select'), label);
    const expectedLine = `const res = http.${method}("https://example.com/items", "{\\"id\\":1}", { headers: {"X-Token":"abc"} })`;
    await expect.poll(async () => normalized(await output.innerText())).toContain(expectedLine);
  }
});

test('sql-prettify: formats every case, indentation style, width and tab option, downloads SQL and reports parse errors', async ({ page }) => {
  const tool = texts('sql-prettify');
  await page.goto('/sql-prettify');
  const input = page.getByPlaceholder(tool['placeholder-put-your-sql-query-here']);
  const output = area(page);

  await input.fill('select a,b from t where c=1;');
  const expected = join('SELECT', '  a,', '  b', 'FROM', '  t', 'WHERE', '  c = 1;');
  await shows(output, expected);

  const file = await downloadText(page.getByRole('button', { name: en.textareaCopyable.download, exact: true }));
  expect(file.filename).toBe('output.sql');
  expect(file.content).toBe(expected);

  await chooseCustomSelect(page, 1, tool['label-lowercase']);
  await shows(output, join('select', '  a,', '  b', 'from', '  t', 'where', '  c = 1;'));

  await chooseCustomSelect(page, 1, tool['label-preserve']);
  await input.fill('Select a From t Where c=1;');
  await shows(output, join('Select', '  a', 'From', '  t', 'Where', '  c = 1;'));

  await chooseCustomSelect(page, 1, tool['label-uppercase']);
  await input.fill('select a,b from t where c=1;');
  const useTabs = formItem(page, tool['label-use-tabs']).locator('.n-checkbox');
  await useTabs.click();
  await expect(useTabs).toHaveAttribute('aria-checked', 'true');
  await shows(output, join('SELECT', '\ta,', '\tb', 'FROM', '\tt', 'WHERE', '\tc = 1;'));
  await useTabs.click();
  await expect(useTabs).toHaveAttribute('aria-checked', 'false');
  await shows(output, expected);

  await input.fill(
    'create table user (id InTeGeR primary key, first_name VarChaR(30) not null, bio teXT, is_email_verified BooL, created_timestamp timestamP);',
  );
  const dataTypeUpper = join(
    'CREATE TABLE user (',
    '  id INTEGER PRIMARY KEY,',
    '  first_name VARCHAR(30) NOT NULL,',
    '  bio TEXT,',
    '  is_email_verified BOOL,',
    '  created_timestamp TIMESTAMP',
    ');',
  );
  await shows(output, dataTypeUpper);
  await chooseCustomSelect(page, 2, tool['label-lowercase']);
  await shows(
    output,
    join(
      'CREATE TABLE user (',
      '  id integer PRIMARY KEY,',
      '  first_name varchar(30) NOT NULL,',
      '  bio text,',
      '  is_email_verified bool,',
      '  created_timestamp timestamp',
      ');',
    ),
  );
  await chooseCustomSelect(page, 2, tool['label-preserve']);
  await shows(
    output,
    join(
      'CREATE TABLE user (',
      '  id InTeGeR PRIMARY KEY,',
      '  first_name VarChaR(30) NOT NULL,',
      '  bio teXT,',
      '  is_email_verified BooL,',
      '  created_timestamp timestamP',
      ');',
    ),
  );
  await chooseCustomSelect(page, 2, tool['label-uppercase']);
  await shows(output, dataTypeUpper);

  await input.fill(
    "select Concat(Trim(first_name), ' ', Trim(last_name)) as name, Max(salary) as max_pay, Cast(ssid as INT) from employee where expires_at > Now();",
  );
  await shows(
    output,
    join(
      'SELECT',
      "  CONCAT(TRIM(first_name), ' ', TRIM(last_name)) AS name,",
      '  MAX(salary) AS max_pay,',
      '  CAST(ssid AS INT)',
      'FROM',
      '  employee',
      'WHERE',
      '  expires_at > NOW();',
    ),
  );
  await chooseCustomSelect(page, 3, tool['label-lowercase']);
  await shows(
    output,
    join(
      'SELECT',
      "  concat(trim(first_name), ' ', trim(last_name)) AS name,",
      '  max(salary) AS max_pay,',
      '  cast(ssid AS INT)',
      'FROM',
      '  employee',
      'WHERE',
      '  expires_at > now();',
    ),
  );
  await chooseCustomSelect(page, 3, tool['label-preserve']);
  await shows(
    output,
    join(
      'SELECT',
      "  Concat(Trim(first_name), ' ', Trim(last_name)) AS name,",
      '  Max(salary) AS max_pay,',
      '  Cast(ssid AS INT)',
      'FROM',
      '  employee',
      'WHERE',
      '  expires_at > Now();',
    ),
  );
  await chooseCustomSelect(page, 3, tool['label-uppercase']);

  await input.fill(
    'SELECT COUNT(a.column1), MAX(b.column2 + b.column3), b.column4 AS four FROM (SELECT column1, column5 FROM table1) a JOIN table2 b ON a.column5 = b.column5 WHERE column6 AND column7 GROUP BY column4',
  );
  const standard = join(
    'SELECT',
    '  COUNT(a.column1),',
    '  MAX(b.column2 + b.column3),',
    '  b.column4 AS four',
    'FROM',
    '  (',
    '    SELECT',
    '      column1,',
    '      column5',
    '    FROM',
    '      table1',
    '  ) a',
    '  JOIN table2 b ON a.column5 = b.column5',
    'WHERE',
    '  column6',
    '  AND column7',
    'GROUP BY column4',
  );
  await shows(output, standard);
  await chooseCustomSelect(page, 4, tool['label-tabular-left']);
  await shows(
    output,
    join(
      'SELECT    COUNT(a.column1),',
      '          MAX(b.column2 + b.column3),',
      '          b.column4 AS four',
      'FROM      (',
      '          SELECT    column1,',
      '                    column5',
      '          FROM      table1',
      '          ) a',
      'JOIN      table2 b ON a.column5 = b.column5',
      'WHERE     column6',
      'AND       column7',
      'GROUP BY  column4',
    ),
  );
  await chooseCustomSelect(page, 4, tool['label-tabular-right']);
  await shows(
    output,
    join(
      '   SELECT COUNT(a.column1),',
      '          MAX(b.column2 + b.column3),',
      '          b.column4 AS four',
      '     FROM (',
      '             SELECT column1,',
      '                    column5',
      '               FROM table1',
      '          ) a',
      '     JOIN table2 b ON a.column5 = b.column5',
      '    WHERE column6',
      '      AND column7',
      ' GROUP BY column4',
    ),
  );
  await chooseCustomSelect(page, 4, tool['label-standard']);
  await shows(output, standard);

  await input.fill('select product.price + (product.original_price * product.sales_tax) as total from product');
  const wide = join(
    'SELECT',
    '  product.price + (product.original_price * product.sales_tax) AS total',
    'FROM',
    '  product',
  );
  await shows(output, wide);
  const width = formItem(page, tool['label-expressions-width']).locator('input');
  await setNumber(width, '40');
  await shows(
    output,
    join(
      'SELECT',
      '  product.price + (',
      '    product.original_price * product.sales_tax',
      '  ) AS total',
      'FROM',
      '  product',
    ),
  );
  await setNumber(width, '50');
  await shows(output, wide);

  await input.fill('select (a from t;');
  await expect(page.locator('.c-alert')).toBeVisible();
  await expect(page.locator('.c-alert .c-alert--title')).toHaveText(tool['title-parsing-error']);
});

test('sql-prettify: applies every SQL dialect and changes bracketed identifier parsing', async ({ page }) => {
  const tool = texts('sql-prettify');
  await page.goto('/sql-prettify');
  const input = page.getByPlaceholder(tool['placeholder-put-your-sql-query-here']);
  const output = area(page);
  const dialects = [
    tool['label-standard-sql'],
    tool['label-gcp-bigquery'],
    tool['label-ibm-db2'],
    tool['label-ibm-db2i-experimental'],
    tool['label-apache-hive'],
    tool['label-mariadb'],
    tool['label-mysql'],
    tool['label-tidb'],
    tool['label-couchbase-n1ql'],
    tool['label-oracle-pl-sql'],
    tool['label-postgresql'],
    tool['label-amazon-redshift'],
    tool['label-singlestoredb'],
    tool['label-snowflake'],
    tool['label-spark'],
    tool['label-sqlite'],
    tool['label-sql-server-transact-sql'],
    tool['label-trino-presto'],
  ];

  await input.fill('select a from t;');
  for (const dialect of dialects) {
    await chooseCustomSelect(page, 0, dialect);
    await shows(output, join('SELECT', '  a', 'FROM', '  t;'));
  }

  await chooseCustomSelect(page, 0, tool['label-standard-sql']);
  await input.fill('select [col] from tbl;');
  await expect(page.locator('.c-alert .c-alert--title')).toHaveText(tool['title-parsing-error']);
  await chooseCustomSelect(page, 0, tool['label-sql-server-transact-sql']);
  await shows(output, join('SELECT', '  [col]', 'FROM', '  tbl;'));
});

test('string-escaper: escapes text for every target language and single-line mode', async ({ page }) => {
  const tool = texts('string-escaper');
  await page.goto('/string-escaper');
  const input = page.getByPlaceholder(tool['placeholder-your-raw-text-to-escape']);
  const output = area(page);
  const singleLine = page.getByRole('checkbox', { name: tool['tag-single-linize'], exact: true });

  await input.fill('hi "x"');
  const escaped: Record<string, string> = {
    'Raw Text': 'hi "x"',
    Bash: '"hi \\"x\\""',
    PowerShell: '"hi "x""',
    C: '"hi \\"x\\""',
    'C++': '"hi \\"x\\""',
    'C#': '"hi \\"x\\""',
    'C# (Verbatim)': '@"hi ""x"""',
    'C# (Interpolated)': '$"hi ""x"""',
    'C# (Raw)': '"""hi "x""""',
    'VB.Net': '"hi ""x"""',
    'Node.js': '"hi \\"x\\""',
    Python: '"hi \\"x\\""',
    HTML: 'hi &quot;x&quot;',
    Rust: '"hi \\"x\\""',
    Go: '"hi \\"x\\""',
    Ruby: '"hi \\"x\\""',
    PHP: '"hi \\"x\\""',
    Swift: '"hi \\"x\\""',
    Kotlin: '"hi \\"x\\""',
    SQL: '\'hi "x"\'',
    Java: '"hi \\"x\\""',
  };

  for (const [language, expected] of Object.entries(escaped)) {
    await chooseCustomSelect(page, 0, language);
    await shows(output, expected);
  }

  await chooseCustomSelect(page, 0, 'Raw Text');
  await input.fill('a\nb');
  await shows(output, 'a\nb');
  await singleLine.click();
  await shows(output, 'a\\nb');
  await singleLine.click();
  await shows(output, 'a\nb');

  await chooseCustomSelect(page, 0, 'Bash');
  await shows(output, '"a"\n"b"');
  await singleLine.click();
  await shows(output, '"a\\nb"');
  await singleLine.click();
  await shows(output, '"a"\n"b"');

  await chooseCustomSelect(page, 0, 'HTML');
  await shows(output, 'a\nb');
  await singleLine.click();
  await shows(output, 'a<br />b');
  await singleLine.click();

  await chooseCustomSelect(page, 0, 'SQL');
  await shows(output, "'a'\n'b'");
  await singleLine.click();
  await shows(output, "'a' + CHAR(10 + 'b'");
});