// Image format conversion with ImageMagick compiled to WebAssembly (@imagemagick/magick-wasm 0.0.46, Apache-2.0,
// https://github.com/dlemstra/magick-wasm). It reads far more formats than the browser can (TIFF, PSD, TGA, DDS, PCX,
// EXR, XCF, camera RAW and more); the wasm engine is bundled with the portal and nothing leaves the device.
import { ImageMagick, MagickFormat, ResourceLimits, initializeImageMagick } from '@imagemagick/magick-wasm';

export const OUTPUT_FORMATS = {
  png: { format: MagickFormat.Png, mime: 'image/png' },
  jpg: { format: MagickFormat.Jpeg, mime: 'image/jpeg' },
  webp: { format: MagickFormat.WebP, mime: 'image/webp' },
  tiff: { format: MagickFormat.Tiff, mime: 'image/tiff' },
  bmp: { format: MagickFormat.Bmp, mime: 'image/bmp' },
  gif: { format: MagickFormat.Gif, mime: 'image/gif' },
  tga: { format: MagickFormat.Tga, mime: 'image/x-tga' },
  pcx: { format: MagickFormat.Pcx, mime: 'image/x-pcx' },
  psd: { format: MagickFormat.Psd, mime: 'image/vnd.adobe.photoshop' },
  dds: { format: MagickFormat.Dds, mime: 'image/vnd.ms-dds' },
} as const;
export type MagickOutput = keyof typeof OUTPUT_FORMATS;

export class UnreadableImageError extends Error {
  constructor(cause: unknown) {
    super('unreadable image', { cause });
    this.name = 'UnreadableImageError';
  }
}

/** Magick has several names for one format ("JPEG", "PJPEG"; "BMP", "BMP3"; "TIF", "TIFF64"): compare the family. */
const family = (format: string): string => {
  const name = String(format).toUpperCase().replace(/^P(?=JPEG)/, '').replace(/\d+$/, '');
  return { JPG: 'JPEG', TIF: 'TIFF' }[name] ?? name;
};

/** A tiny file can declare a giant picture (a 1 KB PSD of 60000 x 60000 pixels): refuse what would not fit in memory. */
function limit() {
  ResourceLimits.width = 30_000n;
  ResourceLimits.height = 30_000n;
  ResourceLimits.area = 400_000_000n;
  ResourceLimits.memory = 1_500_000_000n;
}

let ready: Promise<void> | null = null;

const WASM_HEADER = [0x00, 0x61, 0x73, 0x6D, 0x01, 0x00, 0x00, 0x00] as const;

function assertWasmHeader(bytes: Uint8Array) {
  if (bytes.length < WASM_HEADER.length || WASM_HEADER.some((byte, index) => bytes[index] !== byte)) {
    throw new Error('Invalid ImageMagick WebAssembly binary');
  }
}

export interface MagickOptions {
  outputFormat: MagickOutput;
  /** 1 to 100; used by the formats that compress with loss (JPG, WebP). */
  quality?: number;
  /** Where the engine comes from: a URL in the browser, the bytes in the tests. */
  wasm: string | URL | Uint8Array;
}

/** Returns the converted image, or `'same'` when the file already is in the chosen format. */
export async function convertWithMagick(file: File, { outputFormat, quality = 90, wasm }: MagickOptions): Promise<File | 'same'> {
  // A failed start (a flaky network, an old chunk after an update) must not poison every later file.
  ready ??= Promise.resolve()
    .then(() => {
      if (wasm instanceof Uint8Array) {
        assertWasmHeader(wasm);
      }
      if (wasm instanceof Uint8Array || wasm instanceof URL) {
        return initializeImageMagick(wasm);
      }
      return initializeImageMagick(new URL(wasm, globalThis.location?.href ?? 'http://localhost/'));
    })
    .then(limit)
    .catch((error) => {
      ready = null;
      throw error;
    });
  await ready;
  const bytes = new Uint8Array(await file.arrayBuffer());
  const target = OUTPUT_FORMATS[outputFormat];
  const base = file.name.replace(/\.[^.]+$/, '');
  try {
    return ImageMagick.read(bytes, (image) => {
      if (family(image.format) === family(target.format)) {
        return 'same' as const;
      }
      // Phones store the rotation as a tag; formats that cannot carry the tag would show the picture sideways.
      image.autoOrient();
      image.quality = Math.min(100, Math.max(1, Math.round(quality)));
      return image.write(target.format, (data) => new File([data.slice() as BlobPart], `${base}.${outputFormat}`, { type: target.mime }));
    });
  }
  catch (error) {
    throw new UnreadableImageError(error);
  }
}
