import { describe, expect, it } from 'vitest';
import type { FaceBox } from '../_image-ai/face-box';
import { createPixels } from '../_image-ai/pixels';
import { at, solid } from '../_image-ai/test-helpers';
import { hideFaces } from './service';
import type { HideOptions } from './service';

const base: HideOptions = { effect: 'blur', strength: 60, padding: 0 };
const face = (x: number, y: number, width: number, height: number): FaceBox => ({ x, y, width, height, keypoints: [] });

/** Black and white vertical stripes, 2 pixels each. */
function stripes(size = 40) {
  const p = createPixels(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const v = (x >> 1) % 2 === 0 ? 0 : 255;
      p.data.set([v, v, v, 255], (y * size + x) * 4);
    }
  }
  return p;
}

describe('hideFaces', () => {
  it('blurs the stripes inside the face and leaves the rest alone', () => {
    const src = stripes();
    const out = hideFaces(src, [face(10, 10, 20, 20)], base);
    // Centre of the face: stripes are averaged out to grey.
    const centre = at(out, 20, 20)[0];
    expect(centre).toBeGreaterThan(60);
    expect(centre).toBeLessThan(200);
    // Outside the face: untouched.
    expect(at(out, 2, 2)).toEqual(at(src, 2, 2));
    expect(at(out, 38, 38)).toEqual(at(src, 38, 38));
    expect(at(out, 9, 20)).toEqual(at(src, 9, 20));
  });

  it('the corners of the box are not covered (the effect is an oval)', () => {
    const src = stripes();
    const out = hideFaces(src, [face(10, 10, 20, 20)], base);
    expect(at(out, 10, 10)).toEqual(at(src, 10, 10));
  });

  it('padding makes the covered area bigger', () => {
    const src = stripes();
    const tight = hideFaces(src, [face(15, 15, 10, 10)], { ...base, padding: 0 });
    const roomy = hideFaces(src, [face(15, 15, 10, 10)], { ...base, padding: 100 });
    expect(at(tight, 20, 8)).toEqual(at(src, 20, 8));
    expect(at(roomy, 20, 8)[0]).not.toBe(at(src, 20, 8)[0]);
  });

  it('pixelate gives flat blocks and black gives black', () => {
    const src = stripes();
    const px = hideFaces(src, [face(10, 10, 20, 20)], { ...base, effect: 'pixelate', strength: 100 });
    expect(at(px, 20, 20)[0]).toBe(at(px, 21, 20)[0]);
    const black = hideFaces(solid(30, 30, [200, 100, 50, 255]), [face(5, 5, 20, 20)], { ...base, effect: 'black' });
    expect(at(black, 15, 15)).toEqual([0, 0, 0, 255]);
    expect(at(black, 0, 0)).toEqual([200, 100, 50, 255]);
  });

  it('no faces, no change; a face partly outside the picture does not break', () => {
    const src = stripes();
    expect([...hideFaces(src, [], base).data]).toEqual([...src.data]);
    expect(() => hideFaces(src, [face(30, 30, 40, 40)], base)).not.toThrow();
  });
});
