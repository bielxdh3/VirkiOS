import { describe, expect, it } from 'vitest';
import { at, px, solid } from '../_image-kit/test-helpers';
import { SIMULATIONS, simulateColorBlindness } from './service';

describe('simulateColorBlindness', () => {
  it('knows the seven types', () => {
    expect(SIMULATIONS).toEqual(['protanopia', 'deuteranopia', 'tritanopia', 'protanomaly', 'deuteranomaly', 'tritanomaly', 'achromatopsia']);
  });

  it('keeps white and black white and black, and the alpha', () => {
    for (const type of SIMULATIONS) {
      const out = simulateColorBlindness(px(2, 1, [255, 255, 255, 200, 0, 0, 0, 255]), type);
      const white = at(out, 0, 0);
      expect(white.slice(0, 3).every((v) => v >= 253)).toBe(true);
      expect(white[3]).toBe(200);
      expect(at(out, 1, 0)).toEqual([0, 0, 0, 255]);
    }
  });

  it('achromatopsia gives grey', () => {
    const [r, g, b] = at(simulateColorBlindness(solid(1, 1, [200, 40, 90, 255]), 'achromatopsia'), 0, 0);
    expect(r).toBe(g);
    expect(g).toBe(b);
  });

  it('deuteranopia turns pure red and pure green into similar dull yellow-browns', () => {
    const red = at(simulateColorBlindness(solid(1, 1, [255, 0, 0, 255]), 'deuteranopia'), 0, 0);
    const green = at(simulateColorBlindness(solid(1, 1, [0, 255, 0, 255]), 'deuteranopia'), 0, 0);
    expect(Math.abs(red[0] - green[0])).toBeLessThan(120);
    expect(red[2]).toBeLessThan(40);
    expect(green[2]).toBeLessThan(80);
  });

  it('protanopia darkens red a lot and tritanopia leaves red nearly alone', () => {
    const prot = at(simulateColorBlindness(solid(1, 1, [255, 0, 0, 255]), 'protanopia'), 0, 0);
    const trit = at(simulateColorBlindness(solid(1, 1, [255, 0, 0, 255]), 'tritanopia'), 0, 0);
    expect(prot[0]).toBeLessThan(120);
    expect(trit[0]).toBeGreaterThan(240);
  });

  it('an anomaly is milder than its dichromat', () => {
    const src = solid(1, 1, [255, 0, 0, 255]);
    const full = at(simulateColorBlindness(src, 'protanopia'), 0, 0)[0];
    const mild = at(simulateColorBlindness(src, 'protanomaly'), 0, 0)[0];
    expect(mild).toBeGreaterThan(full);
    expect(mild).toBeLessThan(255);
  });
});
