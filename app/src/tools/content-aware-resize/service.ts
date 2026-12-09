// Seam carving, as in SnapOtter's content-aware resize (apps/api/src/routes/tools/content-aware-resize.ts, AGPL-3.0;
// the original calls a Python engine). Written for the browser: repeatedly removes the connected line of pixels (a
// "seam") that carries the least detail, so flat areas shrink and faces, text and edges keep their size.
import { clonePixels, luminance, resizePixels } from '../_image-kit/pixels';
import type { Pixels } from '../_image-kit/pixels';

export { carveSeams, contentAwareResize, fitBudget, MAX_PIXELS };
export type { ResizeOptions };

/** Larger pictures are reduced first so the carving takes seconds, not minutes. */
const MAX_PIXELS = 1_500_000;

interface ResizeOptions {
  /** Target size in pixels; 0 keeps that side. Only shrinking is supported. */
  width: number;
  height: number;
  /** Progress callback, 0..1. */
  onProgress?: (fraction: number) => void;
  signal?: AbortSignal;
}

/** The size a picture is reduced to before carving (same shape, at most MAX_PIXELS). */
function fitBudget(width: number, height: number): { width: number; height: number; scale: number } {
  const scale = Math.min(1, Math.sqrt(MAX_PIXELS / (width * height)));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)), scale };
}

function transpose(src: Pixels): Pixels {
  const out = { width: src.height, height: src.width, data: new Uint8ClampedArray(src.data.length) };
  for (let y = 0; y < src.height; y++) {
    for (let x = 0; x < src.width; x++) {
      out.data.set(src.data.subarray((y * src.width + x) * 4, (y * src.width + x) * 4 + 4), (x * src.height + y) * 4);
    }
  }
  return out;
}

/** Removes `count` vertical seams (making the picture `count` pixels narrower). */
function carveSeams(src: Pixels, count: number, step?: () => void, signal?: AbortSignal): Pixels {
  const stride = src.width;
  const h = src.height;
  const data = clonePixels(src).data;
  const lum = new Float32Array(stride * h);
  for (let i = 0; i < stride * h; i++) {
    lum[i] = luminance(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]);
  }
  const energy = new Float32Array(stride * h);
  const cost = new Float32Array(stride * h);
  let w = stride;
  const energyAt = (x: number, y: number) => {
    const l = lum[y * stride + Math.max(0, x - 1)];
    const r = lum[y * stride + Math.min(w - 1, x + 1)];
    const u = lum[Math.max(0, y - 1) * stride + x];
    const d = lum[Math.min(h - 1, y + 1) * stride + x];
    return Math.abs(r - l) + Math.abs(d - u);
  };
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      energy[y * stride + x] = energyAt(x, y);
    }
  }
  const seam = new Int32Array(h);
  const target = Math.min(count, src.width - 1);
  for (let n = 0; n < target; n++) {
    if (signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }
    // Cheapest way down to each pixel.
    for (let x = 0; x < w; x++) {
      cost[x] = energy[x];
    }
    for (let y = 1; y < h; y++) {
      const row = y * stride;
      const above = row - stride;
      for (let x = 0; x < w; x++) {
        let best = cost[above + x];
        if (x > 0 && cost[above + x - 1] < best) {
          best = cost[above + x - 1];
        }
        if (x < w - 1 && cost[above + x + 1] < best) {
          best = cost[above + x + 1];
        }
        cost[row + x] = energy[row + x] + best;
      }
    }
    // Walk back up from the cheapest end.
    let x = 0;
    const last = (h - 1) * stride;
    for (let i = 1; i < w; i++) {
      if (cost[last + i] < cost[last + x]) {
        x = i;
      }
    }
    seam[h - 1] = x;
    for (let y = h - 2; y >= 0; y--) {
      const above = y * stride;
      let bx = x;
      if (x > 0 && cost[above + x - 1] < cost[above + bx]) {
        bx = x - 1;
      }
      if (x < w - 1 && cost[above + x + 1] < cost[above + bx]) {
        bx = x + 1;
      }
      x = bx;
      seam[y] = x;
    }
    // Take the seam out of every row.
    for (let y = 0; y < h; y++) {
      const row = y * stride;
      const sx = seam[y];
      data.copyWithin((row + sx) * 4, (row + sx + 1) * 4, (row + w) * 4);
      lum.copyWithin(row + sx, row + sx + 1, row + w);
      energy.copyWithin(row + sx, row + sx + 1, row + w);
    }
    w--;
    // Only the pixels next to the seam have new neighbours.
    for (let y = 0; y < h; y++) {
      const lo = Math.min(seam[y], seam[Math.max(0, y - 1)], seam[Math.min(h - 1, y + 1)]);
      const hi = Math.max(seam[y], seam[Math.max(0, y - 1)], seam[Math.min(h - 1, y + 1)]);
      for (let cx = Math.max(0, lo - 2); cx <= Math.min(w - 1, hi + 2); cx++) {
        energy[y * stride + cx] = energyAt(cx, y);
      }
    }
    step?.();
  }
  const out = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    out.set(data.subarray(y * stride * 4, (y * stride + w) * 4), y * w * 4);
  }
  return { width: w, height: h, data: out };
}

/** Shrinks to `width` x `height` (0 = keep that side) without squashing what matters. */
function contentAwareResize(src: Pixels, o: ResizeOptions): Pixels {
  const budget = fitBudget(src.width, src.height);
  let image = budget.scale < 1 ? resizePixels(src, budget.width, budget.height) : src;
  const targetW = o.width > 0 ? Math.max(1, Math.round(o.width * budget.scale)) : image.width;
  const targetH = o.height > 0 ? Math.max(1, Math.round(o.height * budget.scale)) : image.height;
  const cutW = Math.max(0, image.width - targetW);
  const cutH = Math.max(0, image.height - targetH);
  const total = Math.max(1, cutW + cutH);
  let done = 0;
  const step = () => o.onProgress?.(++done / total);
  if (cutW > 0) {
    image = carveSeams(image, cutW, step, o.signal);
  }
  if (cutH > 0) {
    image = transpose(carveSeams(transpose(image), cutH, step, o.signal));
  }
  // A reduced copy was carved: bring it back to the size that was asked for (never bigger than the original).
  const finalW = o.width > 0 ? Math.min(o.width, src.width) : src.width;
  const finalH = o.height > 0 ? Math.min(o.height, src.height) : src.height;
  return image.width === finalW && image.height === finalH ? image : resizePixels(image, finalW, finalH);
}
