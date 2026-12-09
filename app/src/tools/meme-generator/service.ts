// Options follow SnapOtter's meme generator (apps/api/src/routes/tools/meme-generator.ts, AGPL-3.0): top and bottom text
// in the classic white-with-black-outline style. The text is drawn by the browser; this places it.
import { anchor } from '../_image-kit/layout';
import { clonePixels, composite } from '../_image-kit/pixels';
import type { Pixels } from '../_image-kit/pixels';

export { placeMemeText, memeFontPixels };

/** Font size in pixels for a size given as a percent of the picture width. */
const memeFontPixels = (width: number, percent: number) => Math.max(10, Math.round((width * percent) / 100));

/** Top text hugging the top edge and bottom text the bottom edge, both centred. */
function placeMemeText(src: Pixels, top: Pixels | null, bottom: Pixels | null): Pixels {
  const out = clonePixels(src);
  const margin = Math.round(src.height * 0.02);
  for (const [layer, position] of [[top, 'top'], [bottom, 'bottom']] as const) {
    if (layer) {
      const { x, y } = anchor(src.width, src.height, layer.width, layer.height, position, margin);
      composite(out, layer, x, y);
    }
  }
  return out;
}
