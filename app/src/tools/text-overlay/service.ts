// Options follow SnapOtter's text overlay tool (apps/api/src/routes/tools/text-overlay.ts, AGPL-3.0); the text is drawn
// by the browser (see `rasterizeText`) and placed here.
import { anchor } from '../_image-kit/layout';
import type { Position } from '../_image-kit/layout';
import { clonePixels, composite, fillRect, parseHex, withShadow } from '../_image-kit/pixels';
import type { Pixels } from '../_image-kit/pixels';

export { overlayText, fontPixels };
export type { OverlayOptions };

interface OverlayOptions {
  position: Extract<Position, 'top' | 'center' | 'bottom' | 'custom'>;
  /** Percent of the picture, used by `custom`. */
  x: number;
  y: number;
  backgroundBox: boolean;
  backgroundColor: string;
  shadow: boolean;
  /** Font size in pixels (what the layer was drawn with), so the shadow grows with it. */
  fontSize: number;
}

/** Font size in pixels for a size given as a percent of the picture width. */
const fontPixels = (width: number, percent: number) => Math.max(8, Math.round((width * percent) / 100));

/** Puts a ready-made text layer on the picture. */
function overlayText(src: Pixels, layer: Pixels, o: OverlayOptions): Pixels {
  const out = clonePixels(src);
  const margin = Math.round(Math.min(src.width, src.height) * 0.04);
  const { x, y } = anchor(src.width, src.height, layer.width, layer.height, o.position, margin, o.x, o.y);
  if (o.backgroundBox) {
    const [r, g, b] = parseHex(o.backgroundColor);
    fillRect(out, x, y, layer.width, layer.height, [r, g, b, 160]);
  }
  if (o.shadow) {
    const { image, margin: room } = withShadow(layer, { blur: Math.max(1, o.fontSize * 0.06), dx: o.fontSize * 0.04, dy: o.fontSize * 0.04, color: [0, 0, 0], opacity: 0.7 });
    return composite(out, image, x - room, y - room);
  }
  return composite(out, layer, x, y);
}
