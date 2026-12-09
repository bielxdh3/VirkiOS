// PowerPoint (.pptx) to Markdown: slide titles, text, bullet lists, tables and speaker notes. Written for Virki; the goal
// matches Microsoft MarkItDown's (MIT), whose Python code is not used.
import JSZip from 'jszip';

export class BadPptxError extends Error {}

const A = 'http://schemas.openxmlformats.org/drawingml/2006/main';
const P = 'http://schemas.openxmlformats.org/presentationml/2006/main';
const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

const parse = (xml: string) => new DOMParser().parseFromString(xml, 'application/xml');
const all = (node: Element | Document, ns: string, name: string) => [...node.getElementsByTagNameNS(ns, name)];
const child = (node: Element, ns: string, name: string) => [...node.children].find((c) => c.localName === name && c.namespaceURI === ns);

/** The text of one `a:p`: runs joined, `a:br` as a line break. */
function paragraphText(p: Element): string {
  let text = '';
  for (const node of p.children) {
    if (node.localName === 'r' || node.localName === 'fld') {
      text += all(node, A, 't').map((t) => t.textContent ?? '').join('');
    }
    else if (node.localName === 'br') {
      text += '\n';
    }
  }
  return text;
}

/** The paragraphs of a text body as Markdown lines: bullets by their level. */
function bodyLines(body: Element): string[] {
  const lines: string[] = [];
  for (const p of all(body, A, 'p')) {
    const text = paragraphText(p).replace(/\n/g, '  \n').trim();
    if (!text) {
      continue;
    }
    const props = child(p, A, 'pPr');
    const bulleted = props && (child(props, A, 'buChar') || child(props, A, 'buAutoNum'));
    const level = Number(props?.getAttribute('lvl') ?? 0);
    lines.push(bulleted ? `${'  '.repeat(level)}${child(props, A, 'buAutoNum') ? '1.' : '-'} ${text}` : text);
  }
  return lines;
}

const LIST = /^ *(- |1\. )/;

/** List lines stay on adjacent lines; plain paragraphs are separated by a blank line. */
const joinLines = (lines: string[]) => lines.reduce((out, line, i) => (i === 0 ? line : `${out}${LIST.test(line) && LIST.test(lines[i - 1]) ? '\n' : '\n\n'}${line}`), '');

const cell = (text: string) => text.replace(/\\/g, '\\\\').replace(/\|/g, '\\|').replace(/\s*\n\s*/g, ' ').trim();

function tableMarkdown(table: Element): string {
  const rows = all(table, A, 'tr').map((tr) => all(tr, A, 'tc').filter((tc) => tc.parentElement === tr).map((tc) => cell(bodyLines(tc).join(' '))));
  if (!rows.length) {
    return '';
  }
  const width = Math.max(...rows.map((r) => r.length));
  const pad = (r: string[]) => `| ${[...r, ...Array(width - r.length).fill('')].join(' | ')} |`;
  return [pad(rows[0]), pad(Array(width).fill('---')), ...rows.slice(1).map(pad)].join('\n');
}

function shapeMarkdown(shape: Element): string[] {
  if (shape.localName === 'graphicFrame') {
    const table = all(shape, A, 'tbl')[0];
    return table ? [tableMarkdown(table)] : [];
  }
  if (shape.localName !== 'sp') {
    return [];
  }
  const body = all(shape, P, 'txBody')[0];
  if (!body) {
    return [];
  }
  const ph = all(shape, P, 'ph')[0];
  const type = ph?.getAttribute('type');
  const lines = bodyLines(body);
  if (type === 'title' || type === 'ctrTitle') {
    return lines.length ? [`# ${lines.join(' ')}`] : [];
  }
  return lines.length ? [joinLines(lines)] : [];
}

/** Slide parts in the order of the presentation, with the notes part each one points to. */
async function slideParts(zip: JSZip): Promise<{ slide: string; notes?: string }[]> {
  const presentation = zip.file('ppt/presentation.xml');
  const rels = zip.file('ppt/_rels/presentation.xml.rels');
  const byNumber = (a: string, b: string) => Number(/(\d+)\.xml$/.exec(a)?.[1]) - Number(/(\d+)\.xml$/.exec(b)?.[1]);
  let slides: string[] = [];
  if (presentation && rels) {
    const targets = new Map(all(parse(await rels.async('string')), 'http://schemas.openxmlformats.org/package/2006/relationships', 'Relationship').map((r) => [r.getAttribute('Id') ?? '', r.getAttribute('Target') ?? '']));
    slides = all(parse(await presentation.async('string')), P, 'sldId')
      .map((id) => targets.get(id.getAttributeNS(R, 'id') ?? ''))
      .filter((target): target is string => Boolean(target))
      .map((target) => `ppt/${target.replace(/^\/?(ppt\/)?/, '')}`);
  }
  if (!slides.length) {
    slides = Object.keys(zip.files).filter((name) => /^ppt\/slides\/slide\d+\.xml$/.test(name)).sort(byNumber);
  }
  const result: { slide: string; notes?: string }[] = [];
  for (const slide of slides) {
    const relsFile = zip.file(slide.replace('slides/', 'slides/_rels/') + '.rels');
    let notes: string | undefined;
    if (relsFile) {
      const rel = all(parse(await relsFile.async('string')), 'http://schemas.openxmlformats.org/package/2006/relationships', 'Relationship').find((r) => r.getAttribute('Type')?.endsWith('/notesSlide'));
      notes = rel ? `ppt/${(rel.getAttribute('Target') ?? '').replace(/^(\.\.\/)+/, '')}` : undefined;
    }
    result.push({ slide, notes });
  }
  return result;
}

export async function pptxToMarkdown(file: Blob): Promise<string> {
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(await file.arrayBuffer());
  }
  catch (cause) {
    throw new BadPptxError('Not a PowerPoint file', { cause });
  }
  const parts = await slideParts(zip);
  if (!parts.length) {
    throw new BadPptxError('No slides in this file');
  }
  const out: string[] = [];
  for (const [i, { slide, notes }] of parts.entries()) {
    const xml = zip.file(slide);
    if (!xml) {
      continue;
    }
    const doc = parse(await xml.async('string'));
    const tree = all(doc, P, 'spTree')[0];
    const blocks = [`<!-- Slide ${i + 1} -->`, ...[...(tree?.children ?? [])].flatMap(shapeMarkdown)];
    const noteFile = notes ? zip.file(notes) : null;
    if (noteFile) {
      // The notes page also holds the slide picture and its number: only the notes placeholder is text.
      const text = all(parse(await noteFile.async('string')), P, 'sp')
        .filter((sp) => all(sp, P, 'ph')[0]?.getAttribute('type') === 'body')
        .flatMap((sp) => bodyLines(all(sp, P, 'txBody')[0]))
        .join('\n');
      if (text) {
        blocks.push(`### Notes\n\n${text}`);
      }
    }
    out.push(blocks.filter(Boolean).join('\n\n'));
  }
  return `${out.join('\n\n---\n\n')}\n`;
}
