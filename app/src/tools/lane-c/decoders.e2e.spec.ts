import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { parse } from 'yaml';

const en = parse(readFileSync('locales/en.yml', 'utf8'));
const texts = (tool: string) => en.tools[tool].texts;

test('wpa-psk-generator: derives the IEEE test key and rejects inputs WPA does not allow', async ({ page }) => {
  const tool = texts('wpa-psk-generator');
  await page.goto('/wpa-psk-generator');
  const ssid = page.getByPlaceholder(tool['placeholder-put-your-ssid-here']);
  const passphrase = page.getByPlaceholder(tool['placeholder-put-your-passphrase-here']);
  const compute = page.getByRole('button', { name: tool['tag-compute'], exact: true });
  const key = page.getByTestId('area-content');
  await ssid.fill('IEEE');
  await passphrase.fill('password');
  await compute.click();
  await expect(key).toHaveText('f42c6fc52df0ebef9ebb4b90b38a5f902e83fe1b135a70e23aed762e9710a12e');
  for (const wrong of ['short', 'x'.repeat(64)]) {
    await passphrase.fill(wrong);
    await compute.click();
    await expect(page.getByText('Passphrase must be 8 to 63 characters long.', { exact: true })).toBeVisible();
    await expect(key).toHaveText('');
  }
  await passphrase.fill('password');
  await ssid.fill('');
  await compute.click();
  await expect(page.getByText(tool['message-ssid-must-not-be-empty'], { exact: true })).toBeVisible();
  await expect(key).toHaveText('');
});

test('smart-raw-converter: splits errors from operations and rejects other text', async ({ page }) => {
  const tool = texts('smart-raw-converter');
  await page.goto('/smart-raw-converter');
  const input = page.getByPlaceholder(tool['placeholder-put-your-smart-raw-value-decimal-or-0x-hexa']);
  for (const value of ['8590065666', '0x200020002']) {
    await input.fill('0');
    await input.fill(value);
    await expect(page.getByText('2 in 131074 operations')).toBeVisible();
  }
  await input.fill('12a');
  await expect(page.getByText(tool['message-smart-raw-value-must-be-decimal-or-0x-hexadecimal'], { exact: true })).toBeVisible();
  await expect(page.getByText(/in \d+ operations/)).toHaveCount(0);
});

test('html-to-xhtml: closes void elements, escapes, indents and adds the namespace', async ({ page }) => {
  const tool = texts('html-to-xhtml');
  await page.goto('/html-to-xhtml');
  const input = page.getByPlaceholder(tool['placeholder-your-html-content']);
  const output = () => page.getByTestId('area-content').innerText();
  await input.fill('<p>x</p>');
  await expect.poll(output).toBe('<p>\n  x\n</p>');
  const indentation = page.locator('.n-input-number input');
  await indentation.fill('0');
  await indentation.press('Enter');
  await input.fill('<p class=a>1 &amp; 2<br><input disabled></p>');
  await expect.poll(output).toBe('<p class="a">1 &amp; 2<br /><input disabled="disabled" /></p>');
  await page.locator('.n-switch').click();
  await expect.poll(output).toBe('<p class="a" xmlns="http://www.w3.org/1999/xhtml">1 &amp; 2<br /><input disabled="disabled" /></p>');
});

test('chronometer: counts while running, holds when stopped and resets', async ({ page }) => {
  await page.clock.install();
  await page.goto('/chronometer');
  const shown = page.locator('.duration');
  await expect(shown).toHaveText('00:00.000');
  await page.getByRole('button', { name: en.tools.chronometer.button.start, exact: true }).click();
  await page.clock.runFor(61_000);
  await page.getByRole('button', { name: en.tools.chronometer.button.stop, exact: true }).click();
  await expect(shown).toHaveText(/^01:0[01]\.\d{3}$/);
  const held = await shown.innerText();
  await page.clock.runFor(5_000);
  await expect(shown).toHaveText(held);
  await page.getByRole('button', { name: en.tools.chronometer.button.reset, exact: true }).click();
  await expect(shown).toHaveText('00:00.000');
});
