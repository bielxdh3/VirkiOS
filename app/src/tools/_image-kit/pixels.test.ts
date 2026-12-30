import { describe, expect, it } from 'vitest';
import { createPixels, gaussianBlur, roundedCoverage } from './pixels';

describe('roundedCoverage', () => {
  // A radius under half a pixel (4% of an 8 px card) faded the whole picture to radius + 0.5.
  it.each(['rounded', 'squircle'] as const)('keeps the inside opaque for a tiny %s radius', (shape) => {
    expect(roundedCoverage(8, 8, 0.32, shape)(4, 4)).toBe(1);
  });
});

describe('gaussianBlur', () => {
  // At sigma 0.5 every box was 1 px wide, so the smallest sharpening radius did nothing.
  it('still blurs at the smallest sigma a tool offers', () => {
    const src = createPixels(5, 5, [0, 0, 0, 255]);
    src.data.set([255, 255, 255, 255], (2 * 5 + 2) * 4);
    expect(gaussianBlur(src, 0.5).data[(2 * 5 + 2) * 4]).toBeLessThan(255);
  });
});
