// JPEG XL in the browser, the client-side counterpart of ConvertX's libjxl converter (cjxl / djxl,
// https://github.com/C4illin/ConvertX/blob/e5faa6de9d83b87c97c942ae76f6288ae82d251c/src/converters/libjxl.ts).
import { decodeJxl, encodeJxl } from './codec';

export const OUTPUT_FORMATS = { jxl: 'image/jxl', png: 'image/png', jpg: 'image/jpeg' } as const;
export type JxlOutput = keyof typeof OUTPUT_FORMATS;

export class UnreadableImageError extends Error {
  constructor(cause: unknown) {
    super('unreadable image', { cause });
    this.name = 'UnreadableImageError';
  }
}

/** Reading and writing ordinary images needs a canvas; tests swap these for plain functions. */
export interface Raster {
  read: (file: File) => Promise<ImageData>;
  write: (image: ImageData, mime: string, quality: number) => Promise<Blob>;
}

const browserRaster: Raster = {
  async read(file) {
    const bitmap = await createImageBitmap(file);
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const context = canvas.getContext('2d')!;
    context.drawImage(bitmap, 0, 0);
    bitmap.close();
    return context.getImageData(0, 0, canvas.width, canvas.height);
  },
  async write(image, mime, quality) {
    const canvas = new OffscreenCanvas(image.width, image.height);
    const context = canvas.getContext('2d')!;
    if (mime === 'image/jpeg') {
      // JPEG has no transparency: paint it white instead of black.
      context.fillStyle = '#fff';
      context.fillRect(0, 0, image.width, image.height);
      const layer = new OffscreenCanvas(image.width, image.height);
      layer.getContext('2d')!.putImageData(image, 0, 0);
      context.drawImage(layer, 0, 0);
    }
    else {
      context.putImageData(image, 0, 0);
    }
    return canvas.convertToBlob({ type: mime, quality: quality / 100 });
  },
};

const JXL_CODESTREAM = [0xFF, 0x0A];
const JXL_CONTAINER = [0x00, 0x00, 0x00, 0x0C, 0x4A, 0x58, 0x4C, 0x20];

export async function isJxl(file: File): Promise<boolean> {
  const head = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const starts = (sig: number[]) => sig.every((b, i) => head[i] === b);
  return starts(JXL_CODESTREAM) || starts(JXL_CONTAINER);
}

function inputFormat(file: File, jxl: boolean): JxlOutput | null {
  if (jxl) {
    return 'jxl';
  }
  if (file.type === 'image/png') {
    return 'png';
  }
  return file.type === 'image/jpeg' ? 'jpg' : null;
}

/** Converts to or from JPEG XL. Returns `'same'` when the file already has the chosen format. */
export async function convertJxl(
  file: File,
  options: { outputFormat: JxlOutput; quality: number },
  raster: Raster = browserRaster,
): Promise<File | 'same'> {
  const jxl = await isJxl(file);
  if (inputFormat(file, jxl) === options.outputFormat) {
    return 'same';
  }
  let image: ImageData;
  try {
    image = jxl ? await decodeJxl(await file.arrayBuffer()) : await raster.read(file);
  }
  catch (error) {
    throw new UnreadableImageError(error);
  }
  const mime = OUTPUT_FORMATS[options.outputFormat];
  const data = options.outputFormat === 'jxl' ? await encodeJxl(image, options.quality) : await raster.write(image, mime, options.quality);
  const name = `${file.name.replace(/\.[^.]+$/, '')}.${options.outputFormat}`;
  return new File([data], name, { type: mime });
}
