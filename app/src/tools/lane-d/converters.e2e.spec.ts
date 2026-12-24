import { readFile } from 'node:fs/promises';
import { type Page, expect, test } from '@playwright/test';

const box = (page: Page, name: string) => page.getByRole('textbox', { name, exact: true });
const output = (page: Page) => page.getByTestId('area-content');

async function expectDownload(page: Page, fileName: string, expected: string) {
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download', exact: true }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe(fileName);
  expect(await readFile((await download.path())!, 'utf8')).toBe(expected);
}

async function expectTransformed(page: Page, expected: string) {
  await expect.poll(async () => (await output(page).innerText()).trim()).toBe(expected.trim());
  await page.getByText('Viewer', { exact: true }).click();
  await expect.poll(async () => (await page.locator('.n-tab-pane:visible pre').innerText()).trim()).toBe(expected.trim());
}

test.describe('Tool - YAML merger', () => {
  test('deep merges two documents and downloads the result', async ({ page }) => {
    await page.goto('/yaml-merger');
    await page.locator('textarea').nth(0).fill('x: 1\nn:\n  a: true');
    await page.locator('textarea').nth(1).fill('n:\n  b: two\nx: 3');

    const expected = 'x: 3\nn:\n  a: true\n  b: two\n';
    await expect.poll(async () => (await output(page).innerText()).trim()).toBe(expected.trim());
    await expectDownload(page, 'merge.yaml', expected);
  });

  test('shows a clear error for invalid YAML', async ({ page }) => {
    await page.goto('/yaml-merger');
    await page.locator('textarea').nth(0).fill('a: [');

    await expect(page.getByText('Provided YAML is not valid', { exact: true })).toBeVisible();
    await expect(output(page)).toContainText('YAMLParseError');
  });
});

test.describe('Tool - YAML flatten and nestify', () => {
  const nested = 'a:\n  b: 1\n  c:\n    d: x';
  const flat = 'a.b: 1\na.c.d: x';

  test('flattens nested keys and downloads the result', async ({ page }) => {
    await page.goto('/yaml-flatten-nestify');
    await page.getByTestId('input').fill(nested);

    await expectTransformed(page, flat);
    await expectDownload(page, 'output.yaml', `${flat}\n`);
  });

  test('nestifies dotted keys and downloads the result', async ({ page }) => {
    await page.goto('/yaml-flatten-nestify');
    await page.getByText('Unflatten/Nestify', { exact: true }).click();
    await page.getByTestId('input').fill(flat);

    await expectTransformed(page, nested);
    await expectDownload(page, 'output.yaml', `${nested}\n`);
  });

  test('shows a clear error and no output for invalid YAML', async ({ page }) => {
    await page.goto('/yaml-flatten-nestify');
    await page.getByTestId('input').fill('a: [');

    await expect(page.getByText('Provided YAML is not valid', { exact: true })).toBeVisible();
    await expect(output(page)).toHaveText('');
  });
});

test.describe('Tool - TOON to JSON', () => {
  test('shows and downloads the exact JSON', async ({ page }) => {
    await page.goto('/toon-to-json');
    await page.getByTestId('input').fill('users[2]{id,name}:\n  1,Ana\n  2,Bo\ntags[2]: x,y');

    const expected = JSON.stringify(
      {
        users: [
          { id: 1, name: 'Ana' },
          { id: 2, name: 'Bo' },
        ],
        tags: ['x', 'y'],
      },
      null,
      2,
    );
    await expectTransformed(page, expected);
    await expectDownload(page, 'output.json', expected);
  });

  test('shows a clear error and no output for a wrong row count', async ({ page }) => {
    await page.goto('/toon-to-json');
    await page.getByTestId('input').fill('users[2]{id}:\n  1');

    await expect(page.getByText('Provided TOON is not valid', { exact: true })).toBeVisible();
    await expect(output(page)).toHaveText('');
  });
});

test.describe('Tool - URL encoder', () => {
  const plain = "a b/?#[]!'()*|`^é&=";
  const encodings = [
    ['URIComponent', "a%20b%2F%3F%23%5B%5D!'()*%7C%60%5E%C3%A9%26%3D"],
    ['RFC3986 - URIComponent', 'a%20b%2F%3F%23%5B%5D%21%27%28%29%2A%7C%60%5E%C3%A9%26%3D'],
    ['RFC5987 (Link - Content-Disposition)', 'a%20b%2F%3F%23%5B%5D!%27%28%29%2A|`^%C3%A9%26%3D'],
    ['URI', "a%20b/?#%5B%5D!'()*%7C%60%5E%C3%A9&="],
    ['RFC3986 - URI', 'a%20b/?#[]%21%27%28%29%2A%7C%60%5E%C3%A9&='],
  ];

  for (const [kind, expected] of encodings) {
    test(`encodes with ${kind}`, async ({ page }) => {
      await page.goto('/url-encoder');
      await page.locator('.c-select-input').click();
      await page.locator('.c-select-dropdown-option').getByText(kind, { exact: true }).click();
      await box(page, 'Your string :').fill(plain);

      await expect(box(page, 'Your string encoded :')).toHaveValue(expected);
    });
  }

  test('decodes percent-encoded text', async ({ page }) => {
    await page.goto('/url-encoder');
    await box(page, 'Your encoded string :').fill('a%20b%2F%C3%A9%26');

    await expect(box(page, 'Your string decoded :')).toHaveValue('a b/é&');
  });

  test('shows a clear error and no output for a broken escape', async ({ page }) => {
    await page.goto('/url-encoder');
    await box(page, 'Your encoded string :').fill('%E0%A4%A');

    await expect(page.getByText('Impossible to parse this string', { exact: true })).toBeVisible();
    await expect(box(page, 'Your string decoded :')).toHaveValue('');
  });
});

test.describe('Tool - UTM URL generator', () => {
  async function fillRequired(page: Page) {
    await page.goto('/utm-url-generator');
    await box(page, 'Website url').fill('https://example.com/p?k=1');
    await box(page, 'UTM Source (Identifies which site sent the traffic)').fill('news letter');
    await box(page, 'UTM Medium (Identifies what type of link was used)').fill('email');
    await box(page, 'UTM Campaign (Identifies a specific product promotion or strategic campaign)').fill('spring');
  }
  const base = 'https://example.com/p?k=1&utm_source=news+letter&utm_medium=email&utm_campaign=spring';
  const term = 'UTM Term (Identifies what specifically was clicked to bring the user to the site)';
  const content = 'UTM Content (Identifies search terms)';

  test('adds only the required parameters', async ({ page }) => {
    await fillRequired(page);
    await expect(page.getByText(base, { exact: true })).toBeVisible();
  });

  test('adds the content parameter alone', async ({ page }) => {
    await fillRequired(page);
    await box(page, content).fill('logo');
    await expect(page.getByText(`${base}&utm_content=logo`, { exact: true })).toBeVisible();
  });

  test('adds the term parameter alone', async ({ page }) => {
    await fillRequired(page);
    await box(page, term).fill('shoes');
    await expect(page.getByText(`${base}&utm_term=shoes`, { exact: true })).toBeVisible();
  });

  test('shows clear errors for an invalid URL and missing fields', async ({ page }) => {
    await page.goto('/utm-url-generator');
    await box(page, 'Website url').fill('not a url');

    for (const message of [
      'Invalid url string',
      'UTM Source is required',
      'UTM Medium is required',
      'UTM Campaign is required',
      '# invalid inputs',
    ]) {
      await expect(page.getByText(message, { exact: true })).toBeVisible();
    }
  });
});
