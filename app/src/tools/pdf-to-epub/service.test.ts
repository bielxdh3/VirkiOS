// The original (src/pages/tools/pdf/pdf-to-epub) has no test.
// @vitest-environment jsdom
import JSZip from 'jszip';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from 'vue';
import { vkToolConfigs } from '@/virki/kit/define-vk-tool';
import { convertPdfToEpub } from './service';

const pdf = vi.hoisted(() => ({
  pages: [] as string[][],
  pageHeights: [] as number[],
  rotations: [] as number[],
  sizes: {} as Record<string, number>,
  widths: {} as Record<string, number>,
  positions: {} as Record<string, [x: number, y: number]>,
  positionsByPage: {} as Record<number, Record<number, [x: number, y: number]>>,
  failure: null as Error | null,
  language: undefined as string | undefined,
  workerSrc: '',
  destroyed: 0,
  passwords: [] as (string | undefined)[],
}));

vi.mock('pdfjs-dist', () => ({
  GlobalWorkerOptions: {
    set workerSrc(value: string) {
      pdf.workerSrc = value;
    },
  },
  getDocument: (params: { password?: string }) => {
    pdf.passwords.push(params.password);
    const promise = pdf.failure
      ? Promise.reject(pdf.failure)
      : Promise.resolve({
        numPages: pdf.pages.length,
        getMetadata: async () => ({ info: { Language: pdf.language } }),
        getPage: async (n: number) => {
          const strings = pdf.pages[n - 1];
          const pageHeight = pdf.pageHeights[n - 1] ?? 792;
          const nonEmptyCount = strings.filter((str) => str.trim()).length;
          let nonEmptyIndex = 0;
          return {
            view: [0, 0, 612, pageHeight],
            getViewport: ({ scale }: { scale: number }) => pdf.rotations[n - 1] === 180
              ? { transform: [-scale, 0, 0, scale, 612 * scale, 0], width: 612 * scale, height: pageHeight * scale }
              : { transform: [scale, 0, 0, -scale, 0, pageHeight * scale], width: 612 * scale, height: pageHeight * scale },
            getTextContent: async () => ({
              items: strings.map((str, itemIndex) => {
                const position = str.trim() ? nonEmptyIndex++ : -1;
                const y = position === 0 ? 750 : position === 1 ? 500 : position === nonEmptyCount - 1 ? 36 : 396;
                const size = pdf.sizes[str] ?? 12;
                const [x, atY] = pdf.positionsByPage[n]?.[itemIndex] ?? pdf.positions[str] ?? [54, y];
                return { str, transform: [size, 0, 0, size, x, atY], width: pdf.widths[str] ?? str.length * 6, height: size };
              }),
            }),
          };
        },
      });
    return {
      promise,
      destroy: async () => {
        pdf.destroyed++;
      },
    };
  },
}));

beforeEach(() => {
  Object.assign(pdf, { pages: [['Hello', 'world', '', '', 'Second paragraph'], ['Page two']], pageHeights: [], rotations: [], failure: null, language: undefined, sizes: {}, widths: {}, positions: {}, positionsByPage: {}, destroyed: 0, passwords: [] });
});

const input = () => new File(['%PDF-1.7'], 'My Book.pdf', { type: 'application/pdf' });
const open = async (file: Blob) => JSZip.loadAsync(await file.arrayBuffer());
const text = (zip: JSZip, path: string) => zip.file(path)!.async('string');

