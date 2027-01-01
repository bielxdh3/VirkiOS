import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';

const LEGACY_EXTENSIONS = new Set(['wpd', 'wps', 'pub', 'vsd']);

interface LegacyTextPage {
  text: string;
  width?: number;
  height?: number;
}

/**
 * Convert the legacy Office formats that the bundled LibreOffice build does not
 * implement. Returns null for every other extension.
 */
export async function convertLegacyOfficeToPdf(
  name: string,
  bytes: Uint8Array
): Promise<Blob | null> {
  const extension = name.split('.').pop()?.toLowerCase() || '';
  if (!LEGACY_EXTENSIONS.has(extension)) return null;

  const data = new Uint8Array(bytes);
  let pages: LegacyTextPage[];
  if (extension === 'wpd') pages = await extractWordPerfect(data);
  else if (extension === 'wps') pages = await extractMicrosoftWorks(data);
  else if (extension === 'pub') pages = await extractPublisher(data);
  else pages = await extractVisio(data);

  if (!pages.some((page) => page.text.trim())) {
    throw new Error(`No readable text was found in this .${extension} document.`);
  }
  return renderTextPages(pages);
}

function readEventString(heap: Uint8Array, pointer: number): string {
  if (!pointer) return '';
  let end = pointer;
  while (end < heap.length && heap[end] !== 0 && end - pointer < 16384) end += 1;
  return new TextDecoder().decode(heap.subarray(pointer, end));
}

interface WpdRun {
  text: string;
  href?: string;
}

interface WpdList {
  ordered: boolean;
  level: number;
  counter: number;
}

interface WpdParagraph {
  kind: 'paragraph' | 'heading';
  level?: number;
  runs: WpdRun[];
  list?: WpdList;
}

interface WpdTable {
  rows: { text: string; covered?: boolean }[][];
}

interface WpdModel {
  headers: WpdParagraph[];
  paragraphs: WpdParagraph[];
  footers: WpdParagraph[];
  notes: WpdParagraph[];
  tables: WpdTable[];
}

class WpdEventReader {
  private readonly view: DataView;
  private offset = 0;

  constructor(private readonly bytes: Uint8Array) {
    this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  }

  get remaining(): number {
    return this.bytes.length - this.offset;
  }

  u8(): number {
    if (this.remaining < 1) throw new Error('Truncated libwpd event stream.');
    return this.bytes[this.offset++];
  }

  bool(): boolean {
    const value = this.u8();
    if (value !== 0 && value !== 1) throw new Error('Invalid boolean in libwpd event stream.');
    return value === 1;
  }

  u32(): number {
    if (this.remaining < 4) throw new Error('Truncated libwpd event stream.');
    const value = this.view.getUint32(this.offset, true);
    this.offset += 4;
    return value;
  }

  i32(): number {
    const value = this.u32();
    return value > 0x7fffffff ? value - 0x100000000 : value;
  }

  string(): string {
    const length = this.u32();
    if (length > 134217728 || length > this.remaining) {
      throw new Error('Invalid string length in libwpd event stream.');
    }
    const value = this.bytes.subarray(this.offset, this.offset + length);
    this.offset += length;
    return new TextDecoder().decode(value);
  }
}

