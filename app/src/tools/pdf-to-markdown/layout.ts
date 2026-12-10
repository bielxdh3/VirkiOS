// Rebuilds Markdown from the positioned text pdfjs reads: lines come from the y position, headings from the font size
// compared with the body text, lists from the bullets and numbers at the start of a line.

export interface PdfTextItem {
  str: string;
  x: number;
  y: number;
  /** Font size in PDF units. */
  size: number;
  width: number;
}

export type PdfPageItems = PdfTextItem[];

interface Line {
  text: string;
  size: number;
  y: number;
}

// Only real bullet glyphs start a list: a dash or an asterisk opens ordinary lines too (Portuguese dialogue starts with
// an em dash), and turning those into bullets would make a novel look like a list.
const BULLET = /^[•●▪■◦○·‣⁃]\s+/;
const NUMBERED = /^(\d{1,3}[.)])\s+/;

/** Groups the items of one page into lines, top to bottom, left to right. */
function buildLines(items: PdfPageItems): Line[] {
  const real = items.filter((i) => i.str.trim() !== '');
  const sorted = [...real].sort((a, b) => b.y - a.y || a.x - b.x);
  const rows: PdfTextItem[][] = [];
  for (const item of sorted) {
    const row = rows.find((r) => Math.abs(r[0].y - item.y) <= Math.max(item.size, r[0].size) * 0.4);
    if (row) {
      row.push(item);
    }
    else {
      rows.push([item]);
    }
  }
  return rows.map((row) => {
    row.sort((a, b) => a.x - b.x);
    let text = '';
    let end = 0;
    row.forEach((item, i) => {
      const gap = item.x - end;
      if (i > 0 && gap > item.size * 0.15 && !/\s$/.test(text) && !/^\s/.test(item.str)) {
        text += ' ';
      }
      text += item.str;
      end = item.x + item.width;
    });
    // The size of a line is the one that carries most of its characters.
    const bySize = new Map<number, number>();
    for (const item of row) {
      const key = Math.round(item.size * 2) / 2;
      bySize.set(key, (bySize.get(key) ?? 0) + item.str.trim().length);
    }
    const size = [...bySize.entries()].sort((a, b) => b[1] - a[1])[0][0];
    return { text: text.replace(/\s+/g, ' ').trim(), size, y: row[0].y };
  }).sort((a, b) => b.y - a.y);
}

/** The font size most characters are written in: the body text. */
function bodySize(pages: Line[][]): number {
  const weight = new Map<number, number>();
  for (const line of pages.flat()) {
    weight.set(line.size, (weight.get(line.size) ?? 0) + line.text.length);
  }
  return [...weight.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 12;
}

function headingLevel(size: number, body: number): number {
  if (size >= body * 1.6) {
    return 1;
  }
  if (size >= body * 1.3) {
    return 2;
  }
  if (size >= body * 1.12) {
    return 3;
  }
  return 0;
}

export function itemsToMarkdown(pages: PdfPageItems[]): string {
  const lines = pages.map(buildLines);
  const body = bodySize(lines);
  const blocks: string[] = [];
  let paragraph: string[] = [];
  const flush = () => {
    if (paragraph.length > 0) {
      blocks.push(paragraph.join(' '));
      paragraph = [];
    }
  };
  let list: string[] = [];
  let listKind: 'bullet' | 'numbered' | null = null;
  const flushList = () => {
    if (list.length > 0) {
      blocks.push(list.join('\n'));
      list = [];
    }
  };
  for (const page of lines) {
    let previous: Line | null = null;
    for (const line of page) {
      if (!line.text) {
        continue;
      }
      const level = headingLevel(line.size, body);
      const bullet = BULLET.exec(line.text);
      const numbered = NUMBERED.exec(line.text);
      const gap = previous ? previous.y - line.y : 0;
      const newParagraph = previous === null || gap > Math.max(previous.size, line.size) * 1.7;
      if (level > 0) {
        flush();
        flushList();
        blocks.push(`${'#'.repeat(level)} ${line.text}`);
      }
      else if (bullet || numbered) {
        flush();
        // A bulleted list followed by a numbered one (or the other way round) is two lists.
        const kind = bullet ? 'bullet' : 'numbered';
        if (listKind !== kind) {
          flushList();
        }
        listKind = kind;
        list.push(bullet ? `- ${line.text.slice(bullet[0].length)}` : `${numbered![1]} ${line.text.slice(numbered![0].length)}`);
      }
      else if (list.length > 0 && !newParagraph && line.size <= body * 1.05) {
        // A wrapped list line continues the last item.
        list[list.length - 1] += ` ${line.text}`;
      }
      else {
        flushList();
        if (newParagraph) {
          flush();
        }
        paragraph.push(line.text);
      }
      previous = line;
    }
    flush();
    flushList();
  }
  return blocks.length > 0 ? `${blocks.join('\n\n')}\n` : '';
}
