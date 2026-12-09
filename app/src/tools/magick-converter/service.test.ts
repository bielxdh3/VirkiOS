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

  it('writes the lossy and the other formats with the right size', async () => {
    for (const format of ['jpg', 'webp', 'gif', 'dds'] as const) {
      const out = (await convertWithMagick(bmp(), { outputFormat: format, wasm })) as File;
      const image = rgba(new Uint8Array(await out.arrayBuffer()), OUTPUT_FORMATS[format].format);
      expect([format, image.width, image.height]).toEqual([format, 2, 2]);
    }
  });

  it('says so when the file is already in the chosen format', async () => {
    expect(await convertWithMagick(bmp(), { outputFormat: 'bmp', wasm })).toBe('same');
  });

  it('refuses a file that is not an image', async () => {
    await expect(convertWithMagick(new File(['definitely not an image'], 'x.tif'), { outputFormat: 'png', wasm })).rejects.toBeInstanceOf(UnreadableImageError);
  });
});
