import { ImageMagick, MagickFormat } from '@imagemagick/magick-wasm';
import { describe, expect, it } from 'vitest';
import { OUTPUT_FORMATS, UnreadableImageError, convertWithMagick } from './service';
import type { MagickOutput } from './service';

const { readFileSync } = globalThis.process.getBuiltinModule('node:fs');
const { createRequire } = globalThis.process.getBuiltinModule('node:module');
const require = createRequire(import.meta.url);
const wasm = new Uint8Array(readFileSync(require.resolve('@imagemagick/magick-wasm/magick.wasm')));

// A 2x2 BMP: red, green / blue, white.
function bmp(): File {
  const rowBottom = [255, 0, 0, 255, 255, 255, 0, 0]; // blue, white (+ 2 bytes padding)
  const rowTop = [0, 0, 255, 0, 255, 0, 0, 0]; // red, green (+ padding)
  const data = [...rowBottom, ...rowTop];
  const header = new Uint8Array(54);
  const v = new DataView(header.buffer);
  header.set([0x42, 0x4D]);
  v.setUint32(2, 54 + data.length, true);
  v.setUint32(10, 54, true);
  v.setUint32(14, 40, true);
  v.setInt32(18, 2, true);
  v.setInt32(22, 2, true);
  v.setUint16(26, 1, true);
  v.setUint16(28, 24, true);
  v.setUint32(34, data.length, true);
  return new File([header, new Uint8Array(data)], 'sample.bmp');
}

function noisyBmp(): File {
  const width = 64;
  const height = 64;
  const pixels = new Uint8Array(width * height * 3);
  let state = 0x12345678;
  for (let i = 0; i < pixels.length; i++) {
    state = (Math.imul(state, 1_664_525) + 1_013_904_223) >>> 0;
    pixels[i] = state >>> 24;
  }
  const header = new Uint8Array(54);
  const view = new DataView(header.buffer);
  header.set([0x42, 0x4D]);
  view.setUint32(2, header.length + pixels.length, true);
  view.setUint32(10, header.length, true);
  view.setUint32(14, 40, true);
  view.setInt32(18, width, true);
  view.setInt32(22, height, true);
  view.setUint16(26, 1, true);
  view.setUint16(28, 24, true);
  view.setUint32(34, pixels.length, true);
  return new File([header, pixels], 'lane-a-noisy.bmp');
}

function rgba(bytes: Uint8Array, format?: MagickFormat) {
  const read = (image: Parameters<Parameters<typeof ImageMagick.read>[1]>[0]) => ({
    width: image.width,
    height: image.height,
    pixels: image.getPixels((p) => Array.from(p.toByteArray(0, 0, image.width, image.height, 'RGBA')!)),
  });
  return format ? ImageMagick.read(bytes, format, read) : ImageMagick.read(bytes, read);
}

const LOSSLESS: MagickOutput[] = ['png', 'tiff', 'tga', 'pcx', 'psd'];
const EXPECTED = [255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255, 255, 255, 255, 255];

describe('convertWithMagick', () => {
  it('reads the test BMP the way the test expects', async () => {
    const out = (await convertWithMagick(bmp(), { outputFormat: 'png', wasm })) as File;
    const image = rgba(new Uint8Array(await out.arrayBuffer()));
    expect(image.width).toBe(2);
    expect(image.pixels).toEqual(EXPECTED);
  });

  for (const format of LOSSLESS) {
    it(`converts to ${format} and the pixels survive`, async () => {
      const out = (await convertWithMagick(bmp(), { outputFormat: format, wasm })) as File;
      expect(out.name).toBe(`sample.${format}`);
      const image = rgba(new Uint8Array(await out.arrayBuffer()), OUTPUT_FORMATS[format].format);
      expect(image.pixels).toEqual(EXPECTED);
    });
  }

  it('writes BMP from another format and preserves every pixel', async () => {
    const png = (await convertWithMagick(bmp(), { outputFormat: 'png', wasm })) as File;
    const out = (await convertWithMagick(png, { outputFormat: 'bmp', wasm })) as File;
    const image = await rgba(new Uint8Array(await out.arrayBuffer()), OUTPUT_FORMATS.bmp.format);
    expect(out.name).toBe('sample.bmp');
    expect(out.type).toBe('image/bmp');
    expect(image.pixels).toEqual(EXPECTED);
  });

  it('writes the lossy and the other formats with the right size', async () => {
    for (const format of ['jpg', 'webp', 'gif', 'dds'] as const) {
      const out = (await convertWithMagick(bmp(), { outputFormat: format, wasm })) as File;
      const image = rgba(new Uint8Array(await out.arrayBuffer()), OUTPUT_FORMATS[format].format);
      expect([format, image.width, image.height]).toEqual([format, 2, 2]);
    }
  });

  for (const format of ['jpg', 'webp'] as const) {
    it(`quality changes the parsed ${format.toUpperCase()} output`, async () => {
      const source = noisyBmp();
      const original = await rgba(new Uint8Array(await source.arrayBuffer()), MagickFormat.Bmp);
      const low = (await convertWithMagick(source, { outputFormat: format, quality: 10, wasm })) as File;
      const high = (await convertWithMagick(source, { outputFormat: format, quality: 100, wasm })) as File;
      const lowImage = await rgba(new Uint8Array(await low.arrayBuffer()), OUTPUT_FORMATS[format].format);
      const highImage = await rgba(new Uint8Array(await high.arrayBuffer()), OUTPUT_FORMATS[format].format);
      const error = (pixels: number[]) => pixels.reduce((sum, value, i) => sum + Math.abs(value - original.pixels[i]), 0) / pixels.length;

      expect([lowImage.width, lowImage.height, highImage.width, highImage.height]).toEqual([64, 64, 64, 64]);
      expect(low.size).toBeLessThan(high.size);
      expect(error(highImage.pixels)).toBeLessThan(error(lowImage.pixels));
    }, 60_000);
  }

  it('says so when the file is already in the chosen format', async () => {
    expect(await convertWithMagick(bmp(), { outputFormat: 'bmp', wasm })).toBe('same');
  });

  it('refuses a file that is not an image', async () => {
    await expect(convertWithMagick(new File(['definitely not an image'], 'x.tif'), { outputFormat: 'png', wasm })).rejects.toBeInstanceOf(UnreadableImageError);
  });
});
