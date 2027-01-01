// Pixel math shared by the picture tools (issue #57). Everything here works on plain RGBA buffers, so it runs (and is
// tested) in node; only `raster.ts` touches the browser.

export { fitPixels, padPixels, tint, withShadow, maskAlpha, roundedCoverage, createPixels, clonePixels, clamp, clamp255, parseHex, toHex, luminance, rgbToHsl, hslToRgb, resizePixels, gaussianBlur, composite, fillRect, cropPixels, coverRect, pixelAt, hasAlpha, flattenOn };
export type { Pixels, Rgb, Rgba };

type Rgb = [number, number, number];
type Rgba = [number, number, number, number];

/** A picture as raw RGBA bytes, row by row (what `getImageData` returns). */
interface Pixels {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}

function createPixels(width: number, height: number, fill: Rgba = [0, 0, 0, 0]): Pixels {
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  const data = new Uint8ClampedArray(w * h * 4);
  if (fill.some((v) => v !== 0)) {
    for (let i = 0; i < data.length; i += 4) {
      data[i] = fill[0];
      data[i + 1] = fill[1];
      data[i + 2] = fill[2];
      data[i + 3] = fill[3];
    }
  }
  return { width: w, height: h, data };
}

const clonePixels = (px: Pixels): Pixels => ({ width: px.width, height: px.height, data: new Uint8ClampedArray(px.data) });
const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const clamp255 = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : v);

/** `#rgb`, `#rrggbb` or `#rrggbbaa`. */
function parseHex(hex: string): Rgba {
  let h = hex.trim().replace(/^#/, '');
  if (h.length === 3 || h.length === 4) {
    h = h.split('').map((c) => c + c).join('');
  }
  if (!/^[\da-f]{6}([\da-f]{2})?$/i.test(h)) {
    throw new Error(`Invalid color: ${hex}`);
  }
  const n = (i: number) => Number.parseInt(h.slice(i, i + 2), 16);
  return [n(0), n(2), n(4), h.length === 8 ? n(6) : 255];
}

const toHex = (r: number, g: number, b: number) => `#${[r, g, b].map((v) => Math.round(clamp255(v)).toString(16).padStart(2, '0')).join('')}`;
const luminance = (r: number, g: number, b: number) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

function pixelAt(px: Pixels, x: number, y: number): Rgba {
  const i = (clamp(y, 0, px.height - 1) * px.width + clamp(x, 0, px.width - 1)) * 4;
  return [px.data[i], px.data[i + 1], px.data[i + 2], px.data[i + 3]];
}

const hasAlpha = (px: Pixels) => {
  for (let i = 3; i < px.data.length; i += 4) {
    if (px.data[i] < 255) {
      return true;
    }
  }
  return false;
};

/** Hue 0..360, saturation and lightness 0..1. */
function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  if (max === min) {
    return [0, 0, l];
  }
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h: number;
  if (max === rn) {
    h = (gn - bn) / d + (gn < bn ? 6 : 0);
  }
  else if (max === gn) {
    h = (bn - rn) / d + 2;
  }
  else {
    h = (rn - gn) / d + 4;
  }
  return [h * 60, s, l];
}

function hslToRgb(h: number, s: number, l: number): Rgb {
  const hue = (((h % 360) + 360) % 360) / 360;
  if (s === 0) {
    return [l * 255, l * 255, l * 255];
  }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const channel = (t0: number) => {
    const t = t0 < 0 ? t0 + 1 : t0 > 1 ? t0 - 1 : t0;
    if (t < 1 / 6) {
      return p + (q - p) * 6 * t;
    }
    if (t < 1 / 2) {
      return q;
    }
    return t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p;
  };
  return [channel(hue + 1 / 3) * 255, channel(hue) * 255, channel(hue - 1 / 3) * 255];
}

