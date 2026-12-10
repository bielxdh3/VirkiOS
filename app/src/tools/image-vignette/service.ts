// Options follow SnapOtter's vignette tool (apps/api/src/routes/tools/vignette.ts, AGPL-3.0); the pixel math is written
// for the browser.
import { clamp, clonePixels } from '../_image-kit/pixels';
import type { Pixels } from '../_image-kit/pixels';

export { vignette };
export type { VignetteOptions };

interface VignetteOptions {
  /** 0.1..1: how dark the corners get (1 = black). */
  strength: number;
  /** 0..100: where the darkening starts, as a share of the way from the centre to the corner. */
  radius: number;
  /** 0..100: how long the fade is. */
  softness: number;
  /** 0..100: 100 is a circle, 0 follows the shape of the picture. */
  roundness: number;
  /** 0..100, percent of the width and height. */
  centerX: number;
  centerY: number;
}

function vignette(src: Pixels, o: VignetteOptions): Pixels {
  const out = clonePixels(src);
  const cx = (o.centerX / 100) * (src.width - 1);
  const cy = (o.centerY / 100) * (src.height - 1);
  const round = o.roundness / 100;
  const start = o.radius / 100;
  const fade = Math.max(0.01, o.softness / 100);
  // The farthest corner is at distance 1 in both measures.
  const farX = Math.max(cx, src.width - 1 - cx) || 1;
  const farY = Math.max(cy, src.height - 1 - cy) || 1;
  const farCircle = Math.hypot(farX, farY);
  const farEllipse = Math.SQRT2;
  for (let y = 0; y < src.height; y++) {
    for (let x = 0; x < src.width; x++) {
      const dx = x - cx;
      const dy = y - cy;
      const ellipse = Math.hypot(dx / farX, dy / farY) / farEllipse;
      const circle = Math.hypot(dx, dy) / farCircle;
      const d = ellipse * (1 - round) + circle * round;
      const t = clamp((d - start) / fade, 0, 1);
      const smooth = t * t * (3 - 2 * t);
      const factor = 1 - o.strength * smooth;
      const i = (y * src.width + x) * 4;
      out.data[i] *= factor;
      out.data[i + 1] *= factor;
      out.data[i + 2] *= factor;
    }
  }
  return out;
}
