// Adapted from OmniTools (https://github.com/iib0011/omni-tools), MIT License, Copyright (c) 2024 Ibrahima Gaye Coulibaly.
// Origin: src/pages/tools/image/generic/split/service.test.ts
// The original encodes the stubbed canvas with jimp, which Virki does not have: `blankPng` does the same here.
// @vitest-environment jsdom
import { PDFDict, PDFDocument, PDFName, PDFNumber, PDFStream, PageSizes } from 'pdf-lib';
import { afterEach, describe, expect, it, test, vi } from 'vitest';
import { vkToolConfigs } from '@/virki/kit/define-vk-tool';
import { fromPts, splitImagesToPDF, toPts } from './service';
import type { InitialValuesType } from './service';

const { deflateSync, crc32 } = globalThis.process.getBuiltinModule('node:zlib');

/** A fully transparent 8-bit RGBA PNG of the given size. */
function blankPng(width: number, height: number): Uint8Array {
  const chunk = (type: string, data: Uint8Array) => {
    const body = new Uint8Array([...new TextEncoder().encode(type), ...data]);
    const out = new Uint8Array(body.length + 8);
    const view = new DataView(out.buffer);
    view.setUint32(0, data.length);
    out.set(body, 4);
    view.setUint32(body.length + 4, crc32(body));
    return out;
  };
  const header = new Uint8Array(13);
  const view = new DataView(header.buffer);
  view.setUint32(0, width);
  view.setUint32(4, height);
  header.set([8, 6, 0, 0, 0], 8);
  const parts = [
    new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', header),
    chunk('IDAT', new Uint8Array(deflateSync(new Uint8Array(height * (width * 4 + 1))))),
    chunk('IEND', new Uint8Array()),
  ];
  return new Uint8Array(parts.flatMap((p) => Array.from(p)));
}

const values: InitialValuesType = {
  pageFormat: 'A4',
  pxPerSquareQuantity: 1620,
  squareQuantity: 20,
  unitsPerOneSquare: 25.4,
  unitKind: 'mm',
  padding: 5,
};

function stubObjectUrls() {
  URL.createObjectURL ??= () => '';
  URL.revokeObjectURL ??= () => {};
  vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:test');
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
}

