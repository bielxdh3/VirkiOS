// Options follow SnapOtter's circle and rounded crop tools (apps/api/src/routes/tools/circle-crop.ts and rounded-crop.ts,
// AGPL-3.0), joined in one tool with a shape option; the pixel math is written for the browser.
import { clamp, cropPixels, parseHex, resizePixels, roundedCoverage } from '../_image-kit/pixels';
import type { Pixels } from '../_image-kit/pixels';

export { shapeCrop };
export type { ShapeOptions };

interface ShapeOptions {
  shape: 'circle' | 'rounded-square' | 'squircle';
  /** Rounded shapes: corner radius as a percent of the side (0..50). */
  cornerRadius: number;
  /** 1 = the whole short side, 2 = half of it (closer in). */
  zoom: number;
  /** Where the square sits when the picture is not square: 0 = left/top, 1 = right/bottom. */
  offsetX: number;
  offsetY: number;
  borderWidth: number;
  borderColor: string;
  /** Side of the result in pixels, or 0 for the natural size. */
  outputSize: number;
}

/** A square piece of the picture cut to a shape, with see-through corners and an optional ring. */
function shapeCrop(src: Pixels, o: ShapeOptions): Pixels {
  const side = Math.max(1, Math.floor(Math.min(src.width, src.height) / clamp(o.zoom, 1, 5)));
  const x = Math.round((src.width - side) * clamp(o.offsetX, 0, 1));
  const y = Math.round((src.height - side) * clamp(o.offsetY, 0, 1));
  let square = cropPixels(src, x, y, side, side);
  if (o.outputSize > 0 && o.outputSize !== square.width) {
    square = resizePixels(square, o.outputSize, o.outputSize);
  }
  const size = square.width;
  const shape = o.shape === 'circle' ? 'circle' : o.shape === 'squircle' ? 'squircle' : 'rounded';
  const radius = (clamp(o.cornerRadius, 0, 50) / 100) * size;
  const outer = roundedCoverage(size, size, radius, shape);
  const ring = Math.max(0, Math.round(o.borderWidth));
  const inner = ring > 0 ? roundedCoverage(size - 2 * ring, size - 2 * ring, Math.max(0, radius - ring), shape) : null;
  const [br, bg, bb] = parseHex(o.borderColor);
  const out = square;
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const i = (py * size + px) * 4;
      const keep = outer(px, py);
      if (inner) {
        const ix = px - ring;
        const iy = py - ring;
        const inside = ix >= 0 && iy >= 0 && ix < size - 2 * ring && iy < size - 2 * ring ? inner(ix, iy) : 0;
        out.data[i] = out.data[i] * inside + br * (1 - inside);
        out.data[i + 1] = out.data[i + 1] * inside + bg * (1 - inside);
        out.data[i + 2] = out.data[i + 2] * inside + bb * (1 - inside);
        out.data[i + 3] = (out.data[i + 3] * inside + 255 * (1 - inside)) * keep;
      }
      else {
        out.data[i + 3] *= keep;
      }
    }
  }
  return out;
}
