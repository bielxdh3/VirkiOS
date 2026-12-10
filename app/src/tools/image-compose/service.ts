// Options follow SnapOtter's compose tool (apps/api/src/routes/tools/compose.ts, AGPL-3.0); the pixel math is written
// for the browser. Scale is added so the overlay does not depend on the size of the two pictures.
import { anchor } from '../_image-kit/layout';
import type { Position } from '../_image-kit/layout';
import { clonePixels, resizePixels } from '../_image-kit/pixels';
import type { Pixels } from '../_image-kit/pixels';

export { composeImages, BLEND_MODES };
export type { ComposeOptions, BlendMode };

const BLEND_MODES = ['over', 'multiply', 'screen', 'overlay', 'darken', 'lighten', 'difference'] as const;
type BlendMode = (typeof BLEND_MODES)[number];

interface ComposeOptions {
  position: Position;
  /** Percent of the picture, used by `custom` (the centre of the overlay). */
  x: number;
  y: number;
  /** Width of the overlay as a percent of the picture's width. */
  scale: number;
  /** 0..100 */
  opacity: number;
  blendMode: BlendMode;
}

const BLEND: Record<BlendMode, (cb: number, cs: number) => number> = {
  over: (_cb, cs) => cs,
  multiply: (cb, cs) => (cb * cs) / 255,
  screen: (cb, cs) => 255 - ((255 - cb) * (255 - cs)) / 255,
  overlay: (cb, cs) => (cb < 128 ? (2 * cb * cs) / 255 : 255 - (2 * (255 - cb) * (255 - cs)) / 255),
  darken: (cb, cs) => Math.min(cb, cs),
  lighten: (cb, cs) => Math.max(cb, cs),
  difference: (cb, cs) => Math.abs(cb - cs),
};

/** Places `overlay` on `base` with a blend mode and opacity. */
function composeImages(base: Pixels, overlay: Pixels, o: ComposeOptions): Pixels {
  const width = Math.max(1, Math.round((base.width * o.scale) / 100));
  const layer = resizePixels(overlay, width, Math.max(1, Math.round((overlay.height * width) / overlay.width)));
  const { x: ox, y: oy } = anchor(base.width, base.height, layer.width, layer.height, o.position, 0, o.x, o.y);
  const blend = BLEND[o.blendMode];
  const out = clonePixels(base);
  const opacity = Math.min(100, Math.max(0, o.opacity)) / 100;
  for (let row = 0; row < layer.height; row++) {
    const y = row + oy;
    if (y < 0 || y >= out.height) {
      continue;
    }
    for (let col = 0; col < layer.width; col++) {
      const x = col + ox;
      if (x < 0 || x >= out.width) {
        continue;
      }
      const s = (row * layer.width + col) * 4;
      const d = (y * out.width + x) * 4;
      const as = (layer.data[s + 3] / 255) * opacity;
      const ab = out.data[d + 3] / 255;
      const ar = as + ab * (1 - as);
      if (ar <= 0) {
        continue;
      }
      for (let c = 0; c < 3; c++) {
        const cb = out.data[d + c];
        const cs = layer.data[s + c];
        out.data[d + c] = ((1 - as) * ab * cb + (1 - ab) * as * cs + as * ab * blend(cb, cs)) / ar;
      }
      out.data[d + 3] = ar * 255;
    }
  }
  return out;
}
