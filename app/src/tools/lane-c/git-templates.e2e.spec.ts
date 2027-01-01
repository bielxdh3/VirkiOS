import { readFileSync } from 'node:fs';
import { type Locator, type Page, expect, test } from '@playwright/test';
import { parse } from 'yaml';

const en = parse(readFileSync('locales/en.yml', 'utf8'));
const texts = (tool: string) => en.tools[tool].texts;

async function shows(target: Locator, expected: string) {
  await expect
    .poll(async () => (await target.innerText()).replace(/\r/g, '').trim(), { timeout: 45000 })
    .toBe(expected);
}

async function pickTemplate(page: Page, label: string) {
  const select = page.locator('.n-base-selection').first();
  await select.click();
  await page.keyboard.type(label);
  const option = page.locator('.n-base-select-option:visible').getByText(label, { exact: true });
  await expect(option).toHaveCount(1, { timeout: 45000 });
  await option.click();
  await page.keyboard.press('Escape');
  await expect(page.locator('.n-base-select-menu:visible')).toHaveCount(0);
}

test.describe('Development - gitignore-generator', () => {
  const tool = texts('gitignore-generator');

  test('builds a .gitignore from multiple real templates', async ({ page }) => {
    await page.goto('/gitignore-generator');
    await pickTemplate(page, 'Node');
    await pickTemplate(page, 'Python');

    const button = page.getByRole('button', { name: tool['tag-generate'], exact: true });
    await button.click();
    const output = page.getByTestId('area-content').first();
    await expect
      .poll(async () => (await output.innerText()).replace(/\r/g, '').trim().split('\n')[0], { timeout: 45000 })
      .toMatch(
        /^# === \.gitignore for Node \(https:\/\/raw\.githubusercontent\.com\/github\/gitignore\/(main|[0-9a-f]{40})\/Node\.gitignore\) ===$/,
      );
    const text = (await output.innerText()).replace(/\r/g, '').trim();
    expect(text).toContain('# Logs\nlogs\n*.log\nnpm-debug.log*');
    expect(text).toContain('node_modules/');
    expect(text).toContain('# === .gitignore for Python (');
    expect(text).toContain('__pycache__/');
    expect(text).toContain('*.py[codz]');
    expect(text.split('\n\n\n# === .gitignore for Python')).toHaveLength(2);
  });
});

test.describe('Development - gitattributes-generator', () => {
  const tool = texts('gitattributes-generator');

  test('generates .gitattributes and all download commands for the fetched URL', async ({ page }) => {
    await page.goto('/gitattributes-generator');

    const generate = page.getByRole('button', { name: tool['tag-fetch-generate'], exact: true });
    await expect(generate).toBeDisabled();

    await pickTemplate(page, 'Python');
    await expect(generate).toBeEnabled();
    await generate.click();

    const output = page.getByTestId('area-content').first();
    const header =
      /^# === \.gitattributes for Python \((https:\/\/raw\.githubusercontent\.com\/alexkaratarakis\/gitattributes\/(master|[0-9a-f]{40})\/Python\.gitattributes)\) ===$/;
    await expect
      .poll(async () => (await output.innerText()).replace(/\r/g, '').trim().split('\n')[0], { timeout: 45000 })
      .toMatch(header);
    const text = (await output.innerText()).replace(/\r/g, '').trim();
    expect(text).toContain('# Basic .gitattributes for a python repo.');
    expect(text).toContain('*.py     text diff=python');
    expect(text).toContain('*.pyc    binary export-ignore');
    const url = text.split('\n')[0].match(header)![1];

    const visibleAreas = page.locator('.n-tabs [data-test-id="area-content"]:visible');
    const tab = (label: string) =>
      page.locator('.n-tabs-tab').filter({
        has: page.locator('.n-tabs-tab__label').getByText(label, { exact: true }),
      });

    await tab('Curl').click();
    await expect(tab('Curl')).toHaveClass(/n-tabs-tab--active/);
    await shows(visibleAreas, `curl ${url} > .gitattributes`);

    await tab('Wget').click();
    await expect(tab('Wget')).toHaveClass(/n-tabs-tab--active/);
    await shows(visibleAreas, `wget ${url} -O .gitattributes`);

    await tab('PowerShell').click();
    await expect(tab('PowerShell')).toHaveClass(/n-tabs-tab--active/);
    await shows(visibleAreas, `Invoke-WebRequest ${url} -OutFile .gitattributes`);

    await tab('Windows CMD').click();
    await expect(tab('Windows CMD')).toHaveClass(/n-tabs-tab--active/);
    await shows(
      visibleAreas,
      `powershell -Command "Invoke-WebRequest ${url} -OutFile .gitattributes"`,
    );
  });
});