import { readFile } from 'node:fs/promises';
import { type Page, expect, test } from '@playwright/test';

const output = (page: Page) => page.getByTestId('area-content');
const formItem = (page: Page, label: string) =>
  page.locator('.n-form-item').filter({ has: page.getByText(label, { exact: true }) });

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

async function expectOutput(page: Page, expected: string) {
  await expect.poll(async () => (await output(page).innerText()).replace(/\u00a0/g, ' ').trim()).toBe(expected);
}

async function expectDownloadedText(page: Page, fileName: string, expected: string) {
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download', exact: true }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe(fileName);
  expect(await readFile((await download.path())!, 'utf8')).toBe(expected);
}

test.describe('Tool - YAML prettify', () => {
  const raw = 'b: 1\na:\n  z: 2\n  y: 3';

  test('prettifies YAML with every indent and key sorting option', async ({ page }) => {
    await page.goto('/yaml-prettify');
    await replaceMonacoText(page, raw);

    await expectOutput(page, 'b: 1\na:\n  z: 2\n  y: 3');
    await expectDownloadedText(page, 'output.yml', 'b: 1\na:\n  z: 2\n  y: 3\n');

    const indent = formItem(page, 'Indent size :').locator('input');
    await indent.fill('4');
    await indent.press('Tab');
    await expectOutput(page, 'b: 1\na:\n    z: 2\n    y: 3');

    await formItem(page, 'Sort keys :').getByRole('switch').click();
    await expectOutput(page, 'a:\n    y: 3\n    z: 2\nb: 1');
    await expectDownloadedText(page, 'output.yml', 'a:\n    y: 3\n    z: 2\nb: 1\n');
  });

  test('shows a clear error and no YAML output for invalid input', async ({ page }) => {
    await page.goto('/yaml-prettify');
    await replaceMonacoText(page, 'foo: bar: baz');

    await expect(page.getByText('The following errors occured', { exact: true })).toBeVisible();
    await expect(page.locator('.n-alert li').first()).not.toBeEmpty();
    await expectOutput(page, '#see error messages');
  });
});

test.describe('Tool - User-agent parser', () => {
  const uaInput = (page: Page) => page.getByRole('textbox', { name: 'User agent string', exact: true });
  const card = (page: Page, heading: string) => page.locator('.c-card').filter({ hasText: heading });

  test('parses a desktop Chrome user agent', async ({ page }) => {
    await page.goto('/user-agent-parser');
    await uaInput(page).fill(
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    );

    await expect(card(page, 'Browser').locator('.n-tag')).toHaveText(['Chrome', '120.0.0.0']);
    await expect(card(page, 'Engine').locator('.n-tag')).toHaveText(['Blink', '120.0.0.0']);
    await expect(card(page, 'OS').locator('.n-tag')).toHaveText(['Windows', '10']);
    await expect(card(page, 'Device').locator('.n-tag')).toHaveCount(0);
    await expect(card(page, 'Device')).toContainText('No device model available');
    await expect(card(page, 'Device')).toContainText('No device type available');
    await expect(card(page, 'Device')).toContainText('No device vendor available');
    await expect(card(page, 'CPU').locator('.n-tag')).toHaveText(['amd64']);
  });

  test('parses an Android phone user agent', async ({ page }) => {
    await page.goto('/user-agent-parser');
    await uaInput(page).fill(
      'Mozilla/5.0 (Linux; Android 13; SM-S901B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Mobile Safari/537.36',
    );

    await expect(card(page, 'Browser').locator('.n-tag')).toHaveText(['Mobile Chrome', '119.0.0.0']);
    await expect(card(page, 'Engine').locator('.n-tag')).toHaveText(['Blink', '119.0.0.0']);
    await expect(card(page, 'OS').locator('.n-tag')).toHaveText(['Android', '13']);
    await expect(card(page, 'Device').locator('.n-tag')).toHaveText(['SM-S901B', 'mobile', 'Samsung']);
    await expect(card(page, 'CPU').locator('.n-tag')).toHaveCount(0);
    await expect(card(page, 'CPU')).toContainText('No CPU architecture available');
  });

  test('clears every field when the input is emptied', async ({ page }) => {
    await page.goto('/user-agent-parser');
    await uaInput(page).fill('');

    await expect(page.locator('.n-tag')).toHaveCount(0);
    for (const fallback of [
      'No browser name available',
      'No browser version available',
      'No engine name available',
      'No engine version available',
      'No OS name available',
      'No OS version available',
      'No device model available',
      'No device type available',
      'No device vendor available',
      'No CPU architecture available',
    ]) {
      await expect(page.getByText(fallback, { exact: true })).toBeVisible();
    }
  });
});

