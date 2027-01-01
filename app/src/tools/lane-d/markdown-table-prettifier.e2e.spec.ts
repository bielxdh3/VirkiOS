import { readFile } from 'node:fs/promises';
import { type Page, expect, test } from '@playwright/test';

const input = (page: Page) => page.getByPlaceholder('Your Markdown table to prettify');
const output = (page: Page) => page.getByTestId('area-content');

async function expectPrettified(page: Page, markdown: string, expected: string) {
  await input(page).fill(markdown);
  await expect.poll(async () => (await output(page).innerText()).replace(/\r/g, '').trim()).toBe(expected.trim());
}

test.describe('Tool - Markdown table prettifier', () => {
  test('formats alignment, borders, ignored blocks and multiple tables', async ({ page }) => {
    await page.goto('/markdown-table-prettifier');

    await expectPrettified(
      page,
      ['Name|Score|Note', ':-|-:|:-', 'Alice|10|ok', 'Bob|7|good'].join('\n'),
      [
        'Name  | Score | Note',
        ':-----|------:|:----',
        'Alice |    10 | ok',
        'Bob   |     7 | good',
      ].join('\n'),
    );

    await expectPrettified(
      page,
      ['| Name | Score | Note |', '| :--- | ---: | :---: |', '| Alice | 10 | ok |', '| Bob | 7 | good |'].join('\n'),
      [
        '| Name  | Score | Note |',
        '|:------|------:|:----:|',
        '| Alice |    10 |  ok  |',
        '| Bob   |     7 | good |',
      ].join('\n'),
    );

    const document = [
      'Before',
      '',
      '|A|B|',
      '|-|-|',
      '|1|2|',
      '',
      '<!-- markdown-table-prettify-ignore-start -->',
      '| Keep | As Is |',
      '|---|---|',
      '| 1 | 2 |',
      '<!-- markdown-table-prettify-ignore-end -->',
      '',
      'A|B',
      '-|-',
      '1|2',
    ].join('\n');
    const expectedDocument = [
      'Before',
      '',
      '| A | B |',
      '|---|---|',
      '| 1 | 2 |',
      '',
      '<!-- markdown-table-prettify-ignore-start -->',
      '| Keep | As Is |',
      '|---|---|',
      '| 1 | 2 |',
      '<!-- markdown-table-prettify-ignore-end -->',
      '',
      'A | B',
      '--|--',
      '1 | 2',
    ].join('\n');
    await expectPrettified(page, document, expectedDocument);

    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download', exact: true }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toBe('output.md');
    expect(await readFile((await download.path())!, 'utf8')).toBe(expectedDocument);
  });
});