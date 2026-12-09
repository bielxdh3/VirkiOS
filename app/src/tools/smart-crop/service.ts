// Smart crop with smartcrop.js (https://github.com/jwagner/smartcrop.js, MIT), as SnapOtter's smart crop tool does
// (apps/api/src/routes/tools/smart-crop.ts, AGPL-3.0). smartcrop.js is given our own picture operations, so it works on
// raw pixels in the browser and in tests.
import smartcrop from 'smartcrop';
import { cropPixels, resizePixels } from '../_image-kit/pixels';
import type { Pixels } from '../_image-kit/pixels';

export { smartCrop, findCrop };

interface Crop {
  x: number;
  y: number;
  width: number;
  height: number;
}
type SmartCropApi = { crop: (image: unknown, options: Record<string, unknown>) => Promise<{ topCrop: Crop }> };

const operations = {
  open: (image: Pixels) => Promise.resolve(image),
  resample: (image: Pixels | Promise<Pixels>, width: number, height: number) => Promise.resolve(image).then((p) => resizePixels(p, width, height)),
  getData: (image: Pixels | Promise<Pixels>) => Promise.resolve(image).then((p) => ({ width: p.width, height: p.height, data: p.data })),
};

/** Where the best crop of the given shape is (in pixels of the original). */
async function findCrop(src: Pixels, ratioW: number, ratioH: number): Promise<Crop> {
  const { topCrop } = await (smartcrop as unknown as SmartCropApi).crop(src, { width: ratioW, height: ratioH, imageOperations: operations });
  const x = Math.max(0, Math.min(src.width - 1, topCrop.x));
  const y = Math.max(0, Math.min(src.height - 1, topCrop.y));
  return { x, y, width: Math.max(1, Math.min(src.width - x, topCrop.width)), height: Math.max(1, Math.min(src.height - y, topCrop.height)) };
}

/** Cuts the most interesting part of the picture in the given shape. `outputWidth` 0 keeps the cut as it is. */
async function smartCrop(src: Pixels, ratioW: number, ratioH: number, outputWidth = 0): Promise<Pixels> {
  const crop = await findCrop(src, ratioW, ratioH);
  const piece = cropPixels(src, crop.x, crop.y, crop.width, crop.height);
  return outputWidth > 0 && outputWidth !== piece.width ? resizePixels(piece, outputWidth, Math.round((outputWidth * ratioH) / ratioW)) : piece;
}
