import { describe, expect, it } from 'vitest';
import { at, px, solid } from '../_image-ai/test-helpers';
import { MAX_INPUT_PIXELS, MODELS, fitsUpscale, pixelsFromRaw, rgbOf, withAlpha } from './service';

describe('limits and models', () => {
  it('refuses pictures bigger than the limit', () => {
    expect(fitsUpscale(600, 600)).toBe(true);
    expect(fitsUpscale(700, 700)).toBe(false);
    expect(MAX_INPUT_PIXELS).toBe(400_000);
  });

  it('every model has its size and scale for the screen', () => {
    expect(Object.values(MODELS).map((m) => m.scale)).toEqual([2, 2, 4]);
    expect(Object.values(MODELS).every((m) => m.megabytes > 0 && m.id.startsWith('Xenova/swin2SR'))).toBe(true);
  });
});

describe('rgbOf', () => {
  it('drops alpha, painting see-through parts over white', () => {
    const rgb = rgbOf(px(2, 1, [10, 20, 30, 255, 0, 0, 0, 0]));
    expect([...rgb]).toEqual([10, 20, 30, 255, 255, 255]);
  });

  it('a half see-through pixel is mixed with white', () => {
    expect([...rgbOf(px(1, 1, [0, 0, 0, 128]))]).toEqual([127, 127, 127]);
  });
});

describe('pixelsFromRaw', () => {
  it('reads 3 channels as opaque RGBA', () => {
    const p = pixelsFromRaw({ data: [1, 2, 3, 4, 5, 6], width: 2, height: 1, channels: 3 });
    expect([...p.data]).toEqual([1, 2, 3, 255, 4, 5, 6, 255]);
  });

  it('reads 4 channels and 1 channel too', () => {
    expect([...pixelsFromRaw({ data: [1, 2, 3, 4], width: 1, height: 1, channels: 4 }).data]).toEqual([1, 2, 3, 4]);
    expect([...pixelsFromRaw({ data: [9], width: 1, height: 1, channels: 1 }).data]).toEqual([9, 9, 9, 255]);
  });
});

describe('withAlpha', () => {
  it('keeps the upscaled picture as it is when the original had no see-through parts', () => {
    const up = solid(4, 4, [1, 2, 3, 255]);
    expect(withAlpha(up, solid(2, 2, [9, 9, 9, 255]))).toBe(up);
  });

  it('stretches the original alpha to the new size', () => {
    // Left half transparent, right half solid.
    const original = px(2, 1, [0, 0, 0, 0, 0, 0, 0, 255]);
    const out = withAlpha(solid(4, 2, [50, 60, 70, 255]), original);
    expect(at(out, 0, 0)).toEqual([50, 60, 70, 0]);
    expect(at(out, 3, 1)).toEqual([50, 60, 70, 255]);
  });
});
