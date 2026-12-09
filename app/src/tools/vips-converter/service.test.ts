import Vips from 'wasm-vips';
import { describe, expect, it } from 'vitest';
import { OUTPUT_FORMATS, UnreadableImageError, convertWithVips } from './service';
import type { VipsApi, VipsOutput } from './service';

// In Node, wasm-vips loads its own wasm files.
const engine = () => Vips() as Promise<VipsApi>;

// Red, green / blue, white (RGB).
const PIXELS = [255, 0, 0, 0, 255, 0, 0, 0, 255, 255, 255, 255];

async function sample(format: 'png' | 'tiff' = 'png', name = 'sample'): Promise<File> {
  const vips = await engine();
  const image = vips.Image.newFromMemory(new Uint8Array(PIXELS), 2, 2, 3, vips.BandFormat.uchar);
  const data = image.writeToBuffer(`.${format}`);
  image.delete();
  return new File([data as BlobPart], `${name}.${format}`);
}

async function read(file: File) {
  const vips = await engine();
  const image = vips.Image.newFromBuffer(new Uint8Array(await file.arrayBuffer()));
  const out = { width: image.width, height: image.height, loader: image.getString('vips-loader'), pixels: Array.from(image.getpoint(0, 0)).concat(Array.from(image.getpoint(1, 0)), Array.from(image.getpoint(0, 1)), Array.from(image.getpoint(1, 1))) };
  image.delete();
  return out;
}

describe('convertWithVips', () => {
  it('keeps earlier dots in the original file name', async () => {
    const out = (await convertWithVips(await sample('tiff', 'a.b'), { outputFormat: 'png', engine })) as File;
    expect(out.name).toBe('a.b.png');
  });

  for (const format of ['tiff', 'png'] as const) {
    it(`converts the sample to ${format} and the pixels survive`, async () => {
      const source = await sample(format === 'png' ? 'tiff' : 'png');
      const out = (await convertWithVips(source, { outputFormat: format, engine })) as File;
      expect(out.name).toBe(`sample.${format}`);
      expect(out.type).toBe(OUTPUT_FORMATS[format].mime);
      const image = await read(out);
      expect(image.loader).toContain(format);
      expect(image.pixels).toEqual(PIXELS);
    });
  }

  it('writes the lossy formats and keeps the size', async () => {
    const formats: VipsOutput[] = ['jpg', 'webp', 'gif'];
    for (const format of formats) {
      const out = (await convertWithVips(await sample(), { outputFormat: format, engine })) as File;
      const image = await read(out);
      expect([format, image.width, image.height]).toEqual([format, 2, 2]);
    }
  });

  it('says so when the file is already in the chosen format', async () => {
    expect(await convertWithVips(await sample(), { outputFormat: 'png', engine })).toBe('same');
  });

  it('refuses a file that is not an image', async () => {
    await expect(convertWithVips(new File(['definitely not an image'], 'x.png'), { outputFormat: 'webp', engine })).rejects.toBeInstanceOf(UnreadableImageError);
  });
});
