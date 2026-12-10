import { describe, expect, it } from 'vitest';
import { at, px, solid } from '../_image-kit/test-helpers';
import { fractionRect, pixelate } from './service';

// 4x2: black, white, black, white / white, black, white, black
const checker = () => px(4, 2, [0, 0, 0, 255, 255, 255, 255, 255, 0, 0, 0, 255, 255, 255, 255, 255, 255, 255, 255, 255, 0, 0, 0, 255, 255, 255, 255, 255, 0, 0, 0, 255]);

describe('pixelate', () => {
  it('a 2x2 block becomes its average', () => {
    const out = pixelate(checker(), 2);
    for (const [x, y] of [[0, 0], [1, 0], [0, 1], [1, 1], [2, 0], [3, 1]]) {
      expect(at(out, x, y)).toEqual([128, 128, 128, 255]);
    }
  });

  it('a block of 1 changes nothing', () => {
    expect([...pixelate(checker(), 1).data]).toEqual([...checker().data]);
  });

  it('works on blocks cut by the edge', () => {
    const out = pixelate(checker(), 3);
    // First block: 3x2 = 6 pixels, 3 black and 3 white.
    expect(at(out, 0, 0)).toEqual([128, 128, 128, 255]);
    // Second block: the last column only (black, white).
    expect(at(out, 3, 0)).toEqual([128, 128, 128, 255]);
  });

  it('only the chosen area changes', () => {
    const out = pixelate(checker(), 2, { x: 0, y: 0, width: 2, height: 2 });
    expect(at(out, 0, 0)).toEqual([128, 128, 128, 255]);
    expect(at(out, 2, 0)).toEqual([0, 0, 0, 255]);
    expect(at(out, 3, 0)).toEqual([255, 255, 255, 255]);
  });

  it('see-through pixels do not drag the colour to black', () => {
    const out = pixelate(px(2, 1, [200, 100, 50, 255, 0, 0, 0, 0]), 2);
    expect(at(out, 0, 0)).toEqual([200, 100, 50, 128]);
  });

  it('a flat picture stays the same', () => {
    expect(at(pixelate(solid(5, 5, [9, 8, 7, 255]), 4), 4, 4)).toEqual([9, 8, 7, 255]);
  });
});

describe('fractionRect', () => {
  it('turns a selection into pixels, kept inside the picture', () => {
    expect(fractionRect(solid(100, 50, [0, 0, 0, 255]), { x: 0.1, y: 0.2, w: 0.5, h: 0.5 })).toEqual({ x: 10, y: 10, width: 50, height: 25 });
    expect(fractionRect(solid(100, 50, [0, 0, 0, 255]), { x: 0.9, y: 0.9, w: 0.5, h: 0.5 })).toEqual({ x: 90, y: 45, width: 10, height: 5 });
  });
});
