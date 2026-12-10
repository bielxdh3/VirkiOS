// Options follow SnapOtter's pad tools (apps/api/src/routes/tools/image-pad.ts and aspect-pad.ts, AGPL-3.0); the pixel
// math is written for the browser. Three ways to say how much room to add: a ratio, a size, or a margin.
import { composite, cropPixels, coverRect, createPixels, gaussianBlur, parseHex, resizePixels } from '../_image-kit/pixels';
import type { Pixels } from '../_image-kit/pixels';

export { padImage, canvasSize };
export type { PadOptions };

interface PadOptions {
  mode: 'ratio' | 'size' | 'margin';
  ratioW: number;
  ratioH: number;
  width: number;
  height: number;
  margin: number;
  background: 'color' | 'transparent' | 'blur';
  color: string;
}

/** Size of the new canvas and of the picture on it (a picture is only ever scaled down, to fit a fixed size). */
function canvasSize(w: number, h: number, o: PadOptions): { canvasW: number; canvasH: number; imageW: number; imageH: number } {
  if (o.mode === 'margin') {
    const m = Math.max(0, Math.round(o.margin));
    return { canvasW: w + 2 * m, canvasH: h + 2 * m, imageW: w, imageH: h };
  }
  if (o.mode === 'size') {
    const canvasW = Math.max(1, Math.round(o.width));
    const canvasH = Math.max(1, Math.round(o.height));
    const scale = Math.min(1, canvasW / w, canvasH / h);
    return { canvasW, canvasH, imageW: Math.max(1, Math.round(w * scale)), imageH: Math.max(1, Math.round(h * scale)) };
  }
  const ratio = Math.max(1, o.ratioW) / Math.max(1, o.ratioH);
  return w / h < ratio
    ? { canvasW: Math.round(h * ratio), canvasH: h, imageW: w, imageH: h }
    : { canvasW: w, canvasH: Math.round(w / ratio), imageW: w, imageH: h };
}

function blurredFill(src: Pixels, width: number, height: number): Pixels {
  const part = coverRect(src.width, src.height, width, height);
  const cover = cropPixels(src, part.x, part.y, part.w, part.h);
  // Blur a small copy and stretch it back: much cheaper, and the result is smooth anyway.
  const smallW = Math.max(2, Math.round(width / 8));
  const smallH = Math.max(2, Math.round(height / 8));
  return resizePixels(gaussianBlur(resizePixels(cover, smallW, smallH), 3), width, height);
}

function padImage(src: Pixels, o: PadOptions): Pixels {
  const { canvasW, canvasH, imageW, imageH } = canvasSize(src.width, src.height, o);
  const fill = o.background === 'transparent' ? [0, 0, 0, 0] as const : o.background === 'color' ? parseHex(o.color) : null;
  const canvas = fill ? createPixels(canvasW, canvasH, [fill[0], fill[1], fill[2], fill[3]]) : blurredFill(src, canvasW, canvasH);
  const picture = imageW === src.width && imageH === src.height ? src : resizePixels(src, imageW, imageH);
  return composite(canvas, picture, Math.round((canvasW - imageW) / 2), Math.round((canvasH - imageH) / 2));
}
