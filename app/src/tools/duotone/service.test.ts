import { describe, expect, it } from 'vitest';
import { at, px } from '../_image-kit/test-helpers';
import { duotone } from './service';

describe('duotone', () => {
  const src = px(3, 1, [0, 0, 0, 255, 255, 255, 255, 255, 128, 128, 128, 90]);

  it('black becomes the shadow colour and white the highlight colour', () => {
    const out = duotone(src, '#102030', '#f0e0d0', 100);
    expect(at(out, 0, 0)).toEqual([16, 32, 48, 255]);
    expect(at(out, 1, 0)).toEqual([240, 224, 208, 255]);
  });

  it('mid grey lands between the two and alpha is kept', () => {
    const out = duotone(src, '#000000', '#ff0000', 100);
    expect(at(out, 2, 0)).toEqual([128, 0, 0, 90]);
  });

  it('intensity 0 changes nothing and 50 is halfway', () => {
    expect(at(duotone(src, '#ff0000', '#0000ff', 0), 1, 0)).toEqual([255, 255, 255, 255]);
    expect(at(duotone(src, '#ff0000', '#0000ff', 50), 1, 0)).toEqual([128, 128, 255, 255]);
  });

  it('rejects a colour that is not hex', () => {
    expect(() => duotone(src, 'red', '#000', 100)).toThrow('Invalid color');
  });
});
