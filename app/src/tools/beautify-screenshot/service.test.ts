import { describe, expect, it } from 'vitest';
import { at, solid } from '../_image-kit/test-helpers';
import { beautify, gradientFill } from './service';
import type { BeautifyOptions } from './service';

const base: BeautifyOptions = { preset: 'custom', colorA: '#000000', colorB: '#ffffff', angle: 180, padding: 10, cornerRadius: 0, shadow: false };
const shot = () => solid(80, 40, [255, 0, 0, 255]);

describe('gradientFill', () => {
  it('top to bottom (180): first colour on top, second at the bottom', () => {
    const g = gradientFill(10, 100, [0, 0, 0], [200, 200, 200], 180);
    expect(at(g, 5, 0)[0]).toBeLessThan(5);
    expect(at(g, 5, 99)[0]).toBeGreaterThan(195);
    expect(at(g, 0, 50)[0]).toBe(at(g, 9, 50)[0]);
  });

  it('left to right (90)', () => {
    const g = gradientFill(100, 10, [0, 0, 0], [200, 200, 200], 90);
    expect(at(g, 0, 5)[0]).toBeLessThan(5);
    expect(at(g, 99, 5)[0]).toBeGreaterThan(195);
  });
});

describe('beautify', () => {
  it('adds padding of a share of the short side around the screenshot', () => {
    const out = beautify(shot(), base);
    // 10% of 40 = 4 pixels each side.
    expect([out.width, out.height]).toEqual([88, 48]);
    expect(at(out, 4, 4)).toEqual([255, 0, 0, 255]);
    expect(at(out, 83, 43)).toEqual([255, 0, 0, 255]);
    expect(at(out, 3, 3)[0]).toBe(at(out, 3, 3)[1]);
    expect(at(out, 3, 3)).not.toEqual([255, 0, 0, 255]);
  });

  it('uses a named preset', () => {
    const out = beautify(shot(), { ...base, preset: 'sunset', padding: 25 });
    const [r, g, b] = at(out, 0, 0);
    expect([r, g, b]).toEqual([255, 126, 95]);
  });

  it('rounded corners show the background in the corners of the screenshot', () => {
    const out = beautify(shot(), { ...base, padding: 10, cornerRadius: 25 });
    expect(at(out, 4, 4)).not.toEqual([255, 0, 0, 255]);
    expect(at(out, 44, 24)).toEqual([255, 0, 0, 255]);
  });

  it('a shadow darkens the background under the screenshot and keeps it opaque', () => {
    const plain = beautify(shot(), { ...base, padding: 20, colorA: '#ffffff', colorB: '#ffffff' });
    const shadowed = beautify(shot(), { ...base, padding: 20, colorA: '#ffffff', colorB: '#ffffff', shadow: true });
    // Just below the screenshot (it ends at y = 8 + 40 = 48).
    expect(at(shadowed, 44, 52)[0]).toBeLessThan(at(plain, 44, 52)[0]);
    expect(at(shadowed, 44, 52)[3]).toBe(255);
    expect(at(shadowed, 44, 24)).toEqual([255, 0, 0, 255]);
  });
});
