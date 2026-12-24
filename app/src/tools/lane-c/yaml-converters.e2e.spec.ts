import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';

const YAML_JSON_INPUT = 'owner.name: Ada\nowner.age: 37';
const FLAT_JSON_OUTPUT = [
  '{',
  '   "owner.name": "Ada",',
  '   "owner.age": 37',
  '}',
].join('\n');
const NESTED_JSON_OUTPUT = [
  '{',
  '   "owner": {',
  '      "name": "Ada",',
  '      "age": 37',
  '   }',
  '}',
].join('\n');
const YAML_TOML_INPUT = 'title: Lantern\ncount: 2';
const TOML_OUTPUT = 'title = "Lantern"\ncount = 2';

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

test.describe('Tool - YAML to JSON converter', () => {
  test('honors the nestify option and outputs the exact JSON', async ({ page }) => {
    await page.goto('/yaml-to-json-converter');
    await page.getByTestId('input').fill(YAML_JSON_INPUT);

    const output = page.getByTestId('area-content');
    await expect.poll(async () => (await output.innerText()).trim()).toBe(FLAT_JSON_OUTPUT);

    await page.getByRole('checkbox', { name: "Nestify ('a.b.c' to nested objects)", exact: true }).click();
    await expect(page.getByRole('checkbox', { name: "Nestify ('a.b.c' to nested objects)", exact: true })).toBeChecked();
    await expect.poll(async () => (await output.innerText()).trim()).toBe(NESTED_JSON_OUTPUT);

    await page.getByText('Viewer', { exact: true }).click();
    const viewer = page.locator('.cm-content:visible');
    await expect.poll(async () => (await viewer.innerText()).trim()).toBe(NESTED_JSON_OUTPUT);
    await expectDownloadedText(page, 'output.json', NESTED_JSON_OUTPUT);
  });

  test('shows a clear error and no output for invalid YAML', async ({ page }) => {
    await page.goto('/yaml-to-json-converter');
    await page.getByTestId('input').fill('owner: [');

    await expect(page.getByText('Provided YAML is not valid.', { exact: true })).toBeVisible();
    await expect.poll(async () => (await page.getByTestId('area-content').innerText()).trim()).toBe('');
  });
});

test.describe('Tool - YAML to TOML', () => {
  test('shows and downloads the exact TOML output in both views', async ({ page }) => {
    await page.goto('/yaml-to-toml');
    await page.getByTestId('input').fill(YAML_TOML_INPUT);

    const output = page.getByTestId('area-content');
    await expect.poll(async () => (await output.innerText()).trim()).toBe(TOML_OUTPUT);

    await page.getByText('Viewer', { exact: true }).click();
    const viewer = page.locator('.cm-content:visible');
    await expect.poll(async () => (await viewer.innerText()).trim()).toBe(TOML_OUTPUT);
    await expectDownloadedText(page, 'output.toml', TOML_OUTPUT);
  });

  test('shows a YAML validation error and no output for invalid YAML', async ({ page }) => {
    await page.goto('/yaml-to-toml');
    await page.getByTestId('input').fill('title: [');

    await expect(page.getByText('Provided YAML is not valid.', { exact: true })).toBeVisible();
    await expect.poll(async () => (await page.getByTestId('area-content').innerText()).trim()).toBe('');
  });
});
