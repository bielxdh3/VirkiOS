// Options follow SnapOtter's sharpening tool (apps/api/src/routes/tools/sharpening.ts, AGPL-3.0); the pixel math is
// written for the browser.
import { clamp255, clonePixels, gaussianBlur } from '../_image-kit/pixels';
import type { Pixels } from '../_image-kit/pixels';

export { sharpen };
export type { SharpenOptions };

interface SharpenOptions {
  method: 'unsharp-mask' | 'high-pass';
  /** Unsharp mask: percent of the detail that is added back. */
  amount: number;
  /** Unsharp mask: blur radius in pixels. */
  radius: number;
  /** Unsharp mask: differences smaller than this (0..255) are left alone, so flat areas and noise stay quiet. */
  threshold: number;
  /** High-pass: percent. */
  strength: number;
  /** High-pass: 3 or 5. */
  kernelSize: number;
}

function sharpen(src: Pixels, o: SharpenOptions): Pixels {
  const unsharp = o.method === 'unsharp-mask';
  const sigma = unsharp ? o.radius : o.kernelSize === 5 ? 2 : 1;
  const gain = (unsharp ? o.amount : o.strength * 4) / 100;
  const threshold = unsharp ? o.threshold : 0;
  const blurred = gaussianBlur(src, sigma);
  const out = clonePixels(src);
  for (let i = 0; i < out.data.length; i += 4) {
    for (let c = 0; c < 3; c++) {
      const diff = src.data[i + c] - blurred.data[i + c];
      if (Math.abs(diff) >= threshold) {
        out.data[i + c] = clamp255(src.data[i + c] + gain * diff);
      }
    }
  }
  return out;
}
