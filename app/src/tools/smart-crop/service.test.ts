import { describe, expect, it } from 'vitest';
import { createPixels } from '../_image-kit/pixels';
import type { Pixels } from '../_image-kit/pixels';
import { findCrop, smartCrop } from './service';

/** Flat grey picture with a busy, saturated patch (chequered orange and blue) at the given place. */
function withPatch(width: number, height: number, px0: number, py0: number, size: number): Pixels {
  const p = createPixels(width, height, [120, 120, 120, 255]);
  for (let y = py0; y < py0 + size; y++) {
    for (let x = px0; x < px0 + size; x++) {
      const on = ((x >> 2) + (y >> 2)) % 2 === 0;
      p.data.set(on ? [230, 120, 60, 255] : [20, 40, 200, 255], (y * width + x) * 4);
    }
  }
  return p;
}

describe('smartCrop', () => {
  it('finds a crop of the asked shape that holds the busy part (right side)', async () => {
    const crop = await findCrop(withPatch(200, 100, 150, 30, 36), 1, 1);
    expect(crop.width).toBe(crop.height);
    expect(crop.x + crop.width).toBeLessThanOrEqual(200);
    // The patch spans x 150..185: it must be inside the crop.
    expect(crop.x).toBeLessThanOrEqual(150);
    expect(crop.x + crop.width).toBeGreaterThanOrEqual(185);
  });

  it('and when it is on the left', async () => {
    const crop = await findCrop(withPatch(200, 100, 10, 30, 36), 1, 1);
    expect(crop.x).toBeLessThanOrEqual(10);
    expect(crop.x + crop.width).toBeGreaterThanOrEqual(46);
  });

  it('returns the pixels of the crop, resized when asked', async () => {
    const out = await smartCrop(withPatch(200, 100, 150, 30, 36), 16, 9);
    expect(out.width / out.height).toBeCloseTo(16 / 9, 1);
    const resized = await smartCrop(withPatch(200, 100, 150, 30, 36), 16, 9, 80);
    expect([resized.width, resized.height]).toEqual([80, 45]);
  });
});
