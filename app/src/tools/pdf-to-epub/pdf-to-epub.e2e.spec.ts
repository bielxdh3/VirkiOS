import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';

const pdfFixture = fileURLToPath(new URL('./fixtures/three-pages-running-header.pdf', import.meta.url));

test('opens the generated EPUB and keeps all three pages in order', async ({ page }, testInfo) => {
  await page.goto('/pdf-to-epub');
  await page.locator('[data-test="file-input"]').setInputFiles(pdfFixture);
  await expect(page.locator('[data-test="run"]')).toBeEnabled();
  await page.locator('[data-test="run"]').click();
  await expect(page.locator('[data-test="download-one"]')).toBeVisible({ timeout: 120_000 });

  const epubPath = testInfo.outputPath('three-pages.epub');
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('[data-test="download-one"]').click(),
  ]);
  await download.saveAs(epubPath);

  await page.goto('/epub-to-markdown');
  await page.locator('[data-test="file-upload"] input[type="file"]').setInputFiles({
    name: 'three-pages.epub',
    mimeType: 'application/epub+zip',
    buffer: await readFile(epubPath),
  });

  const contents = page.getByTestId('area-content');
  await expect(contents).toContainText('FIRST PAGE BODY');
  await expect(contents).toContainText('SECOND PAGE BODY');
  await expect(contents).toContainText('THIRD PAGE BODY');

  const text = await contents.innerText();
  const positions = ['FIRST PAGE BODY', 'SECOND PAGE BODY', 'THIRD PAGE BODY'].map((value) => text.indexOf(value));
  expect(positions.every((position) => position >= 0)).toBe(true);
  expect(positions).toEqual([...positions].sort((a, b) => a - b));
  expect(text).not.toContain('VIRKI RUNNING HEADER');

  const headings = text.split(/\r?\n/).filter((line) => /^#{1,6}\s/.test(line));
  expect(headings).toEqual(['# FIRST PAGE TITLE', '# SECOND PAGE TITLE', '# THIRD PAGE TITLE']);
  for (const pageNumber of ['1', '2', '3']) {
    expect(headings).not.toContain(`# ${pageNumber}`);
    expect(text).not.toMatch(new RegExp(`(?:^|\\n)${pageNumber}(?:\\n|$)`));
  }

  await page.setViewportSize({ width: 1280, height: 900 });
  await page.screenshot({ path: testInfo.outputPath('pdf-to-epub-content-1280.png'), fullPage: true });
  await page.setViewportSize({ width: 375, height: 900 });
  await page.screenshot({ path: testInfo.outputPath('pdf-to-epub-content-375.png'), fullPage: true });
});
