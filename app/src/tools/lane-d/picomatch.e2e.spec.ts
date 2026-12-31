import picomatch from 'picomatch';
import { type Page, expect, test } from '@playwright/test';

const formItem = (page: Page, label: string) =>
  page.locator('.n-form-item').filter({ has: page.getByText(label, { exact: true }) });
const patternInput = (page: Page) => formItem(page, 'Pattern:').locator('input');
const regexInput = (page: Page) => formItem(page, 'Generated Regex:').locator('input');
const linesInput = (page: Page) => formItem(page, 'Test Lines (one per line):').locator('textarea');
const batchRows = (page: Page) => page.locator('.pico-batch-results .batch-line');
const optionCheckbox = (page: Page, text: string) =>
  formItem(page, 'Options:').locator('.n-checkbox').filter({ hasText: text });

const defaultOptions = {
  nocase: false,
  dot: false,
  noext: false,
  noglobstar: false,
  contains: false,
  strictSlashes: false,
};

type Options = typeof defaultOptions;

async function expectResults(page: Page, pattern: string, options: Options, lines: string[]) {
  await expect(regexInput(page)).toHaveValue(picomatch.makeRe(pattern, options).toString());
  const matcher = picomatch(pattern, options);
  const rows = batchRows(page);
  await expect(rows).toHaveCount(lines.length);

  for (let index = 0; index < lines.length; index++) {
    const row = rows.nth(index);
    const line = lines[index]!;
    if (matcher(line)) {
      await expect(row.locator('.hit')).toHaveCount(1);
      await expect(row.locator('.no-match')).toHaveCount(0);
    } else {
      await expect(row.locator('.no-match')).toHaveCount(1);
      await expect(row.locator('.hit')).toHaveCount(0);
    }
    await expect(row.locator('.diff-line')).toHaveText(line);
  }
}

async function setInputs(page: Page, pattern: string, lines: string[]) {
  await patternInput(page).fill(pattern);
  await linesInput(page).fill(lines.join('\n'));
}

test.describe('Tool - Picomatch tester', () => {
  test('shows the default regex and test line matches', async ({ page }) => {
    await page.goto('/picomatch-tester');

    await expect(patternInput(page)).toHaveValue('*.js');
    await expect(linesInput(page)).toHaveValue('index.js\nfoo.txt\nsrc/app.js\nREADME.md');
    await expectResults(page, '*.js', defaultOptions, ['index.js', 'foo.txt', 'src/app.js', 'README.md']);
  });

  test('recomputes regex and matches for every option', async ({ page }) => {
    await page.goto('/picomatch-tester');

    const cases: { checkbox: string; key: keyof Options; pattern: string; lines: string[] }[] = [
      {
        checkbox: 'Case insensitive',
        key: 'nocase',
        pattern: '*.js',
        lines: ['INDEX.JS', 'index.js', 'README.md'],
      },
      {
        checkbox: 'Match dotfiles',
        key: 'dot',
        pattern: '*',
        lines: ['.env', '.env.local', 'readme'],
      },
      {
        checkbox: 'No Extglob',
        key: 'noext',
        pattern: '+(a|b).js',
        lines: ['a.js', 'b.js', 'ab.js', '+(a|b).js'],
      },
      {
        checkbox: 'No nested directories with globstars',
        key: 'noglobstar',
        pattern: 'a/**/b.js',
        lines: ['a/b.js', 'a/x/b.js', 'a/x/y/b.js', 'b.js'],
      },
      {
        checkbox: 'Allows glob to match any part of the given string',
        key: 'contains',
        pattern: 'foo',
        lines: ['foo', 'xfooy', 'bar'],
      },
      {
        checkbox: "Don't match trailing slashes with single stars",
        key: 'strictSlashes',
        pattern: 'a/*',
        lines: ['a/foo', 'a/foo/', 'a/foo/bar'],
      },
    ];

    for (const { checkbox, key, pattern, lines } of cases) {
      await setInputs(page, pattern, lines);
      await expectResults(page, pattern, defaultOptions, lines);

      const box = optionCheckbox(page, checkbox);
      await expect(box).not.toHaveClass(/n-checkbox--checked/);
      await box.click();
      await expect(box).toHaveClass(/n-checkbox--checked/);
      const enabled = { ...defaultOptions };
      enabled[key] = true;
      await expectResults(page, pattern, enabled, lines);

      await box.click();
      await expect(box).not.toHaveClass(/n-checkbox--checked/);
    }
  });

  test('shows a clear error for an invalid pattern and recovers', async ({ page }) => {
    await page.goto('/picomatch-tester');

    await patternInput(page).fill('');
    const error = page.locator('.n-alert').filter({ hasText: 'Invalid pattern:' });
    await expect(error).toBeVisible();
    await expect(error).toContainText('Expected a non-empty string');
    await expect(regexInput(page)).toHaveValue('Invalid pattern');
    await expect(batchRows(page)).toHaveCount(0);

    await patternInput(page).fill('*.js');
    await expect(error).toHaveCount(0);
    await expectResults(page, '*.js', defaultOptions, ['index.js', 'foo.txt', 'src/app.js', 'README.md']);
  });

  test('escapes HTML in test lines instead of injecting markup', async ({ page }) => {
    await page.goto('/picomatch-tester');

    const lines = [
      '<img src=x onerror="window.__xss=1">.txt',
      '<img src=x onerror="window.__xss=1">.js',
    ];
    await setInputs(page, '*.js', lines);
    await expectResults(page, '*.js', defaultOptions, lines);
    await expect(page.locator('.pico-batch-results img')).toHaveCount(0);
    expect(await page.evaluate(() => (window as unknown as { __xss?: number }).__xss)).toBeUndefined();
  });
});