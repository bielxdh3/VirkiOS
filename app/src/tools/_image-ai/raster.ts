// The only browser-bound part of the picture tools: decoding and encoding files, and drawing text. Everything else is
// pure pixel math (see `pixels.ts`), so it is tested in node.
import type { VkInput } from '@/virki/kit/define-vk-tool';
import type { VkItemResult } from '@/virki/kit/job-runner';
import { hasAlpha, flattenOn } from './pixels';
import type { Pixels } from './pixels';

export { readPixels, writePixels, runPixels, pixelsResult, UnreadableError, baseName, newName, ENCODABLE };
export type { PixelRunOptions };

const ENCODABLE = ['image/png', 'image/jpeg', 'image/webp'];
const EXTENSIONS: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' };

class UnreadableError extends Error {
  constructor(cause: unknown) {
    super('unreadable image', { cause });
    this.name = 'UnreadableError';
  }
}

const baseName = (name: string) => name.replace(/\.[^/.]+$/, '');
const newName = (name: string, suffix: string, type: string) => `${baseName(name)}${suffix}.${EXTENSIONS[type] ?? 'png'}`;

async function readPixels(file: Blob): Promise<Pixels> {
  try {
    const bitmap = await createImageBitmap(file);
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const context = canvas.getContext('2d', { willReadFrequently: true })!;
    context.drawImage(bitmap, 0, 0);
    bitmap.close();
    const image = context.getImageData(0, 0, canvas.width, canvas.height);
    return { width: image.width, height: image.height, data: image.data };
  }
  catch (error) {
    throw new UnreadableError(error);
  }
}

async function writePixels(px: Pixels, mime = 'image/png', quality = 0.92): Promise<Blob> {
  const canvas = new OffscreenCanvas(px.width, px.height);
  const source = mime === 'image/jpeg' ? flattenOn(px) : px;
  canvas.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(source.data), source.width, source.height), 0, 0);
  const blob = await canvas.convertToBlob({ type: mime, quality });
  return blob;
}

interface PixelRunOptions {
  /** Added to the file name before the extension, e.g. `-sharp`. */
  suffix: string;

  quality?: number;
  /** Always write this type (e.g. 'image/png' for a circle crop). */
  mime?: string;
}

/** The type to write: the original's own when the browser can encode it and the result fits it, else PNG. */
function pickMime(original: Blob, px: Pixels, forced?: string): string {
  if (forced) {
    return forced;
  }
  if (original.type === 'image/webp') {
    return 'image/webp';
  }
  return original.type === 'image/jpeg' && !hasAlpha(px) ? 'image/jpeg' : 'image/png';
}

async function pixelsResult(id: string, original: File, px: Pixels, options: PixelRunOptions): Promise<VkItemResult> {
  const mime = pickMime(original, px, options.mime);
  const blob = await writePixels(px, mime, options.quality ?? 0.92);
  const name = newName(original.name, options.suffix, blob.type);
  return { id, status: 'ok', blob: new File([blob], name, { type: blob.type }), name, bytesBefore: original.size, bytesAfter: blob.size };
}

/** Reads the picture, lets the tool change it, writes it back. A file the browser cannot open comes back as `unreadable`. */
async function runPixels(input: VkInput, transform: (px: Pixels) => Pixels | Promise<Pixels>, options: PixelRunOptions): Promise<VkItemResult> {
  const file = input.file!;
  let px: Pixels;
  try {
    px = await readPixels(file);
  }
  catch (error) {
    if (error instanceof UnreadableError) {
      return { id: input.id, status: 'error', error: { code: 'unreadable', details: String(error.cause) } };
    }
    throw error;
  }
  return pixelsResult(input.id, file, await transform(px), options);
}
