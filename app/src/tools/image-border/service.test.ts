import { describe, expect, it } from 'vitest';
import { at, solid } from '../_image-kit/test-helpers';
import { addBorder } from './service';
import type { BorderOptions } from './service';

const base: BorderOptions = { borderWidth: 3, borderColor: '#ff0000', cornerRadius: 0, shadow: false, shadowBlur: 10, shadowOffsetX: 0, shadowOffsetY: 4, shadowOpacity: 50 };
const green = () => solid(10, 6, [0, 255, 0, 255]);

describe('addBorder', () => {
  it('grows the picture by the border on every side and colours it', () => {
    const out = addBorder(green(), base);
    expect([out.width, out.height]).toEqual([16, 12]);
    expect(at(out, 0, 0)).toEqual([255, 0, 0, 255]);
    expect(at(out, 2, 6)).toEqual([255, 0, 0, 255]);
    expect(at(out, 3, 3)).toEqual([0, 255, 0, 255]);
    expect(at(out, 12, 8)).toEqual([0, 255, 0, 255]);
    expect(at(out, 13, 8)).toEqual([255, 0, 0, 255]);
  });

  it('a width of 0 leaves the picture as it is', () => {
    const out = addBorder(green(), { ...base, borderWidth: 0 });
    expect([out.width, out.height]).toEqual([10, 6]);
  });

  it('rounded corners clear the corner pixels and keep the middle', () => {
    const out = addBorder(solid(40, 40, [0, 255, 0, 255]), { ...base, borderWidth: 0, cornerRadius: 12 });
    expect(at(out, 0, 0)[3]).toBe(0);
    expect(at(out, 20, 0)[3]).toBe(255);
    expect(at(out, 0, 20)[3]).toBe(255);
    expect(at(out, 20, 20)[3]).toBe(255);
  });

  it('a shadow adds room around and darkens it below the picture', () => {
    const out = addBorder(solid(20, 20, [255, 255, 255, 255]), { ...base, borderWidth: 0, shadow: true });
    expect(out.width).toBeGreaterThan(20);
    const margin = (out.width - 20) / 2;
    expect(at(out, margin + 10, margin + 10)).toEqual([255, 255, 255, 255]);
    const below = at(out, margin + 10, margin + 21);
    expect(below[3]).toBeGreaterThan(0);
    expect(below[0]).toBe(0);
    expect(at(out, 0, 0)[3]).toBeLessThan(5);
  });
});
