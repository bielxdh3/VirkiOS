import { readFileSync } from 'node:fs';
import { type Locator, type Page, expect, test } from '@playwright/test';
import { parse } from 'yaml';

const en = parse(readFileSync('locales/en.yml', 'utf8'));
const texts = (tool: string) => en.tools[tool].texts;

const area = (page: Page, nth = 0) => page.getByTestId('area-content').nth(nth);

async function shows(target: Locator, expected: string) {
  await expect.poll(async () => (await target.innerText()).replace(/\r/g, '').trim()).toBe(expected);
}

// The read-only code editor draws one element per line.
async function code(page: Page, expected: string) {
  await expect.poll(async () => (await page.locator('.code-block .cm-line').allTextContents()).join('\n').trim()).toBe(expected);
}

async function setNumber(page: Page, nth: number, value: string) {
  const input = page.locator('.n-input-number input').nth(nth);
  await input.fill(value);
  await input.blur();
}

test('url-fanger: refangs and defangs addresses', async ({ page }) => {
  const tool = texts('url-fanger');
  await page.goto('/url-fanger');
  await page.getByPlaceholder(tool['placeholder-put-your-string-here']).fill('hxxps://example[.]com/a');
  await shows(area(page, 0), 'https://example.com/a');
  const fanged = page.getByPlaceholder(tool['placeholder-your-fanged-string']);
  await fanged.fill('http://example.com/a');
  await shows(area(page, 1), 'hxxp://example[.]com/a');
  // An address needs only one broken dot to stop being a link.
  await fanged.fill('10.0.0.1');
  await shows(area(page, 1), '10[.]0.0.1');
});

test('url-cleaner: removes tracking and rejects text that is not an address', async ({ page }) => {
  const tool = texts('url-cleaner');
  await page.goto('/url-cleaner');
  const input = page.getByPlaceholder(tool['placeholder-put-your-url-here']);
  await input.fill('https://example.com/a?utm_source=news&id=1');
  await shows(area(page), 'https://example.com/a?id=1');
  await expect(page.getByText(tool['tag-was-not-clean'])).toBeVisible();
  await input.fill('https://example.com/a?id=1');
  await expect(page.getByText(tool['tag-is-clean'])).toBeVisible();
  // The second one parses as a URL, with "localhost:" as its scheme.
  for (const text of ['not an address', 'localhost:3000/?utm_source=news']) {
    await input.fill(text);
    await expect(page.getByRole('alert')).toHaveText(tool['message-invalid-url']);
    await expect(page.getByTestId('area-content')).toHaveCount(0);
  }
  // A good address the library fails on.
  await input.fill('https://www.rekrute.com/offres.html?keyword=developer&utm_source=news');
  await expect(page.getByRole('alert')).toHaveText(tool['message-cannot-clean']);
  await expect(page.getByTestId('area-content')).toHaveCount(0);
});

test('json-escaper: escapes with and without quotes and unescapes', async ({ page }) => {
  await page.goto('/json-escaper');
  const inputs = page.locator('textarea');
  await inputs.nth(0).fill('say "hi" \\ bye');
  await shows(area(page, 0), 'say \\"hi\\" \\\\ bye');
  await page.getByRole('checkbox').click();
  await shows(area(page, 0), '"say \\"hi\\" \\\\ bye"');
  await inputs.nth(1).fill('a\\"b\\\\c\\nd');
  await shows(area(page, 1), 'a"b\\c\nd');
});

test('json-merger: merges deeply and reports invalid JSON', async ({ page }) => {
  await page.goto('/json-merger');
  const inputs = page.locator('textarea');
  await inputs.nth(0).fill('{"x":1,"a":{"b":5}}');
  await inputs.nth(1).fill('{"a":{"c":6},"x":2}');
  await code(page, '{\n  "a": {\n    "b": 5,\n    "c": 6\n  },\n  "x": 2\n}');
  await inputs.nth(0).fill('{');
  await expect(page.getByText(texts('json-merger')['message-provided-json-is-not-valid'])).toBeVisible();
});

test('yaml-merger: merges deeply and reports invalid YAML', async ({ page }) => {
  await page.goto('/yaml-merger');
  const inputs = page.locator('textarea');
  await inputs.nth(0).fill('a:\n  b: 1');
  await inputs.nth(1).fill('a:\n  c: 2');
  await shows(area(page), 'a:\n  b: 1\n  c: 2');
  await inputs.nth(0).fill('a: [');
  await expect(page.getByText(texts('yaml-merger')['message-provided-yaml-is-not-valid'])).toBeVisible();
});

test('json-query: applies the query and reports invalid JSON', async ({ page }) => {
  await page.goto('/json-query');
  const query = page.locator('input[type=text]').first();
  const json = page.locator('textarea').first();
  await json.fill('{"friends":[{"name":"Ann","age":30},{"name":"Bob","age":1}]}');
  await query.fill('.friends | filter(.age > 20) | pick(.name)');
  await code(page, '[\n  {\n    "name": "Ann"\n  }\n]');
  await json.fill('{');
  await expect(page.getByText(texts('json-query')['message-provided-json-is-not-valid'])).toBeVisible();
});

test('sql-minifier: joins lines, keeps quoted text and downloads it', async ({ page }) => {
  await page.goto('/sql-minifier');
  await page.locator('textarea').first().fill('select  a,\n   b\nfrom t\nwhere x = \'A  Z\';');
  const expected = 'select a, b from t where x = \'A  Z\';';
  await shows(area(page), expected);
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: en.textareaCopyable.download, exact: true }).last().click(),
  ]);
  expect(file.suggestedFilename()).toBe('output.sql');
  expect(readFileSync(await file.path(), 'utf8')).toBe(expected);
});

