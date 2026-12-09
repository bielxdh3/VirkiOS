import { beforeAll, describe, expect, it } from 'vitest';
import { decodeJxl, encodeJxl, setCodecSources } from './codec';
import { UnreadableImageError, convertJxl, isJxl } from './service';
import type { Raster } from './service';

const { readFileSync } = globalThis.process.getBuiltinModule('node:fs');
const { createRequire } = globalThis.process.getBuiltinModule('node:module');
const require = createRequire(import.meta.url);

// The test environment is Node, which has no ImageData; the browser has it natively.
globalThis.ImageData ??= class {
  constructor(public data: Uint8ClampedArray, public width: number, public height: number) {}
} as unknown as typeof ImageData;

function wasm(path: string): ArrayBuffer {
  const bytes = readFileSync(require.resolve(`@jsquash/jxl/${path}`));
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
}

function checker(width: number, height: number) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    const on = (i + Math.floor(i / width)) % 2 === 0;
    data.set(on ? [220, 40, 40, 255] : [20, 120, 230, 128], i * 4);
  }
  return new ImageData(data, width, height);
}

// A canvas-free stand-in: "PNG" files here are just the raw pixels with a 1-byte marker.
const fakeRaster: Raster = {
  read: async (file) => {
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (bytes[0] !== 0x50) {
      throw new Error('not an image');
    }
    return checker(8, 8);
  },
  write: async (image, mime) => new Blob([new Uint8Array([0x50]), image.data], { type: mime }),
};

beforeAll(() => {
  setCodecSources({ decoder: { wasmBinary: wasm('codec/dec/jxl_dec.wasm') }, encoder: { wasmBinary: wasm('codec/enc/jxl_enc.wasm') } });
});

describe('JPEG XL codec', () => {
  it('lossless round trip keeps every pixel, alpha included', async () => {
    const image = checker(16, 9);
    const jxl = await encodeJxl(image, 100);
    expect([jxl[0], jxl[1]]).toEqual([0xFF, 0x0A]);
    const back = await decodeJxl(jxl.buffer as ArrayBuffer);
    expect([back.width, back.height]).toEqual([16, 9]);
    expect([...back.data]).toEqual([...image.data]);
  }, 30_000);

  it('lossy quality makes a smaller file than lossless', async () => {
    // A photo-like picture (gradient plus deterministic noise); a flat checkerboard is tiny even when lossless.
    const width = 96;
    const data = new Uint8ClampedArray(width * width * 4);
    let seed = 7;
    for (let i = 0; i < width * width; i++) {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      const noise = seed % 40;
      const x = i % width;
      const y = Math.floor(i / width);
      data.set([x * 2 + noise, y * 2 + noise, 128 + noise, 255], i * 4);
    }
    const image = new ImageData(data, width, width);
    expect((await encodeJxl(image, 50)).byteLength).toBeLessThan((await encodeJxl(image, 100)).byteLength);
  }, 30_000);
});

describe('convertJxl', () => {
  it('turns a PNG into a .jxl file', async () => {
    const png = new File([new Uint8Array([0x50, 1, 2])], 'foto.png', { type: 'image/png' });
    const out = await convertJxl(png, { outputFormat: 'jxl', quality: 90 }, fakeRaster);
    expect(out).toBeInstanceOf(File);
    const file = out as File;
    expect(file.name).toBe('foto.jxl');
    expect(file.type).toBe('image/jxl');
    expect(await isJxl(file)).toBe(true);
  }, 30_000);

  it('turns a .jxl file into PNG through the decoder', async () => {
    const jxl = new File([await encodeJxl(checker(8, 8), 100)], 'foto.jxl');
    const out = (await convertJxl(jxl, { outputFormat: 'png', quality: 90 }, fakeRaster)) as File;
    expect(out.name).toBe('foto.png');
    expect(out.type).toBe('image/png');
    expect(out.size).toBe(1 + 8 * 8 * 4);
  }, 30_000);

  it('says "same" when the file already has the chosen format', async () => {
    const jxl = new File([await encodeJxl(checker(2, 2), 100)], 'a.jxl');
    expect(await convertJxl(jxl, { outputFormat: 'jxl', quality: 90 }, fakeRaster)).toBe('same');
    expect(await convertJxl(new File([new Uint8Array([0x50])], 'a.png', { type: 'image/png' }), { outputFormat: 'png', quality: 90 }, fakeRaster)).toBe('same');
  }, 30_000);

  it('throws UnreadableImageError for a broken file', async () => {
    const bad = new File([new Uint8Array([0xFF, 0x0A, 0, 0, 0])], 'x.jxl');
    await expect(convertJxl(bad, { outputFormat: 'png', quality: 90 }, fakeRaster)).rejects.toBeInstanceOf(UnreadableImageError);
  }, 30_000);
});