function decodeWpdEvents(bytes: Uint8Array): WpdModel {
  const reader = new WpdEventReader(bytes);
  if (reader.u8() !== 1) throw new Error('Unsupported libwpd event-stream version.');
  const metadataCount = reader.u32();
  if (metadataCount > 1_000_000) throw new Error('libwpd metadata count exceeds the safety limit.');
  for (let index = 0; index < metadataCount; index += 1) {
    reader.string();
    reader.string();
  }
  const eventCount = reader.u32();
  if (eventCount > 1_000_000) throw new Error('libwpd event count exceeds the safety limit.');

  const headers: WpdParagraph[] = [];
  const paragraphs: WpdParagraph[] = [];
  const footers: WpdParagraph[] = [];
  const notes: WpdParagraph[] = [];
  const tables: WpdTable[] = [];
  let target = paragraphs;
  let current: WpdParagraph = { kind: 'paragraph', runs: [] };
  const styles = new Set<string>();
  let href: string | undefined;
  let list: WpdList | undefined;
  let table: WpdTable | undefined;
  let row: { text: string; covered?: boolean }[] | undefined;
  let cell: { text: string; covered?: boolean } | undefined;

  const writeText = (text: string) => {
    if (!text) return;
    if (cell) {
      cell.text += text;
      return;
    }
    const run: WpdRun = { text };
    if (href && /^(?:https?:|mailto:)/i.test(href)) run.href = href;
    current.runs.push(run);
  };

  const flush = () => {
    if (current.runs.map((run) => run.text).join('').trim()) {
      target.push({ ...current, runs: current.runs, list });
    }
    current = { kind: 'paragraph', runs: [] };
    list = undefined;
  };

  const style = (name: string, enabled: boolean) => {
    if (enabled) styles.add(name);
    else styles.delete(name);
  };

  for (let index = 0; index < eventCount; index += 1) {
    const tag = reader.u8();
    switch (tag) {
      case 0: writeText(reader.string()); break;
      case 1: writeText('\t'); break;
      case 2: writeText(' '); break;
      case 3: writeText('\n'); break;
      case 4: flush(); break;
      case 5: list = { ordered: reader.bool(), level: reader.u8(), counter: reader.u32() }; break;
      case 6: flush(); break;
      case 7: current.kind = 'heading'; current.level = reader.u8(); break;
      case 8: style('bold', true); break;
      case 9: style('bold', false); break;
      case 10: style('italic', true); break;
      case 11: style('italic', false); break;
      case 12: style('underline', true); break;
      case 13: style('underline', false); break;
      case 14: style('strikethrough', true); break;
      case 15: style('strikethrough', false); break;
      case 16: style('superscript', true); break;
      case 17: style('superscript', false); break;
      case 18: style('subscript', true); break;
      case 19: style('subscript', false); break;
      case 20: table = { rows: [] }; tables.push(table); break;
      case 21:
        row = [];
        table?.rows.push(row);
        reader.bool();
        break;
      case 22:
        reader.i32();
        reader.u32();
        reader.u32();
        cell = { text: '' };
        row?.push(cell);
        break;
      case 23:
        reader.i32();
        row?.push({ text: '', covered: true });
        break;
      case 24: cell = undefined; break;
      case 25: row = undefined; break;
      case 26: table = undefined; break;
      case 27: flush(); target = headers; break;
      case 28: flush(); target = paragraphs; break;
      case 29: flush(); target = footers; break;
      case 30: flush(); target = paragraphs; break;
      case 31: flush(); target = notes; reader.bool(); break;
      case 32: flush(); target = paragraphs; break;
      case 33: flush(); target = notes; reader.string(); break;
      case 34: flush(); target = paragraphs; break;
      case 35: href = reader.string(); break;
      case 36: href = undefined; break;
      case 37: writeText(`[${reader.string()}]`); break;
      default: throw new Error(`Unknown libwpd event tag ${tag}.`);
    }
  }
  flush();
  if (reader.remaining !== 0) throw new Error('Unexpected trailing bytes in libwpd event stream.');
  return { headers, paragraphs, footers, notes, tables };
}

let libWpdPromise: Promise<any> | null = null;

async function loadLibWpd(): Promise<any> {
  if (!libWpdPromise) {
    libWpdPromise = import(
      /* @vite-ignore */ `${import.meta.env.BASE_URL}libreoffice-wasm/libwpd.mjs`
    )
      .then((module: any) =>
        module.default({
          locateFile: (path: string) =>
            path.endsWith('.wasm')
              ? `${import.meta.env.BASE_URL}libreoffice-wasm/libwpd.wasm`
              : path,
        })
      )
      .catch((error: unknown) => {
        libWpdPromise = null;
        throw error;
      });
  }
  return libWpdPromise;
}

