import { readFileSync } from 'node:fs';
import { type Page, expect, test } from '@playwright/test';
import { parse } from 'yaml';

const en = parse(readFileSync('locales/en.yml', 'utf8'));
const texts = en.tools['ansi-escape-tester'].texts;
const escape = '\u001b';

async function setColor(page: Page, index: number, value: string) {
  await page.locator('.tool-content .n-color-picker').nth(index).click();
  const input = page.locator('.n-color-picker-panel input').last();
  await expect(input).toBeVisible();
  await input.fill(value);
  await input.press('Enter');
  await page.keyboard.press('Escape');
}

async function clearColor(page: Page, index: number) {
  await page.keyboard.press('Escape');
  await page.locator('.tool-content .n-color-picker').nth(index).click();
  const panel = page.locator('.n-color-picker-panel:visible');
  await expect(panel).toHaveCount(1);
  await panel.getByRole('button', { name: 'Clear', exact: true }).click();
}

test('ansi-escape-tester: every color mode, style, custom sequence, and clear action returns exact output', async ({ page }) => {
  await page.goto('/ansi-escape-tester');

  const output = page.locator('.tool-content input[readonly]');
  const decoratedText = page.getByPlaceholder(texts['placeholder-enter-text'], { exact: true });
  await expect(output).toHaveValue('Sample text');
  await decoratedText.fill('Lane C');
  await expect(output).toHaveValue('Lane C');

  await setColor(page, 0, '#ff0000');
  await setColor(page, 1, '#00ff00');

  await page.locator('.tool-content .n-radio').filter({ hasText: texts['tag-basic'] }).click();
  await expect(output).toHaveValue(`${escape}[91m${escape}[102mLane C${escape}[49m${escape}[39m`);

  await page.locator('.tool-content .n-radio').filter({ hasText: texts['tag-256-color'] }).click();
  const color256 = `${escape}[38;5;196m${escape}[48;5;46mLane C${escape}[49m${escape}[39m`;
  await expect(output).toHaveValue(color256);

  await page.locator('.tool-content .n-radio').filter({ hasText: texts['tag-truecolor'] }).click();
  const truecolor = `${escape}[38;2;255;0;0m${escape}[48;2;0;255;0m`;
  const truecolorOutput = `${truecolor}Lane C${escape}[49m${escape}[39m`;
  await expect(output).toHaveValue(truecolorOutput);

  const styles = [
    ['tag-bold', '1', '22'],
    ['tag-italic', '3', '23'],
    ['tag-underline', '4', '24'],
    ['tag-overline', '53', '55'],
    ['tag-inverse', '7', '27'],
    ['tag-dim', '2', '22'],
    ['tag-strikethrough', '9', '29'],
  ] as const;
  for (const [key, open, close] of styles) {
    const checkbox = page.getByText(texts[key], { exact: true });
    await checkbox.click();
    await expect(output).toHaveValue(`${truecolor}${escape}[${open}mLane C${escape}[${close}m${escape}[49m${escape}[39m`);
    await checkbox.click();
    await expect(output).toHaveValue(truecolorOutput);
  }

  await clearColor(page, 0);
  await expect(output).toHaveValue(`${escape}[48;2;0;255;0mLane C${escape}[49m`);
  await clearColor(page, 1);
  await expect(output).toHaveValue('Lane C');

  const terminal = page.locator('.terminal.xterm .xterm-rows');
  const clearTerminal = page.locator('.tool-content').getByRole('button', { name: texts['tag-clear'], exact: true });
  await expect(clearTerminal).toHaveCount(1);
  await clearTerminal.click();
  await terminal.scrollIntoViewIfNeeded();
  await expect(terminal).toHaveText('');

  const customSequence = page.getByPlaceholder(texts['placeholder-enter-ansi-escape-sequence'], { exact: true });
  const customSequenceValue = `${escape}[31mTerminal preview${escape}[0m`;
  await customSequence.fill(customSequenceValue);
  await expect.poll(() => new URL(page.url()).searchParams.get('seq')).toBe(customSequenceValue);
  await page.getByRole('button', { name: texts['tag-test'], exact: true }).click();
  await terminal.scrollIntoViewIfNeeded();
  await expect(terminal).toHaveText('Terminal preview');
  await clearTerminal.click();
  await terminal.scrollIntoViewIfNeeded();
  await expect(terminal).toHaveText('');
});
