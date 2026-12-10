import { describe, expect, it } from 'vitest';
import type { FaceBox } from '../_image-ai/face-box';
import { at, solid } from '../_image-ai/test-helpers';
import { removeRedEye } from './service';

// A face 100 wide: eye radius 9. Eyes at (30, 40) and (70, 40).
const face: FaceBox = { x: 10, y: 20, width: 100, height: 100, keypoints: [{ x: 30, y: 40 }, { x: 70, y: 40 }, { x: 50, y: 60 }, { x: 50, y: 80 }, { x: 10, y: 50 }, { x: 90, y: 50 }] };
const skin = [200, 150, 130, 255] as const;

function picture() {
  const p = solid(120, 120, [...skin]);
  for (const [cx, cy] of [[30, 40], [70, 40]]) {
    for (let y = cy - 3; y <= cy + 3; y++) {
      for (let x = cx - 3; x <= cx + 3; x++) {
        p.data.set([220, 40, 40, 255], (y * 120 + x) * 4);
      }
    }
  }
  return p;
}

describe('removeRedEye', () => {
  it('turns the red pupils dark and keeps the skin', () => {
    const out = removeRedEye(picture(), [face], 50);
    for (const [x, y] of [[30, 40], [70, 40]]) {
      const [r, g, b] = at(out, x, y);
      expect(r).toBeLessThan(80);
      expect(g).toBe(40);
      expect(b).toBe(40);
    }
    expect(at(out, 50, 60)).toEqual([...skin]);
    // Skin inside the eye circle is not red enough to be touched.
    expect(at(out, 36, 46)).toEqual([...skin]);
  });

  it('only works near the eyes', () => {
    const p = picture();
    p.data.set([220, 40, 40, 255], (100 * 120 + 100) * 4);
    expect(at(removeRedEye(p, [face], 100), 100, 100)).toEqual([220, 40, 40, 255]);
  });

  it('a milder red is caught only at higher sensitivity', () => {
    const p = solid(120, 120, [...skin]);
    p.data.set([170, 100, 100, 255], (40 * 120 + 30) * 4);
    expect(at(removeRedEye(p, [face], 0), 30, 40)[0]).toBe(170);
    expect(at(removeRedEye(p, [face], 100), 30, 40)[0]).toBeLessThan(170);
  });

  it('no faces or missing eye points change nothing', () => {
    const p = picture();
    expect([...removeRedEye(p, [], 50).data]).toEqual([...p.data]);
    expect([...removeRedEye(p, [{ ...face, keypoints: [] }], 50).data]).toEqual([...p.data]);
  });
});
