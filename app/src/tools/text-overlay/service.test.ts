import { describe, expect, it } from 'vitest';
import { at, solid } from '../_image-kit/test-helpers';
import { fontPixels, overlayText } from './service';
import type { OverlayOptions } from './service';

const base: OverlayOptions = { position: 'bottom', x: 50, y: 50, backgroundBox: false, backgroundColor: '#000000', shadow: false, fontSize: 10 };
const red = solid(10, 4, [255, 0, 0, 255]);

describe('overlayText', () => {
  it('puts the text at the bottom centre, off the edge', () => {
    const out = overlayText(solid(100, 100, [0, 0, 0, 255]), red, base);
    // Margin is 4% of the shorter side: bottom row of the layer is at y = 100 - 4 - 1.
    expect(at(out, 50, 95)).toEqual([255, 0, 0, 255]);
    expect(at(out, 50, 96)).toEqual([0, 0, 0, 255]);
    expect(at(out, 50, 91)).toEqual([0, 0, 0, 255]);
    expect(at(out, 44, 95)).toEqual([0, 0, 0, 255]);
  });

  it('top and centre', () => {
    const src = solid(100, 100, [0, 0, 0, 255]);
    expect(at(overlayText(src, red, { ...base, position: 'top' }), 50, 4)[0]).toBe(255);
    expect(at(overlayText(src, red, { ...base, position: 'center' }), 50, 50)[0]).toBe(255);
  });

  it('custom puts the centre of the text at the chosen percent and keeps it inside', () => {
    const src = solid(100, 100, [0, 0, 0, 255]);
    expect(at(overlayText(src, red, { ...base, position: 'custom', x: 25, y: 75 }), 25, 75)[0]).toBe(255);
    const corner = overlayText(src, red, { ...base, position: 'custom', x: 0, y: 0 });
    expect(at(corner, 0, 0)[0]).toBe(255);
  });

  it('a background box fills the area behind the text', () => {
    const layer = solid(10, 4, [0, 0, 0, 0]);
    const out = overlayText(solid(100, 100, [255, 255, 255, 255]), layer, { ...base, backgroundBox: true, backgroundColor: '#000000' });
    expect(at(out, 50, 95)[0]).toBeLessThan(120);
  });

  it('a shadow darkens just around the text', () => {
    const out = overlayText(solid(100, 100, [255, 255, 255, 255]), red, { ...base, shadow: true, fontSize: 20 });
    expect(at(out, 50, 95)).toEqual([255, 0, 0, 255]);
    expect(at(out, 50, 98)[0]).toBeLessThan(255);
    expect(at(out, 5, 5)).toEqual([255, 255, 255, 255]);
  });

  it('font size comes from the width', () => {
    expect(fontPixels(1000, 5)).toBe(50);
    expect(fontPixels(100, 1)).toBe(8);
  });
});