test.describe('Tool - SVG placeholder generator', () => {
  const svgExpected = ({
    w = 600,
    h = 350,
    fs = 26,
    bg = '#cccccc',
    fg = '#333333',
    text = `${w}x${h}`,
    exact = true,
  }: {
    w?: number;
    h?: number;
    fs?: number;
    bg?: string;
    fg?: string;
    text?: string;
    exact?: boolean;
  } = {}) =>
    [
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}"${exact ? ` width="${w}" height="${h}"` : ''}>`,
      `  <rect width="${w}" height="${h}" fill="${bg}"></rect>`,
      `  <text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" font-family="monospace" font-size="${fs}px" fill="${fg}">${text}</text>   `,
      '</svg>',
    ].join('\n');

  const setColor = async (page: Page, index: number, value: string) => {
    await page.locator('.tool-content .n-color-picker').nth(index).click();
    const input = page.locator('.n-color-picker-panel:visible input').last();
    await expect(input).toBeVisible();
    await input.fill(value);
    await input.press('Enter');
    await page.locator('.tool-content .n-form-item-label').first().click();
    await expect(page.locator('.n-color-picker-panel:visible')).toHaveCount(0);
  };

  test('renders the default placeholder as SVG, base64 image and download', async ({ page }) => {
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.goto('/svg-placeholder-generator');

    const svg = svgExpected();
    const base64 = `data:image/svg+xml;base64,${Buffer.from(svg, 'utf8').toString('base64')}`;

    await expect.poll(async () => (await output(page).nth(0).textContent())).toBe(svg);
    await expect.poll(async () => (await output(page).nth(1).textContent())).toBe(base64);
    await expect(page.locator('img[alt="Image"]')).toHaveAttribute('src', base64);

    await page.getByRole('button', { name: 'Copy svg', exact: true }).click();
    await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(svg);
    await page.getByRole('button', { name: 'Copy base64', exact: true }).click();
    await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(base64);
    await expectDownloadedText(page, 'output.svg', svg);
  });

  test('uses every size, color, text and exact-size option', async ({ page }) => {
    await page.goto('/svg-placeholder-generator');

    for (const [label, value] of [
      ['Width (in px)', '120'],
      ['Height (in px)', '80'],
      ['Font size', '12'],
    ]) {
      const input = formItem(page, label).locator('.n-input-number input');
      await input.fill(value);
      await input.press('Tab');
    }
    await setColor(page, 0, '#112233');
    await setColor(page, 1, '#aabbcc');
    await page.getByRole('textbox', { name: 'Custom text', exact: true }).fill('Hello');
    await formItem(page, 'Use exact size').getByRole('switch').click();

    const svg = svgExpected({ w: 120, h: 80, fs: 12, bg: '#112233', fg: '#aabbcc', text: 'Hello', exact: false });
    const base64 = `data:image/svg+xml;base64,${Buffer.from(svg, 'utf8').toString('base64')}`;

    await expect.poll(async () => (await output(page).nth(0).textContent())).toBe(svg);
    await expect.poll(async () => (await output(page).nth(1).textContent())).toBe(base64);
    await expect(page.locator('img[alt="Image"]')).toHaveAttribute('src', base64);
  });
});