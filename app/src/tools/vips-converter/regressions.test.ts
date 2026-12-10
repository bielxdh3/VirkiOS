import Vips from 'wasm-vips';
import { describe, expect, it, vi } from 'vitest';
import { ConversionFailedError, UnreadableImageError, convertWithVips } from './service';
import type { VipsApi } from './service';

// In Node, wasm-vips loads its own wasm files.
const engine = () => Vips() as Promise<VipsApi>;

async function size(file: File) {
  const vips = await engine();
  const image = vips.Image.newFromBuffer(new Uint8Array(await file.arrayBuffer()));
  const out = { width: image.width, height: image.height };
  image.delete();
  return out;
}

describe('vips-converter regressions (found in review)', () => {
  it('does not remember a failed start: the next file can still be converted', async () => {
    const vips = await engine();
    const source = vips.Image.newFromMemory(new Uint8Array([255, 0, 0, 0, 255, 0]), 2, 1, 3, vips.BandFormat.uchar);
    const png = new File([source.writeToBuffer('.png') as BlobPart], 'a.png');
    source.delete();
    let starts = 0;
    const flaky = async () => {
      starts++;
      if (starts === 1) {
        throw new Error('network down');
      }
      return engine();
    };
    await expect(convertWithVips(png, { outputFormat: 'webp', engine: flaky })).rejects.toThrow('network down');
    expect(await convertWithVips(png, { outputFormat: 'webp', engine: flaky })).not.toBe('same');
    expect(starts).toBe(2);
  });

  it('turns a photo the way its orientation tag says', async () => {
    const vips = await engine();
    const plain = vips.Image.newFromMemory(new Uint8Array(6).fill(200), 2, 1, 3, vips.BandFormat.uchar);
    const jpeg = plain.writeToBuffer('.jpg') as Uint8Array;
    plain.delete();
    const exif = [
      0xFF, 0xE1, 0x00, 0x22, 0x45, 0x78, 0x69, 0x66, 0x00, 0x00,
      0x49, 0x49, 0x2A, 0x00, 0x08, 0x00, 0x00, 0x00,
      0x01, 0x00, 0x12, 0x01, 0x03, 0x00, 0x01, 0x00, 0x00, 0x00, 0x06, 0x00, 0x00, 0x00,
      0x00, 0x00, 0x00, 0x00,
    ];
    const rotated = new File([new Uint8Array([0xFF, 0xD8, ...exif, ...jpeg.slice(2)])], 'phone.jpg');
    expect(await size((await convertWithVips(rotated, { outputFormat: 'png', engine })) as File)).toEqual({ width: 1, height: 2 });
  });

  it('paints transparency white when the result is a JPG', async () => {
    const vips = await engine();
    const clear = vips.Image.newFromMemory(new Uint8Array([255, 0, 0, 0, 255, 0, 0, 0]), 2, 1, 4, vips.BandFormat.uchar);
    const png = new File([clear.writeToBuffer('.png') as BlobPart], 'clear.png');
    clear.delete();
    const out = (await convertWithVips(png, { outputFormat: 'jpg', engine })) as File;
    const image = vips.Image.newFromBuffer(new Uint8Array(await out.arrayBuffer()));
    const [r, g, b] = Array.from(image.getpoint(0, 0));
    image.delete();
    expect(Math.min(r, g, b)).toBeGreaterThan(245);
  });

  it('writes and reads AVIF and JPEG XL, the reason this tool exists', async () => {
    const vips = await engine();
    const source = vips.Image.newFromMemory(new Uint8Array(4 * 4 * 3).fill(120), 4, 4, 3, vips.BandFormat.uchar);
    const png = new File([source.writeToBuffer('.png') as BlobPart], 'p.png');
    source.delete();
    for (const format of ['avif', 'jxl'] as const) {
      const out = (await convertWithVips(png, { outputFormat: format, engine })) as File;
      expect(out.name).toBe(`p.${format}`);
      expect(await size((await convertWithVips(out, { outputFormat: 'png', engine })) as File)).toEqual({ width: 4, height: 4 });
    }
  });

  it('says "same" for an AVIF converted to AVIF, instead of compressing it a second time', async () => {
    const vips = await engine();
    const source = vips.Image.newFromMemory(new Uint8Array(4 * 4 * 3).fill(120), 4, 4, 3, vips.BandFormat.uchar);
    const avif = new File([source.writeToBuffer('.avif') as BlobPart], 'p.avif');
    source.delete();
    expect(await convertWithVips(avif, { outputFormat: 'avif', engine })).toBe('same');
  });

  it('frees every image it made, and blames the encoder, not the file, when writing fails', async () => {
    const deleted: string[] = [];
    const fake = (name: string, extra: object = {}) => ({ delete: () => deleted.push(name), hasAlpha: () => true, getString: () => 'pngload_buffer', ...extra });
    const flat = fake('flat', { writeToBuffer: () => { throw new Error('out of memory'); } });
    const rotated = fake('rotated', { flatten: () => flat });
    const source = fake('source', { autorot: () => rotated });
    const fakeVips = { Image: { newFromBuffer: vi.fn<() => unknown>(() => source) } } as unknown as VipsApi;
    const png = new File([new Uint8Array([1])], 'x.png');
    // A new module instance is not available here, so this test uses a start function that hands out the fake.
    const error = await convertWithVips(png, { outputFormat: 'jpg', engine: async () => fakeVips }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ConversionFailedError);
    expect(error).not.toBeInstanceOf(UnreadableImageError);
    expect([...deleted].sort()).toEqual(['flat', 'rotated', 'source']);
  });
});
