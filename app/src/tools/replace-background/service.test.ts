import { describe, expect, it } from 'vitest';
import { createPixels } from '../_image-ai/pixels';
import { at, px, solid } from '../_image-ai/test-helpers';
import { replaceBackground } from './service';
import type { ReplaceOptions } from './service';

// 4x1 original: red subject on the left half, green background on the right half.
const original = () => px(4, 1, [255, 0, 0, 255, 255, 0, 0, 255, 0, 255, 0, 255, 0, 255, 0, 255]);
// The same with the background made see-through.
const cutout = () => px(4, 1, [255, 0, 0, 255, 255, 0, 0, 255, 0, 255, 0, 0, 0, 255, 0, 0]);
const base: ReplaceOptions = { mode: 'color', color: '#0000ff', blur: 50 };

describe('replaceBackground', () => {
  it('colour: the subject stays and the background is the colour', () => {
    const out = replaceBackground(original(), cutout(), base);
    expect(at(out, 0, 0)).toEqual([255, 0, 0, 255]);
    expect(at(out, 3, 0)).toEqual([0, 0, 255, 255]);
  });

  it('image: fills the picture with the new background', () => {
    const out = replaceBackground(original(), cutout(), { ...base, mode: 'image', image: solid(10, 10, [9, 8, 7, 255]) });
    expect(at(out, 3, 0)).toEqual([9, 8, 7, 255]);
    expect(at(out, 1, 0)).toEqual([255, 0, 0, 255]);
  });

  it('image mode without a picture falls back to the colour', () => {
    expect(at(replaceBackground(original(), cutout(), { ...base, mode: 'image' }), 3, 0)).toEqual([0, 0, 255, 255]);
  });

  it('blur: the background is the original, blurred; the subject is untouched', () => {
    const src = createPixels(40, 40);
    const cut = createPixels(40, 40);
    for (let y = 0; y < 40; y++) {
      for (let x = 0; x < 40; x++) {
        const subject = x < 20;
        src.data.set(subject ? [255, 0, 0, 255] : [(x + y) % 2 ? 0 : 255, 255, 0, 255], (y * 40 + x) * 4);
        cut.data.set(subject ? [255, 0, 0, 255] : [0, 0, 0, 0], (y * 40 + x) * 4);
      }
    }
    const out = replaceBackground(src, cut, { ...base, mode: 'blur', blur: 100 });
    expect(at(out, 5, 5)).toEqual([255, 0, 0, 255]);
    // Far from the subject the checkerboard is averaged out.
    const [r] = at(out, 38, 20);
    expect(r).toBeGreaterThan(80);
    expect(r).toBeLessThan(180);
  });

  it('a soft edge (half see-through) mixes subject and new background', () => {
    const soft = px(1, 1, [255, 0, 0, 128]);
    const out = replaceBackground(px(1, 1, [255, 0, 0, 255]), soft, base);
    expect(at(out, 0, 0)).toEqual([128, 0, 127, 255]);
  });

  it('a cut-out of another size is stretched to the original', () => {
    const out = replaceBackground(original(), solid(2, 1, [1, 2, 3, 255]), base);
    expect([out.width, out.height]).toEqual([4, 1]);
    expect(at(out, 2, 0)).toEqual([1, 2, 3, 255]);
  });
});
