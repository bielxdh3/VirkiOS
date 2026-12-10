// Noise removal. SnapOtter's tool (apps/api/src/routes/tools/noise-removal.ts, AGPL-3.0) calls a server-side engine with
// quality tiers, strength, detail and colour-noise settings; here the same three sliders drive two classic filters
// that run in the browser: a median filter and a bilateral (edge-keeping) filter.
import { clamp, clonePixels, luminance } from '../_image-kit/pixels';
import type { Pixels } from '../_image-kit/pixels';

export { medianFilter, bilateralFilter, removeNoise };
export type { NoiseOptions };

interface NoiseOptions {
  method: 'median' | 'bilateral';
  /** 0..100: how strong the smoothing is. */
  strength: number;
  /** 0..100: how much edges and fine detail are protected (bilateral). */
  detail: number;
  /** 0..100: extra smoothing of colour speckles only (the colour channels, not the brightness). */
  colorNoise: number;
  onProgress?: (fraction: number) => void;
  signal?: AbortSignal;
}

/** Each pixel becomes the middle value of its (2r+1) x (2r+1) neighbourhood, channel by channel. */
function medianFilter(src: Pixels, radius: number): Pixels {
  const r = Math.max(1, Math.round(radius));
  const out = clonePixels(src);
  const window: number[] = [];
  for (let y = 0; y < src.height; y++) {
    for (let x = 0; x < src.width; x++) {
      for (let c = 0; c < 3; c++) {
        window.length = 0;
        for (let dy = -r; dy <= r; dy++) {
          const yy = clamp(y + dy, 0, src.height - 1);
          for (let dx = -r; dx <= r; dx++) {
            window.push(src.data[(yy * src.width + clamp(x + dx, 0, src.width - 1)) * 4 + c]);
          }
        }
        window.sort((a, b) => a - b);
        out.data[(y * src.width + x) * 4 + c] = window[window.length >> 1];
      }
    }
  }
  return out;
}

/** Averages neighbours that look like the pixel, so flat noisy areas smooth out while edges stay sharp. */
function bilateralFilter(src: Pixels, radius: number, spatialSigma: number, rangeSigma: number, onRow?: (y: number) => void): Pixels {
  const r = Math.max(1, Math.round(radius));
  const out = clonePixels(src);
  const spatial: number[] = [];
  for (let dy = -r; dy <= r; dy++) {
    for (let dx = -r; dx <= r; dx++) {
      spatial.push(Math.exp(-(dx * dx + dy * dy) / (2 * spatialSigma * spatialSigma)));
    }
  }
  const rangeScale = 1 / (2 * rangeSigma * rangeSigma);
  for (let y = 0; y < src.height; y++) {
    for (let x = 0; x < src.width; x++) {
      const i = (y * src.width + x) * 4;
      let sr = 0;
      let sg = 0;
      let sb = 0;
      let total = 0;
      let k = 0;
      for (let dy = -r; dy <= r; dy++) {
        const yy = clamp(y + dy, 0, src.height - 1);
        for (let dx = -r; dx <= r; dx++, k++) {
          const j = (yy * src.width + clamp(x + dx, 0, src.width - 1)) * 4;
          const dr = src.data[j] - src.data[i];
          const dg = src.data[j + 1] - src.data[i + 1];
          const db = src.data[j + 2] - src.data[i + 2];
          const weight = spatial[k] * Math.exp(-(dr * dr + dg * dg + db * db) * rangeScale);
          sr += src.data[j] * weight;
          sg += src.data[j + 1] * weight;
          sb += src.data[j + 2] * weight;
          total += weight;
        }
      }
      out.data[i] = sr / total;
      out.data[i + 1] = sg / total;
      out.data[i + 2] = sb / total;
    }
    onRow?.(y);
  }
  return out;
}

/** Smooths only the colour of each pixel (chroma) over a small area and keeps its brightness. */
function smoothColor(src: Pixels, amount: number): Pixels {
  const mix = clamp(amount / 100, 0, 1);
  if (mix === 0) {
    return src;
  }
  const out = clonePixels(src);
  for (let y = 0; y < src.height; y++) {
    for (let x = 0; x < src.width; x++) {
      let ar = 0;
      let ag = 0;
      let ab = 0;
      let n = 0;
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          const j = (clamp(y + dy, 0, src.height - 1) * src.width + clamp(x + dx, 0, src.width - 1)) * 4;
          // Colour relative to the brightness of that pixel.
          const l = luminance(src.data[j], src.data[j + 1], src.data[j + 2]);
          ar += src.data[j] - l;
          ag += src.data[j + 1] - l;
          ab += src.data[j + 2] - l;
          n++;
        }
      }
      const i = (y * src.width + x) * 4;
      const l = luminance(src.data[i], src.data[i + 1], src.data[i + 2]);
      out.data[i] = l + (src.data[i] - l) * (1 - mix) + (ar / n) * mix;
      out.data[i + 1] = l + (src.data[i + 1] - l) * (1 - mix) + (ag / n) * mix;
      out.data[i + 2] = l + (src.data[i + 2] - l) * (1 - mix) + (ab / n) * mix;
    }
  }
  return out;
}

function removeNoise(src: Pixels, o: NoiseOptions): Pixels {
  const strength = clamp(o.strength, 0, 100);
  let out: Pixels;
  if (strength === 0) {
    out = src;
  }
  else if (o.method === 'median') {
    out = medianFilter(src, strength > 66 ? 3 : strength > 33 ? 2 : 1);
  }
  else {
    const radius = strength > 66 ? 4 : strength > 33 ? 3 : 2;
    // High detail protection = a narrow colour range, so only very similar pixels are averaged.
    const rangeSigma = 8 + (strength / 100) * 50 * (1 - clamp(o.detail, 0, 100) / 100 * 0.8);
    out = bilateralFilter(src, radius, radius / 1.5, rangeSigma, (y) => o.onProgress?.((y + 1) / src.height));
  }
  return smoothColor(out, o.colorNoise);
}
