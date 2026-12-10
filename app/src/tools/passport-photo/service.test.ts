import { describe, expect, it } from 'vitest';
import type { FaceBox } from '../_image-ai/face-box';
import { at, solid } from '../_image-ai/test-helpers';
import { makePassport, outputSize, passportCrop } from './service';
import type { PassportOptions } from './service';

const face: FaceBox = { x: 400, y: 300, width: 200, height: 250, keypoints: [] };
const base: PassportOptions = { size: '35x45', dpi: 300, headPercent: 75, background: '#ffffff' };

describe('outputSize', () => {
  it('converts millimetres to pixels at the dpi', () => {
    expect(outputSize('35x45', 300)).toEqual({ width: 413, height: 531 });
    expect(outputSize('51x51', 300)).toEqual({ width: 602, height: 602 });
    expect(outputSize('35x45', 600)).toEqual({ width: 827, height: 1063 });
  });
});

describe('passportCrop', () => {
  it('has the shape of the photo and the head at the chosen share of its height', () => {
    const rect = passportCrop(face, 35 / 45, 75);
    expect(rect.width / rect.height).toBeCloseTo(35 / 45, 5);
    // Crown 300 - 100 = 200; chin 550; head 350 = 75% of the photo.
    expect(rect.height).toBeCloseTo(350 / 0.75, 5);
    expect(rect.y).toBeCloseTo(200 - 0.1 * rect.height, 5);
  });

  it('is centred on the face', () => {
    const rect = passportCrop(face, 1, 75);
    expect(rect.x + rect.width / 2).toBeCloseTo(500, 5);
  });

  it('a smaller head share gives a wider cut', () => {
    expect(passportCrop(face, 1, 60).height).toBeGreaterThan(passportCrop(face, 1, 80).height);
  });

  it('keeps the head share between 40% and 95%', () => {
    expect(passportCrop(face, 1, 10).height).toBeCloseTo(350 / 0.4, 5);
    expect(passportCrop(face, 1, 200).height).toBeCloseTo(350 / 0.95, 5);
  });
});

describe('makePassport', () => {
  it('is the real size for the dpi', () => {
    const out = makePassport(solid(1000, 1000, [10, 20, 30, 255]), face, base);
    expect([out.width, out.height]).toEqual([413, 531]);
    expect(at(out, 206, 300)).toEqual([10, 20, 30, 255]);
  });

  it('fills with the background where the cut goes beyond the picture', () => {
    // The face is near the top, so the space above the head is outside the picture.
    const high: FaceBox = { x: 400, y: 50, width: 200, height: 250, keypoints: [] };
    const out = makePassport(solid(1000, 1000, [10, 20, 30, 255]), high, { ...base, background: '#ff0000' });
    expect(at(out, 206, 2)).toEqual([255, 0, 0, 255]);
    expect(at(out, 206, 300)).toEqual([10, 20, 30, 255]);
  });

  it('a cut entirely outside gives just the background', () => {
    const far: FaceBox = { x: 5000, y: 5000, width: 100, height: 100, keypoints: [] };
    expect(at(makePassport(solid(100, 100, [1, 2, 3, 255]), far, base), 10, 10)).toEqual([255, 255, 255, 255]);
  });
});
