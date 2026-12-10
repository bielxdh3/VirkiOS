// Options follow SnapOtter's histogram tool (apps/api/src/routes/tools/histogram.ts, AGPL-3.0); counted and drawn in
// the browser.
import { createPixels, luminance } from '../_image-kit/pixels';
import type { Pixels, Rgba } from '../_image-kit/pixels';

export { computeHistogram, histogramStats, drawHistogram };
export type { Histogram, ChannelStats, HistogramMode };

type HistogramMode = 'rgb' | 'luminance';
interface Histogram {
  red: number[];
  green: number[];
  blue: number[];
  luma: number[];
  /** Pixels counted (see-through ones are skipped). */
  count: number;
}
interface ChannelStats {
  min: number;
  max: number;
  mean: number;
  median: number;
}

function computeHistogram(src: Pixels): Histogram {
  const h: Histogram = { red: Array.from({ length: 256 }, () => 0), green: Array.from({ length: 256 }, () => 0), blue: Array.from({ length: 256 }, () => 0), luma: Array.from({ length: 256 }, () => 0), count: 0 };
  for (let i = 0; i < src.data.length; i += 4) {
    if (src.data[i + 3] === 0) {
      continue;
    }
    h.red[src.data[i]]++;
    h.green[src.data[i + 1]]++;
    h.blue[src.data[i + 2]]++;
    h.luma[Math.round(luminance(src.data[i], src.data[i + 1], src.data[i + 2]))]++;
    h.count++;
  }
  return h;
}

function statsOf(bins: number[]): ChannelStats {
  const total = bins.reduce((a, b) => a + b, 0);
  if (total === 0) {
    return { min: 0, max: 0, mean: 0, median: 0 };
  }
  let min = 0;
  while (bins[min] === 0) {
    min++;
  }
  let max = 255;
  while (bins[max] === 0) {
    max--;
  }
  let sum = 0;
  let seen = 0;
  let median = 0;
  bins.forEach((n, value) => {
    sum += n * value;
    if (seen < total / 2 && seen + n >= total / 2) {
      median = value;
    }
    seen += n;
  });
  return { min, max, mean: Math.round((sum / total) * 10) / 10, median };
}

function histogramStats(h: Histogram): { red: ChannelStats; green: ChannelStats; blue: ChannelStats; luma: ChannelStats; count: number } {
  return { red: statsOf(h.red), green: statsOf(h.green), blue: statsOf(h.blue), luma: statsOf(h.luma), count: h.count };
}

/** The histogram as a picture, 2 pixels per level: red, green and blue added together, or the brightness alone. */
function drawHistogram(h: Histogram, mode: HistogramMode, height = 256): Pixels {
  const width = 512;
  const out = createPixels(width, height, [24, 24, 28, 255]);
  const series: [number[], Rgba][] = mode === 'rgb'
    ? [[h.red, [255, 70, 70, 255]], [h.green, [70, 255, 70, 255]], [h.blue, [70, 110, 255, 255]]]
    : [[h.luma, [230, 230, 230, 255]]];
  // Scale to the tallest bar that is not a clipped end, so a burnt-out sky does not flatten the rest.
  const inner = series.flatMap(([bins]) => bins.slice(1, 255));
  const peak = Math.max(1, ...inner, ...(inner.every((v) => v === 0) ? series.flatMap(([bins]) => bins) : []));
  for (let level = 0; level < 256; level++) {
    for (const [bins, color] of series) {
      const bar = Math.min(height, Math.round((bins[level] / peak) * (height - 4)));
      for (let k = 0; k < bar; k++) {
        const y = height - 1 - k;
        for (let dx = 0; dx < 2; dx++) {
          const i = (y * width + level * 2 + dx) * 4;
          // Colours add up (a grey spot is white-ish), like the usual photo-editor histogram.
          out.data[i] = Math.min(255, out.data[i] + color[0] * 0.6);
          out.data[i + 1] = Math.min(255, out.data[i + 1] + color[1] * 0.6);
          out.data[i + 2] = Math.min(255, out.data[i + 2] + color[2] * 0.6);
        }
      }
    }
  }
  return out;
}
