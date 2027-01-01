import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';

const TOML_INPUT = 'title = "Lantern"\ncount = 2\n[labels]\nprimary = "amber"';
const JSON_OUTPUT = [
  '{',
  '   "title": "Lantern",',
  '   "count": 2,',
  '   "labels": {',
  '      "primary": "amber"',
  '   }',
  '}',
].join('\n');
const YAML_OUTPUT = 'title: Lantern\ncount: 2\nlabels:\n  primary: amber\n';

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

async function expectDownloadedText(page: Page, fileName: string, expected: string) {
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download', exact: true }).click();
  const download = await downloadPromise;

  expect(download.suggestedFilename()).toBe(fileName);
  const path = await download.path();
  if (!path) {
    throw new Error(`Could not read downloaded ${fileName}`);
  }

  expect(await readFile(path, 'utf8')).toBe(expected);
}

test.describe('Tool - TOML linter', () => {
  test('shows the exact success message for valid TOML', async ({ page }) => {
    await page.goto('/toml-linter');
    await expect(page.locator('.monaco-editor')).toBeVisible();
    await replaceMonacoText(page, 'title="Lantern"\ncount=2');

    await expect(page.getByText('Valid TOML', { exact: true })).toBeVisible();
    await expect(page.getByText('No errors found. Your TOML is valid!', { exact: true })).toBeVisible();
  });

  test('shows a parser error for a missing value', async ({ page }) => {
    await page.goto('/toml-linter');
    await expect(page.locator('.monaco-editor')).toBeVisible();
    await replaceMonacoText(page, 'title=');

    await expect(page.getByText('Linting Error', { exact: true })).toBeVisible();
    await expect(page.locator('.n-alert pre').last()).not.toBeEmpty();
  });
});

test.describe('Tool - TOML to JSON', () => {
  test('shows and downloads the exact JSON output in both views', async ({ page }) => {
    await page.goto('/toml-to-json');
    await page.getByTestId('input').fill(TOML_INPUT);

    const output = page.getByTestId('area-content');
    await expect.poll(async () => (await output.innerText()).trim()).toBe(JSON_OUTPUT);

    await page.getByText('Viewer', { exact: true }).click();
    const viewer = page.locator('.cm-content:visible');
    await expect.poll(async () => (await viewer.innerText()).trim()).toBe(JSON_OUTPUT);

    await expectDownloadedText(page, 'output.json', JSON_OUTPUT);
  });

  test('shows a clear error and no output for invalid TOML', async ({ page }) => {
    await page.goto('/toml-to-json');
    await page.getByTestId('input').fill('title =');

    await expect(page.getByText('Provided TOML is not valid.', { exact: true })).toBeVisible();
    await expect.poll(async () => (await page.getByTestId('area-content').innerText()).trim()).toBe('');
  });
});

test.describe('Tool - TOML to YAML', () => {
  test('shows and downloads the exact YAML output in both views', async ({ page }) => {
    await page.goto('/toml-to-yaml');
    await page.getByTestId('input').fill(TOML_INPUT);

    const output = page.getByTestId('area-content');
    await expect.poll(async () => (await output.innerText()).trim()).toBe(YAML_OUTPUT.trim());

    await page.getByText('Viewer', { exact: true }).click();
    const viewer = page.locator('.cm-content:visible');
    await expect.poll(async () => (await viewer.innerText()).trim()).toBe(YAML_OUTPUT.trim());

    await expectDownloadedText(page, 'output.yaml', YAML_OUTPUT);
  });

  test('shows a clear error and no output for invalid TOML', async ({ page }) => {
    await page.goto('/toml-to-yaml');
    await page.getByTestId('input').fill('title =');

    await expect(page.getByText('Provided TOML is not valid.', { exact: true })).toBeVisible();
    await expect.poll(async () => (await page.getByTestId('area-content').innerText()).trim()).toBe('');
  });
});
