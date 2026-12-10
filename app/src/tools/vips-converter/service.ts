// Image conversion with libvips compiled to WebAssembly (wasm-vips 0.0.19, MIT, https://github.com/kleisauke/wasm-vips).
// It reads and writes AVIF, JPEG XL, TIFF and more, with its own codecs instead of the ones the browser happens to
// have. The whole file is read into memory first, so very large pictures can still be too big. Everything runs on the
// device.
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

/** The engine is started once per start function (the portal always passes the same one); a failed start is forgotten. */
const engines = new Map<() => Promise<VipsApi>, Promise<VipsApi>>();

function startEngine(start: () => Promise<VipsApi>): Promise<VipsApi> {
  if (!engines.has(start)) {
    engines.set(start, start().catch((error) => {
      engines.delete(start);
      throw error;
    }));
  }
  return engines.get(start)!;
}

/** The picture was read, but writing it in the chosen format failed (the encoder, or running out of memory). */
export class ConversionFailedError extends Error {
  constructor(cause: unknown) {
    super('conversion failed', { cause });
    this.name = 'ConversionFailedError';
  }
}

/** Returns the converted image, or `'same'` when the file already is in the chosen format. */
export async function convertWithVips(file: File, { outputFormat, quality = 90, engine: start }: VipsOptions): Promise<File | 'same'> {
  const vips = await startEngine(start);
  const target = OUTPUT_FORMATS[outputFormat];
  const base = file.name.replace(/\.[^.]+$/, '');
  const bytes = new Uint8Array(await file.arrayBuffer());
  let source: ReturnType<VipsApi['Image']['newFromBuffer']>;
  try {
    // The loader is told to fail early on broken input.
    source = vips.Image.newFromBuffer(bytes, '', { fail_on: 'error' });
  }
  catch (error) {
    throw new UnreadableImageError(error);
  }
  // Every image made on the way is freed at the end, whatever happens.
  const made = [source];
  const keep = <T extends typeof source>(image: T): T => {
    made.push(image);
    return image;
  };
  try {
    if (sameFormat(source, outputFormat)) {
      return 'same';
    }
    // Phones store the rotation as a tag; formats that cannot carry the tag would show the picture sideways.
    let out = keep(source.autorot());
    if (outputFormat === 'jpg' && out.hasAlpha()) {
      // JPEG has no transparency: paint it white instead of black.
      out = keep(out.flatten({ background: [255, 255, 255] }));
    }
    const options = target.lossy ? { Q: Math.min(100, Math.max(1, Math.round(quality))) } : {};
    let data: Uint8Array;
    try {
      data = out.writeToBuffer(target.suffix, options);
    }
    catch (error) {
      throw new ConversionFailedError(error);
    }
    return new File([data as BlobPart], `${base}.${outputFormat}`, { type: target.mime });
  }
  finally {
    made.forEach((image) => image.delete());
  }
}

/** Whether the picture already is in the wanted format. AVIF and HEIC share one loader, so the compression tells them apart. */
function sameFormat(image: ReturnType<VipsApi['Image']['newFromBuffer']>, outputFormat: VipsOutput): boolean {
  const from = loaderFormat(String(image.getString('vips-loader')));
  if (from === 'heif') {
    // libvips names the codec: av1 is AVIF; anything else is HEIC, which this tool does not write.
    let compression = '';
    try {
      compression = image.getString('heif-compression');
    }
    catch {
      compression = '';
    }
    return outputFormat === 'avif' && compression === 'av1';
  }
  return from === outputFormat;
}
