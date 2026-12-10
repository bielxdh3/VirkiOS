import { describe, expect, it } from 'vitest';
import { createPixels } from '../_image-kit/pixels';
import { at, px, solid } from '../_image-kit/test-helpers';
import { channelRange, enhance } from './service';

/** A dull picture: values only between 60 and 180, spread evenly over 121 pixels. */
function dull() {
  const p = createPixels(121, 1);
  for (let x = 0; x < 121; x++) {
    p.data.set([60 + x, 60 + x, 60 + x, 255], x * 4);
  }
  return p;
}

describe('channelRange', () => {
  it('finds the darkest and lightest values', () => {
    expect(channelRange(dull(), 0, 0, 0)).toEqual([60, 180]);
  });

  it('ignores a tiny share of outliers', () => {
    const p = createPixels(1000, 1);
    for (let i = 0; i < 1000; i++) {
      const v = 50 + (i % 101);
      p.data.set([v, v, v, 255], i * 4);
    }
    p.data.set([0, 0, 0, 255], 0);
    p.data.set([255, 255, 255, 255], 4);
    expect(channelRange(p, 0, 0.5, 0.5)).toEqual([50, 150]);
  });

  it('a flat picture gives the full range, so nothing is stretched', () => {
    expect(channelRange(solid(4, 4, [90, 90, 90, 255]), 0)).toEqual([0, 255]);
  });
});

describe('enhance', () => {
  it('auto levels stretches a dull picture to black and white', () => {
    const out = enhance(dull(), { levels: true, whiteBalance: false, intensity: 100 });
    expect(at(out, 0, 0)[0]).toBeLessThanOrEqual(3);
    expect(at(out, 120, 0)[0]).toBeGreaterThanOrEqual(252);
    expect(at(out, 60, 0)[0]).toBeGreaterThan(110);
    expect(at(out, 60, 0)[0]).toBeLessThan(145);
  });

  it('intensity 0 changes nothing, 50 is halfway', () => {
    const src = dull();
    expect([...enhance(src, { levels: true, whiteBalance: true, intensity: 0 }).data]).toEqual([...src.data]);
    const half = at(enhance(src, { levels: true, whiteBalance: false, intensity: 50 }), 0, 0)[0];
    expect(half).toBeGreaterThan(25);
    expect(half).toBeLessThan(35);
  });

  it('white balance pulls a colour cast towards grey', () => {
    const warm = solid(4, 4, [200, 150, 100, 255]);
    const out = at(enhance(warm, { levels: false, whiteBalance: true, intensity: 100 }), 0, 0);
    expect(Math.abs(out[0] - out[2])).toBeLessThan(200 - 100);
    expect(out[0]).toBeLessThan(200);
    expect(out[2]).toBeGreaterThan(100);
  });

  it('keeps alpha and does nothing with both steps off', () => {
    const src = px(1, 1, [10, 20, 30, 99]);
    expect([...enhance(src, { levels: false, whiteBalance: false, intensity: 100 }).data]).toEqual([10, 20, 30, 99]);
  });
});
