// DOCX to Markdown or HTML in the browser, the client-side counterpart of ConvertX's markitdown and pandoc converters
// (https://github.com/C4illin/ConvertX/tree/e5faa6de9d83b87c97c942ae76f6288ae82d251c/src/converters). Word is read by
// mammoth (BSD-2-Clause); HTML becomes Markdown with turndown and its GFM plugin, as in the html-to-markdown tool.
import mammoth from 'mammoth';
import TurndownService from 'turndown';
import { gfm } from '@guyplusplus/turndown-plugin-gfm';

export type DocxOutput = 'md' | 'html';

export class BadDocxError extends Error {
  constructor(cause: unknown) {
    super('bad docx', { cause });
    this.name = 'BadDocxError';
  }
}

function toMarkdown(html: string): string {
  const turndown = new TurndownService({ headingStyle: 'atx', bulletListMarker: '-', codeBlockStyle: 'fenced', emDelimiter: '*' });
  gfm(turndown);
  const markdown = turndown.turndown(html)
    // turndown pads list markers to four columns ("-   item"); one space is what people write.
    .replace(/^(\s*)([-*]|\d+\.) {2,}/gm, '$1$2 ')
    // Word wraps every table cell in a paragraph, which leaves extra spaces around the cell text.
    .replace(/^\|.*\|$/gm, (row) => row.replace(/\| {2,}/g, '| ').replace(/ {2,}\|/g, ' |'));
  return `${markdown.trim()}\n`;
}

export async function convertDocx(file: File, output: DocxOutput): Promise<File> {
  let html: string;
  try {
    const arrayBuffer = await file.arrayBuffer();
    // The browser build of mammoth reads `arrayBuffer`; its Node build (used by the tests) reads `buffer`.
    const nodeBuffer = (globalThis as { Buffer?: { from: (data: ArrayBuffer) => unknown } }).Buffer?.from(arrayBuffer);
    const input = { arrayBuffer, buffer: nodeBuffer } as unknown as Parameters<typeof mammoth.convertToHtml>[0];
    html = (await mammoth.convertToHtml(input)).value;
  }
  catch (error) {
    throw new BadDocxError(error);
  }
  const base = file.name.replace(/\.[^.]+$/, '');
  return output === 'html'
    ? new File([html], `${base}.html`, { type: 'text/html' })
    : new File([toMarkdown(html)], `${base}.md`, { type: 'text/markdown' });
}