describe('convertPdfToEpub', () => {
  it('preserves an explicit narrow space between differently styled title runs', async () => {
    pdf.sizes = { Open: 16, ' ': 6, AI: 12 };
    pdf.widths = { ' ': 1.5 };
    pdf.positionsByPage = { 1: { 0: [54, 750], 1: [78, 750], 2: [79.5, 750] } };
    pdf.pages = [['Open', ' ', 'AI']];

    const zip = await open(await convertPdfToEpub(input()));
    const chapter = await text(zip, 'OEBPS/chapter1.xhtml');
    const toc = await text(zip, 'OEBPS/toc.ncx');

    expect(chapter).toContain('<title>Open AI</title>');
    expect(chapter).toContain('<h1>Open AI</h1>');
    expect(toc).toContain('<text>Open AI</text>');
  });

  it('writes an epub with one chapter per page, named after the PDF', async () => {
    const epub = await convertPdfToEpub(input());

    expect([epub.name, epub.type]).toEqual(['My Book.epub', 'application/epub+zip']);
    const zip = await open(epub);
    expect(Object.keys(zip.files)[0]).toBe('mimetype');
    expect(await text(zip, 'mimetype')).toBe('application/epub+zip');
    expect(await text(zip, 'META-INF/container.xml')).toContain('full-path="OEBPS/content.opf"');
    expect(await text(zip, 'OEBPS/content.opf')).toContain('<dc:title>My Book</dc:title>');
    expect(await text(zip, 'OEBPS/content.opf')).toContain('<itemref idref="chapter2"/>');
    expect(await text(zip, 'OEBPS/toc.ncx')).toContain('<content src="chapter2.xhtml"/>');
    expect(await text(zip, 'OEBPS/chapter1.xhtml')).toContain('<h1>Hello</h1>');
    expect(await text(zip, 'OEBPS/chapter1.xhtml')).toContain('<p>world</p>\n<p>Second paragraph</p>');
  });

  it('uses the first title after a whitespace-only line at the top of the page', async () => {
    pdf.pages = [[' ', 'FIRST CHAPTER TITLE', 'Body text']];
    pdf.positionsByPage = { 1: { 0: [54, 780], 1: [54, 750], 2: [54, 396] } };

    const zip = await open(await convertPdfToEpub(input()));
    const chapter = new DOMParser().parseFromString(await text(zip, 'OEBPS/chapter1.xhtml'), 'application/xhtml+xml');
    const bodyParagraphs = [...chapter.querySelectorAll('body p')].map((paragraph) => paragraph.textContent?.trim() ?? '');

    expect(chapter.querySelector('h1')?.textContent).toBe('FIRST CHAPTER TITLE');
    expect(bodyParagraphs).toEqual(['Body text']);
  });

  it('keeps all three PDF pages in order without repeated headers or page-number lines', async () => {
    pdf.pages = [
      ['VIRKI RUNNING HEADER', 'FIRST PAGE TITLE', 'FIRST PAGE BODY', '1'],
      ['VIRKI RUNNING HEADER', 'SECOND PAGE TITLE', 'SECOND PAGE BODY', '2'],
      ['VIRKI RUNNING HEADER', 'THIRD PAGE TITLE', 'THIRD PAGE BODY', '3'],
    ];

    const zip = await open(await convertPdfToEpub(input()));
    const chapters = await Promise.all([1, 2, 3].map((n) => text(zip, `OEBPS/chapter${n}.xhtml`)));
    const allText = chapters.join('\n');
    const pagePositions = ['FIRST PAGE TITLE', 'FIRST PAGE BODY', 'SECOND PAGE TITLE', 'SECOND PAGE BODY', 'THIRD PAGE TITLE', 'THIRD PAGE BODY'].map((page) => allText.indexOf(page));

    expect(pagePositions.every((position) => position >= 0)).toBe(true);
    expect(pagePositions).toEqual([...pagePositions].sort((a, b) => a - b));
    expect(allText).not.toContain('VIRKI RUNNING HEADER');

    chapters.forEach((chapter, index) => {
      const document = new DOMParser().parseFromString(chapter, 'application/xhtml+xml');
      const heading = document.querySelector('h1')?.textContent?.trim() ?? '';
      const bodyText = [...document.querySelectorAll('body p')].map((paragraph) => paragraph.textContent ?? '').join(' ');
      const pageNumber = String(index + 1);

      expect(heading).toBe(['FIRST PAGE TITLE', 'SECOND PAGE TITLE', 'THIRD PAGE TITLE'][index]);
      expect(bodyText).toContain(['FIRST PAGE BODY', 'SECOND PAGE BODY', 'THIRD PAGE BODY'][index]);
      expect(bodyText).not.toMatch(new RegExp(`(?:^|\\s)${pageNumber}(?:\\s|$)`));
    });
  });

  it('does not split a paragraph when removing an interleaved running header', async () => {
    pdf.pages = [1, 2, 3].map((n) => [`Title ${n}`, `A${n}`, 'RUNNING HEADER', `B${n}`, '', `C${n}`]);
    pdf.positionsByPage = {
      1: { 0: [54, 600], 1: [54, 396], 2: [54, 750], 3: [72, 396], 5: [90, 396] },
      2: { 0: [54, 600], 1: [54, 396], 2: [54, 750], 3: [72, 396], 5: [90, 396] },
      3: { 0: [54, 600], 1: [54, 396], 2: [54, 750], 3: [72, 396], 5: [90, 396] },
    };

    const zip = await open(await convertPdfToEpub(input()));

    for (const n of [1, 2, 3]) {
      const chapter = new DOMParser().parseFromString(await text(zip, `OEBPS/chapter${n}.xhtml`), 'application/xhtml+xml');
      const bodyParagraphs = [...chapter.querySelectorAll('body p')].map((paragraph) => paragraph.textContent?.trim() ?? '');

      expect(chapter.querySelector('h1')?.textContent).toBe(`Title ${n}`);
      expect(bodyParagraphs).toEqual([`A${n} B${n}`, `C${n}`]);
    }
  });

  it.each([
    ['on only two pages', 2, 12],
    ['set larger than the body text', 3, 24],
  ])('keeps a heading the author repeated %s', async (_, count, size) => {
    pdf.sizes = { 'Repeated heading': size };
    pdf.pages = Array.from({ length: count }, (_page, i) => ['Repeated heading', `Body ${i}`]);

    const zip = await open(await convertPdfToEpub(input()));

    for (let n = 1; n <= count; n++) {
      expect(await text(zip, `OEBPS/chapter${n}.xhtml`)).toContain('<h1>Repeated heading</h1>');
    }
  });

  it.each([
    ['removes a repeated header', 12, 'Only line 1'],
    ['keeps a repeated heading set larger than the text', 24, 'Repeated header'],
  ])('%s when every line of sparse pages sits in the margins', async (_, size, firstHeading) => {
    pdf.sizes = { 'Repeated header': size };
    pdf.positions = { 'Only line 1': [54, 40], 'Only line 2': [54, 40], 'Only line 3': [54, 40] };
    pdf.pages = [1, 2, 3].map((n) => ['Repeated header', `Only line ${n}`]);

    const zip = await open(await convertPdfToEpub(input()));

    expect(await text(zip, 'OEBPS/chapter1.xhtml')).toContain(`<h1>${firstHeading}</h1>`);
  });

  it('keeps a repeated top title when one exceptionally large line sits in the body', async () => {
    pdf.sizes = { 'Top title': 16, 'Body paragraph that carries most of the text on the page': 10, 'Callout': 24 };
    pdf.pages = [1, 2, 3].map((n) => ['Top title', 'Body paragraph that carries most of the text on the page', 'Callout', `End ${n}`]);

    const zip = await open(await convertPdfToEpub(input()));

    for (const n of [1, 2, 3]) {
      expect(await text(zip, `OEBPS/chapter${n}.xhtml`)).toContain('<h1>Top title</h1>');
    }
  });

  it('counts each run at its own size when a drop cap shares a body line', async () => {
    const body = 'body paragraph that carries most of the text on this page';
    pdf.sizes = { 'Top title': 16, A: 24, [body]: 10 };
    const positions: Record<number, [number, number]> = {
      0: [54, 750],
      1: [54, 396],
      2: [66, 396],
      3: [54, 36],
    };
    pdf.positionsByPage = { 1: positions, 2: positions, 3: positions };
    pdf.pages = [1, 2, 3].map((n) => ['Top title', 'A', body, `End ${n}`]);

    const zip = await open(await convertPdfToEpub(input()));

    for (const n of [1, 2, 3]) {
      const chapter = new DOMParser().parseFromString(await text(zip, `OEBPS/chapter${n}.xhtml`), 'application/xhtml+xml');
      expect(chapter.querySelector('h1')?.textContent).toBe('Top title');
      expect(chapter.querySelector('body p')?.textContent).toContain(body);
    }
  });

  it('keeps furniture matching work bounded for a long PDF', async () => {
    const pageCount = 128;
    pdf.pages = Array.from({ length: pageCount }, (_, pageIndex) => [
      'RUNNING HEADER',
      `Unique body text ${pageIndex + 1}`,
      String(pageIndex + 1),
    ]);
    const nativeAbs = Math.abs;
    const iteratorDescriptor = Object.getOwnPropertyDescriptor(Array.prototype, Symbol.iterator)!;
    const nativeIterator = Array.prototype[Symbol.iterator];
    let comparisonCount = 0;
    let evidenceVisits = 0;
    const absSpy = vi.spyOn(Math, 'abs').mockImplementation((value) => {
      comparisonCount += 1;
      return nativeAbs(value);
    });
    Object.defineProperty(Array.prototype, Symbol.iterator, {
      ...iteratorDescriptor,
      value: (function* (this: unknown[]) {
        const first = this[0];
        const isEvidenceGroup = typeof first === 'object' && first !== null && 'pageIndex' in first && 'y' in first;
        const iterator = nativeIterator.call(this);
        while (true) {
          const result = iterator.next();
          if (result.done) {
            return;
          }
          if (isEvidenceGroup) {
            evidenceVisits += 1;
          }
          yield result.value;
        }
      }) as typeof nativeIterator,
    });

    try {
      const epub = await convertPdfToEpub(input());

      expect(epub.name).toBe('My Book.epub');
      expect(comparisonCount + evidenceVisits).toBeLessThan(pageCount * 40);
      const zip = await open(epub);
      for (let page = 1; page <= pageCount; page++) {
        const chapter = await text(zip, `OEBPS/chapter${page}.xhtml`);
        expect(chapter).toContain(`<h1>Unique body text ${page}</h1>`);
        expect(chapter).not.toContain('RUNNING HEADER');
        expect(chapter).not.toContain(`<p>${page}</p>`);
      }
    }
    finally {
      Object.defineProperty(Array.prototype, Symbol.iterator, iteratorDescriptor);
      absSpy.mockRestore();
    }
  });

  it.each([
    ['above the body', [['2026', 'Body text']]],
    ['as the only text', [['2026']]],
    ['on pages that do not count up with it', [['2026', 'Body text'], ['2026', 'More text']]],
  ])('keeps a numeric title in the margin %s', async (_, pages) => {
    pdf.pages = pages;

    const zip = await open(await convertPdfToEpub(input()));

    expect(await text(zip, 'OEBPS/chapter1.xhtml')).toContain('<h1>2026</h1>');
  });

  it.each([
    ['on only two pages', ['2025', '2026'], 12],
    ['set larger than the body text', ['2025', '2026', '2027'], 24],
  ])('keeps consecutive year titles at the top %s', async (_, years, size) => {
    pdf.sizes = Object.fromEntries(years.map((year) => [year, size]));
    pdf.pages = years.map((year) => [year, `Body of ${year}`]);

    const zip = await open(await convertPdfToEpub(input()));

    for (const [i, year] of years.entries()) {
      expect(await text(zip, `OEBPS/chapter${i + 1}.xhtml`)).toContain(`<h1>${year}</h1>`);
    }
  });

  it('keeps consecutive year titles at the visible top of pages rotated 180 degrees', async () => {
    const years = ['2025', '2026', '2027'];
    pdf.rotations = [180, 180, 180];
    pdf.positions = {
      '2025': [54, 36], '2026': [54, 36], '2027': [54, 36],
      'Body 1': [54, 396], 'Body 2': [54, 396], 'Body 3': [54, 396],
      'Page 1': [54, 750], 'Page 2': [54, 750], 'Page 3': [54, 750],
    };
    pdf.pages = years.map((year, index) => [year, `Body ${index + 1}`, `Page ${index + 1}`]);

    const zip = await open(await convertPdfToEpub(input()));

    for (const [index, year] of years.entries()) {
      const chapter = new DOMParser().parseFromString(await text(zip, `OEBPS/chapter${index + 1}.xhtml`), 'application/xhtml+xml');
      const bodyText = [...chapter.querySelectorAll('body p')].map((paragraph) => paragraph.textContent ?? '').join(' ');
      expect(chapter.querySelector('h1')?.textContent).toBe(year);
      expect(bodyText).toBe(`Body ${index + 1}`);
      expect(bodyText).not.toContain(`Page ${index + 1}`);
    }
  });

  it('removes right-aligned page numbers when their width changes across pages', async () => {
    const pageNumbers = ['Page 8', 'Page 9', 'Page 10'];
    pdf.sizes = { '9': 10, 'Page 8': 10, 'Page 9': 10, 'Page 10': 10 };
    pdf.positionsByPage = {
      1: { 2: [54, 36], 3: [524, 36] },
      2: { 2: [54, 36], 3: [524, 36] },
      3: { 2: [54, 36], 3: [518, 36] },
    };
    pdf.pages = pageNumbers.map((pageNumber, index) => [`Title ${index + 1}`, `Body ${index + 1}`, '9', pageNumber]);

    const zip = await open(await convertPdfToEpub(input()));

    for (const [index, pageNumber] of pageNumbers.entries()) {
      const chapter = new DOMParser().parseFromString(await text(zip, `OEBPS/chapter${index + 1}.xhtml`), 'application/xhtml+xml');
      const bodyText = [...chapter.querySelectorAll('body p')].map((paragraph) => paragraph.textContent ?? '').join(' ');
      expect(bodyText).toBe(`Body ${index + 1} 9`);
      expect(bodyText).not.toContain(pageNumber);
    }
  });

  it.each([
    ['consecutive year titles', ['2025', '2026', '2027']],
    ['the same year title', ['2026', '2026', '2026']],
  ])('keeps %s at the top set at the body size on three pages', async (_, years) => {
    pdf.pages = years.map((year) => [year, `Body of ${year}`]);

    const zip = await open(await convertPdfToEpub(input()));

    for (const [i, year] of years.entries()) {
      expect(await text(zip, `OEBPS/chapter${i + 1}.xhtml`)).toContain(`<h1>${year}</h1>`);
    }
  });

  it('keeps the same numeric footer content on three pages when it is not a page sequence', async () => {
    pdf.pages = [1, 2, 3].map((n) => [`Title ${n}`, `Body ${n}`, '42']);

    const zip = await open(await convertPdfToEpub(input()));

    for (const n of [1, 2, 3]) {
      const chapter = new DOMParser().parseFromString(await text(zip, `OEBPS/chapter${n}.xhtml`), 'application/xhtml+xml');
      const bodyText = [...chapter.querySelectorAll('body p')].map((paragraph) => paragraph.textContent ?? '').join(' ');
      expect(bodyText).toContain('42');
    }
  });

  it('removes an aligned repeated header without deleting a matching label in another column', async () => {
    pdf.pages = [1, 2, 3].map((n) => n === 1
      ? [`Title ${n}`, `Body ${n}`, 'Resumo', 'Resumo']
      : [`Title ${n}`, `Body ${n}`, 'Resumo']);
    pdf.positionsByPage = {
      1: { 2: [500, 750], 3: [150, 750] },
      2: { 2: [500, 750] },
      3: { 2: [500, 750] },
    };

    const zip = await open(await convertPdfToEpub(input()));

    for (const n of [1, 2, 3]) {
      const chapter = new DOMParser().parseFromString(await text(zip, `OEBPS/chapter${n}.xhtml`), 'application/xhtml+xml');
      const heading = chapter.querySelector('h1')?.textContent?.trim();
      const bodyText = [...chapter.querySelectorAll('body p')].map((paragraph) => paragraph.textContent ?? '').join(' ');

      expect(heading).toBe(`Title ${n}`);
      expect(bodyText).toBe(n === 1 ? 'Body 1 Resumo' : `Body ${n}`);
    }
  });

  it('keeps a top title when repeated footers share its absolute position on taller pages', async () => {
    pdf.pageHeights = [792, 792, 792, 100];
    pdf.pages = [
      ['Title 1', 'Body 1', 'Resumo'],
      ['Title 2', 'Body 2', 'Resumo'],
      ['Title 3', 'Body 3', 'Resumo'],
      ['Resumo', 'Body 4'],
    ];
    pdf.positionsByPage = {
      1: { 0: [54, 750], 1: [54, 396], 2: [54, 90] },
      2: { 0: [54, 750], 1: [54, 396], 2: [54, 90] },
      3: { 0: [54, 750], 1: [54, 396], 2: [54, 90] },
      4: { 0: [54, 90], 1: [54, 50] },
    };

    const zip = await open(await convertPdfToEpub(input()));

    for (const n of [1, 2, 3]) {
      const footerChapter = new DOMParser().parseFromString(
        await text(zip, `OEBPS/chapter${n}.xhtml`),
        'application/xhtml+xml',
      );
      const bodyText = [...footerChapter.querySelectorAll('body p')].map((paragraph) => paragraph.textContent ?? '').join(' ');
      expect(footerChapter.querySelector('h1')?.textContent).toBe(`Title ${n}`);
      expect(bodyText).toBe(`Body ${n}`);
    }

    const chapter = new DOMParser().parseFromString(await text(zip, 'OEBPS/chapter4.xhtml'), 'application/xhtml+xml');
    expect(chapter.querySelector('h1')?.textContent).toBe('Resumo');
    expect(chapter.querySelector('body p')?.textContent).toBe('Body 4');
  });

  it('does not compare a top page number title against bottom footers on taller pages', async () => {
    pdf.pageHeights = [792, 792, 792, 100];
    pdf.pages = [
      ['Title 1', 'Body 1', 'Page 1'],
      ['Title 2', 'Body 2', 'Page 2'],
      ['Title 3', 'Body 3', 'Page 3'],
      ['Page 4', 'Body 4'],
    ];
    pdf.positionsByPage = {
      1: { 0: [54, 750], 1: [54, 396], 2: [54, 90] },
      2: { 0: [54, 750], 1: [54, 396], 2: [54, 90] },
      3: { 0: [54, 750], 1: [54, 396], 2: [54, 90] },
      4: { 0: [54, 90], 1: [54, 50] },
    };

    const zip = await open(await convertPdfToEpub(input()));

    for (const n of [1, 2, 3]) {
      const footerChapter = new DOMParser().parseFromString(await text(zip, `OEBPS/chapter${n}.xhtml`), 'application/xhtml+xml');
      const bodyText = [...footerChapter.querySelectorAll('body p')].map((paragraph) => paragraph.textContent ?? '').join(' ');

      expect(footerChapter.querySelector('h1')?.textContent).toBe(`Title ${n}`);
      expect(bodyText).toBe(`Body ${n}`);
      expect(footerChapter.querySelector('body')?.textContent).not.toContain(`Page ${n}`);
    }

    const chapter = new DOMParser().parseFromString(await text(zip, 'OEBPS/chapter4.xhtml'), 'application/xhtml+xml');

    expect(chapter.querySelector('h1')?.textContent).toBe('Page 4');
    expect(chapter.querySelector('body p')?.textContent).toBe('Body 4');
  });

  it('keeps left-aligned table values when right-aligned page numbers share their row', async () => {
    const pageNumbers = [41, 42, 43];
    pdf.positions = { '42': [54, 36], 'Page 41': [540, 36], 'Page 42': [540, 36], 'Page 43': [540, 36] };
    pdf.pages = pageNumbers.map((pageNumber, index) => [`Title ${index + 1}`, `Body ${index + 1}`, '42', `Page ${pageNumber}`]);

    const zip = await open(await convertPdfToEpub(input()));

    for (const [index, pageNumber] of pageNumbers.entries()) {
      const chapter = new DOMParser().parseFromString(await text(zip, `OEBPS/chapter${index + 1}.xhtml`), 'application/xhtml+xml');
      const bodyText = [...chapter.querySelectorAll('body p')].map((paragraph) => paragraph.textContent ?? '').join(' ');
      expect(bodyText).toBe(`Body ${index + 1} 42`);
      expect(bodyText).not.toContain(`Page ${pageNumber}`);
    }
  });

  it.each([
    ['labelled', ['Page 1', 'Page 2', 'Page 3'], 12],
    ['set smaller than the body text', ['1', '2', '3'], 8],
  ])('removes top page numbers that are %s', async (_, numbers, size) => {
    pdf.sizes = Object.fromEntries(numbers.map((number) => [number, size]));
    pdf.pages = numbers.map((number, i) => [number, `Title ${i}`, `Body ${i}`]);

    const zip = await open(await convertPdfToEpub(input()));

    for (const i of [0, 1, 2]) {
      expect(await text(zip, `OEBPS/chapter${i + 1}.xhtml`)).toContain(`<h1>Title ${i}</h1>`);
    }
  });

  it.each([
    ['set larger than the body text', 24],
    ['at the body size', 12],
  ])('keeps a lone "Page 3" title %s', async (_, size) => {
    pdf.sizes = { 'Page 3': size };
    pdf.pages = [['Page 3', 'Body text']];

    const zip = await open(await convertPdfToEpub(input()));

    expect(await text(zip, 'OEBPS/chapter1.xhtml')).toContain('<h1>Page 3</h1>');
  });

  it('does not count larger headings as evidence against a body-sized one', async () => {
    pdf.sizes = { 'Page 1': 24, 'Page 2': 24 };
    pdf.pages = [1, 2, 3].map((n) => [`Page ${n}`, `Body ${n}`]);

    const zip = await open(await convertPdfToEpub(input()));

    for (const n of [1, 2, 3]) {
      expect(await text(zip, `OEBPS/chapter${n}.xhtml`)).toContain(`<h1>Page ${n}</h1>`);
    }
  });

  it('keeps the right column in the body when both columns start at the same height', async () => {
    pdf.positions = {
      'Left column first line': [54, 750],
      'Right column first line': [320, 750],
      'Left column second line': [54, 730],
      'Right column second line': [320, 730],
    };
    pdf.pages = [['Left column first line', 'Left column second line', 'Right column first line', 'Right column second line']];

    const zip = await open(await convertPdfToEpub(input()));
    const chapter = await text(zip, 'OEBPS/chapter1.xhtml');

    expect(chapter).toContain('<h1>Left column first line</h1>');
    expect(chapter).toContain('<p>Left column second line Right column first line Right column second line</p>');
  });

  it('keeps the order of right-to-left runs, which go down in x', async () => {
    pdf.positions = { 'שלום': [300, 750], 'עולם': [270, 750] };
    pdf.pages = [['שלום', 'עולם', 'Body text']];

    const zip = await open(await convertPdfToEpub(input()));

    expect(await text(zip, 'OEBPS/chapter1.xhtml')).toContain('<h1>שלום עולם</h1>');
  });

  it('takes the heading from the column pdf.js delivers first, the right one in right-to-left pages', async () => {
    pdf.positions = {
      'עמודה ימנית ראשונה': [320, 750],
      'עמודה ימנית שנייה': [320, 730],
      'עמודה שמאלית ראשונה': [54, 750],
      'עמודה שמאלית שנייה': [54, 730],
    };
    pdf.pages = [['עמודה ימנית ראשונה', 'עמודה ימנית שנייה', 'עמודה שמאלית ראשונה', 'עמודה שמאלית שנייה']];

    const zip = await open(await convertPdfToEpub(input()));

    expect(await text(zip, 'OEBPS/chapter1.xhtml')).toContain('<h1>עמודה ימנית ראשונה</h1>');
  });

  it.each([
    ['right-to-left', ['ימין ראשונה', 'ימין שנייה', 'שמאל ראשונה', 'שמאל שנייה'], 320, 54],
    ['left-to-right', ['Left first', 'Left second', 'Right first', 'Right second'], 54, 320],
  ])('keeps the %s reading order when the second column starts higher than the first', async (_, lines, firstX, secondX) => {
    pdf.positions = {
      [lines[0]]: [firstX, 730],
      [lines[1]]: [firstX, 710],
      [lines[2]]: [secondX, 750],
      [lines[3]]: [secondX, 730],
    };
    pdf.pages = [lines];

    const zip = await open(await convertPdfToEpub(input()));
    const chapter = await text(zip, 'OEBPS/chapter1.xhtml');

    expect(chapter).toContain(`<h1>${lines[0]}</h1>`);
    expect(chapter).toContain(`<p>${lines.slice(1).join(' ')}</p>`);
  });

  it('uses the generic heading when the runs of the first line are interleaved with another line', async () => {
    pdf.positions = { 'first run': [54, 750], 'second run': [54, 700], 'third run': [110, 750] };
    pdf.pages = [['first run', 'second run', 'third run']];

    const zip = await open(await convertPdfToEpub(input()));
    const chapter = await text(zip, 'OEBPS/chapter1.xhtml');

    expect(chapter).toContain('<h1>Page 1</h1>');
    expect(chapter).toContain('<p>first run second run third run</p>');
  });

  it('keeps a standalone number that appears in page content', async () => {
    pdf.pages = [['Chapter title', 'Body text', '42', 'Footer note']];

    const zip = await open(await convertPdfToEpub(input()));

    expect(await text(zip, 'OEBPS/chapter1.xhtml')).toContain('<p>Body text 42 Footer note</p>');
  });

  it('escapes text that would break the XML of the book', async () => {
    pdf.pages = [['if a < b && b > c']];
    const file = new File(['%PDF-1.7'], 'Q&A <draft>.pdf', { type: 'application/pdf' });

    const zip = await open(await convertPdfToEpub(file));

    expect(await text(zip, 'OEBPS/chapter1.xhtml')).toContain('<h1>if a &lt; b &amp;&amp; b &gt; c</h1>');
    expect(await text(zip, 'OEBPS/content.opf')).toContain('<dc:title>Q&amp;A &lt;draft&gt;</dc:title>');
    expect(await text(zip, 'OEBPS/toc.ncx')).toContain('<text>Q&amp;A &lt;draft&gt;</text>');
  });

  it('drops control characters that XML does not allow', async () => {
    pdf.pages = [['a\u0000b\u000Bc']];

    const zip = await open(await convertPdfToEpub(input()));

    expect(await text(zip, 'OEBPS/chapter1.xhtml')).toContain('<h1>abc</h1>');
  });

  it('does not sign the book as another app', async () => {
    const zip = await open(await convertPdfToEpub(input()));

    expect(await text(zip, 'OEBPS/content.opf')).toContain('<dc:creator>Converted by Virki</dc:creator>');
  });

  it('reports progress page by page and closes the PDF', async () => {
    const seen: number[] = [];

    await convertPdfToEpub(input(), { progress: (p) => seen.push(p) });

    expect(seen).toEqual([0.5, 1]);
    expect(pdf.destroyed).toBe(1);
    expect(pdf.workerSrc).toContain('pdf.worker');
  });

  it('stops when cancelled', async () => {
    const controller = new AbortController();
    controller.abort();

    await expect(convertPdfToEpub(input(), { signal: controller.signal })).rejects.toThrow();
    expect(pdf.destroyed).toBe(1);
  });
});

