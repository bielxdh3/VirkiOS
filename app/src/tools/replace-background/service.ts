// Background replace and background blur of SnapOtter (apps/api/src/routes/tools/background-replace.ts and
// blur-background.ts, AGPL-3.0), joined in one tool. The person or object is cut out by the same model the Remove
// background tool uses (see `model.ts`); this part builds the new background and puts the cut-out back on it.
import { composite, createPixels, fitPixels, gaussianBlur, parseHex, resizePixels } from '../_image-ai/pixels';
import type { Pixels } from '../_image-ai/pixels';

export { replaceBackground, MODES };
export type { ReplaceOptions, Mode };

const MODES = ['image', 'color', 'blur'] as const;
type Mode = (typeof MODES)[number];

interface ReplaceOptions {
  mode: Mode;
  /** Mode `color`. */
  color: string;
  /** Mode `blur`: 1..100. */
  blur: number;
  /** Mode `image`: the new background, shown to fill the whole picture. */
  image?: Pixels;
}

/** `cutout` is the original with the background made see-through (any size; it is stretched to the original's). */
function replaceBackground(original: Pixels, cutout: Pixels, o: ReplaceOptions): Pixels {
  const subject = cutout.width === original.width && cutout.height === original.height ? cutout : resizePixels(cutout, original.width, original.height);
  let background: Pixels;
  if (o.mode === 'image' && o.image) {
    background = fitPixels(o.image, original.width, original.height, 'cover');
  }
  else if (o.mode === 'blur') {
    background = gaussianBlur(original, 1 + (Math.min(100, Math.max(1, o.blur)) / 100) * (Math.min(original.width, original.height) / 15));
  }
  else {
    background = createPixels(original.width, original.height, parseHex(o.color));
  }
  return composite(background, subject);
}
