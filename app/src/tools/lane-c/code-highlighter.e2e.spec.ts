import { readFileSync } from 'node:fs';
import { type Page, expect, test } from '@playwright/test';
import { parse } from 'yaml';

const en = parse(readFileSync('locales/en.yml', 'utf8'));
const tool = en.tools['code-highlighter'].texts;

async function chooseOption(page: Page, label: string, option: string) {
  const control = page.getByText(label, { exact: true }).locator('xpath=..').locator('.c-select-input');
  await expect(control).toBeVisible();
  await control.click();
  await page.getByPlaceholder('Search...', { exact: true }).fill(option);
  await page.locator('.c-select-dropdown-option').getByText(option, { exact: true }).click();
  await expect(control).toContainText(option);
}

test('code-highlighter: language, theme, line numbers and both copy formats match the visible code', async ({ page }) => {
  await page.goto('/code-highlighter');
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);

  const codeInput = page.getByRole('textbox', {
    name: tool['label-code-snippet-to-format'],
    exact: true,
  });
  const preview = page.locator('pre.shiki');
  const renderedCode = preview.locator('code');

  const typedSource = 'const answer: number = 42;';
  await codeInput.fill(typedSource);
  await expect(renderedCode).toHaveText(typedSource);

  await chooseOption(page, tool['label-language'], 'JavaScript');

  const source = 'const answer = 42;\nconsole.log(answer);';
  await codeInput.fill(source);
  await expect(renderedCode).toHaveText(source);

  await chooseOption(page, tool['label-theme'], 'GitHub Light');
  await expect(preview).toHaveCSS('background-color', 'rgb(255, 255, 255)');

  const lineNumbersControl = page
    .locator('.tool-content .n-form-item')
    .filter({ hasText: tool['label-show-line-numbers'] })
    .locator('.n-switch');
  await expect(lineNumbersControl).toHaveCount(1);
  await lineNumbersControl.click();
  const lineNumbers = preview.locator('.line-number');
  await expect.poll(() => lineNumbers.evaluateAll((elements) => elements.map((element) => element.textContent))).toEqual([
    ' 1  ',
    ' 2  ',
  ]);

  await page.getByRole('button', { name: tool['tag-copy-html-word'], exact: true }).click();
  const visibleHtml = await preview.evaluate((element) => element.outerHTML);
  await expect
    .poll(() =>
      page.evaluate(async () => {
        const items = await navigator.clipboard.read();
        const item = items[0];
        if (!item) {
          return '';
        }
        try {
          const clipboardHtml = await (await item.getType('text/html')).text();
          return new DOMParser().parseFromString(clipboardHtml, 'text/html').body.firstElementChild?.outerHTML;
        } catch (error) {
          if (error instanceof DOMException && error.name === 'InvalidStateError') {
            return '';
          }
          throw error;
        }
      }),
    )
    .toBe(visibleHtml);

  await page.getByRole('button', { name: tool['tag-copy-code-text'], exact: true }).click();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(source);
});
