import { describe, expect, it } from 'vitest';
import { at, solid } from '../_image-kit/test-helpers';
import { memeFontPixels, placeMemeText } from './service';

const white = solid(10, 4, [255, 255, 255, 255]);
const black = () => solid(100, 100, [0, 0, 0, 255]);

describe('placeMemeText', () => {
  it('top text is centred under the top edge', () => {
    const out = placeMemeText(black(), white, null);
    expect(at(out, 50, 2)).toEqual([255, 255, 255, 255]);
    expect(at(out, 50, 1)).toEqual([0, 0, 0, 255]);
    expect(at(out, 50, 98)).toEqual([0, 0, 0, 255]);
  });

  it('bottom text sits above the bottom edge', () => {
    const out = placeMemeText(black(), null, white);
    expect(at(out, 50, 97)).toEqual([255, 255, 255, 255]);
    expect(at(out, 50, 98)).toEqual([0, 0, 0, 255]);
    expect(at(out, 50, 2)).toEqual([0, 0, 0, 255]);
  });

  it('both at once, and neither changes nothing', () => {
    const both = placeMemeText(black(), white, white);
    expect(at(both, 50, 2)[0]).toBe(255);
    expect(at(both, 50, 97)[0]).toBe(255);
    expect([...placeMemeText(black(), null, null).data]).toEqual([...black().data]);
  });

  it('font size follows the width', () => {
    expect(memeFontPixels(1000, 10)).toBe(100);
    expect(memeFontPixels(50, 1)).toBe(10);
  });
});
