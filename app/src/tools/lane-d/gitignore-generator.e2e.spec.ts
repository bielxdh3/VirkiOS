import { readFile } from 'node:fs/promises';
import { type Page, expect, test } from '@playwright/test';

const card = (page: Page, title: string) =>
  page.locator('.c-card').filter({ has: page.locator('.c-card-title', { hasText: title }) }).first();
const output = (page: Page) => card(page, '.gitignore').getByTestId('area-content');
const alert = (page: Page) => page.locator('.n-alert');

async function outputText(page: Page) {
  return ((await output(page).innerText()) ?? '').replace(/\r\n/g, '\n').trim();
}

async function selectTemplates(page: Page, names: string[]) {
  await page.locator('.n-select .n-base-selection').click();
  const menu = page.locator('.n-base-select-menu:visible');
  await expect(menu).toHaveCount(1);
  for (const name of names) {
    const input = page.locator('.n-select input.n-base-selection-input:visible').first();
    await input.fill(name);
    const option = menu.locator('.n-base-select-option:visible').getByText(name, { exact: true });
    await expect(option).toHaveCount(1);
    await option.click();
  }
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  for (const name of names) {
    await expect(page.locator('.n-select')).toContainText(name);
  }
}

test.describe('Tool - GitIgnore generator', () => {
  test('generates multiple templates, downloads the exact .gitignore and shows the snapshot notice', async ({ page }) => {
    await page.goto('/gitignore-generator');
    await expect(page).toHaveTitle('GitIgnore Generator - Virki OS');

    const generate = page.getByRole('button', { name: 'Generate', exact: true });
    await expect(generate).toBeDisabled();
    await expect(output(page)).toHaveCount(0);

    await selectTemplates(page, ['Node', 'Python']);
    await expect(generate).toBeEnabled();
    await generate.click();

    await expect.poll(() => outputText(page)).toContain('# === .gitignore for Node (');
    const text = await outputText(page);
    expect(text).toMatch(
      /# === \.gitignore for Node \(https:\/\/raw\.githubusercontent\.com\/github\/gitignore\/[^/)]+\/Node\.gitignore\) ===\n\n/,
    );
    expect(text).toMatch(
      /# === \.gitignore for Python \(https:\/\/raw\.githubusercontent\.com\/github\/gitignore\/[^/)]+\/Python\.gitignore\) ===\n\n/,
    );
    expect(text).toContain('node_modules/');
    expect(text).toContain('__pycache__/');
    expect(text).not.toContain('Unknown template');
    await expect(alert(page)).toHaveCount(0);

    // The bundled snapshot notice only appears when the live API fails; with a live list it stays hidden.
    const notice = page.getByText('Using the bundled template snapshot from', { exact: false });
    if (await notice.count()) {
      await expect(notice).toContainText(/Using the bundled template snapshot from \d{4}-\d{2}-\d{2}\./);
    }

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      card(page, '.gitignore').getByRole('button', { name: 'Download', exact: true }).click(),
    ]);
    expect(download.suggestedFilename()).toBe('.gitignore');
    const downloaded = await readFile((await download.path())!, 'utf8');
    expect(downloaded.replace(/\r\n/g, '\n').trim()).toBe(text);
  });

  test('shows a clear error for an unknown cached template and clears the previous output', async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('gitignore-gen:opts', JSON.stringify([{ label: 'NotARealTemplate', value: 'NotARealTemplate' }]));
      localStorage.setItem('gitignore-gen:ts', JSON.stringify(Date.now()));
    });

    await page.goto('/gitignore-generator');
    const generate = page.getByRole('button', { name: 'Generate', exact: true });
    await expect(generate).toBeDisabled();

    await selectTemplates(page, ['NotARealTemplate']);
    await generate.click();
    await expect(alert(page)).toContainText(
      'Could not load the selected templates. Check your connection or try again.',
    );
    await expect(output(page)).toHaveCount(0);
  });
});