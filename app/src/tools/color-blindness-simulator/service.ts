// Options follow SnapOtter's colour blindness tool (apps/api/src/routes/tools/color-blindness.ts, AGPL-3.0). The
// matrices are Machado, Oliveira and Fernandes (2009), applied in linear light; the "-anomaly" types are the full
// dichromat matrix blended 60% with the identity.
import { clonePixels } from '../_image-kit/pixels';
import type { Pixels } from '../_image-kit/pixels';

export { simulateColorBlindness, SIMULATIONS };
export type { Simulation };

type Matrix = number[];
const IDENTITY: Matrix = [1, 0, 0, 0, 1, 0, 0, 0, 1];
const PROTAN: Matrix = [0.152286, 1.052583, -0.204868, 0.114503, 0.786281, 0.099216, -0.003882, -0.048116, 1.051998];
const DEUTAN: Matrix = [0.367322, 0.860646, -0.227968, 0.280085, 0.672501, 0.047413, -0.01182, 0.04294, 0.968881];
const TRITAN: Matrix = [1.255528, -0.076749, -0.178779, -0.078411, 0.930809, 0.147602, 0.004733, 0.691367, 0.3039];
const GRAY: Matrix = [0.2126, 0.7152, 0.0722, 0.2126, 0.7152, 0.0722, 0.2126, 0.7152, 0.0722];
const blend = (m: Matrix, s: number): Matrix => m.map((v, i) => (1 - s) * IDENTITY[i] + s * v);

const MATRICES = {
  protanopia: PROTAN,
  deuteranopia: DEUTAN,
  tritanopia: TRITAN,
  protanomaly: blend(PROTAN, 0.6),
  deuteranomaly: blend(DEUTAN, 0.6),
  tritanomaly: blend(TRITAN, 0.6),
  achromatopsia: GRAY,
} as const;
type Simulation = keyof typeof MATRICES;
const SIMULATIONS = Object.keys(MATRICES) as Simulation[];

const toLinear = (v: number) => {
  const c = v / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};
const toSrgb = (c: number) => {
  const v = Math.min(1, Math.max(0, c));
  return 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
};
// One lookup for the 256 possible byte values.
const LINEAR = Array.from({ length: 256 }, (_, i) => toLinear(i));

function simulateColorBlindness(src: Pixels, type: Simulation): Pixels {
  const m = MATRICES[type];
  const out = clonePixels(src);
  for (let i = 0; i < out.data.length; i += 4) {
    const r = LINEAR[src.data[i]];
    const g = LINEAR[src.data[i + 1]];
    const b = LINEAR[src.data[i + 2]];
    out.data[i] = toSrgb(m[0] * r + m[1] * g + m[2] * b);
    out.data[i + 1] = toSrgb(m[3] * r + m[4] * g + m[5] * b);
    out.data[i + 2] = toSrgb(m[6] * r + m[7] * g + m[8] * b);
  }
  return out;
}
