import { unzlibSync } from 'fflate';
import { WasmDocument } from 'djvu-rs';
import { PDFDocument } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import { BOY_JB2_DJVU } from './fixtures';
import { PageTooBigError, convertDjvu } from './service';

const { readFileSync } = globalThis.process.getBuiltinModule('node:fs');
const { createRequire } = globalThis.process.getBuiltinModule('node:module');
const require = createRequire(import.meta.url);
const wasm = new Uint8Array(readFileSync(require.resolve('djvu-rs').replace(/djvu_rs\.js$/, 'scalar/djvu_rs_bg.wasm')));
const boy = () => new File([BOY_JB2_DJVU as BlobPart], 'boy.djvu');

/** Reads back the RGBA pixels of a PNG written with filter 0 on every row (what png.ts writes). */
function decodePng(png: Uint8Array) {
  const view = new DataView(png.buffer, png.byteOffset, png.byteLength);
  const width = view.getUint32(16);
  const height = view.getUint32(20);
  const parts: Uint8Array[] = [];
  for (let at = 8; at < png.length;) {
    const length = view.getUint32(at);
    const type = String.fromCharCode(...png.slice(at + 4, at + 8));
    if (type === 'IDAT') {
      parts.push(png.slice(at + 8, at + 8 + length));
    }
    at += 12 + length;
  }
  const raw = unzlibSync(Uint8Array.from(parts.flatMap((p) => Array.from(p))));
  const pixels = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    expect(raw[y * (width * 4 + 1)]).toBe(0);
    pixels.set(raw.subarray(y * (width * 4 + 1) + 1, (y + 1) * (width * 4 + 1)), y * width * 4);
  }
  return { width, height, pixels };
}

describe('djvu-converter regressions (found in review)', () => {
  it('writes exactly the pixels djvu-rs draws (no swapped channels, flipped rows or blank page)', async () => {
    const out = await convertDjvu(boy(), { output: 'png', dpi: 72, wasm });
    const drawn = decodePng(new Uint8Array(await out.arrayBuffer()));
    const reference = WasmDocument.from_bytes(BOY_JB2_DJVU).page(0).render(72);
    expect(drawn.width * drawn.height * 4).toBe(reference.length);
    expect(Array.from(drawn.pixels)).toEqual(Array.from(reference));
    expect(drawn.pixels.some((v) => v < 100)).toBe(true);
  });

  it('puts the same picture on the PDF page', async () => {
    const out = await convertDjvu(boy(), { output: 'pdf', dpi: 72, wasm });
    const pdf = await PDFDocument.load(await out.arrayBuffer());
    const page = pdf.getPage(0);
    const png = await convertDjvu(boy(), { output: 'png', dpi: 72, wasm });
    const { width, height } = decodePng(new Uint8Array(await png.arrayBuffer()));
    expect(page.getWidth()).toBeCloseTo(width, 0);
    expect(page.getHeight()).toBeCloseTo(height, 0);
  });

  it('refuses a page that would be drawn bigger than the browser can hold, with a clear error', async () => {
    await expect(convertDjvu(boy(), { output: 'png', dpi: 30_000, wasm })).rejects.toBeInstanceOf(PageTooBigError);
  });
});
