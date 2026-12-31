import { readFile } from 'node:fs/promises';
import { type Page, expect, test } from '@playwright/test';

const editor = (page: Page) => page.locator('.md-editor .cm-content');
const preview = (page: Page) => page.locator('.md-editor .md-editor-preview');
const toolbarButton = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

async function editorText(page: Page) {
  return (await editor(page).innerText()).replace(/\r/g, '').trim();
}

async function setEditorContent(page: Page, value: string) {
  await editor(page).click();
  await page.keyboard.press('Control+A');
  await page.keyboard.insertText(value);
  await expect.poll(() => editorText(page)).toBe(value.trim());
}

async function selectAll(page: Page) {
  await editor(page).click();
  await page.keyboard.press('Control+A');
}

test.describe('Tool - Markdown editor', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => window.localStorage.setItem('vueuse-color-scheme', 'light'));
  });

  test('renders the sample Markdown and follows the application theme', async ({ page }) => {
    await page.goto('/markdown-editor');

    await expect(page).toHaveTitle('Markdown Editor - Virki OS');
    await expect(page.locator('.md-editor')).toHaveAttribute('data-theme', 'light');
    await expect.poll(() => editorText(page)).toBe('Sample _formatted_ *text*');

    const samplePreview = preview(page);
    await expect(samplePreview.locator('em')).toHaveText(['formatted', 'text']);

    await page.keyboard.press('Control+K');
    await page.getByPlaceholder('Type to search a tool or a command...').fill('toggle dark mode');
    await page.getByText('Toggle dark mode', { exact: true }).click();
    await expect(page.locator('.md-editor')).toHaveAttribute('data-theme', 'dark');
    await page.keyboard.press('Escape');
    await expect(page.locator('.md-editor')).toHaveAttribute('data-theme', 'dark');
  });

  test('edits Markdown and renders headings, formatting, lists, tables, code, quotes and links', async ({ page }) => {
    await page.goto('/markdown-editor');

    const source = [
      '# Heading One',
      '',
      '## Heading Two',
      '',
      '**bold** and *italic* and ~~strike~~ and `inline`',
      '',
      '- alpha',
      '- beta',
      '',
      '1. first',
      '2. second',
      '',
      '> quoted line',
      '',
      '| Name | Value |',
      '| --- | --- |',
      '| A | 1 |',
      '',
      '```js',
      'const answer = 42;',
      '```',
      '',
      '[Docs](https://example.com/)',
    ].join('\n');

    await setEditorContent(page, source);
    const output = preview(page);

    await expect(output.locator('h1')).toHaveText('Heading One');
    await expect(output.locator('h2')).toHaveText('Heading Two');
    await expect(output.locator('strong')).toHaveText('bold');
    await expect(output.locator('em')).toHaveText('italic');
    await expect(output.locator('s')).toHaveText('strike');
    await expect(output.locator('p code').first()).toHaveText('inline');
    await expect(output.locator('ul li')).toHaveText(['alpha', 'beta']);
    await expect(output.locator('ol li')).toHaveText(['first', 'second']);
    await expect(output.locator('blockquote')).toContainText('quoted line');
    await expect(output.locator('table th')).toHaveText(['Name', 'Value']);
    await expect(output.locator('table td')).toHaveText(['A', '1']);
    await expect(output.locator('pre code')).toContainText('const answer = 42;');
    await expect(output.getByRole('link', { name: 'Docs', exact: true })).toHaveAttribute('href', 'https://example.com/');

    await toolbarButton(page, 'catalog').click();
    const catalogLinks = page.locator('.md-editor-catalog-link');
    await expect(catalogLinks).toHaveText(['Heading One', 'Heading Two']);
    await toolbarButton(page, 'catalog').click();
    await expect(page.locator('.md-editor-catalog-container')).toHaveCount(0);

    await toolbarButton(page, 'preview').click();
    await expect(page.locator('.md-editor-preview-wrapper')).toHaveCount(0);
    await toolbarButton(page, 'preview').click();
    await expect(page.locator('.md-editor-preview-wrapper')).toBeVisible();

    await toolbarButton(page, 'html preview').click();
    await expect(page.locator('.md-editor-html-wrapper')).toBeVisible();
    await expect(page.locator('.md-editor-html')).toContainText('Heading One');
    await toolbarButton(page, 'preview').click();
    await expect(page.locator('.md-editor-preview-wrapper')).toBeVisible();

    const root = page.locator('.md-editor');
    await toolbarButton(page, 'fullscreen in page').click();
    await expect(root).toHaveClass(/md-editor-fullscreen/);
    await toolbarButton(page, 'fullscreen in page').click();
    await expect(root).not.toHaveClass(/md-editor-fullscreen/);
  });

  test('applies toolbar formatting, undo and redo, prettier and saves the Markdown file', async ({ page }) => {
    await page.goto('/markdown-editor');

    await setEditorContent(page, 'hello');
    await selectAll(page);
    await toolbarButton(page, 'bold').click();
    await expect.poll(() => editorText(page)).toBe('**hello**');
    await expect(preview(page).locator('strong')).toHaveText('hello');

    await toolbarButton(page, 'revoke').click();
    await expect.poll(() => editorText(page)).toBe('hello');
    await toolbarButton(page, 'undo revoke').click();
    await expect.poll(() => editorText(page)).toBe('**hello**');

    await setEditorContent(page, 'hello');
    await selectAll(page);
    await toolbarButton(page, 'italic').click();
    await expect.poll(() => editorText(page)).toBe('*hello*');
    await expect(preview(page).locator('em')).toHaveText('hello');

    await setEditorContent(page, 'Docs');
    await selectAll(page);
    await toolbarButton(page, 'link').click();
    await page.keyboard.insertText('https://example.com/docs');
    await expect.poll(() => editorText(page)).toBe('[Docs](https://example.com/docs)');
    await expect(preview(page).getByRole('link', { name: 'Docs', exact: true })).toHaveAttribute(
      'href',
      'https://example.com/docs',
    );

    await setEditorContent(page, 'quoted');
    await selectAll(page);
    await toolbarButton(page, 'quote').click();
    await expect.poll(() => editorText(page)).toBe('> quoted');
    await expect(preview(page).locator('blockquote')).toContainText('quoted');

    await setEditorContent(page, '#   Title\n\n*   item');
    await toolbarButton(page, 'prettier').click();
    await expect.poll(() => editorText(page)).toContain('# Title');
    expect(await editorText(page)).not.toContain('#   Title');
    await expect(preview(page).locator('h1')).toHaveText('Title');
    await expect(preview(page).locator('li')).toHaveText('item');

    const saved = '# Saved\n\nBody';
    await setEditorContent(page, saved);
    const downloadPromise = page.waitForEvent('download');
    await toolbarButton(page, 'save').click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toBe('document.md');
    expect((await readFile((await download.path())!, 'utf8')).trim()).toBe(saved);
  });
});