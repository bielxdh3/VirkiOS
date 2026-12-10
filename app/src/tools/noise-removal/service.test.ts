import { describe, expect, it } from 'vitest';
import { createPixels } from '../_image-kit/pixels';
import type { Pixels } from '../_image-kit/pixels';
import { at, solid } from '../_image-kit/test-helpers';
import { bilateralFilter, medianFilter, removeNoise } from './service';
import type { NoiseOptions } from './service';

const base: NoiseOptions = { method: 'median', strength: 50, detail: 50, colorNoise: 0 };

/** Mid grey with a single bright speck in the middle. */
function speck(size = 9, value = 255): Pixels {
  const p = solid(size, size, [100, 100, 100, 255]);
  const m = (size >> 1) * size + (size >> 1);
  p.data.set([value, value, value, 255], m * 4);
  return p;
}

/** Left half dark, right half light, with one speck on the dark side. */
function edge(): Pixels {
  const p = createPixels(12, 9);
  for (let y = 0; y < 9; y++) {
    for (let x = 0; x < 12; x++) {
      const v = x < 6 ? 40 : 200;
      p.data.set([v, v, v, 255], (y * 12 + x) * 4);
    }
  }
  p.data.set([120, 120, 120, 255], (4 * 12 + 2) * 4);
  return p;
}

describe('medianFilter', () => {
  it('removes a single speck completely', () => {
    expect(at(medianFilter(speck(), 1), 4, 4)).toEqual([100, 100, 100, 255]);
  });

  it('keeps a straight edge where it was', () => {
    const out = medianFilter(edge(), 1);
    expect(at(out, 5, 4)[0]).toBe(40);
    expect(at(out, 6, 4)[0]).toBe(200);
    expect(at(out, 2, 4)[0]).toBe(40);
  });

  it('keeps alpha', () => {
    const p = solid(3, 3, [10, 10, 10, 77]);
    expect(at(medianFilter(p, 1), 1, 1)[3]).toBe(77);
  });
});

describe('bilateralFilter', () => {
  it('flattens a faint speck but keeps a strong edge', () => {
    const out = bilateralFilter(edge(), 3, 2, 60);
    expect(Math.abs(at(out, 2, 4)[0] - 40)).toBeLessThan(Math.abs(120 - 40));
    expect(at(out, 5, 4)[0]).toBeLessThan(60);
    expect(at(out, 6, 4)[0]).toBeGreaterThan(180);
  });

  it('reports each row', () => {
    const rows: number[] = [];
    bilateralFilter(speck(5), 1, 1, 20, (y) => rows.push(y));
    expect(rows).toEqual([0, 1, 2, 3, 4]);
  });
});

describe('removeNoise', () => {
  it('strength 0 returns the picture as it is', () => {
    const p = speck();
    expect([...removeNoise(p, { ...base, strength: 0 }).data]).toEqual([...p.data]);
  });

  it('both methods calm a speck', () => {
    for (const method of ['median', 'bilateral'] as const) {
      const out = removeNoise(speck(9, 130), { ...base, method });
      expect(at(out, 4, 4)[0]).toBeLessThan(130);
    }
  });

  it('colour noise smoothing pulls a colour speckle back towards its surroundings', () => {
    const p = solid(7, 7, [100, 100, 100, 255]);
    p.data.set([140, 100, 60, 255], (3 * 7 + 3) * 4);
    const out = removeNoise(p, { ...base, strength: 0, colorNoise: 100 });
    const [r, , b] = at(out, 3, 3);
    expect(Math.abs(r - b)).toBeLessThan(80);
  });
});
