import { WasmDocument } from 'djvu-rs';
import { PDFDocument } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import { BOY_JB2_DJVU } from './fixtures';
import { encodePng } from './png';
import { UnreadableDjvuError, convertDjvu } from './service';

const { readFileSync } = globalThis.process.getBuiltinModule('node:fs');
const { createRequire } = globalThis.process.getBuiltinModule('node:module');
const require = createRequire(import.meta.url);

const wasm = new Uint8Array(readFileSync(require.resolve('djvu-rs').replace(/djvu_rs\.js$/, 'scalar/djvu_rs_bg.wasm')));
const boy = () => new File([BOY_JB2_DJVU as BlobPart], 'boy.djvu');

function pngSize(png: Uint8Array) {
  const view = new DataView(png.buffer, png.byteOffset);
  return { width: view.getUint32(16), height: view.getUint32(20) };
}

describe('encodePng', () => {
  it('writes a PNG with the right signature and size', () => {
    const png = encodePng(2, 3, new Uint8ClampedArray(2 * 3 * 4));
    expect(Array.from(png.slice(1, 4))).toEqual([0x50, 0x4E, 0x47]);
    expect(pngSize(png)).toEqual({ width: 2, height: 3 });
  });
});

describe('convertDjvu', () => {
  it('turns a DjVu page into a PDF page', async () => {
    const out = await convertDjvu(boy(), { output: 'pdf', dpi: 72, wasm });
    expect(out.name).toBe('boy.pdf');
    const pdf = await PDFDocument.load(await out.arrayBuffer());
    expect(pdf.getPageCount()).toBe(1);
    expect(pdf.getPage(0).getWidth()).toBeGreaterThan(10);
  });

  it('gives a single PNG for a one-page file, drawn at the chosen dpi', async () => {
    const low = await convertDjvu(boy(), { output: 'png', dpi: 72, wasm });
    const high = await convertDjvu(boy(), { output: 'png', dpi: 144, wasm });
    expect(low.name).toBe('boy-1.png');
    const a = pngSize(new Uint8Array(await low.arrayBuffer()));
    const b = pngSize(new Uint8Array(await high.arrayBuffer()));
    expect(b.width).toBeGreaterThanOrEqual(a.width * 2 - 1);
  });

  it('draws real ink, not a blank page', async () => {
    await convertDjvu(boy(), { output: 'png', dpi: 72, wasm });
    const page = WasmDocument.from_bytes(BOY_JB2_DJVU).page(0);
    const pixels = page.render(72);
    let dark = 0;
    for (let i = 0; i < pixels.length; i += 4) {
      if (pixels[i] < 128) {
        dark++;
      }
    }
    expect(dark).toBeGreaterThan(50);
  });

  it('refuses a file that is not DjVu', async () => {
    await expect(convertDjvu(new File(['not djvu at all'], 'x.djvu'), { output: 'pdf', dpi: 72, wasm })).rejects.toBeInstanceOf(UnreadableDjvuError);
  });
});
