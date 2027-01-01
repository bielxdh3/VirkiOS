import { expect, test, type Page } from '@playwright/test';

const inputStructure = 'root\n  src\n    main.ts\n  README.md';
const indentation = '    ';
const branch = '\u251c\u2500\u2500 ';
const lastBranch = '\u2514\u2500\u2500 ';
const directory = '\u2502   ';
const expectedTree = [
  '.',
  `${lastBranch}root`,
  `${indentation}${branch}src`,
  `${indentation}${directory}${lastBranch}main.ts`,
  `${indentation}${lastBranch}README.md`,
].join('\n');
const expectedStructure = inputStructure;

async function replaceMonacoText(page: Page, index: number, value: string) {
  const editor = page.locator('.monaco-editor').nth(index);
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

test('folder-structure-diagram: converts both text editors to exact output', async ({ page }) => {
  await page.goto('/folder-structure-diagram');
  await expect(page.locator('.monaco-editor')).toHaveCount(2);

  await replaceMonacoText(page, 0, inputStructure);
  await expect.poll(async () => (await page.getByTestId('area-content').first().innerText()).trim()).toBe(expectedTree);

  await replaceMonacoText(page, 1, expectedTree);
  await expect.poll(async () => (await page.getByTestId('area-content').last().innerText()).trim()).toBe(expectedStructure);
});
