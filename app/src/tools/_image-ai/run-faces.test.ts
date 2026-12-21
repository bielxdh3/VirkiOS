import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { FaceBox } from './face-box';
import type { Pixels } from './pixels';
import { runWithFaces } from './run-faces';

const { detectFaces } = vi.hoisted(() => ({ detectFaces: vi.fn<(pixels: Pixels) => Promise<FaceBox[]>>() }));

vi.mock('./faces', () => ({ detectFaces }));
vi.mock('./raster', () => ({
  runPixels: async (_input: unknown, transform: (pixels: Pixels) => Promise<Pixels>) => {
    const pixels: Pixels = { width: 2, height: 2, data: new Uint8ClampedArray(16) };
    await transform(pixels);
    return { id: 'image', status: 'ok' };
  },
}));

describe('runWithFaces', () => {
  beforeEach(() => detectFaces.mockReset());

  it('returns an explicit error when no face is detected', async () => {
    detectFaces.mockResolvedValueOnce([]);
    const result = await runWithFaces({ id: 'image', file: new File(['image'], 'face.png') }, (pixels) => pixels, { suffix: '-hidden' });
    expect(result).toMatchObject({ status: 'error', error: { code: 'no-face' } });
  });

  it('returns an explicit error when the detector or model fails to load', async () => {
    detectFaces.mockRejectedValueOnce(new Error('model blocked'));
    const result = await runWithFaces({ id: 'image', file: new File(['image'], 'face.png') }, (pixels) => pixels, { suffix: '-hidden' });
    expect(result).toMatchObject({ status: 'error', error: { code: 'face-engine', details: 'Error: model blocked' } });
  });
});
