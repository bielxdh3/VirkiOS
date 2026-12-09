import { describe, expect, it } from 'vitest';
import { at, px } from '../_image-kit/test-helpers';
import { fixTransparency } from './service';

// A red subject (solid) with a white, half-see-through fringe next to it and a faint ghost pixel.
const src = () => px(4, 1, [255, 0, 0, 255, 255, 255, 255, 128, 255, 255, 255, 10, 0, 0, 0, 0]);

describe('fixTransparency', () => {
  it('erases faint ghost pixels', () => {
    expect(at(fixTransparency(src(), 100), 2, 0)[3]).toBe(0);
  });

  it('gives the fringe the colour of the solid pixels beside it and keeps its see-through amount', () => {
    const out = at(fixTransparency(src(), 100), 1, 0);
    expect(out[0]).toBe(255);
    expect(out[1]).toBe(0);
    expect(out[2]).toBe(0);
    expect(out[3]).toBe(128);
  });

  it('a lower setting keeps part of the old colour and part of the halo', () => {
    const half = fixTransparency(src(), 50);
    expect(at(half, 1, 0)[1]).toBeGreaterThan(0);
    expect(at(half, 1, 0)[1]).toBeLessThan(255);
    // The ghost is under the 50% limit (32): still erased at 50, kept at 10.
    expect(at(half, 2, 0)[3]).toBe(0);
    expect(at(fixTransparency(src(), 10), 2, 0)[3]).toBe(10);
  });

  it('almost solid pixels become solid', () => {
    const p = px(2, 1, [10, 20, 30, 255, 50, 60, 70, 250]);
    expect(at(fixTransparency(p, 100), 1, 0)[3]).toBe(255);
  });

  it('fully solid and fully clear pixels are untouched, and 0 changes nothing', () => {
    const out = fixTransparency(src(), 100);
    expect(at(out, 0, 0)).toEqual([255, 0, 0, 255]);
    expect(at(out, 3, 0)).toEqual([0, 0, 0, 0]);
    expect([...fixTransparency(src(), 0).data]).toEqual([...src().data]);
  });

  it('a picture without see-through parts comes out the same', () => {
    const p = px(2, 1, [1, 2, 3, 255, 4, 5, 6, 255]);
    expect([...fixTransparency(p, 80).data]).toEqual([...p.data]);
  });
});