/** Bilinear resize (premultiplied, so see-through edges do not bleed dark). Shrinking by a lot averages first. */
function resizePixels(src: Pixels, width: number, height: number): Pixels {
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  if (w === src.width && h === src.height) {
    return clonePixels(src);
  }
  let from = src;
  // Halve until within 2x of the target: plain bilinear would skip pixels when shrinking.
  while (from.width >= w * 2 && from.height >= h * 2) {
    from = halve(from);
  }
  const out = createPixels(w, h);
  const sx = from.width / w;
  const sy = from.height / h;
  for (let y = 0; y < h; y++) {
    const fy = Math.max(0, (y + 0.5) * sy - 0.5);
    const y0 = Math.min(from.height - 1, Math.floor(fy));
    const y1 = Math.min(from.height - 1, y0 + 1);
    const ty = fy - y0;
    for (let x = 0; x < w; x++) {
      const fx = Math.max(0, (x + 0.5) * sx - 0.5);
      const x0 = Math.min(from.width - 1, Math.floor(fx));
      const x1 = Math.min(from.width - 1, x0 + 1);
      const tx = fx - x0;
      const idx = [(y0 * from.width + x0) * 4, (y0 * from.width + x1) * 4, (y1 * from.width + x0) * 4, (y1 * from.width + x1) * 4];
      const wt = [(1 - tx) * (1 - ty), tx * (1 - ty), (1 - tx) * ty, tx * ty];
      let a = 0;
      let r = 0;
      let g = 0;
      let b = 0;
      for (let k = 0; k < 4; k++) {
        const alpha = from.data[idx[k] + 3] * wt[k];
        a += alpha;
        r += from.data[idx[k]] * alpha;
        g += from.data[idx[k] + 1] * alpha;
        b += from.data[idx[k] + 2] * alpha;
      }
      const o = (y * w + x) * 4;
      if (a > 0) {
        out.data[o] = r / a;
        out.data[o + 1] = g / a;
        out.data[o + 2] = b / a;
      }
      out.data[o + 3] = a;
    }
  }
  return out;
}

function halve(src: Pixels): Pixels {
  const w = Math.max(1, src.width >> 1);
  const h = Math.max(1, src.height >> 1);
  const out = createPixels(w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let a = 0;
      let r = 0;
      let g = 0;
      let b = 0;
      for (let dy = 0; dy < 2; dy++) {
        for (let dx = 0; dx < 2; dx++) {
          const i = (Math.min(src.height - 1, y * 2 + dy) * src.width + Math.min(src.width - 1, x * 2 + dx)) * 4;
          const alpha = src.data[i + 3];
          a += alpha;
          r += src.data[i] * alpha;
          g += src.data[i + 1] * alpha;
          b += src.data[i + 2] * alpha;
        }
      }
      const o = (y * w + x) * 4;
      if (a > 0) {
        out.data[o] = r / a;
        out.data[o + 1] = g / a;
        out.data[o + 2] = b / a;
      }
      out.data[o + 3] = a / 4;
    }
  }
  return out;
}

/** Copy of a rectangle (clipped to the picture). */
function cropPixels(src: Pixels, x: number, y: number, width: number, height: number): Pixels {
  const x0 = clamp(Math.round(x), 0, src.width - 1);
  const y0 = clamp(Math.round(y), 0, src.height - 1);
  const w = clamp(Math.round(width), 1, src.width - x0);
  const h = clamp(Math.round(height), 1, src.height - y0);
  const out = createPixels(w, h);
  for (let row = 0; row < h; row++) {
    const from = ((y0 + row) * src.width + x0) * 4;
    out.data.set(src.data.subarray(from, from + w * 4), row * w * 4);
  }
  return out;
}

/** The part of a `srcW` x `srcH` picture that fills a `dstW` x `dstH` box without distortion ("cover"), centred. */
function coverRect(srcW: number, srcH: number, dstW: number, dstH: number): { x: number; y: number; w: number; h: number } {
  const scale = Math.max(dstW / srcW, dstH / srcH);
  const w = Math.min(srcW, dstW / scale);
  const h = Math.min(srcH, dstH / scale);
  return { x: (srcW - w) / 2, y: (srcH - h) / 2, w, h };
}

