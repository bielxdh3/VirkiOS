// Adapted from OmniTools (https://github.com/iib0011/omni-tools), MIT License, Copyright (c) 2024 Ibrahima Gaye Coulibaly.
// Origin: src/pages/tools/pdf/pdf-to-epub/service.ts
// Changes: text and title are XML-escaped (the original wrote them raw, which breaks the book), the two ids match,
// there is a password, cancel and progress, the language and page headings are no longer fixed in English,
// and a PDF without text is an error instead of an empty book.

// Characters XML 1.0 does not allow at all, not even escaped.
const NOT_XML = /[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu;
const escapeXml = (text: string) => text.replace(NOT_XML, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function formatTextToParagraphs(raw: string): string {
  return raw
    .split(/\n{2,}|\r{2,}/g) // Split on double line breaks
    .map((p) => p.trim())
    .filter((p) => p.length > 0)
    .map((p) => `<p>${escapeXml(p.replace(/\n/g, ' '))}</p>`)
    .join('\n');
}

export class NoTextError extends Error {}

interface ConvertOptions {
  /** Used when the PDF does not declare its own language. */
  language?: string;
  pageTitle?: (page: number) => string;
  password?: string;
  signal?: AbortSignal;
  progress?: (fraction: number) => void;
}

interface PdfTextContentItem {
  str?: string;
  transform?: number[];
  width?: number;
  height?: number;
}

interface PageTextLine {
  text: string;
  y: number;
  x: number;
  right: number;
  size: number;
  fontSamples: { size: number; characters: number }[];
  itemIndexes: number[];
}

interface ExtractedPage {
  items: PdfTextContentItem[];
  lines: PageTextLine[];
  minY: number;
  maxY: number;
}

interface PageContent {
  title?: string;
  body: string;
}

// "Page 3", "3" and "3/10" can all be titles too, so the label alone never removes a line.
const PAGE_NUMBER = /^(?:page|p[aá]g(?:ina)?\.?|p\.)?[-\u2013\u2014\s]*(\d+)(?:\s*(?:\/|of|de)\s*\d+)?[-\u2013\u2014\s]*$/iu;

function pageTextLines(items: PdfTextContentItem[], viewportTransform: number[], viewportHeight: number): PageTextLine[] {
  const [viewportA, viewportB, viewportC, viewportD, viewportE, viewportF] = viewportTransform;
  const toViewport = (x: number, y: number) => ({
    x: viewportA * x + viewportC * y + viewportE,
    y: viewportB * x + viewportD * y + viewportF,
  });
  const positioned = items.flatMap((item, index) => {
    if (!item.str || !item.transform) {
      return [];
    }
    const [a, b, , , x, y] = item.transform;
    if (!Number.isFinite(x) || !Number.isFinite(y)) {
      return [];
    }
    const textScale = Math.hypot(a ?? 0, b ?? 0);
    const width = item.width ?? 0;
    const advanceX = textScale ? width * (a ?? 0) / textScale : width;
    const advanceY = textScale ? width * (b ?? 0) / textScale : 0;
    const start = toViewport(x, y);
    const end = toViewport(x + advanceX, y + advanceY);
    return [{
      index,
      str: item.str,
      x: Math.min(start.x, end.x),
      y: viewportHeight - (start.y + end.y) / 2,
      width: Math.abs(end.x - start.x),
      size: textScale || item.height || 1,
    }];
  });
  const rows: typeof positioned[] = [];
  for (const item of [...positioned].sort((a, b) => b.y - a.y || a.x - b.x)) {
    const row = rows.find((candidate) => Math.abs(candidate[0].y - item.y) <= Math.max(candidate[0].size, item.size) * 0.4);
    if (row) {
      row.push(item);
    }
    else {
      rows.push([item]);
    }
  }
  // Items at one height can belong to different columns: a gap as wide as a gutter ends the line.
  // Splitting one line by mistake loses no text; joining two columns moves body text into the heading.
  const segments = rows.flatMap((row) => {
    row.sort((a, b) => a.x - b.x);
    const parts = [[row[0]]];
    for (const item of row.slice(1)) {
      const previous = parts.at(-1)!.at(-1)!;
      if (item.x - (previous.x + previous.width) > item.size * 0.9) {
        parts.push([item]);
      }
      else {
        parts.at(-1)!.push(item);
      }
    }
    // Geometry only separates the columns. Inside one, pdf.js order is the reading order: right-to-left runs go down in x.
    return parts.map((part) => part.sort((a, b) => a.index - b.index));
  });
  return segments.map((row) => {
    let text = '';
    for (const [index, item] of row.entries()) {
      // The next run can be on either side of the previous one.
      const previous = row[index - 1];
      const gap = previous ? Math.max(item.x - (previous.x + previous.width), previous.x - (item.x + item.width)) : 0;
      if (gap > item.size * 0.15 && !/\s$/.test(text) && !/^\s/.test(item.str)) {
        text += ' ';
      }
      text += item.str;
    }
    // XML-forbidden characters go first: \s would turn U+000B and U+000C into real spaces.
    const x = Math.min(...row.map((item) => item.x));
    const right = Math.max(...row.map((item) => item.x + item.width));
    const textItems = row.filter((item) => item.str.trim());
    return {
      text: text.replace(NOT_XML, '').replace(/\s+/g, ' ').trim(),
      x,
      right,
      y: row[0].y,
      size: Math.max(...row.map((item) => item.size)),
      fontSamples: textItems.map((item) => ({ size: item.size, characters: item.str.length })),
      itemIndexes: textItems.map((item) => item.index),
    };
  });
}

function removePageFurniture(pages: ExtractedPage[]): PageContent[] {
  const marginEdge = (line: PageTextLine, page: ExtractedPage): 'top' | 'bottom' | undefined => {
    const height = page.maxY - page.minY;
    if (height <= 0) {
      return undefined;
    }
    const position = (line.y - page.minY) / height;
    // shortcut: the outer 12% marks page furniture; widen only when a real PDF places it lower.
    return position <= 0.12 ? 'bottom' : position >= 0.88 ? 'top' : undefined;
  };
  const isTopLine = (line: PageTextLine, page: ExtractedPage) => marginEdge(line, page) === 'top';
  const isBottomLine = (line: PageTextLine, page: ExtractedPage) => marginEdge(line, page) === 'bottom';
  const isMarginLine = (line: PageTextLine, page: ExtractedPage) => marginEdge(line, page) !== undefined;
  // The body size is the one most characters of the whole book are set in: a callout or a pull quote cannot move it.
  const roundSize = (size: number) => Math.round(size * 10) / 10;
  const lineKey = (line: PageTextLine) => line.text.toLowerCase().replace(/\s+/g, ' ').trim();
  const allLines = pages.flatMap((page) => page.lines);
  let samples = pages.flatMap((page) => page.lines.filter((line) => !isMarginLine(line, page)));
  if (!samples.length) {
    // Sparse pages: every line is in a margin. Only text that never repeats is surely content.
    const counts = new Map<string, number>();
    allLines.forEach((line) => counts.set(lineKey(line), (counts.get(lineKey(line)) ?? 0) + 1));
    samples = allLines.filter((line) => counts.get(lineKey(line)) === 1);
  }
  const charsBySize = new Map<number, number>();
  for (const line of samples) {
    for (const sample of line.fontSamples) {
      const size = roundSize(sample.size);
      charsBySize.set(size, (charsBySize.get(size) ?? 0) + sample.characters);
    }
  }
  const [bodySize = 0] = [...charsBySize].sort(([sizeA, a], [sizeB, b]) => b - a || sizeA - sizeB)[0] ?? [];
  // Set larger than the body text, a margin line is a heading: neither removed nor counted as evidence.
  // At the top, a bare number in body type cannot be told from a title (a year, repeated or counting up), so it stays.
  const isAmbiguousTitle = (line: PageTextLine, page: ExtractedPage) => isTopLine(line, page)
    && PAGE_NUMBER.exec(line.text)?.[1] === line.text && roundSize(line.size) >= bodySize;
  const isCandidate = (line: PageTextLine, page: ExtractedPage) => isMarginLine(line, page)
    && roundSize(line.size) <= bodySize && !isAmbiguousTitle(line, page);
  const edgeLines = new Map<string, { pageIndex: number; y: number; x: number; right: number; edge: 'top' | 'bottom' }[]>();
  // Numbered lines grouped by how far they are from the page's own position, which page numbering keeps constant.
  const numberLines = new Map<number, { pageIndex: number; y: number; x: number; right: number }[]>();
  pages.forEach((page, pageIndex) => {
    for (const line of page.lines) {
      if (isCandidate(line, page)) {
        const text = lineKey(line);
        if (text) {
          const seen = edgeLines.get(text);
          const evidence = { pageIndex, y: line.y, x: line.x, right: line.right, edge: marginEdge(line, page)! };
          if (seen) {
            seen.push(evidence);
          }
          else {
            edgeLines.set(text, [evidence]);
          }
          const number = PAGE_NUMBER.exec(text)?.[1];
          if (number) {
            const offset = Number(number) - pageIndex;
            const numbered = numberLines.get(offset);
            if (numbered) {
              numbered.push({ pageIndex, y: line.y, x: line.x, right: line.right });
            }
            else {
              numberLines.set(offset, [{ pageIndex, y: line.y, x: line.x, right: line.right }]);
            }
          }
        }
      }
    }
  });
  for (const matches of edgeLines.values()) {
    matches.sort((a, b) => a.y - b.y);
  }
  for (const matches of numberLines.values()) {
    matches.sort((a, b) => a.y - b.y);
  }
  const hasThreePagesAtSameHeight = <T extends { pageIndex: number; y: number }>(
    matches: T[],
    line: PageTextLine,
    isAligned?: (other: T) => boolean,
  ) => {
    const tolerance = line.size * 0.5;
    let first = 0;
    let afterLast = matches.length;
    while (first < afterLast) {
      const middle = Math.floor((first + afterLast) / 2);
      if (matches[middle]!.y < line.y - tolerance) {
        first = middle + 1;
      }
      else {
        afterLast = middle;
      }
    }
    const pagesAtSameHeight = new Set<number>();
    for (let index = first; index < matches.length; index++) {
      const other = matches[index]!;
      if (other.y > line.y + tolerance) {
        break;
      }
      if (!isAligned || isAligned(other)) {
        pagesAtSameHeight.add(other.pageIndex);
        if (pagesAtSameHeight.size >= 3) {
          return true;
        }
      }
    }
    return false;
  };
  // Deleting real text is worse than keeping page furniture: it has to sit at the same height on three pages.
  const horizontalEdges = (candidate: Pick<PageTextLine, 'x' | 'right'>) => [candidate.x, (candidate.x + candidate.right) / 2, candidate.right];
  const isHorizontallyAligned = (line: PageTextLine, other: Pick<PageTextLine, 'x' | 'right'>) => {
    const edges = horizontalEdges(line);
    const otherEdges = horizontalEdges(other);
    return edges.some((edge, edgeIndex) => Math.abs(otherEdges[edgeIndex]! - edge) <= line.size * 0.5);
  };
  const isFurniture = (matches: { pageIndex: number; y: number; x: number; right: number; edge: 'top' | 'bottom' }[], line: PageTextLine, edge: 'top' | 'bottom') => (
    hasThreePagesAtSameHeight(matches, line, (other) => other.edge === edge && isHorizontallyAligned(line, other))
  );
  const isRepeatedText = (text: string, line: PageTextLine, page: ExtractedPage) => {
    // A repeated footer number can be content; only its page sequence proves it is furniture.
    const edge = marginEdge(line, page);
    if (edge === 'bottom' && PAGE_NUMBER.exec(text)) {
      return false;
    }
    return edge !== undefined && isFurniture(edgeLines.get(text) ?? [], line, edge);
  };
  const isPageNumber = (text: string, line: PageTextLine, pageIndex: number) => {
    const number = PAGE_NUMBER.exec(text)?.[1];
    const matches = number === undefined ? [] : numberLines.get(Number(number) - pageIndex) ?? [];
    return hasThreePagesAtSameHeight(matches, line, (other) => isHorizontallyAligned(line, other));
  };
  return pages.map((page, pageIndex) => {
    const removedItems = new Set<number>();
    for (const line of page.lines) {
      const text = lineKey(line);
      if (isCandidate(line, page) && (isPageNumber(text, line, pageIndex) || isRepeatedText(text, line, page))) {
        line.itemIndexes.forEach((index) => removedItems.add(index));
      }
    }
    // Only a line made of the very first runs left, in pdf.js order, can become the heading: anything else would move
    // text ahead of earlier text. Otherwise the chapter gets the generic title and all the text stays in the body.
    const kept = page.items.flatMap((item, index) => (item.str?.trim() && !removedItems.has(index) ? [index] : []));
    const titleLine = page.lines.find((line) => line.text.length > 0
      && line.itemIndexes.length > 0
      && line.itemIndexes.every((index, i) => index === kept[i]));
    const titleItems = new Set(titleLine?.itemIndexes ?? []);
    return {
      title: titleLine?.text || undefined,
      body: page.items
        .flatMap((item, index) => (removedItems.has(index) || titleItems.has(index) ? [] : [item.str ?? '']))
        .join('\n'),
    };
  });
}

async function extractPages(pdfFile: File, { password, signal, progress }: ConvertOptions) {
  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = (await import('pdfjs-dist/build/pdf.worker?url')).default;

  const loadingTask = pdfjs.getDocument({ data: await pdfFile.arrayBuffer(), password });
  try {
    const pdfDoc = await loadingTask.promise;
    const pages: ExtractedPage[] = [];
    for (let i = 1; i <= pdfDoc.numPages; i++) {
      signal?.throwIfAborted();
      const page = await pdfDoc.getPage(i);
      const viewport = page.getViewport({ scale: 1 });
      const textContent = await page.getTextContent();
      const items = textContent.items as PdfTextContentItem[];
      pages.push({ items, lines: pageTextLines(items, viewport.transform, viewport.height), minY: 0, maxY: viewport.height });
      progress?.(i / pdfDoc.numPages);
    }
    const { info } = await pdfDoc.getMetadata();
    return { pages: removePageFurniture(pages), declaredLanguage: (info as { Language?: string }).Language };
  }
  finally {
    await loadingTask.destroy();
  }
}

export async function convertPdfToEpub(pdfFile: File, options: ConvertOptions = {}): Promise<File> {
  const { pages, declaredLanguage } = await extractPages(pdfFile, options);
  // A scanned PDF is only pictures of text.
  if (!pages.some((page) => `${page.title ?? ''}${page.body}`.trim())) {
    throw new NoTextError('No text in this PDF');
  }
  const language = escapeXml(declaredLanguage || options.language || 'en');
  const chapterTitles = pages.map((page, index) => escapeXml(page.title || options.pageTitle?.(index + 1) || `Page ${index + 1}`));
  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();

  zip.file('mimetype', 'application/epub+zip', { compression: 'STORE' });

  zip.folder('META-INF')!.file(
    'container.xml',
    `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>`,
  );

  const oebps = zip.folder('OEBPS')!;
  const bookTitle = escapeXml(pdfFile.name.replace(/\.pdf$/i, ''));
  const bookId = Date.now();

  oebps.file(
    'content.opf',
    `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" unique-identifier="bookid" version="2.0">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:title>${bookTitle}</dc:title>
    <dc:creator>Converted by Virki</dc:creator>
    <dc:identifier id="bookid">${bookId}</dc:identifier>
    <dc:language>${language}</dc:language>
  </metadata>
  <manifest>
    <item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>
    ${pages.map((_, i) => `<item id="chapter${i + 1}" href="chapter${i + 1}.xhtml" media-type="application/xhtml+xml"/>`).join('\n    ')}
  </manifest>
  <spine toc="ncx">
    ${pages.map((_, i) => `<itemref idref="chapter${i + 1}"/>`).join('\n    ')}
  </spine>
</package>`,
  );

  oebps.file(
    'toc.ncx',
    `<?xml version="1.0" encoding="UTF-8"?>
<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1">
  <head>
    <meta name="dtb:uid" content="${bookId}"/>
    <meta name="dtb:depth" content="1"/>
    <meta name="dtb:totalPageCount" content="0"/>
    <meta name="dtb:maxPageNumber" content="0"/>
  </head>
  <docTitle>
    <text>${bookTitle}</text>
  </docTitle>
  <navMap>
    ${pages
    .map(
      (_, i) => `<navPoint id="navpoint-${i + 1}" playOrder="${i + 1}">
        <navLabel>
          <text>${chapterTitles[i]}</text>
        </navLabel>
        <content src="chapter${i + 1}.xhtml"/>
      </navPoint>`,
    )
    .join('\n    ')}
  </navMap>
</ncx>`,
  );

  pages.forEach((pageContent, i) => {
    const title = chapterTitles[i];
    oebps.file(
      `chapter${i + 1}.xhtml`,
      `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.1//EN" "http://www.w3.org/TR/xhtml11/DTD/xhtml11.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
  <title>${title}</title>
  <meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
  <style>
    body {
      font-family: serif;
      line-height: 1.6;
      margin: 1em;
    }
    p {
      margin-bottom: 1em;
      text-align: justify;
    }
  </style>
</head>
<body>
  <h1>${title}</h1>
  ${formatTextToParagraphs(pageContent.body)}
</body>
</html>`,
    );
  });

  const epub = await zip.generateAsync({ type: 'arraybuffer' });

  return new File([epub], pdfFile.name.replace(/(\.pdf)?$/i, '.epub'), { type: 'application/epub+zip' });
}
