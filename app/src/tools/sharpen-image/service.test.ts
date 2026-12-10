import { describe, expect, it } from 'vitest';
import { at, px, solid } from '../_image-kit/test-helpers';
import { sharpen } from './service';
import type { SharpenOptions } from './service';

const base: SharpenOptions = { method: 'unsharp-mask', amount: 100, radius: 1, threshold: 0, strength: 50, kernelSize: 3 };
// A soft edge: dark on the left, light on the right.
const edge = () => {
  const bytes: number[] = [];
  for (let y = 0; y < 5; y++) {
    for (let x = 0; x < 10; x++) {
      const v = x < 5 ? 80 : 160;
      bytes.push(v, v, v, 255);
    }
  }
  return px(10, 5, bytes);
};

describe('sharpen', () => {
  it('leaves a flat picture alone', () => {
    const out = sharpen(solid(6, 6, [90, 120, 150, 255]), base);
    expect(at(out, 3, 3)).toEqual([90, 120, 150, 255]);
  });

  it('adds contrast on both sides of an edge (overshoot)', () => {
    const out = sharpen(edge(), base);
    expect(at(out, 4, 2)[0]).toBeLessThan(80);
    expect(at(out, 5, 2)[0]).toBeGreaterThan(160);
    // Far from the edge nothing moves.
    expect(at(out, 0, 2)[0]).toBe(80);
  });

  it('a threshold keeps small differences untouched', () => {
    const out = sharpen(edge(), { ...base, threshold: 200 });
    expect(at(out, 4, 2)[0]).toBe(80);
    expect(at(out, 5, 2)[0]).toBe(160);
  });

  it('amount 0 changes nothing, a larger amount changes more', () => {
    expect(at(sharpen(edge(), { ...base, amount: 0 }), 5, 2)[0]).toBe(160);
    const weak = at(sharpen(edge(), { ...base, amount: 50 }), 5, 2)[0];
    const strong = at(sharpen(edge(), { ...base, amount: 200 }), 5, 2)[0];
    expect(strong).toBeGreaterThan(weak);
  });

  it('high-pass also sharpens and keeps alpha', () => {
    const out = sharpen(edge(), { ...base, method: 'high-pass' });
    expect(at(out, 5, 2)[0]).toBeGreaterThan(160);
    expect(at(out, 5, 2)[3]).toBe(255);
  });
});
