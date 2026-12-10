// Options follow SnapOtter's collage tool (apps/api/src/routes/tools/collage.ts, AGPL-3.0): pictures in a grid with a
// gap, rounded corners and a background. (Free-form templates and per-cell pan are not part of this version.)
import { composite, createPixels, fitPixels, maskAlpha, parseHex, roundedCoverage } from '../_image-kit/pixels';
import type { Pixels } from '../_image-kit/pixels';

export { makeCollage, cellHeight };
export type { CollageOptions };

interface CollageOptions {
  columns: number;
  /** Width of one cell in pixels. */
  cellSize: number;
  /** Cell shape as width:height. */
  ratioW: number;
  ratioH: number;
  gap: number;
  cornerRadius: number;
  fit: 'cover' | 'contain';
  background: 'color' | 'transparent';
  color: string;
}

const cellHeight = (o: Pick<CollageOptions, 'cellSize' | 'ratioW' | 'ratioH'>) => Math.max(1, Math.round((o.cellSize * o.ratioH) / o.ratioW));

function makeCollage(images: Pixels[], o: CollageOptions): Pixels {
  const columns = Math.max(1, Math.min(o.columns, images.length));
  const rows = Math.ceil(images.length / columns);
  const w = Math.max(1, Math.round(o.cellSize));
  const h = cellHeight(o);
  const gap = Math.max(0, Math.round(o.gap));
  const fill = o.background === 'transparent' ? ([0, 0, 0, 0] as const) : parseHex(o.color);
  const out = createPixels(columns * w + (columns + 1) * gap, rows * h + (rows + 1) * gap, [fill[0], fill[1], fill[2], fill[3]]);
  images.forEach((image, n) => {
    let cell = fitPixels(image, w, h, o.fit);
    if (o.cornerRadius > 0) {
      cell = maskAlpha(cell, roundedCoverage(w, h, o.cornerRadius));
    }
    composite(out, cell, gap + (n % columns) * (w + gap), gap + Math.floor(n / columns) * (h + gap));
  });
  return out;
}