function stubBrowser(width: number, height: number) {
  vi.stubGlobal(
    'Image',
    class {
      width = width;
      height = height;
      onload?: () => void;
      set src(_value: string) {
        queueMicrotask(() => this.onload?.());
      }
    },
  );
  stubObjectUrls();
  const createElement = document.createElement.bind(document);
  vi.spyOn(document, 'createElement').mockImplementation((tag: string) => {
    if (tag !== 'canvas') {
      return createElement(tag);
    }
    const canvas = {
      width: 0,
      height: 0,
      getContext: () => ({ drawImage: vi.fn<() => void>() }),
      toBlob(callback: BlobCallback) {
        const bytes = blankPng(canvas.width, canvas.height);
        // The bytes must come back in this realm for pdf-lib.
        callback(Object.assign(new Blob([bytes as BlobPart], { type: 'image/png' }), { arrayBuffer: async () => bytes.buffer }));
      },
    };
    return canvas as unknown as HTMLElement;
  });
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const tile = () => {
  const [pageWidth, pageHeight] = PageSizes.A4;
  const padding = (values.padding * 72) / 25.4;
  const pxPerPt = 1620 / (72 * 20);
  return { width: Math.round((pageWidth - 2 * padding) * pxPerPt), height: Math.round((pageHeight - 2 * padding) * pxPerPt) };
};

describe('splitImagesToPDF', () => {
  test.each([
    ['partial bottom row', 1, 1.25],
    ['partial right column', 1.25, 1],
    ['partial bottom-right corner', 1.25, 1.25],
    ['image smaller than one page', 0.25, 0.25],
    ['complete pages', 2, 2],
  ])('preserves scale for %s', async (_name, columns, rows) => {
    const [pageWidth, pageHeight] = PageSizes.A4;
    const { width: tileWidth, height: tileHeight } = tile();
    stubBrowser(Math.floor(tileWidth * columns), Math.floor(tileHeight * rows));

    const result = await splitImagesToPDF(new File([], 'poster.png'), values);
    expect(result.type).toBe('application/pdf');
    const pdf = await PDFDocument.load(new Uint8Array(await result.arrayBuffer()));
    expect(pdf.getPageCount()).toBe(Math.ceil(columns) * Math.ceil(rows));
    for (const page of pdf.getPages()) {
      expect(page.getSize()).toEqual({ width: pageWidth, height: pageHeight });
      const images = page.node.Resources()!.lookup(PDFName.of('XObject'), PDFDict);
      const image = images.lookup(images.keys()[0], PDFStream);
      // Every PNG must cover the same pixel grid, including blank edge space.
      // Otherwise drawing it across the printable area stretches the remainder.
      expect(image.dict.lookup(PDFName.of('Width'), PDFNumber).asNumber()).toBe(tileWidth);
      expect(image.dict.lookup(PDFName.of('Height'), PDFNumber).asNumber()).toBe(tileHeight);
    }
  });
});

describe('units', () => {
  it('converts to points and back', () => {
    expect(toPts(1, 'in')).toBe(72);
    expect(toPts(25.4, 'mm')).toBeCloseTo(72);
    expect(fromPts(72, 'mm')).toBeCloseTo(25.4);
  });
});

describe('image-to-pdf-pages tool', () => {
  const config = async () => {
    await import('./index');
    return vkToolConfigs().find((c) => c.id === 'image-to-pdf-pages')!;
  };
  const ctx = { signal: new AbortController().signal, progress: () => {} };
  const input = { id: 'f1', file: new File([], 'map.png', { type: 'image/png' }) };

  it('offers the original options and defaults', async () => {
    const { template, category, options } = await config();
    expect([template, category]).toEqual(['arquivos', 'Images']);
    expect(options.map((o) => [o.key, o.default])).toEqual([
      ['pageFormat', 'A4'],
      ['padding', 5],
      ['pxPerSquareQuantity', 1620],
      ['squareQuantity', 20],
      ['unitsPerOneSquare', 25.4],
      ['unitKind', 'mm'],
    ]);
    expect(options[0]).toMatchObject({ kind: 'select', values: Object.keys(PageSizes) });
    expect(options[5]).toMatchObject({ kind: 'segmented', values: ['pt', 'mm', 'in'] });
  });

  it('changing the unit resets the square size and the padding, like the original', async () => {
    const { options } = await config();
    const unitKind = options.find((o) => o.key === 'unitKind')!;

    expect(unitKind.sets?.('in' as never)).toEqual({ unitsPerOneSquare: 1, padding: 0.2 });
    expect(unitKind.sets?.('pt' as never)).toEqual({ unitsPerOneSquare: 72, padding: 14.17 });
  });

  it('run returns the PDF', async () => {
    stubBrowser(100, 100);
    const { run } = await config();

    const result = await run(input, { ...values }, ctx);

    expect(result).toMatchObject({ id: 'f1', status: 'ok' });
    expect(result.name).toMatch(/^map-\d+\.pdf$/);
    expect(result.blob?.type).toBe('application/pdf');
  });

  it.each([
    ['no pixels per square', { pxPerSquareQuantity: null }],
    ['a padding bigger than the page', { padding: 500 }],
    ['no squares', { squareQuantity: 0 }],
  ])('run explains a scale that gives no page (%s)', async (_name, bad) => {
    stubBrowser(100, 100);
    const { run, errors } = await config();

    const result = await run(input, { ...values, ...bad }, ctx);

    expect(result).toMatchObject({ status: 'error', error: { code: 'bad-scale' } });
    expect(errors).toContain('bad-scale');
  });

  it('run explains an image the browser cannot open', async () => {
    vi.stubGlobal(
      'Image',
      class {
        onerror?: (e: unknown) => void;
        set src(_value: string) {
          queueMicrotask(() => this.onerror?.(new Event('error')));
        }
      },
    );
    stubObjectUrls();
    const { run, errors } = await config();

    const result = await run(input, { ...values }, ctx);

    expect(result).toMatchObject({ status: 'error', error: { code: 'bad-image' } });
    expect(errors).toContain('bad-image');
  });
});

describe('image-to-pdf-pages tool: review fixes', () => {
  const config = async () => {
    await import('./index');
    return vkToolConfigs().find((c) => c.id === 'image-to-pdf-pages')!;
  };
  const ctx = { signal: new AbortController().signal, progress: () => {} };

  it('adds .pdf to an image whose name has no extension', async () => {
    stubBrowser(100, 100);

    const result = await splitImagesToPDF(new File([], 'map'), values);

    expect(result.name).toMatch(/^map-\d+\.pdf$/);
  });

  it('run refuses a scale that makes too many pages, before drawing any of them', async () => {
    const { width, height } = tile();
    stubBrowser(width * 501, height);
    const { run, errors } = await config();

    const result = await run({ id: 'f1', file: new File([], 'map.png') }, { ...values }, ctx);

    expect(result).toMatchObject({ status: 'error', error: { code: 'too-many-pages' } });
    expect(errors).toContain('too-many-pages');
    expect(document.createElement).not.toHaveBeenCalledWith('canvas');
  });
});
