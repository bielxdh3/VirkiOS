import { readFile } from 'node:fs/promises';
import { type Page, expect, test } from '@playwright/test';
import { strFromU8, unzipSync } from 'fflate';

const input = (page: Page) => page.getByPlaceholder('Put your markdown content here...');
const convertButton = (page: Page) =>
  page.getByRole('button', { name: 'Convert to DOCX/Word', exact: true });

function decodeXml(text: string) {
  return text
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&quot;', '"')
    .replaceAll('&apos;', "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, code: string) => String.fromCodePoint(Number.parseInt(code, 16)))
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number.parseInt(code, 10)))
    .replaceAll('&amp;', '&');
}

function documentParagraphs(documentXml: string) {
  return [...documentXml.matchAll(/<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/g)]
    .map(paragraph =>
      [...paragraph[0].matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g)]
        .map(text => decodeXml(text[1]))
        .join(''),
    )
    .filter(text => text !== '');
}

test.describe('Tool - Markdown to DOCX', () => {
  test('downloads a DOCX containing all converted block types and text', async ({ page }) => {
    await page.goto('/markdown-to-docx');

    await expect(convertButton(page)).toBeDisabled();
    await input(page).fill(' \n\t ');
    await expect(convertButton(page)).toBeDisabled();

    const markdown = [
      '# Quarterly report',
      '',
      'Intro with **bold** and *italic* text.',
      '',
      'Symbols: A & B < C > D',
      '',
      '- First item',
      '- Second item',
      '',
      '| Name | Value |',
      '| --- | --- |',
      '| alpha | 1 |',
      '| beta | 2 |',
      '',
      '```js',
      'const answer = 42;',
      '```',
      '',
      '> Quoted note',
      '',
      '[Example](https://example.com)',
    ].join('\n');
    await input(page).fill(markdown);
    await expect(convertButton(page)).toBeEnabled();

    const downloadPromise = page.waitForEvent('download');
    await convertButton(page).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toBe('document.docx');

    const archive = unzipSync(new Uint8Array(await readFile((await download.path())!)));
    expect(Object.keys(archive)).toContain('word/document.xml');
    const documentXml = strFromU8(archive['word/document.xml']);
    expect(documentXml).toMatch(/<w:tbl(?:\s|>)/);

    const paragraphs = documentParagraphs(documentXml);
    expect(paragraphs).toContain('Quarterly report');
    expect(paragraphs).toContain('Intro with bold and italic text.');
    expect(paragraphs).toContain('Symbols: A & B < C > D');
    expect(paragraphs).toContain('First item');
    expect(paragraphs).toContain('Second item');
    expect(paragraphs).toContain('Name');
    expect(paragraphs).toContain('Value');
    expect(paragraphs).toContain('alpha');
    expect(paragraphs).toContain('1');
    expect(paragraphs).toContain('beta');
    expect(paragraphs).toContain('2');
    expect(paragraphs).toContain('Quoted note');
    expect(paragraphs.some(paragraph => paragraph.includes('Example'))).toBe(true);
    expect(paragraphs.some(paragraph => paragraph.includes('const answer = 42;'))).toBe(true);
    const quoteIndex = paragraphs.findIndex(paragraph => paragraph.includes('Quoted note'));
    const linkIndex = paragraphs.findIndex(paragraph => paragraph.includes('Example'));
    expect(paragraphs.indexOf('First item')).toBeLessThan(paragraphs.indexOf('Second item'));
    expect(quoteIndex).toBeLessThan(linkIndex);
  });
});