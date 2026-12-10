import { describe, expect, it } from 'vitest';
import { at, solid } from '../_image-kit/test-helpers';
import { vignette } from './service';
import type { VignetteOptions } from './service';

const base: VignetteOptions = { strength: 0.5, radius: 50, softness: 50, roundness: 100, centerX: 50, centerY: 50 };

describe('vignette', () => {
  it('leaves the centre alone and darkens the corners by the strength', () => {
    const out = vignette(solid(21, 21, [200, 200, 200, 255]), { ...base, radius: 0, softness: 1 });
    expect(at(out, 10, 10)).toEqual([200, 200, 200, 255]);
    // Strength 0.5 at the far corner.
    expect(at(out, 0, 0)).toEqual([100, 100, 100, 255]);
    expect(at(out, 20, 20)).toEqual([100, 100, 100, 255]);
  });

  it('darkens more towards the edge', () => {
    const out = vignette(solid(41, 41, [200, 200, 200, 255]), base);
    expect(at(out, 20, 20)[0]).toBeGreaterThan(at(out, 35, 20)[0]);
    expect(at(out, 35, 20)[0]).toBeGreaterThan(at(out, 0, 0)[0]);
  });

  it('a larger radius keeps more of the picture untouched', () => {
    const small = vignette(solid(41, 41, [200, 200, 200, 255]), { ...base, radius: 20 });
    const large = vignette(solid(41, 41, [200, 200, 200, 255]), { ...base, radius: 90 });
    expect(at(large, 30, 20)[0]).toBeGreaterThan(at(small, 30, 20)[0]);
  });

  it('moving the centre moves the bright area', () => {
    const out = vignette(solid(41, 21, [200, 200, 200, 255]), { ...base, centerX: 0, radius: 0, softness: 100 });
    expect(at(out, 0, 10)[0]).toBeGreaterThan(at(out, 40, 10)[0]);
  });

  it('never touches alpha', () => {
    expect(at(vignette(solid(5, 5, [200, 200, 200, 77]), base), 0, 0)[3]).toBe(77);
  });
});
