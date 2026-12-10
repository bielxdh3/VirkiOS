import { describe, expect, it } from 'vitest';
import { toFaceBoxes } from './face-box';

describe('toFaceBoxes clipping (found in review)', () => {
  it('cuts a box that starts left of the picture instead of sliding it right', () => {
    const [box] = toFaceBoxes([{ boundingBox: { originX: -20, originY: 0, width: 100, height: 100 }, keypoints: [] }], 500, 500);
    expect(box).toMatchObject({ x: 0, y: 0, width: 80, height: 100 });
  });

  it('cuts a box that starts above the picture and one that runs past the right edge', () => {
    const [above] = toFaceBoxes([{ boundingBox: { originX: 10, originY: -30, width: 50, height: 90 }, keypoints: [] }], 500, 500);
    expect(above).toMatchObject({ y: 0, height: 60 });
    const [right] = toFaceBoxes([{ boundingBox: { originX: 470, originY: 10, width: 60, height: 40 }, keypoints: [] }], 500, 500);
    expect(right).toMatchObject({ x: 470, width: 30 });
  });
});
