import { describe, expect, it } from 'vitest';
import { at, px, solid } from '../_image-kit/test-helpers';
import { adjustColors, NEUTRAL } from './service';

describe('adjustColors', () => {
  it('leaves the picture alone with neutral settings', () => {
    const src = px(2, 1, [10, 20, 30, 255, 200, 100, 50, 128]);
    expect([...adjustColors(src, NEUTRAL).data]).toEqual([...src.data]);
  });

  it('brightness adds the same amount to every channel and keeps alpha', () => {
    const out = adjustColors(solid(1, 1, [100, 50, 0, 200]), { ...NEUTRAL, brightness: 20 });
    expect(at(out, 0, 0)).toEqual([151, 101, 51, 200]);
  });

  it('contrast pushes values away from the middle grey', () => {
    const out = adjustColors(px(2, 1, [64, 64, 64, 255, 192, 192, 192, 255]), { ...NEUTRAL, contrast: 50 });
    expect(at(out, 0, 0)[0]).toBeLessThan(64);
    expect(at(out, 1, 0)[0]).toBeGreaterThan(192);
  });

  it('exposure brightens the middle tones and keeps black and white', () => {
    const out = adjustColors(px(3, 1, [0, 0, 0, 255, 128, 128, 128, 255, 255, 255, 255, 255]), { ...NEUTRAL, exposure: 50 });
    expect(at(out, 0, 0).slice(0, 3)).toEqual([0, 0, 0]);
    expect(at(out, 1, 0)[0]).toBeGreaterThan(128);
    expect(at(out, 2, 0).slice(0, 3)).toEqual([255, 255, 255]);
  });

  it('saturation -100 gives grey, and the hue turns red into green at 120 degrees', () => {
    const grey = at(adjustColors(solid(1, 1, [255, 0, 0, 255]), { ...NEUTRAL, saturation: -100 }), 0, 0);
    expect(grey[0]).toBe(grey[1]);
    expect(grey[1]).toBe(grey[2]);
    expect(at(adjustColors(solid(1, 1, [255, 0, 0, 255]), { ...NEUTRAL, hue: 120 }), 0, 0)).toEqual([0, 255, 0, 255]);
    expect(at(adjustColors(solid(1, 1, [255, 0, 0, 255]), { ...NEUTRAL, hue: 480 }), 0, 0)).toEqual([0, 255, 0, 255]);
  });

  it('temperature warms (more red, less blue) and tint shifts green', () => {
    const warm = at(adjustColors(solid(1, 1, [100, 100, 100, 255]), { ...NEUTRAL, temperature: 40 }), 0, 0);
    expect(warm[0]).toBeGreaterThan(100);
    expect(warm[2]).toBeLessThan(100);
    expect(at(adjustColors(solid(1, 1, [100, 100, 100, 255]), { ...NEUTRAL, tint: 40 }), 0, 0)[1]).toBeLessThan(100);
  });

  it('channel strengths scale each channel', () => {
    expect(at(adjustColors(solid(1, 1, [100, 100, 100, 255]), { ...NEUTRAL, red: 200, green: 50, blue: 0 }), 0, 0)).toEqual([200, 50, 0, 255]);
  });

  it('effects: grayscale, sepia and invert', () => {
    const gray = at(adjustColors(solid(1, 1, [255, 0, 0, 255]), { ...NEUTRAL, effect: 'grayscale' }), 0, 0);
    expect(gray).toEqual([76, 76, 76, 255]);
    expect(at(adjustColors(solid(1, 1, [10, 20, 30, 255]), { ...NEUTRAL, effect: 'invert' }), 0, 0)).toEqual([245, 235, 225, 255]);
    const sepia = at(adjustColors(solid(1, 1, [100, 100, 100, 255]), { ...NEUTRAL, effect: 'sepia' }), 0, 0);
    expect(sepia[0]).toBeGreaterThan(sepia[1]);
    expect(sepia[1]).toBeGreaterThan(sepia[2]);
  });
});