describe('pdf-to-epub tool', () => {
  const config = async () => {
    await import('./index');
    return vkToolConfigs().find((c) => c.id === 'pdf-to-epub')!;
  };
  const ctx = { signal: new AbortController().signal, progress: () => {} };

  it('takes PDFs and has no options, like the original', async () => {
    const { template, category, options, accept } = await config();
    expect([template, category, options]).toEqual(['arquivos', 'PDF', []]);
    expect(accept?.ext).toEqual(['.pdf']);
  });

  it('run returns the epub', async () => {
    const { run } = await config();

    const result = await run({ id: 'f1', file: input() }, {}, ctx);

    expect(result).toMatchObject({ id: 'f1', status: 'ok', name: 'My Book.epub' });
  });

  it('run asks for the password of a locked PDF, and says when it is wrong', async () => {
    pdf.failure = Object.assign(new Error('No password given'), { name: 'PasswordException' });
    const { run } = await config();

    expect(await run({ id: 'f1', file: input() }, {}, ctx)).toEqual({ id: 'f1', status: 'locked' });
    expect(await run({ id: 'f1', file: input(), password: 'nope' }, {}, ctx))
      .toEqual({ id: 'f1', status: 'locked', error: { code: 'wrong-password' } });
    expect(pdf.passwords).toEqual([undefined, 'nope']);
  });

  it('run explains a broken PDF', async () => {
    pdf.failure = Object.assign(new Error('Invalid PDF structure.'), { name: 'InvalidPDFException' });
    const { run, errors } = await config();

    const result = await run({ id: 'f1', file: input() }, {}, ctx);

    expect(result).toMatchObject({ status: 'error', error: { code: 'bad-pdf' } });
    expect(errors).toContain('bad-pdf');
  });
});

