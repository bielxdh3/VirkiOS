// DjVu to PDF or PNG pictures in the browser. DjVu is read and drawn by djvu-rs (MIT, pure Rust compiled to WebAssembly,
// https://github.com/matyushkin/djvu-rs); the pages become PNGs (png.ts), which go into a PDF with pdf-lib or into a ZIP.
import init, { WasmDocument } from 'djvu-rs';
import { zipSync } from 'fflate';
import { PDFDocument } from 'pdf-lib';
import { encodePng } from './png';

export type DjvuOutput = 'pdf' | 'png';

/** The most pixels one page may have (about 6300 x 6300): more would not fit in the browser's memory. */
const MAX_PAGE_PIXELS = 40_000_000;

export class EngineLoadError extends Error {
  constructor(cause: unknown) {
    super('engine failed to start', { cause });
    this.name = 'EngineLoadError';
  }
}

export class PageTooBigError extends Error {
  constructor() {
    super('page too big');
    this.name = 'PageTooBigError';
  }
}

export class UnreadableDjvuError extends Error {
  constructor(cause: unknown) {
    super('unreadable djvu', { cause });
    this.name = 'UnreadableDjvuError';
  }
}

export interface ConvertDjvuOptions {
  output: DjvuOutput;
  /** Resolution the pages are drawn at. */
  dpi: number;
  /**
   * Where the engine (djvu_rs_bg.wasm) is: its address in the browser, or the bytes in Node. Always given by the caller:
   * the package finds its own file with `new URL(..., import.meta.url)`, which comes out as `undefined` once the
   * development server pre-bundles it.
   */
  wasm?: string | Uint8Array;
  signal?: AbortSignal;
  progress?: (fraction: number) => void;
}

let ready: Promise<unknown> | null = null;

export async function convertDjvu(file: File, { output, dpi, wasm, signal, progress }: ConvertDjvuOptions): Promise<File> {
  // djvu-rs cannot start twice (it marks itself as started before the wasm arrives), so a failed start stays failed until
  // the page is reloaded; say so, instead of blaming each file.
  ready ??= init(wasm).catch((error) => {
    throw new EngineLoadError(error);
  });
  await ready;
  const base = file.name.replace(/\.[^.]+$/, '');
  let doc: WasmDocument;
  try {
    doc = WasmDocument.from_bytes(new Uint8Array(await file.arrayBuffer()));
  }
  catch (error) {
    throw new UnreadableDjvuError(error);
  }
  try {
    const count = doc.page_count();
    const pdf = output === 'pdf' ? await PDFDocument.create() : null;
    const images: Record<string, Uint8Array> = {};
    for (let i = 0; i < count; i++) {
      signal?.throwIfAborted();
      const page = doc.page(i);
      let png: Uint8Array;
      let width: number;
      let height: number;
      try {
        width = page.width_at(dpi);
        height = page.height_at(dpi);
        if (width * height > MAX_PAGE_PIXELS) {
          throw new PageTooBigError();
        }
        png = encodePng(width, height, page.render(dpi));
      }
      catch (error) {
        throw error instanceof PageTooBigError ? error : new UnreadableDjvuError(error);
      }
      finally {
        page.free();
      }
      if (pdf) {
        const image = await pdf.embedPng(png);
        // Page size in points: the picture was drawn at `dpi` pixels per inch.
        const pdfPage = pdf.addPage([(width * 72) / dpi, (height * 72) / dpi]);
        pdfPage.drawImage(image, { x: 0, y: 0, width: pdfPage.getWidth(), height: pdfPage.getHeight() });
      }
      else {
        images[`${base}-${String(i + 1).padStart(String(count).length, '0')}.png`] = png;
      }
      progress?.((i + 1) / count);
    }
    if (pdf) {
      return new File([(await pdf.save()) as BlobPart], `${base}.pdf`, { type: 'application/pdf' });
    }
    const names = Object.keys(images);
    return names.length === 1
      ? new File([images[names[0]] as BlobPart], names[0], { type: 'image/png' })
      : new File([zipSync(images) as BlobPart], `${base}-pages.zip`, { type: 'application/zip' });
  }
  finally {
    doc.free();
  }
}
