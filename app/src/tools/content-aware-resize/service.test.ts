import { describe, expect, it } from 'vitest';
import { createPixels } from '../_image-kit/pixels';
import type { Pixels } from '../_image-kit/pixels';
import { at } from '../_image-kit/test-helpers';
import { carveSeams, contentAwareResize, fitBudget } from './service';

/** Grey picture (value 20) with a bright vertical bar (value 250) at the given columns. */
function bar(width: number, height: number, columns: number[]): Pixels {
  const p = createPixels(width, height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const v = columns.includes(x) ? 250 : 20;
      p.data.set([v, v, v, 255], (y * width + x) * 4);
    }
  }
  return p;
}
const brightColumns = (p: Pixels) => Array.from({ length: p.width }, (_, x) => x).filter((x) => at(p, x, 0)[0] === 250);

describe('carveSeams', () => {
  it('makes the picture narrower by the number of seams', () => {
    const out = carveSeams(bar(12, 5, [6]), 4);
    expect([out.width, out.height]).toEqual([8, 5]);
  });

  it('removes flat columns and keeps the bright bar whole', () => {
    const out = carveSeams(bar(16, 6, [8, 9]), 6);
    expect(out.width).toBe(10);
    expect(brightColumns(out)).toHaveLength(2);
    for (let y = 0; y < 6; y++) {
      const row = Array.from({ length: out.width }, (_, x) => at(out, x, y)[0]);
      expect(row.filter((v) => v === 250)).toHaveLength(2);
    }
  });

  it('never goes below one column', () => {
    expect(carveSeams(bar(4, 3, [1]), 10).width).toBe(1);
  });

  it('stops when asked to', () => {
    const controller = new AbortController();
    controller.abort();
    expect(() => carveSeams(bar(8, 4, [3]), 2, undefined, controller.signal)).toThrow();
  });
});

describe('contentAwareResize', () => {
  it('shrinks width and height to the target', () => {
    const out = contentAwareResize(bar(20, 10, [10]), { width: 14, height: 7 });
    expect([out.width, out.height]).toEqual([14, 7]);
  });

  it('a side set to 0 stays as it is, and a bigger target changes nothing', () => {
    const out = contentAwareResize(bar(20, 10, [10]), { width: 15, height: 0 });
    expect([out.width, out.height]).toEqual([15, 10]);
    expect(contentAwareResize(bar(20, 10, [10]), { width: 40, height: 0 }).width).toBe(20);
  });

  it('reports progress up to 1', () => {
    const seen: number[] = [];
    contentAwareResize(bar(12, 6, [5]), { width: 8, height: 4, onProgress: (f) => seen.push(f) });
    expect(seen.at(-1)).toBe(1);
    expect(seen).toHaveLength(6);
  });

  it('a big picture is reduced to the budget first', () => {
    const { width, height } = fitBudget(3000, 2000);
    expect(width * height).toBeLessThanOrEqual(1_500_000);
    expect(width / height).toBeCloseTo(1.5, 1);
    expect(fitBudget(800, 600).scale).toBe(1);
  });
});
