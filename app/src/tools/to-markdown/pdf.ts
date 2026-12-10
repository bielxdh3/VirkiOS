// PDF text to Markdown. Written for Virki; the goal (documents to Markdown, headings and lists kept) is Microsoft
// MarkItDown's (MIT, https://github.com/microsoft/markitdown), but its Python code is not used.

export interface PdfTextItem {
  str: string;
  /** PDF text matrix: [a, b, c, d, x, y]. */
  transform: number[];
  height?: number;
  hasEOL?: boolean;
}

interface Line {
  text: string;
  size: number;
  y: number;
  page: number;
}

const sizeOf = (item: PdfTextItem) => Math.round((item.height || Math.abs(item.transform[3]) || 0) * 10) / 10;

/** Items of one page, in the order pdf.js gives them, as lines of text with their font size. */
export function pageLines(items: PdfTextItem[], page: number): Line[] {
  const lines: Line[] = [];
  let current: Line | null = null;
  for (const item of items) {
    if (!item.str && !item.hasEOL) {
      continue;
    }
    const size = sizeOf(item);
    const y = item.transform[5];
    // A new line starts when the baseline moves by more than a third of the text size.
    if (!current || Math.abs(y - current.y) > Math.max(size, current.size) / 3) {
      if (current) {
        lines.push(current);
      }
      current = { text: '', size, y, page };
    }
    current.text += item.str;
    // The biggest text on the line decides its size (a drop cap or a bullet must not shrink a heading).
    current.size = Math.max(current.size, size);
    if (item.hasEOL) {
      lines.push(current);
      current = null;
    }
  }
  if (current) {
    lines.push(current);
  }
  return lines.map((line) => ({ ...line, text: line.text.replace(/\s+/g, ' ').trim() })).filter((line) => line.text);
}

/** The size most characters are written in: that is the body text. */
export function bodySize(lines: Line[]): number {
  const count = new Map<number, number>();
  for (const line of lines) {
    count.set(line.size, (count.get(line.size) ?? 0) + line.text.length);
  }
  let best = 0;
  let most = -1;
  for (const [size, chars] of count) {
    if (chars > most) {
      best = size;
      most = chars;
    }
  }
  return best;
}

const BULLET = /^[•◦▪■●·‣⁃–—-]\s+/;
const NUMBERED = /^(\d{1,3})[.)]\s+/;

function headingLevel(line: Line, body: number): number {
  if (!body || line.text.length > 120) {
    return 0;
  }
  const ratio = line.size / body;
  return ratio >= 1.6 ? 1 : ratio >= 1.35 ? 2 : ratio >= 1.15 ? 3 : 0;
}

/** Lines of a whole document as Markdown: headings by size, lists by their markers, paragraphs by line gaps. */
export function linesToMarkdown(pages: Line[][]): string {
  const all = pages.flat();
  const body = bodySize(all);
  const blocks: string[] = [];
  let paragraph = '';
  let previous: Line | null = null;
  const flush = () => {
    if (paragraph) {
      blocks.push(paragraph);
      paragraph = '';
    }
  };

  for (const line of all) {
    const level = headingLevel(line, body);
    const bullet = BULLET.exec(line.text);
    const numbered = NUMBERED.exec(line.text);
    const gap = previous && previous.page === line.page ? Math.abs(previous.y - line.y) : Infinity;
    const newBlock = !previous || previous.page !== line.page ? false : gap > Math.max(line.size, previous.size) * 1.7;

    if (level) {
      flush();
      blocks.push(`${'#'.repeat(level)} ${line.text}`);
    }
    else if (bullet || numbered) {
      flush();
      blocks.push(bullet ? `- ${line.text.slice(bullet[0].length)}` : `${numbered![1]}. ${line.text.slice(numbered![0].length)}`);
    }
    else if (paragraph && !newBlock) {
      // A word cut at the end of a line with a hyphen is joined; anything else gets a space.
      paragraph = /[a-zà-ÿ]-$/i.test(paragraph) ? paragraph.slice(0, -1) + line.text : `${paragraph} ${line.text}`;
    }
    else {
      flush();
      paragraph = line.text;
    }
    previous = line;
  }
  flush();
  // Items of one list stay together on adjacent lines; a bulleted list next to a numbered one, or any other block, gets a blank line.
  const kind = (block: string) => (block.startsWith('- ') ? 'bullet' : /^\d+\. /.test(block) ? 'number' : 'text');
  return blocks.reduce((out, block, i) => {
    const sameList = i > 0 && kind(block) !== 'text' && kind(block) === kind(blocks[i - 1]);
    return i === 0 ? block : `${out}${sameList ? '\n' : '\n\n'}${block}`;
  }, '') + '\n';
}

export class NoTextError extends Error {}

export async function pdfToMarkdown(file: File, options: { password?: string; signal?: AbortSignal; progress?: (fraction: number) => void } = {}): Promise<string> {
  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = (await import('pdfjs-dist/build/pdf.worker?url')).default;
  const task = pdfjs.getDocument({ data: await file.arrayBuffer(), password: options.password });
  try {
    const doc = await task.promise;
    const pages: Line[][] = [];
    for (let i = 1; i <= doc.numPages; i++) {
      options.signal?.throwIfAborted();
      const content = await (await doc.getPage(i)).getTextContent();
      pages.push(pageLines(content.items.filter((item) => 'str' in item) as PdfTextItem[], i));
      options.progress?.(i / doc.numPages);
    }
    if (!pages.some((page) => page.length)) {
      // A scanned PDF is only pictures of text.
      throw new NoTextError('No text in this PDF');
    }
    return linesToMarkdown(pages);
  }
  finally {
    await task.destroy();
  }
}

