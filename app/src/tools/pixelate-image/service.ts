// Options follow SnapOtter's pixelate tool (apps/api/src/routes/tools/pixelate.ts, AGPL-3.0); the pixel math is written
// for the browser.
import { clamp, clonePixels } from '../_image-kit/pixels';
import type { Pixels } from '../_image-kit/pixels';

export { pixelate, fractionRect };
export type { Rect };

interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** A selection given as fractions (0..1) of the picture, as pixels inside it. */
function fractionRect(src: Pixels, crop: { x: number; y: number; w: number; h: number }): Rect {
  const x = clamp(Math.round(crop.x * src.width), 0, src.width - 1);
  const y = clamp(Math.round(crop.y * src.height), 0, src.height - 1);
  return { x, y, width: clamp(Math.round(crop.w * src.width), 1, src.width - x), height: clamp(Math.round(crop.h * src.height), 1, src.height - y) };
}

/** Replaces every `block` x `block` square (counted from the corner of the area) by its average colour. */
function pixelate(src: Pixels, block: number, area?: Rect): Pixels {
  const size = Math.max(1, Math.round(block));
  const out = clonePixels(src);
  const rect = area ?? { x: 0, y: 0, width: src.width, height: src.height };
  for (let by = rect.y; by < rect.y + rect.height; by += size) {
    for (let bx = rect.x; bx < rect.x + rect.width; bx += size) {
      const x1 = Math.min(bx + size, rect.x + rect.width);
      const y1 = Math.min(by + size, rect.y + rect.height);
      const sum = [0, 0, 0, 0];
      for (let y = by; y < y1; y++) {
        for (let x = bx; x < x1; x++) {
          const i = (y * src.width + x) * 4;
          const alpha = src.data[i + 3];
          sum[0] += src.data[i] * alpha;
          sum[1] += src.data[i + 1] * alpha;
          sum[2] += src.data[i + 2] * alpha;
          sum[3] += alpha;
        }
      }
      const count = (x1 - bx) * (y1 - by);
      const color = sum[3] > 0 ? [sum[0] / sum[3], sum[1] / sum[3], sum[2] / sum[3], sum[3] / count] : [0, 0, 0, 0];
      for (let y = by; y < y1; y++) {
        for (let x = bx; x < x1; x++) {
          out.data.set(color, (y * src.width + x) * 4);
        }
      }
    }
  }
  return out;
}
