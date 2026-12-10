// Object eraser after SnapOtter's tool (apps/api/src/routes/tools/erase-object.ts, AGPL-3.0), here with the LaMa
// inpainting model (Carve/LaMa-ONNX, Apache-2.0) run in the browser. The model takes a fixed 512 x 512 picture and mask,
// so a square window around the marked area is cut out, filled in by the model and blended back; the rest of the picture
// is never touched. This file is everything around the model, written for the browser and testable without it.
import { clamp, cropPixels, createPixels, resizePixels } from '../_image-gaps/pixels';
import type { Pixels } from '../_image-gaps/pixels';

export { SIZE, planWindow, areaFits, buildInputs, blendResult, outputToPixels };
export type { Rect, Window, EraserOptions };

const SIZE = 512;

interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}
interface Window {
  x: number;
  y: number;
  /** Side of the square window, in pixels of the picture. */
  size: number;
}
interface EraserOptions {
  /** Extra pixels (in the model's 512 scale) added around the marked area, so its edge is erased too. */
  grow: number;
  /** Pixels (in the picture's scale) over which the filled area fades into the picture. */
  feather: number;
}

/** A square around the area with room for the model to see what surrounds it, kept inside the picture. */
function planWindow(width: number, height: number, area: Rect): Window {
  const shortSide = Math.min(width, height);
  const wanted = Math.round(Math.max(area.width, area.height) * 2);
  const size = clamp(wanted, Math.min(256, shortSide), shortSide);
  const cx = area.x + area.width / 2;
  const cy = area.y + area.height / 2;
  return { x: Math.round(clamp(cx - size / 2, 0, width - size)), y: Math.round(clamp(cy - size / 2, 0, height - size)), size };
}

/** The whole marked area lies inside the window; if not, the part outside would silently stay as it was. */
function areaFits(window: Window, area: Rect): boolean {
  return area.width <= window.size && area.height <= window.size;
}

/** Inputs for the model: the window as 3 x 512 x 512 numbers from 0 to 1 (red plane, green, blue) and the mask as 512 x 512 zeros and ones. */
function buildInputs(src: Pixels, window: Window, area: Rect, o: EraserOptions): { image: Float32Array; mask: Float32Array } {
  const piece = resizePixels(cropPixels(src, window.x, window.y, window.size, window.size), SIZE, SIZE);
  const image = new Float32Array(3 * SIZE * SIZE);
  for (let i = 0; i < SIZE * SIZE; i++) {
    // Over-white where see-through: the model knows no alpha.
    const a = piece.data[i * 4 + 3] / 255;
    for (let c = 0; c < 3; c++) {
      image[c * SIZE * SIZE + i] = (piece.data[i * 4 + c] * a + 255 * (1 - a)) / 255;
    }
  }
  const k = SIZE / window.size;
  const x0 = Math.floor((area.x - window.x) * k - o.grow);
  const y0 = Math.floor((area.y - window.y) * k - o.grow);
  const x1 = Math.ceil((area.x + area.width - window.x) * k + o.grow);
  const y1 = Math.ceil((area.y + area.height - window.y) * k + o.grow);
  const mask = new Float32Array(SIZE * SIZE);
  for (let y = Math.max(0, y0); y < Math.min(SIZE, y1); y++) {
    for (let x = Math.max(0, x0); x < Math.min(SIZE, x1); x++) {
      mask[y * SIZE + x] = 1;
    }
  }
  return { image, mask };
}

/** The model's answer (3 x 512 x 512, 0..1 or 0..255 depending on the export) as a picture. */
function outputToPixels(output: ArrayLike<number>): Pixels {
  let max = 0;
  for (let i = 0; i < output.length; i++) {
    max = Math.max(max, output[i]);
  }
  const scale = max <= 1.5 ? 255 : 1;
  const out = createPixels(SIZE, SIZE);
  for (let i = 0; i < SIZE * SIZE; i++) {
    for (let c = 0; c < 3; c++) {
      out.data[i * 4 + c] = output[c * SIZE * SIZE + i] * scale;
    }
    out.data[i * 4 + 3] = 255;
  }
  return out;
}

/** Puts the filled window back: only inside the marked area (grown a little, then faded at the edge). */
function blendResult(src: Pixels, window: Window, area: Rect, filled: Pixels, o: EraserOptions): Pixels {
  const out = { width: src.width, height: src.height, data: new Uint8ClampedArray(src.data) };
  const patch = resizePixels(filled, window.size, window.size);
  const k = window.size / SIZE;
  const grow = o.grow * k;
  const fade = Math.max(0.5, o.feather);
  const left = area.x - grow;
  const top = area.y - grow;
  const right = area.x + area.width + grow;
  const bottom = area.y + area.height + grow;
  for (let y = 0; y < window.size; y++) {
    for (let x = 0; x < window.size; x++) {
      const px = window.x + x + 0.5;
      const py = window.y + y + 0.5;
      // Distance outside the grown rectangle (0 inside).
      const dx = Math.max(left - px, 0, px - right);
      const dy = Math.max(top - py, 0, py - bottom);
      const cover = clamp(1 - Math.hypot(dx, dy) / fade, 0, 1);
      if (cover <= 0) {
        continue;
      }
      const i = ((window.y + y) * src.width + window.x + x) * 4;
      const j = (y * window.size + x) * 4;
      for (let c = 0; c < 3; c++) {
        out.data[i + c] = src.data[i + c] * (1 - cover) + patch.data[j + c] * cover;
      }
      // What was erased is solid now.
      out.data[i + 3] = src.data[i + 3] * (1 - cover) + 255 * cover;
    }
  }
  return out;
}
