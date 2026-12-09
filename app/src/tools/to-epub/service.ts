// Any text document (Markdown, plain text, HTML or Word) to an EPUB 3 book, in the browser. The book structure
// (mimetype stored first, container.xml, package, XML escaping) follows pdf-to-epub; Markdown is read by markdown-it,
// Word by mammoth, and every HTML goes through sanitize-html, which also makes it well-formed XHTML.
import JSZip from 'jszip';
import mammoth from 'mammoth';
import MarkdownIt from 'markdown-it';
import sanitizeHtml from 'sanitize-html';
import { readText } from '@/virki/kit/read-text';

export class EmptyDocumentError extends Error {}
export class UnreadableDocumentError extends Error {
  constructor(cause: unknown) {
    super('unreadable document', { cause });
    this.name = 'UnreadableDocumentError';
  }
}

export interface ToEpubOptions {
  /** Used for the book language. */
  language?: string;
  /** Title of the first chapter when the text starts before any heading. */
  introTitle?: string;
}

// Characters XML 1.0 does not allow at all, not even escaped.
const NOT_XML = /[^\t\n\r -퟿-�\u{10000}-\u{10FFFF}]/gu;
const escapeXml = (text: string) => text.replace(NOT_XML, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const ALLOWED_TAGS = [
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'p', 'br', 'hr', 'ul', 'ol', 'li', 'strong', 'b', 'em', 'i', 'u', 's', 'del',
  'blockquote', 'pre', 'code', 'a', 'table', 'thead', 'tbody', 'tr', 'th', 'td', 'sup', 'sub',
];
// `div` and `span` are left out on purpose: their text and children stay, but a chapter heading wrapped in them is no
// longer nested, so splitting at each h1 never cuts an element in two.

/** Scripts, styles, forms, images and remote loads are dropped; the result is well-formed XHTML. */
export function cleanToXhtml(html: string): string {
  return sanitizeHtml(html, {
    allowedTags: ALLOWED_TAGS,
    allowedAttributes: { a: ['href'], td: ['colspan', 'rowspan'], th: ['colspan', 'rowspan'] },
    allowedSchemes: ['http', 'https', 'mailto'],
    allowProtocolRelative: false,
    nonTextTags: ['script', 'style', 'textarea', 'option', 'noscript', 'title'],
    // HTML mode (not XML): upper-case tags and unclosed paragraphs are understood, and void tags come out as `<br />`.
    parser: { decodeEntities: true },
  }).trim();
}

/** The text of some markup, found by a real HTML parser (a regex that strips tags can be fooled by broken or nested tags). */
export function plainText(markup: string): string {
  const escaped = sanitizeHtml(markup, { allowedTags: [], allowedAttributes: {}, nonTextTags: ['script', 'style', 'textarea', 'option', 'noscript'] });
  // The parser escapes what it prints; undo that so the caller gets the real characters.
  return escaped.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&').trim();
}

const plainTextToHtml = (text: string) =>
  text
    .split(/\r?\n\s*\r?\n/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => `<p>${escapeXml(p).replace(/\r?\n/g, '<br />')}</p>`)
    .join('\n');

async function readAsHtml(file: File): Promise<string> {
  const name = file.name.toLowerCase();
  try {
    if (name.endsWith('.docx')) {
      const arrayBuffer = await file.arrayBuffer();
      // The browser build of mammoth reads `arrayBuffer`; its Node build (used by the tests) reads `buffer`.
      const nodeBuffer = (globalThis as { Buffer?: { from: (data: ArrayBuffer) => unknown } }).Buffer?.from(arrayBuffer);
      return (await mammoth.convertToHtml({ arrayBuffer, buffer: nodeBuffer } as unknown as Parameters<typeof mammoth.convertToHtml>[0])).value;
    }
    const text = await readText(file);
    if (/\.html?$/.test(name)) {
      return text;
    }
    if (/\.(md|markdown)$/.test(name)) {
      return new MarkdownIt({ html: false, xhtmlOut: true, linkify: true }).render(text);
    }
    return plainTextToHtml(text);
  }
  catch (error) {
    throw new UnreadableDocumentError(error);
  }
}

interface Chapter {
  title: string;
  body: string;
}

/** One chapter for each top-level h1 (an h1 inside another element never starts one); text before it is an introduction. */
export function splitChapters(xhtml: string, introTitle: string): Chapter[] {
  // `xhtml` is the sanitizer's own output, so its tags are balanced and a simple walk over the tags can follow the depth.
  const tag = /<(\/?)([a-zA-Z][\w:-]*)[^>]*?(\/?)>/g;
  const starts: number[] = [0];
  let depth = 0;
  for (let m = tag.exec(xhtml); m; m = tag.exec(xhtml)) {
    const [, closing, name, selfClosing] = m;
    if (closing) {
      depth--;
    }
    else {
      if (depth === 0 && name.toLowerCase() === 'h1' && m.index > 0) {
        starts.push(m.index);
      }
      if (!selfClosing) {
        depth++;
      }
    }
  }
  const pieces = starts.map((start, i) => xhtml.slice(start, starts[i + 1])).filter((p) => p.trim() !== '');
  return pieces.map((piece) => {
    const heading = /^<h1[^>]*>([\s\S]*?)<\/h1>/.exec(piece);
    const title = heading ? plainText(heading[1]) : '';
    return { title: title || introTitle, body: piece };
  });
}

const page = (title: string, body: string, language: string) => `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="${language}" xml:lang="${language}">
<head>
  <meta charset="utf-8" />
  <title>${title}</title>
  <style>body { font-family: serif; line-height: 1.6; margin: 1em; } pre { white-space: pre-wrap; } table, td, th { border: 1px solid #888; border-collapse: collapse; padding: 0.2em 0.4em; }</style>
</head>
<body>
${body}
</body>
</html>`;

export async function convertToEpub(file: File, options: ToEpubOptions = {}): Promise<File> {
  const xhtml = cleanToXhtml(await readAsHtml(file));
  if (plainText(xhtml) === '') {
    throw new EmptyDocumentError('No text in this document');
  }
  const base = file.name.replace(/\.[^.]+$/, '');
  const language = escapeXml(options.language || 'en');
  const chapters = splitChapters(xhtml, options.introTitle ?? base);
  const bookTitle = escapeXml(base);
  const id = `urn:uuid:${crypto.randomUUID()}`;
  const modified = new Date().toISOString().replace(/\.\d+Z$/, 'Z');

  const zip = new JSZip();
  // No folder entries: EPUB readers and epubcheck only want the files.
  const add = (name: string, data: string, options: { compression?: 'STORE' } = {}) => zip.file(name, data, { createFolders: false, ...options });
  add('mimetype', 'application/epub+zip', { compression: 'STORE' });
  add(
    'META-INF/container.xml',
    `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>`,
  );
  add(
    'OEBPS/content.opf',
    `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" unique-identifier="bookid" version="3.0">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="bookid">${id}</dc:identifier>
    <dc:title>${bookTitle}</dc:title>
    <dc:creator>Converted by Virki</dc:creator>
    <dc:language>${language}</dc:language>
    <meta property="dcterms:modified">${modified}</meta>
  </metadata>
  <manifest>
    <item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
    ${chapters.map((_, i) => `<item id="chapter${i + 1}" href="chapter${i + 1}.xhtml" media-type="application/xhtml+xml"/>`).join('\n    ')}
  </manifest>
  <spine>
    ${chapters.map((_, i) => `<itemref idref="chapter${i + 1}"/>`).join('\n    ')}
  </spine>
</package>`,
  );
  add(
    'OEBPS/nav.xhtml',
    page(
      bookTitle,
      `<nav epub:type="toc" id="toc">
  <ol>
    ${chapters.map((c, i) => `<li><a href="chapter${i + 1}.xhtml">${escapeXml(c.title)}</a></li>`).join('\n    ')}
  </ol>
</nav>`,
      language,
    ),
  );
  chapters.forEach((chapter, i) => {
    add(`OEBPS/chapter${i + 1}.xhtml`, page(escapeXml(chapter.title), chapter.body, language));
  });

  const epub = await zip.generateAsync({ type: 'arraybuffer', mimeType: 'application/epub+zip' });
  return new File([epub], `${base}.epub`, { type: 'application/epub+zip' });
}
