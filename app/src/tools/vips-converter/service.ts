// Image conversion with libvips compiled to WebAssembly (wasm-vips 0.0.19, MIT, https://github.com/kleisauke/wasm-vips).
// libvips streams large images, so it copes with big photos and scans better than the canvas, and it reads and writes
// AVIF, JPEG XL, TIFF and more. Everything runs on the device.
import type Vips from 'wasm-vips';

export type VipsApi = Awaited<ReturnType<typeof Vips>>;

export const OUTPUT_FORMATS = {
  png: { suffix: '.png', mime: 'image/png', lossy: false },
  jpg: { suffix: '.jpg', mime: 'image/jpeg', lossy: true },
  webp: { suffix: '.webp', mime: 'image/webp', lossy: true },
  avif: { suffix: '.avif', mime: 'image/avif', lossy: true },
  jxl: { suffix: '.jxl', mime: 'image/jxl', lossy: true },
  tiff: { suffix: '.tiff', mime: 'image/tiff', lossy: false },
  gif: { suffix: '.gif', mime: 'image/gif', lossy: false },
} as const;
export type VipsOutput = keyof typeof OUTPUT_FORMATS;

export class UnreadableImageError extends Error {
  constructor(cause: unknown) {
    super('unreadable image', { cause });
    this.name = 'UnreadableImageError';
  }
}

/** The format libvips read the file as, from its loader name ("pngload_buffer" gives "png"); heif covers AVIF and HEIC. */
const loaderFormat = (loader: string): string => loader.replace(/load.*$/, '').replace('jpeg', 'jpg');

export interface VipsOptions {
  outputFormat: VipsOutput;
  /** 1 to 100, for the formats that compress with loss. */
  quality?: number;
  /** Starts (once) the engine: a function, so the browser can pass its bundled wasm files and the tests the Node build. */
  engine: () => Promise<VipsApi>;
}

let engine: Promise<VipsApi> | null = null;

/** Returns the converted image, or `'same'` when the file already is in the chosen format. */
export async function convertWithVips(file: File, { outputFormat, quality = 90, engine: start }: VipsOptions): Promise<File | 'same'> {
  engine ??= start();
  const vips = await engine;
  const target = OUTPUT_FORMATS[outputFormat];
  const base = file.name.replace(/\.[^.]+$/, '');
  const bytes = new Uint8Array(await file.arrayBuffer());
  let image;
  try {
    // `access: sequential` keeps memory low for big files; the loader is told to fail early on broken input.
    image = vips.Image.newFromBuffer(bytes, '', { fail_on: 'error' });
  }
  catch (error) {
    throw new UnreadableImageError(error);
  }
  try {
    const from = loaderFormat(String(image.getString('vips-loader')));
    if (from === outputFormat) {
      return 'same';
    }
    let out = image;
    if (outputFormat === 'jpg' && image.hasAlpha()) {
      // JPEG has no transparency: paint it white instead of black.
      out = image.flatten({ background: [255, 255, 255] });
    }
    const options = target.lossy ? { Q: Math.min(100, Math.max(1, Math.round(quality))) } : {};
    const data = out.writeToBuffer(target.suffix, options);
    if (out !== image) {
      out.delete();
    }
    return new File([data as BlobPart], `${base}.${outputFormat}`, { type: target.mime });
  }
  catch (error) {
    throw new UnreadableImageError(error);
  }
  finally {
    image.delete();
  }
}
