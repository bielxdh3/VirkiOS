// Options follow SnapOtter's passport photo tool (apps/api/src/routes/tools/passport-photo.ts, AGPL-3.0): a standard photo
// size, with the face placed by the usual rules. The face is found in the browser; the sizes and the placement are
// computed here. These are common sizes; the exact rules of each country can differ, so check them before printing.
import type { FaceBox } from '../_image-ai/face-box';
import { composite, createPixels, cropPixels, parseHex, resizePixels } from '../_image-ai/pixels';
import type { Pixels } from '../_image-ai/pixels';

export { passportCrop, makePassport, SIZES, outputSize };
export type { PassportOptions, SizeId };

/** Width and height in millimetres. */
const SIZES = {
  '35x45': [35, 45],
  '51x51': [51, 51],
  '33x48': [33, 48],
  '40x50': [40, 50],
} as const;
type SizeId = keyof typeof SIZES;

interface PassportOptions {
  size: SizeId;
  dpi: number;
  /** Head (crown to chin) as a percent of the photo height. */
  headPercent: number;
  background: string;
}

const outputSize = (size: SizeId, dpi: number) => ({ width: Math.round((SIZES[size][0] / 25.4) * dpi), height: Math.round((SIZES[size][1] / 25.4) * dpi) });

/**
 * The part of the picture the photo is cut from (it can reach outside the picture). The detector's box runs from the
 * brow to the chin, so the crown is taken as 40% of the box above it. The head is centred, with 10% of the photo above it.
 */
function passportCrop(face: Pick<FaceBox, 'x' | 'y' | 'width' | 'height'>, ratio: number, headPercent: number): { x: number; y: number; width: number; height: number } {
  const crown = face.y - 0.4 * face.height;
  const headHeight = face.y + face.height - crown;
  const height = headHeight / (Math.min(95, Math.max(40, headPercent)) / 100);
  const width = height * ratio;
  return { x: face.x + face.width / 2 - width / 2, y: crown - 0.1 * height, width, height };
}

/** The photo at the real size for `dpi`, with the background colour where the cut goes beyond the picture. */
function makePassport(src: Pixels, face: FaceBox, o: PassportOptions): Pixels {
  const [w, h] = SIZES[o.size];
  const out = outputSize(o.size, o.dpi);
  const rect = passportCrop(face, w / h, o.headPercent);
  const scale = out.width / rect.width;
  const result = createPixels(out.width, out.height, parseHex(o.background));
  // The part of the cut that is inside the picture.
  const x0 = Math.max(0, rect.x);
  const y0 = Math.max(0, rect.y);
  const x1 = Math.min(src.width, rect.x + rect.width);
  const y1 = Math.min(src.height, rect.y + rect.height);
  if (x1 - x0 < 1 || y1 - y0 < 1) {
    return result;
  }
  const piece = cropPixels(src, x0, y0, x1 - x0, y1 - y0);
  const resized = resizePixels(piece, piece.width * scale, piece.height * scale);
  return composite(result, resized, (x0 - rect.x) * scale, (y0 - rect.y) * scale);
}
