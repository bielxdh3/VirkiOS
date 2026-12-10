import { describe, expect, it } from 'vitest';
import { at, solid } from '../_image-kit/test-helpers';
import { makeCollage } from './service';
import type { CollageOptions } from './service';

const base: CollageOptions = { columns: 2, cellSize: 10, ratioW: 1, ratioH: 1, gap: 2, cornerRadius: 0, fit: 'cover', background: 'color', color: '#ffffff' };
const colors = [[255, 0, 0, 255], [0, 255, 0, 255], [0, 0, 255, 255]] as const;
const images = () => colors.map((c) => solid(20, 10, [...c]));

describe('makeCollage', () => {
  it('lays the pictures out left to right, row by row, with the gap around and between', () => {
    const out = makeCollage(images(), base);
    // 2 columns x 2 rows: 2*10 + 3*2 = 26 wide, 26 tall.
    expect([out.width, out.height]).toEqual([26, 26]);
    expect(at(out, 0, 0)).toEqual([255, 255, 255, 255]);
    expect(at(out, 2, 2)).toEqual([255, 0, 0, 255]);
    expect(at(out, 14, 2)).toEqual([0, 255, 0, 255]);
    expect(at(out, 2, 14)).toEqual([0, 0, 255, 255]);
    // The empty fourth cell and the gap stay background.
    expect(at(out, 14, 14)).toEqual([255, 255, 255, 255]);
    expect(at(out, 12, 5)).toEqual([255, 255, 255, 255]);
  });

  it('fewer pictures than columns makes a single row', () => {
    const out = makeCollage(images().slice(0, 1), base);
    expect([out.width, out.height]).toEqual([14, 14]);
  });

  it('the cell shape follows the ratio', () => {
    const out = makeCollage(images().slice(0, 2), { ...base, ratioW: 2, ratioH: 1, cellSize: 20 });
    expect([out.width, out.height]).toEqual([46, 14]);
  });

  it('contain leaves the unused part of the cell as background', () => {
    const out = makeCollage([solid(10, 20, [255, 0, 0, 255])], { ...base, columns: 1, fit: 'contain' });
    // Tall picture in a square cell: a 5 x 10 picture in the middle.
    expect(at(out, 2 + 5, 2 + 5)).toEqual([255, 0, 0, 255]);
    expect(at(out, 2 + 1, 2 + 5)).toEqual([255, 255, 255, 255]);
  });

  it('rounded corners and a transparent background', () => {
    const out = makeCollage([solid(40, 40, [255, 0, 0, 255])], { ...base, columns: 1, cellSize: 40, cornerRadius: 12, background: 'transparent' });
    expect(at(out, 0, 0)[3]).toBe(0);
    expect(at(out, 2, 2)[3]).toBe(0);
    expect(at(out, 22, 22)).toEqual([255, 0, 0, 255]);
  });
});
