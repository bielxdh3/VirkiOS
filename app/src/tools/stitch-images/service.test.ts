import { describe, expect, it } from 'vitest';
import { at, solid } from '../_image-kit/test-helpers';
import { stitch } from './service';
import type { StitchOptions } from './service';

const base: StitchOptions = { direction: 'horizontal', resizeMode: 'original', alignment: 'start', gap: 0, background: 'color', color: '#ffffff' };
const red = () => solid(10, 20, [255, 0, 0, 255]);
const blue = () => solid(20, 10, [0, 0, 255, 255]);

describe('stitch', () => {
  it('side by side keeps the sizes and aligns to the top', () => {
    const out = stitch([red(), blue()], base);
    expect([out.width, out.height]).toEqual([30, 20]);
    expect(at(out, 5, 15)).toEqual([255, 0, 0, 255]);
    expect(at(out, 15, 5)).toEqual([0, 0, 255, 255]);
    expect(at(out, 15, 15)).toEqual([255, 255, 255, 255]);
  });

  it('alignment centre and end', () => {
    expect(at(stitch([red(), blue()], { ...base, alignment: 'center' }), 15, 2)).toEqual([255, 255, 255, 255]);
    expect(at(stitch([red(), blue()], { ...base, alignment: 'center' }), 15, 10)).toEqual([0, 0, 255, 255]);
    expect(at(stitch([red(), blue()], { ...base, alignment: 'end' }), 15, 19)).toEqual([0, 0, 255, 255]);
  });

  it('top to bottom, with a gap', () => {
    const out = stitch([red(), blue()], { ...base, direction: 'vertical', gap: 4 });
    expect([out.width, out.height]).toEqual([20, 34]);
    expect(at(out, 5, 19)).toEqual([255, 0, 0, 255]);
    expect(at(out, 5, 21)).toEqual([255, 255, 255, 255]);
    expect(at(out, 5, 24)).toEqual([0, 0, 255, 255]);
  });

  it('match: all get the smallest height, keeping their shape', () => {
    const out = stitch([red(), blue()], { ...base, resizeMode: 'match' });
    // red 10x20 becomes 5x10; blue stays 20x10.
    expect([out.width, out.height]).toEqual([25, 10]);
    expect(at(out, 2, 5)).toEqual([255, 0, 0, 255]);
    expect(at(out, 10, 5)).toEqual([0, 0, 255, 255]);
  });

  it('transparent background', () => {
    expect(at(stitch([red(), blue()], { ...base, background: 'transparent' }), 15, 15)[3]).toBe(0);
  });
});
