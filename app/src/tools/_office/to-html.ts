// HTML output for the office converters. The bundled LibreOffice WASM build has no HTML export filter
// (documentSaveAs returns false for every HTML filter name), so the engine converts to the matching OOXML
// format first and the HTML is built here from those real bytes.
import MarkdownIt from 'markdown-it';
import mammoth from 'mammoth';
import * as XLSX from 'xlsx';
import { pptxToMarkdown } from '../to-markdown/pptx';
import type { OfficeFamily } from './formats';

export { officeToHtml };

const md = new MarkdownIt({ html: false });

function escapeHtml(text: string) {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function htmlDocument(body: string) {
  return new TextEncoder().encode(`<!doctype html>\n<html>\n<head>\n<meta charset="utf-8">\n</head>\n<body>\n${body}\n</body>\n</html>\n`);
}

function exactArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

async function textHtml(bytes: Uint8Array): Promise<string> {
  const arrayBuffer = exactArrayBuffer(bytes);
  // The browser build of mammoth reads `arrayBuffer`; its Node build (used by the tests) reads `buffer`.
  const nodeBuffer = (globalThis as { Buffer?: { from: (data: ArrayBuffer) => unknown } }).Buffer?.from(arrayBuffer);
  const input = { arrayBuffer, buffer: nodeBuffer } as unknown as Parameters<typeof mammoth.convertToHtml>[0];
  const result = await mammoth.convertToHtml(input);
  return result.value;
}

function sheetHtml(bytes: Uint8Array): string {
  const workbook = XLSX.read(exactArrayBuffer(bytes), { type: 'array' });
  const sections = workbook.SheetNames.map((name) => {
    const table = XLSX.utils.sheet_to_html(workbook.Sheets[name], { header: '', footer: '' });
    return `<section><h2>${escapeHtml(name)}</h2>\n${table}\n</section>`;
  });
  return sections.join('\n');
}

async function slidesHtml(bytes: Uint8Array): Promise<string> {
  const markdown = (await pptxToMarkdown(new Blob([bytes as BlobPart])))
    .replace(/^<!-- Slide \d+ -->\n*/gm, '');
  return md.render(markdown);
}

/** Every OOXML middle file (DOCX, XLSX, PPTX) is a zip; anything else is a broken conversion result. */
function looksLikeOoxml(bytes: Uint8Array): boolean {
  return bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04;
}

/** Builds an HTML file from the bytes of a converted DOCX, XLSX or PPTX file of the given family. */
async function officeToHtml(family: OfficeFamily, bytes: Uint8Array): Promise<Uint8Array> {
  if (!looksLikeOoxml(bytes)) {
    throw new Error('The converted file is not a readable Office document');
  }
  const body = family === 'text'
    ? await textHtml(bytes)
    : family === 'sheet'
      ? sheetHtml(bytes)
      : await slidesHtml(bytes);
  return htmlDocument(body);
}