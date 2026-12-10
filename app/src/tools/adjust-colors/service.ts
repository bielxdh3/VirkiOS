// Options and behaviour follow SnapOtter's "adjust colors" tool (apps/api/src/routes/tools/adjust-colors.ts, AGPL-3.0);
// the pixel math is written for the browser (the original runs libvips on a server).
import { clamp255, hslToRgb, rgbToHsl, clonePixels } from '../_image-kit/pixels';
import type { Pixels } from '../_image-kit/pixels';

export { adjustColors, NEUTRAL };
export type { AdjustOptions };

interface AdjustOptions {
  /** -100..100 */
  brightness: number;
  contrast: number;
  exposure: number;
  saturation: number;
  temperature: number;
  tint: number;
  /** Degrees; any number, it wraps. */
  hue: number;
  /** Channel strength in percent, 100 = unchanged. */
  red: number;
  green: number;
  blue: number;
  effect: 'none' | 'grayscale' | 'sepia' | 'invert';
}

const NEUTRAL: AdjustOptions = { brightness: 0, contrast: 0, exposure: 0, saturation: 0, temperature: 0, tint: 0, hue: 0, red: 100, green: 100, blue: 100, effect: 'none' };

function adjustColors(src: Pixels, options: AdjustOptions): Pixels {
  const o = { ...NEUTRAL, ...options };
  const out = clonePixels(src);
  const d = out.data;
  const contrastValue = o.contrast * 2.55;
  const contrastFactor = (259 * (contrastValue + 255)) / (255 * (259 - contrastValue));
  // Exposure bends the middle tones: brighter above 0, darker below.
  const gamma = 1 + (Math.abs(o.exposure) / 100) * 2;
  const exposureExponent = o.exposure > 0 ? 1 / gamma : o.exposure < 0 ? gamma : 1;
  const hueShift = ((o.hue % 360) + 360) % 360;
  const needsHsl = o.saturation !== 0 || hueShift !== 0;
  for (let i = 0; i < d.length; i += 4) {
    let r = d[i];
    let g = d[i + 1];
    let b = d[i + 2];
    if (o.brightness !== 0) {
      const add = o.brightness * 2.55;
      r += add;
      g += add;
      b += add;
    }
    if (o.contrast !== 0) {
      r = contrastFactor * (r - 128) + 128;
      g = contrastFactor * (g - 128) + 128;
      b = contrastFactor * (b - 128) + 128;
    }
    if (o.exposure !== 0) {
      r = 255 * (clamp255(r) / 255) ** exposureExponent;
      g = 255 * (clamp255(g) / 255) ** exposureExponent;
      b = 255 * (clamp255(b) / 255) ** exposureExponent;
    }
    if (needsHsl) {
      const [h, s, l] = rgbToHsl(clamp255(r), clamp255(g), clamp255(b));
      [r, g, b] = hslToRgb(h + hueShift, Math.min(1, Math.max(0, s * (1 + o.saturation / 100))), l);
    }
    if (o.temperature !== 0) {
      r *= 1 + o.temperature / 200;
      b *= 1 - o.temperature / 200;
    }
    if (o.tint !== 0) {
      // Positive tint is magenta (less green), negative is green.
      g *= 1 - o.tint / 200;
    }
    r *= o.red / 100;
    g *= o.green / 100;
    b *= o.blue / 100;
    if (o.effect === 'grayscale') {
      r = g = b = 0.299 * r + 0.587 * g + 0.114 * b;
    }
    else if (o.effect === 'sepia') {
      [r, g, b] = [0.393 * r + 0.769 * g + 0.189 * b, 0.349 * r + 0.686 * g + 0.168 * b, 0.272 * r + 0.534 * g + 0.131 * b];
    }
    else if (o.effect === 'invert') {
      r = 255 - clamp255(r);
      g = 255 - clamp255(g);
      b = 255 - clamp255(b);
    }
    d[i] = r;
    d[i + 1] = g;
    d[i + 2] = b;
  }
  return out;
}
