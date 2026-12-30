import { ImageMagick, MagickFormat, ResourceLimits } from '@imagemagick/magick-wasm';
import { describe, expect, it } from 'vitest';
import { convertWithMagick } from './service';

const { readFileSync } = globalThis.process.getBuiltinModule('node:fs');
const { createRequire } = globalThis.process.getBuiltinModule('node:module');
const require = createRequire(import.meta.url);
const wasm = new Uint8Array(readFileSync(require.resolve('@imagemagick/magick-wasm/magick.wasm')));

/** A BMP of the given size, all red. */
function bmp(width: number, height: number): File {
  const row = Math.ceil((width * 3) / 4) * 4;
  const data = new Uint8Array(row * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      data[y * row + x * 3 + 2] = 255;
    }
  }
  const header = new Uint8Array(54);
  const v = new DataView(header.buffer);
  header.set([0x42, 0x4D]);
  v.setUint32(2, 54 + data.length, true);
  v.setUint32(10, 54, true);
  v.setUint32(14, 40, true);
  v.setInt32(18, width, true);
  v.setInt32(22, height, true);
  v.setUint16(26, 1, true);
  v.setUint16(28, 24, true);
  v.setUint32(34, data.length, true);
  return new File([header, data], 'photo.bmp');
}

const sizeOf = async (file: File) => ImageMagick.read(new Uint8Array(await file.arrayBuffer()), (image) => ({ width: image.width, height: image.height }));

describe('magick-converter regressions (found in review)', () => {
  it('does not remember a failed start: the next file can still be converted', async () => {
    await expect(
      convertWithMagick(bmp(2, 1), { outputFormat: 'png', wasm: new Uint8Array([1, 2, 3]) }),
    ).rejects.toThrow('Invalid ImageMagick WebAssembly binary');
    const out = await convertWithMagick(bmp(2, 1), { outputFormat: 'png', wasm });
    expect(out).not.toBe('same');
  });

  it('turns a photo the way its orientation tag says, so formats without the tag are not left sideways', async () => {
    // A 2x1 JPEG with an EXIF "rotate 90 degrees" tag (Orientation 6): it is meant to be seen as 1x2.
    const plain = ImageMagick.read(new Uint8Array(await bmp(2, 1).arrayBuffer()), (image) => image.write(MagickFormat.Jpeg, (data) => data.slice()));
    const exif = [
      0xFF, 0xE1, 0x00, 0x22, 0x45, 0x78, 0x69, 0x66, 0x00, 0x00, // APP1, length, "Exif\0\0"
      0x49, 0x49, 0x2A, 0x00, 0x08, 0x00, 0x00, 0x00, // little-endian TIFF header, first IFD at 8
      0x01, 0x00, 0x12, 0x01, 0x03, 0x00, 0x01, 0x00, 0x00, 0x00, 0x06, 0x00, 0x00, 0x00, // one entry: Orientation = 6
      0x00, 0x00, 0x00, 0x00, // no next IFD
    ];
    const jpg = new Uint8Array([0xFF, 0xD8, ...exif, ...plain.slice(2)]);
    const out = (await convertWithMagick(new File([jpg], 'phone.jpg'), { outputFormat: 'bmp', wasm })) as File;
    expect(await sizeOf(out)).toEqual({ width: 1, height: 2 });
  });

  it('limits the size of the pictures it opens, so a tiny file declaring a giant picture cannot eat the memory', async () => {
    await convertWithMagick(bmp(2, 1), { outputFormat: 'png', wasm });
    expect(ResourceLimits.width).toBeLessThanOrEqual(30_000n);
    expect(ResourceLimits.height).toBeLessThanOrEqual(30_000n);
    expect(ResourceLimits.area).toBeLessThanOrEqual(400_000_000n);
  });
});