describe('convertPdfToEpub: review fixes', () => {
  const ctx = { signal: new AbortController().signal, progress: () => {} };

  it('writes well-formed XML that keeps accents, CJK and emoji', async () => {
    pdf.pages = [['Ação é útil & <rápida> 漢字 😀\u0000\uFFFE']];

    const zip = await open(await convertPdfToEpub(new File(['%PDF-1.7'], 'Coração & cia.pdf')));

    for (const path of ['META-INF/container.xml', 'OEBPS/content.opf', 'OEBPS/toc.ncx', 'OEBPS/chapter1.xhtml']) {
      const doc = new DOMParser().parseFromString(await text(zip, path), 'application/xml');
      expect([path, doc.querySelector('parsererror')?.textContent]).toEqual([path, undefined]);
    }
    expect(await text(zip, 'OEBPS/chapter1.xhtml')).toContain('<h1>Ação é útil &amp; &lt;rápida&gt; 漢字 😀</h1>');
  });

  it('writes the language and page headings it is given', async () => {
    pdf.pages = [['Introduction'], ['']];
    const zip = await open(await convertPdfToEpub(input(), { language: 'pt', pageTitle: (n) => `Página ${n}` }));

    expect(await text(zip, 'OEBPS/content.opf')).toContain('<dc:language>pt</dc:language>');
    expect(await text(zip, 'OEBPS/toc.ncx')).toContain('<text>Página 2</text>');
    expect(await text(zip, 'OEBPS/chapter2.xhtml')).toContain('<title>Página 2</title>');
    expect(await text(zip, 'OEBPS/chapter2.xhtml')).toContain('<h1>Página 2</h1>');
  });

  it('prefers the language the PDF itself declares', async () => {
    pdf.language = 'fr-FR';

    const zip = await open(await convertPdfToEpub(input(), { language: 'pt' }));

    expect(await text(zip, 'OEBPS/content.opf')).toContain('<dc:language>fr-FR</dc:language>');
  });

  it('run writes the book in the language of the app', async () => {
    await import('./index');
    // The real plugin and the real pt.yml.
    const { i18nPlugin, loadLocaleMessages } = await import('@/plugins/i18n.plugin');
    const app = createApp({}).use(i18nPlugin);
    const i18n = app.config.globalProperties.$i18n as { locale: string };
    await loadLocaleMessages('pt');
    i18n.locale = 'pt';
    const { run } = vkToolConfigs().find((c) => c.id === 'pdf-to-epub')!;

    const result = await run({ id: 'f1', file: input() }, {}, ctx);
    i18n.locale = 'en';

    const zip = await open(result.blob!);
    expect(await text(zip, 'OEBPS/content.opf')).toContain('<dc:language>pt</dc:language>');
    expect(await text(zip, 'OEBPS/chapter1.xhtml')).toContain('<h1>Hello</h1>');
  });

  it('adds .epub to a PDF whose name has no extension', async () => {
    const epub = await convertPdfToEpub(new File(['%PDF-1.7'], 'livro', { type: 'application/pdf' }));

    expect(epub.name).toBe('livro.epub');
  });

  it('run says a scanned PDF has no text, instead of handing over an empty book', async () => {
    pdf.pages = [['', ' '], []];
    await import('./index');
    const { run, errors } = vkToolConfigs().find((c) => c.id === 'pdf-to-epub')!;

    const result = await run({ id: 'f1', file: input() }, {}, ctx);

    expect(result).toMatchObject({ status: 'error', error: { code: 'no-text' } });
    expect(errors).toContain('no-text');
  });
});
