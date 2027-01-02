import { type Page, expect, test } from '@playwright/test';

const shown = (page: Page) => page.getByTestId('area-content').innerText();

async function choose(page: Page, nth: number, option: string) {
  // The previous menu is still on screen while it closes.
  await expect(page.locator('.c-select-dropdown-option:visible')).toHaveCount(0);
  await page.locator('.c-select-input').nth(nth).click();
  await page.locator('.c-select-dropdown-option:visible').getByText(option, { exact: true }).click();
}

test('markdown-toc-generator: links, anchors, depth, bullets and a prefix with parentheses', async ({ page }) => {
  await page.goto('/markdown-toc-generator');
  const input = page.getByPlaceholder('Put your Markdown here...');
  await input.fill('# T\n[TOC]\n## A B\n### C');
  const toc = (items: string[]) => ['<!-- TOC START -->', ...items, '<!-- TOC END -->'].join('\n');
  await expect
    .poll(() => shown(page))
    .toBe(['# T', toc(['- [A B](#a-b)', '   * [C](#c)']), '<!-- TOC ANCHOR --><a name="a-b"></a>', '## A B', '<!-- TOC ANCHOR --><a name="c"></a>', '### C'].join('\n'));

  await page.getByText('Generate anchors').click();
  await expect.poll(() => shown(page)).toBe(['# T', toc(['- [A B](#a-b)', '   * [C](#c)']), '## A B', '### C'].join('\n'));

  const depth = page.locator('.n-input-number input').first();
  await depth.fill('2');
  await depth.press('Enter');
  await expect.poll(() => shown(page)).toBe(['# T', toc(['- [A B](#a-b)']), '## A B', '### C'].join('\n'));

  await page.getByText('Advanced').click();
  await page.getByPlaceholder('Bullet Chars').fill('+');
  await page.getByPlaceholder('Anchors Prefix').fill('(x)');
  // An unescaped parenthesis would end the Markdown link early.
  await expect.poll(() => shown(page)).toContain('+ [A B](#%28x%29a-b)');
});

test('markdown-table-generator: edits, aligns, grows, imports, and refuses text without a table', async ({ page }) => {
  await page.goto('/markdown-table-generator');
  const table = (lines: string[]) => expect.poll(() => shown(page)).toBe(lines.join('\n'));
  await table(['| Column 1 | Column 2 | Column 3 |', '| :--- | :--- | :--- |', '|  |  |  |', '|  |  |  |']);

  await page.getByTestId('cell-0-0').fill('a|b');
  await page.getByTestId('cell-1-2').fill('z');
  await choose(page, 1, 'Center');
  await choose(page, 2, 'Right');
  await page.getByText('Add row', { exact: true }).click();
  await page.getByText('Add column', { exact: true }).click();
  await table([
    '| Column 1 | Column 2 | Column 3 | Column 4 |',
    '| :--- | :---: | ---: | :--- |',
    '| a\\|b |  |  |  |',
    '|  |  | z |  |',
    '|  |  |  |  |',
  ]);

  const paste = page.getByPlaceholder('Paste your table to edit...');
  const importButton = page.getByText('Import Table Data', { exact: true });
  await paste.fill('| A | B |\n|---|---|\n| 1 | 2 |');
  await importButton.click();
  const imported = ['| A | B |', '| :--- | :--- |', '| 1 | 2 |'];
  await table(imported);

  await paste.fill('just some words');
  await importButton.click();
  await expect(page.getByText('No Markdown table with at least one row was found')).toBeVisible();
  await table(imported);
});
