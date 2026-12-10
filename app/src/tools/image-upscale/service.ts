// Options follow SnapOtter's upscale tool (apps/api/src/routes/tools/upscale.ts, AGPL-3.0); the model runs in the browser
// through transformers.js (Swin2SR models by Conde et al., Apache-2.0, from the Hugging Face Hub like the other models
// of this portal). This file holds what can be tested without the model: limits and the pixel conversions around it.
import { createPixels, cropPixels, resizePixels } from '../_image-ai/pixels';
import type { Pixels } from '../_image-ai/pixels';

export { MODELS, MAX_INPUT_PIXELS, fitsUpscale, rgbOf, pixelsFromRaw, withAlpha, cropToScale };
export type { ModelId };

/** Download sizes are those of the model files, rounded. */
const MODELS = {
  fast: { id: 'Xenova/swin2SR-lightweight-x2-64', scale: 2, megabytes: 8 },
  quality: { id: 'Xenova/swin2SR-classical-sr-x2-64', scale: 2, megabytes: 54 },
  photo: { id: 'Xenova/swin2SR-realworld-sr-x4-64-bsrgan-psnr', scale: 4, megabytes: 53 },
} as const;
type ModelId = keyof typeof MODELS;

/** The model works on the whole picture at once, in the browser's memory: bigger inputs are refused, not crashed. */
const MAX_INPUT_PIXELS = 400_000;

const fitsUpscale = (width: number, height: number) => width * height <= MAX_INPUT_PIXELS;

/** The picture's colours as 3 bytes per pixel, over white where it is see-through (the model knows no alpha). */
function rgbOf(src: Pixels): Uint8ClampedArray {
  const out = new Uint8ClampedArray(src.width * src.height * 3);
  for (let i = 0, j = 0; i < src.data.length; i += 4, j += 3) {
    const a = src.data[i + 3] / 255;
    out[j] = src.data[i] * a + 255 * (1 - a);
    out[j + 1] = src.data[i + 1] * a + 255 * (1 - a);
    out[j + 2] = src.data[i + 2] * a + 255 * (1 - a);
  }
  return out;
}

/** What transformers.js gives back (`data` with 1, 3 or 4 channels per pixel) as RGBA. */
function pixelsFromRaw(raw: { data: ArrayLike<number>; width: number; height: number; channels: number }): Pixels {
  const out = createPixels(raw.width, raw.height);
  for (let i = 0; i < raw.width * raw.height; i++) {
    const r = raw.data[i * raw.channels];
    out.data[i * 4] = r;
    out.data[i * 4 + 1] = raw.channels > 1 ? raw.data[i * raw.channels + 1] : r;
    out.data[i * 4 + 2] = raw.channels > 1 ? raw.data[i * raw.channels + 2] : r;
    out.data[i * 4 + 3] = raw.channels === 4 ? raw.data[i * raw.channels + 3] : 255;
  }
  return out;
}

/**
 * The model pads the picture to a multiple of 8 before it works and gives the padded answer back, with a mirrored strip
 * on the right and bottom edges: the answer is cut back to the size that was asked for (`scale` times the original).
 */
function cropToScale(answer: Pixels, width: number, height: number, scale: number): Pixels {
  const w = width * scale;
  const h = height * scale;
  return answer.width === w && answer.height === h ? answer : cropPixels(answer, 0, 0, w, h);
}

/** Gives the upscaled picture the see-through parts of the original, stretched to its size. */
function withAlpha(upscaled: Pixels, original: Pixels): Pixels {
  if (!original.data.some((_, i) => i % 4 === 3 && original.data[i] < 255)) {
    return upscaled;
  }
  const alpha = resizePixels(original, upscaled.width, upscaled.height);
  const out = createPixels(upscaled.width, upscaled.height);
  out.data.set(upscaled.data);
  for (let i = 3; i < out.data.length; i += 4) {
    out.data[i] = alpha.data[i];
  }
  return out;
}
