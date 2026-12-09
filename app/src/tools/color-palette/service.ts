// Options follow SnapOtter's colour palette tool (apps/api/src/routes/tools/color-palette.ts, AGPL-3.0). The colours
// come from a median-cut style split: the box of pixels with the widest spread is cut in the middle of that channel.
import { createPixels, rgbToHsl, toHex } from '../_image-kit/pixels';
import type { Pixels, Rgb } from '../_image-kit/pixels';

export { extractPalette, formatColor, paletteText, swatchStrip };
export type { PaletteColor, ColorFormat };

type ColorFormat = 'hex' | 'rgb' | 'hsl';
interface PaletteColor {
  color: Rgb;
  /** Share of the picture (0..1). */
  share: number;
}

/** The `count` main colours, biggest share first. Almost see-through pixels are ignored. */
function extractPalette(src: Pixels, count: number): PaletteColor[] {
  // Look at no more than ~40,000 pixels.
  const step = Math.max(1, Math.floor(Math.sqrt((src.width * src.height) / 40000)));
  const samples: number[][] = [];
  for (let y = 0; y < src.height; y += step) {
    for (let x = 0; x < src.width; x += step) {
      const i = (y * src.width + x) * 4;
      if (src.data[i + 3] >= 128) {
        samples.push([src.data[i], src.data[i + 1], src.data[i + 2]]);
      }
    }
  }
  if (samples.length === 0) {
    return [];
  }
  let boxes: number[][][] = [samples];
  while (boxes.length < count) {
    // Split the box with the widest range (ignoring boxes with a single colour).
    let best = -1;
    let bestRange = 0;
    let bestChannel = 0;
    boxes.forEach((box, index) => {
      for (let c = 0; c < 3; c++) {
        let lo = 255;
        let hi = 0;
        for (const p of box) {
          lo = Math.min(lo, p[c]);
          hi = Math.max(hi, p[c]);
        }
        if (hi - lo > bestRange) {
          bestRange = hi - lo;
          best = index;
          bestChannel = c;
        }
      }
    });
    if (best < 0) {
      break;
    }
    const box = boxes[best];
    let lo = 255;
    let hi = 0;
    for (const p of box) {
      lo = Math.min(lo, p[bestChannel]);
      hi = Math.max(hi, p[bestChannel]);
    }
    // Split in the middle of the widest channel, so a rare colour is not pulled into a big group.
    const middle = (lo + hi) / 2;
    boxes = [...boxes.slice(0, best), box.filter((p) => p[bestChannel] <= middle), box.filter((p) => p[bestChannel] > middle), ...boxes.slice(best + 1)].filter((b) => b.length > 0);
  }
  return boxes
    .map((box) => {
      const sum = [0, 0, 0];
      for (const p of box) {
        sum[0] += p[0];
        sum[1] += p[1];
        sum[2] += p[2];
      }
      return { color: sum.map((v) => Math.round(v / box.length)) as Rgb, share: box.length / samples.length };
    })
    .toSorted((a, b) => b.share - a.share);
}

function formatColor([r, g, b]: Rgb, format: ColorFormat): string {
  if (format === 'rgb') {
    return `rgb(${r}, ${g}, ${b})`;
  }
  if (format === 'hsl') {
    const [h, s, l] = rgbToHsl(r, g, b);
    return `hsl(${Math.round(h)}, ${Math.round(s * 100)}%, ${Math.round(l * 100)}%)`;
  }
  return toHex(r, g, b);
}

const paletteText = (palette: PaletteColor[], format: ColorFormat) =>
  palette.map((p) => `${formatColor(p.color, format)}  ${Math.round(p.share * 100)}%`).join('\n');

/** The colours as a row of squares, in order, ready to save. */
function swatchStrip(palette: PaletteColor[], size = 96): Pixels {
  const out = createPixels(Math.max(1, palette.length) * size, size);
  palette.forEach((p, n) => {
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const i = (y * out.width + n * size + x) * 4;
        out.data.set([p.color[0], p.color[1], p.color[2], 255], i);
      }
    }
  });
  return out;
}