async function extractWordPerfect(bytes: Uint8Array): Promise<LegacyTextPage[]> {
  const module = await loadLibWpd();
  const input = module._malloc(bytes.length);
  const outputPointer = module._malloc(4);
  const outputLength = module._malloc(4);
  const errorPointer = module._malloc(4);
  if (!input || !outputPointer || !outputLength || !errorPointer) {
    throw new Error('WordPerfect parser could not allocate memory.');
  }
  module.HEAPU8.set(bytes, input);
  module.HEAPU32[outputPointer >>> 2] = 0;
  module.HEAPU32[outputLength >>> 2] = 0;
  module.HEAPU32[errorPointer >>> 2] = 0;
  let resultPointer = 0;
  let error = 0;
  try {
    if (!module._xberg_wpd_is_supported(input, bytes.length)) {
      throw new Error('The bundled libwpd parser does not recognize this WordPerfect document.');
    }
    const status = module._xberg_wpd_extract_document(
      input,
      bytes.length,
      outputPointer,
      outputLength,
      errorPointer
    );
    resultPointer = module.HEAPU32[outputPointer >>> 2];
    const resultLength = module.HEAPU32[outputLength >>> 2];
    error = module.HEAPU32[errorPointer >>> 2];
    if (status === 6) {
      throw new Error('Encrypted WordPerfect documents cannot be converted.');
    }
    if (status !== 0 || !resultPointer || !resultLength) {
      const detail = readEventString(module.HEAPU8, error);
      throw new Error(`WordPerfect parser failed${detail ? `: ${detail}` : ''}.`);
    }
    const model = decodeWpdEvents(module.HEAPU8.slice(resultPointer, resultPointer + resultLength));
    const lines: string[] = [];
    const pushParagraph = (paragraph: WpdParagraph) => {
      lines.push(paragraph.runs.map((run) => run.text).join(''));
    };
    model.headers.forEach(pushParagraph);
    model.paragraphs.forEach(pushParagraph);
    for (const table of model.tables) {
      for (const row of table.rows) {
        lines.push(row.filter((entry) => !entry.covered).map((entry) => entry.text).join('\t'));
      }
    }
    model.notes.forEach(pushParagraph);
    model.footers.forEach(pushParagraph);
    return [{ text: lines.join('\n') }];
  } finally {
    if (resultPointer) module._xberg_wpd_free_string(resultPointer);
    if (error) module._xberg_wpd_free_string(error);
    module._free(input);
    module._free(outputPointer);
    module._free(outputLength);
    module._free(errorPointer);
  }
}

const WINDOWS_1252_HIGH: Record<number, string> = {
  0x80: '\u20ac', 0x82: '\u201a', 0x83: '\u0192', 0x84: '\u201e', 0x85: '\u2026',
  0x86: '\u2020', 0x87: '\u2021', 0x88: '\u02c6', 0x89: '\u2030', 0x8a: '\u0160',
  0x8b: '\u2039', 0x8c: '\u0152', 0x8e: '\u017d', 0x91: '\u2018', 0x92: '\u2019',
  0x93: '\u201c', 0x94: '\u201d', 0x95: '\u2022', 0x96: '\u2013', 0x97: '\u2014',
  0x98: '\u02dc', 0x99: '\u2122', 0x9a: '\u0161', 0x9b: '\u203a', 0x9c: '\u0153',
  0x9e: '\u017e', 0x9f: '\u0178',
};

