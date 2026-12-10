// Options follow SnapOtter's beautify tool (apps/api/src/routes/tools/beautify.ts, AGPL-3.0): a screenshot on a gradient
// background with padding, rounded corners and a soft shadow. Written for the browser.
import { clamp, composite, createPixels, maskAlpha, parseHex, roundedCoverage, withShadow } from '../_image-kit/pixels';
import type { Pixels, Rgb } from '../_image-kit/pixels';

export { beautify, gradientFill, PRESETS };
export type { BeautifyOptions };

const PRESETS: Record<string, [string, string]> = {
  sunset: ['#ff7e5f', '#feb47b'],
  ocean: ['#2193b0', '#6dd5ed'],
  forest: ['#134e5e', '#71b280'],
  night: ['#0f2027', '#2c5364'],
  candy: ['#ff9a9e', '#a18cd1'],
  mono: ['#e9e9e9', '#bdbdbd'],
};

interface BeautifyOptions {
  /** A key of PRESETS, or `custom` to use `colorA` and `colorB`. */
  preset: string;
  colorA: string;
  colorB: string;
  /** Degrees; 0 = top to bottom is 180. */
  angle: number;
  /** Room around the screenshot, percent of its shorter side. */
  padding: number;
  /** Percent of the shorter side. */
  cornerRadius: number;
  shadow: boolean;
}

/** A canvas filled with a linear gradient at `angle` degrees (CSS meaning: 180 = top to bottom). */
function gradientFill(width: number, height: number, a: Rgb, b: Rgb, angle: number): Pixels {
  const out = createPixels(width, height);
  const rad = (angle * Math.PI) / 180;
  const dx = Math.sin(rad);
  const dy = -Math.cos(rad);
  // Length of the gradient line so the corners get exactly the end colours.
  const length = Math.abs(width * dx) + Math.abs(height * dy) || 1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const t = clamp(((x + 0.5 - width / 2) * dx + (y + 0.5 - height / 2) * dy) / length + 0.5, 0, 1);
      out.data.set([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, 255], (y * width + x) * 4);
    }
  }
  return out;
}

function beautify(src: Pixels, o: BeautifyOptions): Pixels {
  const side = Math.min(src.width, src.height);
  const pad = Math.round((side * clamp(o.padding, 0, 50)) / 100);
  const radius = (side * clamp(o.cornerRadius, 0, 50)) / 100;
  const [c1, c2] = o.preset === 'custom' || !PRESETS[o.preset] ? [o.colorA, o.colorB] : PRESETS[o.preset];
  const a = parseHex(c1).slice(0, 3) as Rgb;
  const b = parseHex(c2).slice(0, 3) as Rgb;
  const canvas = gradientFill(src.width + 2 * pad, src.height + 2 * pad, a, b, o.angle);
  const card = radius > 0 ? maskAlpha(src, roundedCoverage(src.width, src.height, radius)) : src;
  if (o.shadow && pad > 0) {
    const { image, margin } = withShadow(card, { blur: Math.max(2, pad / 4), dx: 0, dy: pad / 5, color: [0, 0, 0], opacity: 0.45 });
    return composite(canvas, image, pad - margin, pad - margin);
  }
  return composite(canvas, card, pad, pad);
}
