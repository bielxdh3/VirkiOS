import { describe, expect, it } from 'vitest';
import { createPixels } from '../_image-ai/pixels';
import { cropToScale } from './service';

describe('image-upscale regressions (found in review)', () => {
  it('cuts the padded answer back to the size asked for (the model pads to a multiple of 8)', () => {
    // A 101 x 99 picture at x2 must be 202 x 198; the model answers 208 x 208 (104 x 104 padded, then doubled).
    const padded = createPixels(208, 208);
    for (let y = 0; y < 208; y++) {
      for (let x = 0; x < 208; x++) {
        padded.data.set([x % 256, y % 256, 7, 255], (y * 208 + x) * 4);
      }
    }
    const out = cropToScale(padded, 101, 99, 2);
    expect([out.width, out.height]).toEqual([202, 198]);
    // The top-left stays where it was: the mirrored strip is on the right and the bottom.
    expect(Array.from(out.data.slice(0, 4))).toEqual([0, 0, 7, 255]);
    const last = (197 * 202 + 201) * 4;
    expect(Array.from(out.data.slice(last, last + 4))).toEqual([201, 197, 7, 255]);
  });

  it('leaves an answer that already has the right size alone', () => {
    const exact = createPixels(16, 8);
    expect(cropToScale(exact, 8, 4, 2)).toBe(exact);
  });
});
