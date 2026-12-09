// Options follow SnapOtter's image enhancement tool (apps/api/src/routes/tools/image-enhancement.ts, AGPL-3.0): an
// automatic fix with an intensity and a switch per step. Here the steps are written for the browser: auto levels
// (stretches each channel so the darkest and lightest real pixels reach black and white) and white balance (grey
// world: the average colour is pulled to neutral grey).
import { clamp, clamp255, clonePixels } from '../_image-kit/pixels';
import type { Pixels } from '../_image-kit/pixels';

export { enhance, channelRange };
export type { EnhanceOptions };

interface EnhanceOptions {
  levels: boolean;
  whiteBalance: boolean;
  /** 0..100: how much of the correction is applied. */
  intensity: number;
}

/** The value below which `low` percent of the pixels fall, and above which `high` percent do (per channel). */
function channelRange(src: Pixels, channel: number, low = 0.5, high = 0.5): [number, number] {
  const bins = Array.from({ length: 256 }, () => 0);
  let total = 0;
  for (let i = 0; i < src.data.length; i += 4) {
    if (src.data[i + 3] > 0) {
      bins[src.data[i + channel]]++;
      total++;
    }
  }
  if (total === 0) {
    return [0, 255];
  }
  const lowCut = (total * low) / 100;
  const highCut = (total * high) / 100;
  let acc = 0;
  let lo = 0;
  while (lo < 255 && acc + bins[lo] <= lowCut) {
    acc += bins[lo++];
  }
  acc = 0;
  let hi = 255;
  while (hi > 0 && acc + bins[hi] <= highCut) {
    acc += bins[hi--];
  }
  return hi > lo ? [lo, hi] : [0, 255];
}

function enhance(src: Pixels, o: EnhanceOptions): Pixels {
  const mix = clamp(o.intensity, 0, 100) / 100;
  const out = clonePixels(src);
  const gain = [1, 1, 1];
  if (o.whiteBalance) {
    const sum = [0, 0, 0];
    let n = 0;
    for (let i = 0; i < src.data.length; i += 4) {
      if (src.data[i + 3] > 0) {
        sum[0] += src.data[i];
        sum[1] += src.data[i + 1];
        sum[2] += src.data[i + 2];
        n++;
      }
    }
    if (n > 0) {
      const mean = sum.map((v) => v / n);
      const grey = (mean[0] + mean[1] + mean[2]) / 3;
      for (let c = 0; c < 3; c++) {
        // At most 40% change, so a picture that is meant to be orange does not turn grey.
        gain[c] = mean[c] > 0 ? clamp(grey / mean[c], 0.6, 1.6) : 1;
      }
    }
  }
  // Levels are measured after the white balance, so both steps work together.
  let balanced = out;
  if (o.whiteBalance) {
    balanced = clonePixels(src);
    for (let i = 0; i < balanced.data.length; i += 4) {
      for (let c = 0; c < 3; c++) {
        balanced.data[i + c] = clamp255(src.data[i + c] * gain[c]);
      }
    }
  }
  const ranges = [0, 1, 2].map((c) => (o.levels ? channelRange(balanced, c) : ([0, 255] as [number, number])));
  for (let i = 0; i < out.data.length; i += 4) {
    for (let c = 0; c < 3; c++) {
      const [lo, hi] = ranges[c];
      const fixed = clamp255(((balanced.data[i + c] - lo) / (hi - lo)) * 255);
      out.data[i + c] = src.data[i + c] * (1 - mix) + fixed * mix;
    }
  }
  return out;
}
