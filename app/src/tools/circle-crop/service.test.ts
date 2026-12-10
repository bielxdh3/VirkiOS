import { describe, expect, it } from 'vitest';
import { at, solid } from '../_image-kit/test-helpers';
import { createPixels } from '../_image-kit/pixels';
import { shapeCrop } from './service';
import type { ShapeOptions } from './service';

const base: ShapeOptions = { shape: 'circle', cornerRadius: 25, zoom: 1, offsetX: 0.5, offsetY: 0.5, borderWidth: 0, borderColor: '#000000', outputSize: 0 };

describe('shapeCrop', () => {
  it('cuts a centred square from a wide picture, then the circle', () => {
    const out = shapeCrop(solid(60, 40, [0, 255, 0, 255]), base);
    expect([out.width, out.height]).toEqual([40, 40]);
    expect(at(out, 20, 20)).toEqual([0, 255, 0, 255]);
    expect(at(out, 0, 0)[3]).toBe(0);
    expect(at(out, 39, 39)[3]).toBe(0);
    expect(at(out, 20, 0)[3]).toBeGreaterThan(100);
  });

  it('the offset picks which part of a wide picture is used', () => {
    const wide = createPixels(60, 40);
    for (let y = 0; y < 40; y++) {
      for (let x = 0; x < 60; x++) {
        wide.data.set(x < 30 ? [255, 0, 0, 255] : [0, 0, 255, 255], (y * 60 + x) * 4);
      }
    }
    expect(at(shapeCrop(wide, { ...base, shape: 'rounded-square', cornerRadius: 0, offsetX: 0 }), 20, 20)).toEqual([255, 0, 0, 255]);
    expect(at(shapeCrop(wide, { ...base, shape: 'rounded-square', cornerRadius: 0, offsetX: 1 }), 20, 20)).toEqual([0, 0, 255, 255]);
  });

  it('zoom keeps a smaller part and the output size resizes', () => {
    expect(shapeCrop(solid(100, 100, [1, 2, 3, 255]), { ...base, zoom: 2 }).width).toBe(50);
    expect(shapeCrop(solid(100, 100, [1, 2, 3, 255]), { ...base, outputSize: 32 }).width).toBe(32);
  });

  it('a rounded square only clears the corners', () => {
    const out = shapeCrop(solid(40, 40, [9, 9, 9, 255]), { ...base, shape: 'rounded-square', cornerRadius: 25 });
    expect(at(out, 0, 0)[3]).toBe(0);
    expect(at(out, 20, 0)[3]).toBe(255);
    expect(at(out, 0, 20)[3]).toBe(255);
  });

  it('a squircle is rounder than a square and fuller than a circle at the diagonal', () => {
    const sq = shapeCrop(solid(40, 40, [9, 9, 9, 255]), { ...base, shape: 'squircle', cornerRadius: 50 });
    const circle = shapeCrop(solid(40, 40, [9, 9, 9, 255]), base);
    expect(at(sq, 0, 0)[3]).toBe(0);
    expect(at(sq, 3, 3)[3]).toBeGreaterThan(at(circle, 3, 3)[3]);
  });

  it('a border paints a ring of its colour inside the edge', () => {
    const out = shapeCrop(solid(40, 40, [0, 255, 0, 255]), { ...base, shape: 'rounded-square', cornerRadius: 0, borderWidth: 4, borderColor: '#ff0000' });
    expect(at(out, 0, 20)).toEqual([255, 0, 0, 255]);
    expect(at(out, 3, 20)).toEqual([255, 0, 0, 255]);
    expect(at(out, 4, 20)).toEqual([0, 255, 0, 255]);
    expect(at(out, 20, 20)).toEqual([0, 255, 0, 255]);
  });
});
