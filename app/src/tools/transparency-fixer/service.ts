// Options follow SnapOtter's transparency fixer (apps/api/src/routes/tools/transparency-fixer.ts, AGPL-3.0): clean the
// faint halo and the coloured fringe that a rough cut-out leaves on the edge of a see-through picture. Written for the
// browser.
import { clamp, clonePixels } from '../_image-kit/pixels';
import type { Pixels } from '../_image-kit/pixels';

export { fixTransparency };

/**
 * `defringe` is 0..100. It does three things, more of each as it grows:
 * - nearly invisible pixels (alpha under about 25% of the range at 100) are erased, which removes the ghost halo;
 * - the colour of the remaining half-see-through edge pixels is replaced by the colour of the solid pixels next to
 *   them, which removes the white or black fringe left by the old background;
 * - almost solid pixels (above 255 minus the same limit) become fully solid.
 */
function fixTransparency(src: Pixels, defringe: number): Pixels {
  const amount = clamp(defringe, 0, 100) / 100;
  const cut = Math.round(amount * 64);
  const out = clonePixels(src);
  const w = src.width;
  const h = src.height;
  // Colours come from fully solid pixels of the original (distance of 1 to 3 pixels).
  const radius = Math.max(1, Math.round(amount * 3));
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const a = src.data[i + 3];
      if (a === 0 || a === 255) {
        continue;
      }
      if (a < cut) {
        out.data[i + 3] = 0;
        continue;
      }
      if (a > 255 - cut) {
        out.data[i + 3] = 255;
      }
      if (amount === 0) {
        continue;
      }
      let sr = 0;
      let sg = 0;
      let sb = 0;
      let n = 0;
      for (let dy = -radius; dy <= radius; dy++) {
        for (let dx = -radius; dx <= radius; dx++) {
          const xx = x + dx;
          const yy = y + dy;
          if (xx < 0 || yy < 0 || xx >= w || yy >= h) {
            continue;
          }
          const j = (yy * w + xx) * 4;
          if (src.data[j + 3] === 255) {
            sr += src.data[j];
            sg += src.data[j + 1];
            sb += src.data[j + 2];
            n++;
          }
        }
      }
      if (n > 0) {
        // The more the user asks for, the more the edge takes the colour of the solid neighbours.
        out.data[i] = src.data[i] * (1 - amount) + (sr / n) * amount;
        out.data[i + 1] = src.data[i + 1] * (1 - amount) + (sg / n) * amount;
        out.data[i + 2] = src.data[i + 2] * (1 - amount) + (sb / n) * amount;
      }
    }
  }
  return out;
}
