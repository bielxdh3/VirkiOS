// Options follow SnapOtter's optimize-for-web tool (apps/api/src/routes/tools/optimize-for-web.ts, AGPL-3.0): shrink to a
// maximum size and re-encode in a web format, in one step. WebP and JPEG come from the browser's own encoder, AVIF from
// jSquash.
import { resizePixels, flattenOn } from '../_image-kit/pixels';
import type { Pixels } from '../_image-kit/pixels';
import { baseName, readPixels, writePixels } from '../_image-kit/raster';
import { encodeAvif } from './codec';

export { fitWithin, optimizeForWeb, FORMATS };
export type { WebFormat, OptimizeOptions };

const FORMATS = { webp: 'image/webp', jpeg: 'image/jpeg', avif: 'image/avif' } as const;
type WebFormat = keyof typeof FORMATS;
const EXTENSIONS: Record<WebFormat, string> = { webp: 'webp', jpeg: 'jpg', avif: 'avif' };

interface OptimizeOptions {
  format: WebFormat;
  /** 1..100 */
  quality: number;
  /** 0 = no limit. */
  maxWidth: number;
  maxHeight: number;
}

/** The size inside the limits with the same shape. A picture is never enlarged. */
function fitWithin(width: number, height: number, maxWidth: number, maxHeight: number): { width: number; height: number } {
  const scale = Math.min(1, maxWidth > 0 ? maxWidth / width : 1, maxHeight > 0 ? maxHeight / height : 1);
  return scale === 1 ? { width, height } : { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/** Shrinks and re-encodes. The result is `null` when it would not be smaller than the original (nothing was resized). */
async function optimizeForWeb(file: File, o: OptimizeOptions): Promise<File | null> {
  const src: Pixels = await readPixels(file);
  const size = fitWithin(src.width, src.height, o.maxWidth, o.maxHeight);
  const resized = size.width !== src.width || size.height !== src.height;
  let px = resized ? resizePixels(src, size.width, size.height) : src;
  let blob: Blob;
  if (o.format === 'avif') {
    // AVIF keeps transparency, but its encoder reads plain RGBA: pass the pixels as they are.
    const bytes = await encodeAvif(px, o.quality);
    blob = new Blob([bytes], { type: FORMATS.avif });
  }
  else {
    px = o.format === 'jpeg' ? flattenOn(px) : px;
    blob = await writePixels(px, FORMATS[o.format], o.quality / 100);
  }
  if (!resized && blob.size >= file.size && file.type === FORMATS[o.format]) {
    return null;
  }
  return new File([blob], `${baseName(file.name)}.${EXTENSIONS[o.format]}`, { type: blob.type });
}
