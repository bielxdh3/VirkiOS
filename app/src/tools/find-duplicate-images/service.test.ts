import { describe, expect, it } from 'vitest';
import { createPixels } from '../_image-kit/pixels';
import type { Pixels } from '../_image-kit/pixels';
import { dHash, duplicatesReport, groupDuplicates, hashDistance } from './service';

/** A picture whose brightness follows `f(x, y)` (0..255), 32x32. */
function pattern(f: (x: number, y: number) => number, size = 32): Pixels {
  const p = createPixels(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const v = f(x / size, y / size) * 255;
      p.data.set([v, v, v, 255], (y * size + x) * 4);
    }
  }
  return p;
}
const wave = (k = 1) => pattern((x, y) => (0.5 + 0.4 * Math.sin(x * 9) * Math.cos(y * 7)) * k + (1 - k) / 2);
const ramp = () => wave();
const rampDown = () => pattern((x, y) => 0.5 - 0.4 * Math.sin(x * 9) * Math.cos(y * 7));
const peak = () => pattern((x) => 1 - Math.abs(x - 0.5) * 2);

describe('dHash', () => {
  it('is 128 characters of 0 and 1', () => {
    expect(dHash(ramp())).toMatch(/^[01]{128}$/);
  });

  it('is the same for the same picture, and for a brighter copy of it', () => {
    expect(dHash(ramp())).toBe(dHash(ramp()));
    expect(hashDistance(dHash(ramp()), dHash(wave(0.8)))).toBeLessThanOrEqual(4);
  });

  it('is the same for a copy at another size', () => {
    expect(hashDistance(dHash(pattern((x, y) => 0.5 + 0.4 * Math.sin(x * 9) * Math.cos(y * 7), 64)), dHash(ramp()))).toBeLessThanOrEqual(10);
  });

  it('differs a lot for a mirrored picture', () => {
    expect(hashDistance(dHash(ramp()), dHash(rampDown()))).toBeGreaterThan(40);
  });
});

describe('groupDuplicates', () => {
  const items = [
    { name: 'a.png', hash: dHash(ramp()) },
    { name: 'b.png', hash: dHash(wave(0.8)) },
    { name: 'c.png', hash: dHash(rampDown()) },
    { name: 'd.png', hash: dHash(peak()) },
  ];

  it('puts identical hashes together and leaves single pictures out', () => {
    const groups = groupDuplicates(items, 6);
    expect(groups).toEqual([{ names: ['a.png', 'b.png'], distance: expect.any(Number) }]);
  });

  it('a higher threshold joins more', () => {
    const all = groupDuplicates(items, 128);
    expect(all).toHaveLength(1);
    expect(all[0].names).toEqual(['a.png', 'b.png', 'c.png', 'd.png']);
  });

  it('nothing to report when all differ', () => {
    expect(groupDuplicates(items.slice(0, 3).filter((_, i) => i !== 1), 5)).toEqual([]);
  });
});

describe('duplicatesReport', () => {
  const labels = { group: (n: number) => `Group ${n}`, none: 'No duplicates found.', skipped: 'Could not open:', checked: (n: number) => `${n} pictures checked.` };

  it('lists the groups and the skipped files', () => {
    const text = duplicatesReport([{ names: ['a.png', 'b.png'], distance: 0 }, { names: ['c.png', 'd.png'], distance: 3 }], 6, ['x.txt'], labels);
    expect(text).toBe('5 pictures checked.\n\nGroup 1 (=)\n  a.png\n  b.png\n\nGroup 2 (<= 3)\n  c.png\n  d.png\n\nCould not open:\n  x.txt');
  });

  it('says so when there are none', () => {
    expect(duplicatesReport([], 3, [], labels)).toBe('3 pictures checked.\nNo duplicates found.');
  });
});
