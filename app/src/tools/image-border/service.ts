// Options follow SnapOtter's border tool (apps/api/src/routes/tools/border.ts, AGPL-3.0); the pixel math is written for
// the browser.
import { composite, createPixels, maskAlpha, parseHex, roundedCoverage, withShadow } from '../_image-kit/pixels';
import type { Pixels } from '../_image-kit/pixels';

export { addBorder };
export type { BorderOptions };

interface BorderOptions {
  borderWidth: number;
  borderColor: string;
  /** Rounds the outer corners; the picture and its frame are cut together. */
  cornerRadius: number;
  shadow: boolean;
  shadowBlur: number;
  shadowOffsetX: number;
  shadowOffsetY: number;
  /** 0..100 */
  shadowOpacity: number;
}

/** The picture inside a frame, optionally with rounded corners and a drop shadow around it. */
function addBorder(src: Pixels, o: BorderOptions): Pixels {
  const b = Math.max(0, Math.round(o.borderWidth));
  const [r, g, bl, a] = parseHex(o.borderColor);
  let framed = b > 0 ? composite(createPixels(src.width + 2 * b, src.height + 2 * b, [r, g, bl, a]), src, b, b) : src;
  if (o.cornerRadius > 0) {
    framed = maskAlpha(framed, roundedCoverage(framed.width, framed.height, o.cornerRadius));
  }
  if (!o.shadow) {
    return framed;
  }
  const { image } = withShadow(framed, { blur: Math.max(0.5, o.shadowBlur / 2), dx: o.shadowOffsetX, dy: o.shadowOffsetY, color: [0, 0, 0], opacity: o.shadowOpacity / 100 });
  return image;
}
