import { describe, expect, it } from 'vitest';
import { createPixels } from '../_image-gaps/pixels';
import { at, solid } from '../_image-gaps/test-helpers';
import { SIZE, blendResult, buildInputs, outputToPixels, planWindow } from './service';

const opts = { grow: 0, feather: 1 };

describe('planWindow', () => {
  it('is a square centred on the area, twice its size', () => {
    expect(planWindow(2000, 1500, { x: 900, y: 700, width: 200, height: 100 })).toEqual({ x: 800, y: 550, size: 400 });
  });

  it('stays inside the picture', () => {
    expect(planWindow(1000, 800, { x: 0, y: 0, width: 100, height: 100 })).toEqual({ x: 0, y: 0, size: 256 });
    expect(planWindow(1000, 800, { x: 950, y: 750, width: 50, height: 50 })).toEqual({ x: 744, y: 544, size: 256 });
  });

  it('never bigger than the short side, and not tiny for a tiny area', () => {
    expect(planWindow(1000, 600, { x: 100, y: 100, width: 500, height: 500 }).size).toBe(600);
    expect(planWindow(2000, 2000, { x: 100, y: 100, width: 10, height: 10 }).size).toBe(256);
    expect(planWindow(100, 80, { x: 10, y: 10, width: 10, height: 10 }).size).toBe(80);
  });
});

describe('buildInputs', () => {
  it('colours go to three planes from 0 to 1', () => {
    const { image } = buildInputs(solid(300, 300, [255, 0, 51, 255]), { x: 0, y: 0, size: 300 }, { x: 100, y: 100, width: 50, height: 50 }, opts);
    expect(image).toHaveLength(3 * SIZE * SIZE);
    expect(image[0]).toBeCloseTo(1, 5);
    expect(image[SIZE * SIZE]).toBeCloseTo(0, 5);
    expect(image[2 * SIZE * SIZE]).toBeCloseTo(0.2, 2);
  });

  it('the mask is 1 on the area (in the 512 scale) and 0 elsewhere', () => {
    const { mask } = buildInputs(solid(512, 512, [0, 0, 0, 255]), { x: 0, y: 0, size: 512 }, { x: 100, y: 200, width: 50, height: 20 }, opts);
    expect(mask[210 * SIZE + 120]).toBe(1);
    expect(mask[210 * SIZE + 99]).toBe(0);
    expect(mask[210 * SIZE + 150]).toBe(0);
    expect(mask[199 * SIZE + 120]).toBe(0);
    expect(mask.reduce((a, b) => a + b, 0)).toBe(50 * 20);
  });

  it('grow makes the mask bigger, and a half-size window doubles the scale', () => {
    const grown = buildInputs(solid(512, 512, [0, 0, 0, 255]), { x: 0, y: 0, size: 512 }, { x: 100, y: 200, width: 50, height: 20 }, { grow: 3, feather: 1 }).mask;
    expect(grown[210 * SIZE + 97]).toBe(1);
    expect(grown[210 * SIZE + 96]).toBe(0);
    const zoomed = buildInputs(solid(512, 512, [0, 0, 0, 255]), { x: 0, y: 0, size: 256 }, { x: 100, y: 100, width: 10, height: 10 }, opts).mask;
    expect(zoomed.reduce((a, b) => a + b, 0)).toBe(20 * 20);
  });

  it('see-through pixels are given to the model over white', () => {
    const { image } = buildInputs(solid(64, 64, [0, 0, 0, 0]), { x: 0, y: 0, size: 64 }, { x: 0, y: 0, width: 4, height: 4 }, opts);
    expect(image[0]).toBeCloseTo(1, 5);
  });
});

describe('outputToPixels', () => {
  it('reads 0..1 and 0..255 outputs', () => {
    const unit = new Float32Array(3 * SIZE * SIZE).fill(1);
    expect(at(outputToPixels(unit), 0, 0)).toEqual([255, 255, 255, 255]);
    const bytes = new Float32Array(3 * SIZE * SIZE);
    bytes.fill(200, 0, SIZE * SIZE);
    expect(at(outputToPixels(bytes), 3, 3)).toEqual([200, 0, 0, 255]);
  });
});

describe('blendResult', () => {
  const window = { x: 0, y: 0, size: 512 };
  const area = { x: 100, y: 100, width: 50, height: 50 };
  const filled = () => solid(SIZE, SIZE, [0, 255, 0, 255]);

  it('replaces only the marked area', () => {
    const out = blendResult(solid(512, 512, [255, 0, 0, 255]), window, area, filled(), opts);
    expect(at(out, 120, 120)).toEqual([0, 255, 0, 255]);
    expect(at(out, 98, 120)).toEqual([255, 0, 0, 255]);
    expect(at(out, 20, 20)).toEqual([255, 0, 0, 255]);
  });

  it('the edge fades over the feather distance', () => {
    const out = blendResult(solid(512, 512, [255, 0, 0, 255]), window, area, filled(), { grow: 0, feather: 10 });
    const near = at(out, 98, 120)[1];
    const far = at(out, 92, 120)[1];
    expect(near).toBeGreaterThan(far);
    expect(near).toBeGreaterThan(0);
    expect(at(out, 85, 120)[1]).toBe(0);
  });

  it('outside the window nothing changes, and see-through becomes solid where it was erased', () => {
    const src = createPixels(600, 600);
    const out = blendResult(src, { x: 88, y: 88, size: 512 }, { x: 200, y: 200, width: 20, height: 20 }, filled(), opts);
    expect(at(out, 10, 10)).toEqual([0, 0, 0, 0]);
    expect(at(out, 210, 210)[3]).toBe(255);
  });
});