test('ttl-calculator: converts a time to seconds and back', async ({ page }) => {
  await page.goto('/ttl-calculator');
  const values = page.locator('span[font-mono]');
  await expect(values.nth(0)).toHaveText('86400');
  for (const [index, value] of ['1', '2', '3', '4'].entries()) {
    await setNumber(page, index, value);
  }
  await expect(values.nth(0)).toHaveText('93784');
  await setNumber(page, 4, '93784');
  await expect(values.nth(1)).toHaveText('1 day 2 hours 3 minutes 4 seconds');
});

test('ptr-dns-generator: writes IPv4 and IPv6 names and reports an invalid address', async ({ page }) => {
  await page.goto('/ptr-dns-generator');
  const input = page.getByPlaceholder(texts('ptr-dns-generator')['placeholder-e-g-192-168-1-10-or-2001-db8-1']);
  await input.fill('192.168.1.10');
  await shows(area(page), '10.1.168.192.in-addr.arpa.');
  await input.fill('2001:db8::1');
  await shows(area(page), `1.${'0.'.repeat(23)}8.b.d.0.1.0.0.2.ip6.arpa.`);
  await input.fill('hello');
  await expect(area(page)).toContainText(/^# \w*Error/);
});

test('x-vr-spamcause-decoder: decodes the header value', async ({ page }) => {
  await page.goto('/x-vr-spamcause-decoder');
  // Built from the published scheme: pairs with "g", in alternating order.
  await page.locator('textarea').first().fill('Yggz2g');
  await shows(area(page), 'Hi!');
});

test('port-numbers: names a port for both protocols and unknown ports', async ({ page }) => {
  await page.goto('/port-numbers');
  const values = page.locator('span[font-mono]');
  await expect(values).toHaveText(['www-http', 'World Wide Web HTTP']);
  await setNumber(page, 0, '22');
  await page.locator('.c-select-input').click();
  await page.locator('.c-select-dropdown-option', { hasText: texts('port-numbers')['label-udp'] }).click();
  await expect(values).toHaveText(['ssh', 'The Secure Shell (SSH) Protocol']);
  await setNumber(page, 0, '65000');
  await expect(values).toHaveText(['unknown', 'Unknown']);
});

test('aspect-ratio-calculator: finds ratios and dimensions and asks for missing values', async ({ page }) => {
  const tool = texts('aspect-ratio-calculator');
  await page.goto('/aspect-ratio-calculator');
  const calculate = page.getByRole('button', { name: tool['tag-calculate'], exact: true });
  const result = page.locator('.result');

  await calculate.click();
  await expect(result).toHaveText('Please fill in the required fields');
  await setNumber(page, 0, '1920');
  await setNumber(page, 1, '1080');
  await calculate.click();
  await expect(result).toHaveText('Aspect Ratio: 16:9');
  await page.getByRole('button', { name: tool['tag-clear-ratio'], exact: true }).click();
  await setNumber(page, 3, '1');
  await calculate.click();
  await expect(result).toHaveText('Aspect Ratio: 1.7777777777777777:1 or 16:9');

  await page.getByRole('button', { name: tool['tag-clear-all'], exact: true }).click();
  await page.getByText(tool['tag-calculate-dimensions'], { exact: true }).click();
  await setNumber(page, 2, '16');
  await setNumber(page, 3, '9');
  await calculate.click();
  await expect(result).toHaveText('Please enter either width or height to calculate dimensions');
  await setNumber(page, 0, '1280');
  await calculate.click();
  await expect(result).toHaveText('Dimensions: 1280x720');
  await page.getByRole('button', { name: tool['tag-clear-all'], exact: true }).click();
  await setNumber(page, 1, '1080');
  await setNumber(page, 2, '16');
  await setNumber(page, 3, '9');
  await calculate.click();
  await expect(result).toHaveText('Dimensions: 1920x1080');
});

test('temperature-converter: reports an empty value', async ({ page }) => {
  await page.goto('/temperature-converter');
  const inputs = page.locator('.n-input-number input');
  await inputs.nth(1).fill('');
  await expect(page.getByRole('alert')).toHaveText(en.tools.UnitsConverter.texts['message-invalid-number']);
  for (const input of await inputs.all()) {
    await expect(input).toHaveValue('');
  }
});

test.describe('mongo-objectid-converter without a date', () => {
  test.use({ timezoneId: 'UTC' });

  test('reports an empty date', async ({ page }) => {
    await page.goto('/mongo-objectid-converter');
    const date = page.locator('.n-date-picker input');
    await date.fill('');
    await date.blur();
    for (const nth of [2, 3, 4, 5]) {
      await shows(area(page, nth), 'Invalid Date');
    }
  });
});

test('chmod-calculator: flags, command line and umask', async ({ page }) => {
  const tool = texts('chmod-calculator');
  await page.goto('/chmod-calculator');
  for (const index of [0, 3, 1, 2, 9, 10, 11]) {
    await page.getByRole('checkbox').nth(index).click();
  }
  await expect(page.locator('.octal-result')).toHaveText(['7644', 'rwSr-Sr-T']);
  await expect(page.locator('.c-card', { hasText: tool['title-chmod-command'] }).locator('input')).toHaveValue('chmod 7644 path');
  await expect(page.getByLabel(tool['label-octal'].trim(), { exact: true })).toHaveValue('133');
});
