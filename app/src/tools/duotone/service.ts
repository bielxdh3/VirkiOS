// Options follow SnapOtter's duotone tool (apps/api/src/routes/tools/duotone.ts, AGPL-3.0); the pixel math is written
// for the browser.
import { clonePixels, luminance, parseHex } from '../_image-kit/pixels';
import type { Pixels } from '../_image-kit/pixels';

export { duotone };

/** Shadows take the first colour and highlights the second; `intensity` (0..100) mixes the effect with the original. */
function duotone(src: Pixels, shadow: string, highlight: string, intensity: number): Pixels {
  const [sr, sg, sb] = parseHex(shadow);
  const [hr, hg, hb] = parseHex(highlight);
  const mix = Math.min(100, Math.max(0, intensity)) / 100;
  const out = clonePixels(src);
  for (let i = 0; i < out.data.length; i += 4) {
    const t = luminance(src.data[i], src.data[i + 1], src.data[i + 2]) / 255;
    out.data[i] = src.data[i] * (1 - mix) + (sr + (hr - sr) * t) * mix;
    out.data[i + 1] = src.data[i + 1] * (1 - mix) + (sg + (hg - sg) * t) * mix;
    out.data[i + 2] = src.data[i + 2] * (1 - mix) + (sb + (hb - sb) * t) * mix;
  }
  return out;
}
