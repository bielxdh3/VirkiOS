import { readFile } from 'node:fs/promises';
import { type Page, expect, test } from '@playwright/test';

const card = (page: Page, title: string) =>
  page.locator('.c-card').filter({ has: page.locator('.c-card-title', { hasText: title }) }).first();
const output = (page: Page) => card(page, 'Preview').getByTestId('area-content');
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

test.describe('Tool - Gitattributes generator', () => {
  test('generates multiple templates, downloads every command format and the exact .gitattributes', async ({ page }) => {
    await page.goto('/gitattributes-generator');
    await expect(page).toHaveTitle('Gitattributes Generator - Virki OS');

    const generate = page.getByRole('button', { name: 'Fetch & Generate', exact: true });
    await expect(generate).toBeDisabled();
    await expect(output(page)).toHaveCount(0);

    await selectTemplates(page, ['Common', 'Markdown']);
    await expect(generate).toBeEnabled();
    await generate.click();

    await expect.poll(() => outputText(page)).toContain('# === .gitattributes for Common (');
    const text = await outputText(page);
    const commonMatch = text.match(
      /# === \.gitattributes for Common \((https:\/\/raw\.githubusercontent\.com\/alexkaratarakis\/gitattributes\/[^/)]+\/Common\.gitattributes)\) ===/,
    );
    const markdownMatch = text.match(
      /# === \.gitattributes for Markdown \((https:\/\/raw\.githubusercontent\.com\/alexkaratarakis\/gitattributes\/[^/)]+\/Markdown\.gitattributes)\) ===/,
    );
    expect(commonMatch).not.toBeNull();
    expect(markdownMatch).not.toBeNull();
    const urls = [commonMatch![1], markdownMatch![1]];
    expect(text).toContain('*          text=auto');
    expect(text).toContain('*.md');
    await expect(alert(page)).toHaveCount(0);

    const tabs = page.locator('.n-tabs');
    await expect(tabs).toBeVisible();
    for (const [tab, command] of [
      ['Curl', `curl ${urls.join(' ')} > .gitattributes`],
      ['Wget', `wget ${urls.join(' ')} -O .gitattributes`],
      ['PowerShell', `Invoke-WebRequest ${urls.join(' ')} -OutFile .gitattributes`],
      ['Windows CMD', `powershell -Command "Invoke-WebRequest ${urls.join(' ')} -OutFile .gitattributes"`],
    ] as const) {
      await tabs.getByRole('tab', { name: tab, exact: true }).click();
      await expect(page.getByTestId('area-content').last()).toHaveText(command);
    }

    await tabs.getByRole('tab', { name: 'Curl', exact: true }).click();
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      card(page, 'Preview').getByRole('button', { name: 'Download', exact: true }).click(),
    ]);
    expect(download.suggestedFilename()).toBe('.gitattributes');
    const downloaded = await readFile((await download.path())!, 'utf8');
    expect(downloaded.replace(/\r\n/g, '\n').trim()).toBe(text);
  });

  test('shows a clear error for an unknown cached template and clears the previous output', async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem(
        'gitattr-gen:opts2',
        JSON.stringify([{ label: 'NotARealTemplate', value: 'NotARealTemplate' }]),
      );
      localStorage.setItem('gitattr-gen:ts', JSON.stringify(Date.now()));
    });

    await page.goto('/gitattributes-generator');
    const generate = page.getByRole('button', { name: 'Fetch & Generate', exact: true });
    await expect(generate).toBeDisabled();

    await selectTemplates(page, ['NotARealTemplate']);
    await generate.click();
    await expect(alert(page)).toContainText(
      'Could not load the selected templates. Check your connection or try again.',
    );
    await expect(output(page)).toHaveCount(0);
  });
});