/** Gaussian-like blur: three box blurs per axis (close to a true Gaussian, linear in the size of the picture). */
function gaussianBlur(src: Pixels, sigma: number): Pixels {
  if (sigma <= 0) {
    return clonePixels(src);
  }
  // Box widths for three passes (from the usual "fast Gaussian blur" derivation).
  const ideal = Math.sqrt((12 * sigma * sigma) / 3 + 1);
  let wl = Math.floor(ideal);
  if (wl % 2 === 0) {
    wl--;
  }
  const wu = wl + 2;
  const m = Math.round((12 * sigma * sigma - 3 * wl * wl - 12 * wl - 9) / (-4 * wl - 4));
  // Three 1 px boxes blur nothing: a small sigma keeps one 3 px box.
  const sizes = [0, 1, 2].map((i) => (i < (wl === 1 ? Math.min(m, 2) : m) ? wl : wu));
  const a = premultiply(src);
  const b = new Float32Array(a.length);
  for (const size of sizes) {
    boxPass(a, b, src.width, src.height, (size - 1) / 2, true);
    boxPass(b, a, src.width, src.height, (size - 1) / 2, false);
  }
  const out = createPixels(src.width, src.height);
  for (let i = 0; i < out.data.length; i += 4) {
    const alpha = a[i + 3];
    if (alpha > 0) {
      out.data[i] = (a[i] * 255) / alpha;
      out.data[i + 1] = (a[i + 1] * 255) / alpha;
      out.data[i + 2] = (a[i + 2] * 255) / alpha;
    }
    out.data[i + 3] = alpha;
  }
  return out;
}

/** Premultiplied channels: colour * alpha / 255 in the first three, alpha in the fourth. */
function premultiply(src: Pixels): Float32Array {
  const out = new Float32Array(src.data.length);
  for (let i = 0; i < out.length; i += 4) {
    const alpha = src.data[i + 3];
    out[i] = (src.data[i] * alpha) / 255;
    out[i + 1] = (src.data[i + 1] * alpha) / 255;
    out[i + 2] = (src.data[i + 2] * alpha) / 255;
    out[i + 3] = alpha;
  }
  return out;
}

/** One box-blur pass along rows (`horizontal`) or columns, with the edge pixel repeated. */
function boxPass(from: Float32Array, to: Float32Array, w: number, h: number, radius: number, horizontal: boolean) {
  const r = Math.max(0, Math.floor(radius));
  const lines = horizontal ? h : w;
  const len = horizontal ? w : h;
  const stride = horizontal ? 4 : w * 4;
  const lineStride = horizontal ? w * 4 : 4;
  const norm = 1 / (2 * r + 1);
  for (let line = 0; line < lines; line++) {
    const base = line * lineStride;
    for (let c = 0; c < 4; c++) {
      let sum = from[base + c] * (r + 1);
      for (let k = 1; k <= r; k++) {
        sum += from[base + Math.min(len - 1, k) * stride + c];
      }
      for (let i = 0; i < len; i++) {
        to[base + i * stride + c] = sum * norm;
        const add = from[base + Math.min(len - 1, i + r + 1) * stride + c];
        const sub = from[base + Math.max(0, i - r) * stride + c];
        sum += add - sub;
      }
    }
  }
}

/** Source-over: draws `src` on `dst` at (x, y), in place, with an extra `opacity` (0..1). */
function composite(dst: Pixels, src: Pixels, x = 0, y = 0, opacity = 1): Pixels {
  const ox = Math.round(x);
  const oy = Math.round(y);
  for (let row = 0; row < src.height; row++) {
    const dy = row + oy;
    if (dy < 0 || dy >= dst.height) {
      continue;
    }
    for (let col = 0; col < src.width; col++) {
      const dx = col + ox;
      if (dx < 0 || dx >= dst.width) {
        continue;
      }
      const s = (row * src.width + col) * 4;
      const sa = (src.data[s + 3] / 255) * opacity;
      if (sa <= 0) {
        continue;
      }
      const d = (dy * dst.width + dx) * 4;
      const da = dst.data[d + 3] / 255;
      const oa = sa + da * (1 - sa);
      for (let c = 0; c < 3; c++) {
        dst.data[d + c] = (src.data[s + c] * sa + dst.data[d + c] * da * (1 - sa)) / oa;
      }
      dst.data[d + 3] = oa * 255;
    }
  }
  return dst;
}

function fillRect(dst: Pixels, x: number, y: number, w: number, h: number, color: Rgba): Pixels {
  const layer = createPixels(Math.max(1, w), Math.max(1, h), color);
  return composite(dst, layer, x, y);
}

/** The picture over a solid colour (what saving as JPEG needs). */
function flattenOn(src: Pixels, color: Rgb = [255, 255, 255]): Pixels {
  return composite(createPixels(src.width, src.height, [...color, 255]), src);
}

