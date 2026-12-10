import { describe, expect, it } from 'vitest';
import { at, px } from '../_image-kit/test-helpers';
import { computeHistogram, drawHistogram, histogramStats } from './service';

const src = px(4, 1, [0, 0, 0, 255, 255, 255, 255, 255, 255, 0, 0, 255, 9, 9, 9, 0]);

describe('computeHistogram', () => {
  it('counts every level and skips fully see-through pixels', () => {
    const h = computeHistogram(src);
    expect(h.count).toBe(3);
    expect(h.red[0]).toBe(1);
    expect(h.red[255]).toBe(2);
    expect(h.green[255]).toBe(1);
    expect(h.green[0]).toBe(2);
    expect(h.luma[0]).toBe(1);
    expect(h.luma[255]).toBe(1);
    expect(h.luma[54]).toBe(1);
  });

  it('every channel adds up to the count', () => {
    const h = computeHistogram(src);
    for (const bins of [h.red, h.green, h.blue, h.luma]) {
      expect(bins.reduce((a, b) => a + b, 0)).toBe(3);
    }
  });
});

describe('histogramStats', () => {
  it('min, max, mean and median of the red channel', () => {
    const { red, count } = histogramStats(computeHistogram(src));
    expect(count).toBe(3);
    expect(red).toEqual({ min: 0, max: 255, mean: 170, median: 255 });
  });

  it('an empty picture gives zeros', () => {
    expect(histogramStats(computeHistogram(px(1, 1, [1, 2, 3, 0]))).luma).toEqual({ min: 0, max: 0, mean: 0, median: 0 });
  });
});

describe('drawHistogram', () => {
  it('is 512 wide, draws a bar where the data is and nothing elsewhere', () => {
    const flat = px(2, 1, [100, 100, 100, 255, 100, 100, 100, 255]);
    const picture = drawHistogram(computeHistogram(flat), 'luminance', 100);
    expect([picture.width, picture.height]).toEqual([512, 100]);
    // Level 100 is at x = 200 and 201, full height.
    expect(at(picture, 200, 99)[0]).toBeGreaterThan(100);
    expect(at(picture, 200, 10)[0]).toBeGreaterThan(100);
    expect(at(picture, 100, 99)).toEqual([24, 24, 28, 255]);
  });

  it('rgb mode draws the colours separately', () => {
    const red = px(1, 1, [255, 0, 0, 255]);
    const picture = drawHistogram(computeHistogram(red), 'rgb', 50);
    const bright = at(picture, 2 * 255, 49);
    expect(bright[0]).toBeGreaterThan(bright[2]);
  });
});
