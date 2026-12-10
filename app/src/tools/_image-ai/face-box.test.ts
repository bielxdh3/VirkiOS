import { describe, expect, it } from 'vitest';
import { toFaceBoxes } from './face-box';

describe('toFaceBoxes', () => {
  it('turns normalised keypoints into pixels and sorts by size', () => {
    const boxes = toFaceBoxes([
      { boundingBox: { originX: 10, originY: 10, width: 20, height: 20 }, keypoints: [{ x: 0.5, y: 0.25 }] },
      { boundingBox: { originX: 50, originY: 40, width: 40, height: 40 }, keypoints: [] },
    ], 200, 100);
    expect(boxes.map((b) => b.width)).toEqual([40, 20]);
    expect(boxes[1].keypoints).toEqual([{ x: 100, y: 25 }]);
  });

  it('keeps boxes inside the picture and drops empty ones', () => {
    const boxes = toFaceBoxes([
      { boundingBox: { originX: -5, originY: 90, width: 30, height: 30 }, keypoints: [] },
      { boundingBox: { originX: 0, originY: 0, width: 0, height: 10 }, keypoints: [] },
      { keypoints: [] },
    ], 100, 100);
    // The box starts 5 px left of the picture, so only 25 of its 30 px are inside (it is cut, not slid right).
    expect(boxes).toEqual([{ x: 0, y: 90, width: 25, height: 10, keypoints: [] }]);
  });
});