function decodeWorksText(bytes: Uint8Array): string {
  let output = '';
  for (let index = 0; index < bytes.length; index += 1) {
    const value = bytes[index];
    if (value === 0x09) output += '\t';
    else if (value === 0x0a || value === 0x0b) output += '\n';
    else if (value === 0x0c) output += '\f';
    else if (value === 0x11) output += '-';
    else if (value === 0x12) output += ' ';
    else if (value === 0x20 || (value >= 0x21 && value <= 0x7e)) output += String.fromCharCode(value);
    else if (value >= 0xa0) output += String.fromCharCode(value);
    else if (value >= 0x80 && value <= 0x9f) output += WINDOWS_1252_HIGH[value] || ' ';
  }
  return output;
}

async function extractMicrosoftWorks(bytes: Uint8Array): Promise<LegacyTextPage[]> {
  const { parseOle2 } = await import('@christophervr/ole2/ole2-parser-read');
  const compound = parseOle2(bytes);
  const stream = compound.getStream('MN0');
  if (!stream || stream.length < 0x34 || stream[1] !== 0xfe || stream[0] > 7) {
    throw new Error('The Microsoft Works document does not contain a supported WPS text stream.');
  }
  const view = new DataView(stream.buffer, stream.byteOffset, stream.byteLength);
  const signed = (value: number) => (value > 0x7fffffff ? value - 0x100000000 : value);
  const limits = [0, 1, 2, 3].map((index) => signed(view.getUint32(0x1a + index * 4, true)));
  const eof = signed(view.getUint32(0x2a, true));
  let lastPosition = limits[0] < 0x100 ? 0x100 : limits[0];
  const zones: { begin: number; end: number; index: number }[] = [];
  for (let index = 0; index < 3; index += 1) {
    const next = limits[index + 1];
    const begin = lastPosition;
    const end = next;
    if (next >= lastPosition) lastPosition = next;
    if (begin < 0x100 || end <= begin || end > stream.length) continue;
    if (eof >= begin && end > eof) continue;
    zones.push({ begin, end, index });
  }
  zones.sort((left, right) => left.begin - right.begin);
  const pages: LegacyTextPage[] = [];
  for (const zone of zones) {
    let text = decodeWorksText(stream.subarray(zone.begin, zone.end));
    text = text.replace(/^(?:(?:ColorSet|ColorPos|StyleSet|StylePos)-\d+)+/, '').trim();
    if (!text) continue;
    for (const part of text.split('\f')) pages.push({ text: part });
  }
  if (!pages.length) throw new Error('No readable text was found in the Microsoft Works document.');
  return pages;
}

async function extractPublisher(bytes: Uint8Array): Promise<LegacyTextPage[]> {
  const { PubDocument } = await import('@christophervr/ole2/pub-document');
  const document = new PubDocument(bytes);
  let width: number | undefined;
  let height: number | undefined;
  try {
    const size = document.pageSize;
    width = size.width;
    height = size.height;
  } catch {
    // Page size is optional for conversion.
  }
  const pages: LegacyTextPage[] = [];
  const usedTexts = new Set<string>();
  for (const page of document.pages) {
    const texts = page.shapes
      .map((shape) => shape.text?.text || '')
      .map((text) => text.replace(/\r/g, '\n').trim())
      .filter(Boolean);
    for (const text of texts) usedTexts.add(text);
    if (texts.length) pages.push({ text: texts.join('\n'), width, height });
  }
  const extraStories = document.stories
    .map((story) => story.text.replace(/\r/g, '\n').trim())
    .filter((text) => text && !usedTexts.has(text));
  if (extraStories.length) {
    if (pages.length) pages[0] = { ...pages[0], text: [pages[0].text, ...extraStories].join('\n') };
    else pages.push({ text: extraStories.join('\n\n'), width, height });
  }
  if (!pages.length) throw new Error('No readable text was found in the Publisher document.');
  return pages;
}