/** The picture with extra room around it (filled with `fill`, see-through by default). */
function padPixels(src: Pixels, left: number, top: number, right: number, bottom: number, fill: Rgba = [0, 0, 0, 0]): Pixels {
  const out = createPixels(src.width + left + right, src.height + top + bottom, fill);
  return composite(out, src, left, top);
}

/** Same shape, one colour: every pixel keeps its alpha (times `opacity`). */
function tint(src: Pixels, color: Rgb, opacity = 1): Pixels {
  const out = createPixels(src.width, src.height);
  for (let i = 0; i < out.data.length; i += 4) {
    out.data[i] = color[0];
    out.data[i + 1] = color[1];
    out.data[i + 2] = color[2];
    out.data[i + 3] = src.data[i + 3] * opacity;
  }
  return out;
}

/**
 * The picture over a blurred, offset copy of its own shape. The result is bigger by `margin` on every side, so the
 * caller draws it at (x - margin, y - margin).
 */
function withShadow(src: Pixels, o: { blur: number; dx: number; dy: number; color: Rgb; opacity: number }): { image: Pixels; margin: number } {
  const margin = Math.ceil(o.blur * 3) + Math.ceil(Math.max(Math.abs(o.dx), Math.abs(o.dy)));
  const room = padPixels(src, margin, margin, margin, margin);
  const shadow = gaussianBlur(tint(room, o.color, o.opacity), o.blur);
  const image = createPixels(room.width, room.height);
  composite(image, shadow, o.dx, o.dy);
  composite(image, room);
  return { image, margin };
}

/** Multiplies the alpha of the picture by a mask given as a function of the pixel position (0 = erased, 1 = kept). */
function maskAlpha(src: Pixels, coverage: (x: number, y: number) => number): Pixels {
  const out = clonePixels(src);
  for (let y = 0; y < out.height; y++) {
    for (let x = 0; x < out.width; x++) {
      out.data[(y * out.width + x) * 4 + 3] *= coverage(x, y);
    }
  }
  return out;
}

/**
 * How much of pixel (x, y) is inside a rounded rectangle of the picture's size (1 inside, 0 outside, a fraction on the
 * edge so the curve is smooth). `squircle` rounds with a superellipse; `circle` fits the shorter side.
 */
function roundedCoverage(width: number, height: number, radius: number, shape: 'rounded' | 'squircle' | 'circle' = 'rounded'): (x: number, y: number) => number {
  if (shape === 'circle') {
    const r = Math.min(width, height) / 2;
    return (x, y) => clamp(r - Math.hypot(x + 0.5 - width / 2, y + 0.5 - height / 2) + 0.5, 0, 1);
  }
  const r = clamp(radius, 0, Math.min(width, height) / 2);
  if (r <= 0) {
    return () => 1;
  }
  return (x, y) => {
    // Distance into the corner square, measured from the centre of the corner arc.
    const px = x + 0.5;
    const py = y + 0.5;
    const cx = px < r ? r : px > width - r ? width - r : px;
    const cy = py < r ? r : py > height - r ? height - r : py;
    const dx = Math.abs(px - cx);
    const dy = Math.abs(py - cy);
    // Away from the edges the pixel is inside, however small the radius.
    if (dx === 0 && dy === 0) {
      return 1;
    }
    if (shape === 'squircle') {
      // Superellipse of exponent 4: flatter sides and a softer corner than a plain arc.
      return clamp((1 - ((dx / r) ** 4 + (dy / r) ** 4) ** 0.25) * r + 0.5, 0, 1);
    }
    return clamp(r - Math.hypot(dx, dy) + 0.5, 0, 1);
  };
}

/** The picture placed in a `width` x `height` box: `cover` fills it (cutting the edges), `contain` fits inside it (the rest stays see-through). */
function fitPixels(src: Pixels, width: number, height: number, mode: 'cover' | 'contain'): Pixels {
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  if (mode === 'cover') {
    const part = coverRect(src.width, src.height, w, h);
    return resizePixels(cropPixels(src, part.x, part.y, part.w, part.h), w, h);
  }
  const scale = Math.min(w / src.width, h / src.height);
  const rw = Math.max(1, Math.round(src.width * scale));
  const rh = Math.max(1, Math.round(src.height * scale));
  return composite(createPixels(w, h), resizePixels(src, rw, rh), Math.round((w - rw) / 2), Math.round((h - rh) / 2));
}