async function extractVisio(bytes: Uint8Array): Promise<LegacyTextPage[]> {
  const { VsdDocument } = await import('@christophervr/ole2/vsd-document');
  const document = new VsdDocument(bytes);
  const pageOrder = document.pageOrder || [];
  const ordered = pageOrder
    .map((id) => document.page(id))
    .filter((page): page is NonNullable<typeof page> => Boolean(page));
  const sourcePages = ordered.length ? ordered : [...document.pages];
  const pages: LegacyTextPage[] = [];
  for (const page of sourcePages) {
    const texts = page.shapes
      .map((shape) => (shape.effectiveText ?? shape.text ?? '').trim())
      .filter(Boolean);
    let width: number | undefined;
    let height: number | undefined;
    if (typeof page.width === 'number' && typeof page.height === 'number') {
      width = page.width < 30 ? page.width * 72 : page.width;
      height = page.height < 30 ? page.height * 72 : page.height;
    }
    pages.push({ text: texts.join('\n'), width, height });
  }
  if (!pages.some((page) => page.text.trim())) {
    throw new Error('No readable text was found in the Visio document.');
  }
  return pages;
}

function sanitizePdfText(text: string): string {
  return text
    .replace(/[\u2018\u2019\u201a\u201b]/g, "'")
    .replace(/[\u201c\u201d\u201e]/g, '"')
    .replace(/[\u2013\u2014\u2212]/g, '-')
    .replace(/\u2022/g, '*')
    .replace(/\u2026/g, '...')
    .replace(/\u00a0/g, ' ')
    .replace(/[\u0000-\u0008\u000b\u000e-\u001f]/g, ' ')
    .replace(/[^\x20-\x7e\xa0-\xff]/g, '?');
}

function clampPageSize(value: number | undefined, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(2000, Math.max(200, Math.round(value as number)));
}

async function renderTextPages(pages: LegacyTextPage[]): Promise<Blob> {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const fontSize = 11;
  const lineHeight = 15;
  const margin = 54;

  let current: { page: any; cursor: number } | null = null;
  let currentWidth = 612;
  let currentHeight = 792;
  const startPage = (width: number, height: number) => {
    const page = pdf.addPage([width, height]);
    current = { page, cursor: height - margin };
    currentWidth = width;
    currentHeight = height;
  };
  const writeLine = (line: string) => {
    if (!current || current.cursor < margin + fontSize) startPage(currentWidth, currentHeight);
    if (line) {
      current!.page.drawText(line, {
        x: margin,
        y: current!.cursor,
        size: fontSize,
        font,
        color: rgb(0, 0, 0),
      });
    }
    current!.cursor -= lineHeight;
  };

  for (const sourcePage of pages) {
    const width = clampPageSize(sourcePage.width, 612);
    const height = clampPageSize(sourcePage.height, 792);
    currentWidth = width;
    currentHeight = height;
    current = null;
    const maxWidth = width - margin * 2;
    const rawLines = sanitizePdfText(sourcePage.text).replace(/\r\n?/g, '\n').split('\n');
    for (const rawLine of rawLines) {
      if (!rawLine.trim()) {
        writeLine('');
        continue;
      }
      const words = rawLine.trim().split(/\s+/);
      let line = '';
      const flushLine = () => {
        if (!line) return;
        writeLine(line);
        line = '';
      };
      for (const word of words) {
        const candidate = line ? `${line} ${word}` : word;
        if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
          line = candidate;
          continue;
        }
        flushLine();
        if (font.widthOfTextAtSize(word, fontSize) <= maxWidth) {
          line = word;
          continue;
        }
        let chunk = '';
        for (const character of word) {
          if (font.widthOfTextAtSize(chunk + character, fontSize) > maxWidth) {
            if (chunk) writeLine(chunk);
            chunk = '';
          }
          chunk += character;
        }
        line = chunk;
      }
      flushLine();
    }
  }

  if (pdf.getPageCount() === 0) pdf.addPage([612, 792]);
  const bytes = await pdf.save();
  return new Blob([bytes as unknown as BlobPart], { type: 'application/pdf' });
}